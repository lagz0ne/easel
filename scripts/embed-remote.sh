#!/usr/bin/env bash
set -uo pipefail

usage="usage: scripts/embed-remote.sh <app dir> <dev port> [<frames>]
Starts a local easel server from dist/server, and runs the remote check of tasks/embed.md on it:
easel push of the snapshots in <app>/design/.easel/snapshots, a request of a viewer on a frame of the
share page, and easel next with the element id and the view. It prints PASS or FAIL remote, and
exits 1 on FAIL. <dev port> is the port of the Vite server: no snapshot may link to it.
<frames> is the count of wide frames (1440x900) that must each have a snapshot (default 1)."

[ $# -eq 2 ] || [ $# -eq 3 ] || { echo "$usage"; exit 64; }
app="$1"
port="$2"
frames="${3:-1}"
root="$(cd "$(dirname "$0")/.." && pwd)"
snapshots="$app/design/.easel/snapshots"
remote="$(work new "embed-remote-$(date +%H%M%S)" | tail -n 1)"
[ -d "$remote" ] || { echo "FAIL remote: no work folder ($remote)"; exit 1; }
mkdir -p "$remote/home/.config"
srv="$root/dist/server"
[ -x "$srv" ] || (cd "$root" && bun run build:client >/dev/null && bun run build:server >/dev/null)
chromium="$(cd "$root" && bun -e 'import { localChromium } from "./tests/support/chromium"; console.log(localChromium() ?? "")')"
rport="$(bun -e 'const s=Bun.serve({port:0,fetch:()=>new Response()});console.log(s.port);s.stop(true)')"
rbase="http://127.0.0.1:$rport"
session="easel-remote-$$"
ab() { agent-browser --session "$session" "$@"; }

BUILD=1 PORT="$rport" PUBLIC_ORIGIN="$rbase" NODE_ENV=production EASEL_DB="$remote/easel.db" \
  EASEL_CHROMIUM="$chromium" OTEL_SERVICE_NAME=easel-embed-remote "$srv" serve >"$remote/server.log" 2>&1 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null; agent-browser --session "$session" close >/dev/null 2>&1' EXIT
for _ in $(seq 1 120); do curl -fsS "$rbase/api/health" >/dev/null 2>&1 && break; sleep 0.5; done
code="$(grep -oE 'setup code: [^[:space:]]+' "$remote/server.log" | head -1 | cut -d' ' -f3)"

easel() { (cd "$app" && HOME="$remote/home" EASEL_CONFIG_HOME="$remote/home/.config" XDG_CONFIG_HOME="$remote/home/.config" ./node_modules/.bin/easel "$@"); }
easel login "$rbase" --name check --setup "$code" >"$remote/login.log" 2>&1
canvas="$(easel canvas new "Embed check" 2>>"$remote/login.log" | tail -n 1)"
push_start="$(date +%s%3N)"
easel push "$canvas" >"$remote/push.log" 2>&1
push_exit=$?
push_ms=$(( $(date +%s%3N) - push_start ))
easel push "$canvas" >"$remote/push-again.log" 2>&1
shots="$(ls "$snapshots"/*.html 2>/dev/null | wc -l)"
wide="$(ls "$snapshots"/*@1440x900.html 2>/dev/null | wc -l)"
created="$(grep -c ': created ' "$remote/push.log")"
again="$(grep -cE ': (created|updated) ' "$remote/push-again.log")"
dev_links="$(grep -lE "(src|href)=\"https?://(127\.0\.0\.1|localhost):$port|url\(\"?https?://(127\.0\.0\.1|localhost):$port" "$snapshots"/*.html | wc -l)"

read -r key id x y w h frame <<<"$(bun -e '
const [folder, pushedFile] = process.argv.slice(1);
const pushed = await Bun.file(pushedFile).json();
const under = (boxes, x, y) => boxes.filter((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h).sort((a, b) => a.w * a.h - b.w * b.h)[0];
for (const key of Object.keys(pushed.frames).filter((one) => one.endsWith("@1440x900")).sort()) {
  const meta = await Bun.file(folder + "/" + key + ".json").json();
  const own = meta.boxes.filter((b) => b.w * b.h >= 1500 && b.y + b.h < 880 && under(meta.boxes, b.x + b.w / 2, b.y + b.h / 2)?.id === b.id);
  const box = own.sort((a, b) => a.w * a.h - b.w * b.h)[0];
  if (box) { console.log(key, box.id, box.x, box.y, box.w, box.h, pushed.frames[key].id); break; }
}' "$snapshots" "$app/design/.easel/pushed.json")"

link="$(easel share "$canvas" 2>/dev/null | tail -n 1)"
ab set viewport 1440 900 >/dev/null
ab open "$link" >/dev/null
ab wait --fn "document.querySelector('[data-id=\"$frame\"]') !== null" >/dev/null
ab find role button click --name "Find" >/dev/null
ab find role option click --name "$key" >/dev/null
ab wait --fn "[...document.querySelectorAll('[data-id=\"$frame\"]')].some((el) => el.getBoundingClientRect().width > 1000)" >/dev/null
shell="$(ab eval "JSON.stringify([...document.querySelectorAll('[data-id=\"$frame\"]')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0).map((r) => [r.left, r.top, r.width])[0] ?? null)")"
read -r px py <<<"$(bun -e '
const [shell, x, y, w, h] = process.argv.slice(1);
const [left, top, width] = JSON.parse(JSON.parse(shell)) ?? [0, 0, 1440];
const scale = width / 1440;
console.log(Math.round(left + (Number(x) + Number(w) / 2) * scale), Math.round(top + (Number(y) + Number(h) / 2) * scale));' "$shell" "$x" "$y" "$w" "$h")"
ab find role button click --name "Request" >/dev/null
ab mouse move "$px" "$py" >/dev/null
ab mouse down >/dev/null
ab mouse up >/dev/null
ab find role textbox fill "Make this bigger." --name "Request" >/dev/null
ab find role button click --name "Send" >/dev/null
ab find role textbox fill "Lan" --name "Your name" >/dev/null
ab find role button click --name "Send" >/dev/null
for _ in $(seq 1 100); do
  easel requests 2>/dev/null | grep -q "^$canvas #1" && break
  sleep 0.2
done
easel agree "$canvas" 1 >"$remote/agree.log" 2>&1
easel next --json --wait 20 >"$remote/next.json" 2>&1
element="$(bun -e 'const j = JSON.parse((await Bun.file(process.argv[1]).text()).trim().split("\n").pop()); console.log(j.element ?? "none")' "$remote/next.json")"
read -r rx ry <<<"$(bun -e 'const j = JSON.parse((await Bun.file(process.argv[1]).text()).trim().split("\n").pop()); console.log(j.request?.x ?? 0, j.request?.y ?? 0)' "$remote/next.json")"
ab open "file://$snapshots/$key.html" >/dev/null
under="$(ab eval "document.elementFromPoint($rx, $ry)?.closest('[data-easel-id]')?.getAttribute('data-easel-id') ?? 'none'" | tr -d '"')"

ok="no"
[ "$push_exit" = 0 ] && [ "$wide" -ge "$frames" ] && [ "$created" = "$shots" ] && [ "$again" -lt "$created" ] && [ "$dev_links" = 0 ] &&
  [[ "$element" == "the element: $id in "*"#"* ]] && [ "$under" = "$id" ] && ok="yes"
line="$wide wide snapshots for $frames wide frames ($shots in all); easel push put $created of them in $push_ms ms, again $again; $dev_links snapshots link to the dev server; a request on $key comes back as \"$element\"; the snapshot has $under at that point ($remote)"
if [ "$ok" = yes ]; then echo "PASS remote: $line"; else echo "FAIL remote: $line"; exit 1; fi
