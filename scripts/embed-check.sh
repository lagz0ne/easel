#!/usr/bin/env bash
set -uo pipefail

usage="usage: scripts/embed-check.sh [--design <dir>] [--base <commit>] [--create <repo>] [--port <n>]
Packs easel, installs it in a fresh clone of create under ~/work/tmp, and runs each success
check of tasks/embed.md on that clone. Each check prints PASS or FAIL with its evidence.
It exits 1 when a check fails. It writes nothing in the create repo: the clone is --shared.
--design is the design part to use (fixtures, cases, pieces, and vite.config.ts or easel.config.ts). The default is
the design part of create-design. --base defaults to the commit in <design>/base.json, else HEAD~5 of create."

design=/home/rocky/work/tmp/2026-12-04-create-design-fixtures/create/apps/app/design
base=""
create=/home/rocky/dev/create
port=5299
while [ $# -gt 0 ]; do
  case "$1" in
    --design) design="$2"; shift 2 ;;
    --base) base="$2"; shift 2 ;;
    --create) create="$2"; shift 2 ;;
    --port) port="$2"; shift 2 ;;
    *) echo "$usage"; exit 64 ;;
  esac
done

root="$(cd "$(dirname "$0")/.." && pwd)"
[ -n "$base" ] || [ ! -f "$design/base.json" ] || base="$(bun -e 'console.log((await Bun.file(process.argv[1]).json()).commit ?? "")' "$design/base.json")"
[ -n "$base" ] || base="$(git -C "$create" rev-parse HEAD~5)"
work="$(work new "embed-check-$(date +%H%M%S)" | tail -n 1)"
failed=0
pass() { echo "PASS $1: $2"; }
fail() { echo "FAIL $1: $2"; failed=1; }
check() { if [ "$2" = "yes" ]; then pass "$1" "$3"; else fail "$1" "$3"; fi; }
edit_text() { bun -e 'const [p, a, b] = process.argv.slice(1); const t = await Bun.file(p).text(); if (!t.includes(a)) process.exit(3); await Bun.write(p, t.replace(a, b));' "$1" "$2" "$3"; }
edit_all() { bun -e 'const [p, a, b] = process.argv.slice(1); const t = await Bun.file(p).text(); await Bun.write(p, t.replace(new RegExp(a, "g"), b));' "$1" "$2" "$3"; }

echo "work: $work"
tgz="$("$root/scripts/embed-pack.sh" "$work/pack" | tail -n 1)"
git clone --quiet --shared "$create" "$work/create"
git -C "$work/create" checkout --quiet --detach "$base"
later="$(git -C "$create" rev-parse HEAD)"
app="$work/create/apps/app"
(cd "$work/create" && bun install --ignore-scripts) >"$work/install.log" 2>&1
(cd "$app" && bun add "$tgz" --ignore-scripts) >>"$work/install.log" 2>&1
easel() { (cd "$app" && ./node_modules/.bin/easel "$@"); }

easel copy src tinker cmds/browser.tsx cmds/index.html >"$work/copy.log" 2>&1
easel ids >>"$work/copy.log" 2>&1
home_tsx="$app/design/copy/src/home/home.tsx"
edit_text "$home_tsx" 'className="' 'className="easel-check '
easel patch >"$work/patch.log" 2>&1
patch="$app/design/out.patch"
ids_in_patch="$(grep -c 'data-easel-id' "$patch")"
git clone --quiet --shared "$create" "$work/later"
git -C "$work/later" checkout --quiet --detach "$later"
applies="no"; git -C "$work/later" apply -3 --check "$patch" >"$work/apply.log" 2>&1 && applies="yes"
src_dirty="$(git -C "$work/create" status --porcelain -- apps/app/src | wc -l)"
check copy-patch "$([ "$ids_in_patch" = 0 ] && [ "$applies" = yes ] && [ "$src_dirty" = 0 ] && echo yes)" \
  "patch $(grep -c '^+' "$patch") added lines, $ids_in_patch easel ids, git apply -3 on $later: $applies, src changes: $src_dirty"
edit_text "$home_tsx" 'className="easel-check ' 'className="'

for part in fixtures cases pieces; do cp -r "$design/$part" "$app/design/$part"; done
config=easel.config.ts
[ -f "$design/vite.config.ts" ] && config=vite.config.ts
cp "$design/$config" "$app/design/$config"
edit_all "$app/design/$config" 'port: [0-9]+' "port: $port"

easel fixture check >"$work/fixture.log" 2>&1; fixture_exit=$?
contract="$app/src/accounts/contract.ts"
edit_text "$contract" '"account.me"' '"account.mine"'
easel fixture check >"$work/fixture-broken.log" 2>&1; broken_exit=$?
git -C "$work/create" checkout --quiet -- apps/app/src/accounts/contract.ts
names_account="$(grep -c 'fixtures/account.ts' "$work/fixture-broken.log")"
check fixtures "$([ "$fixture_exit" = 0 ] && [ "$broken_exit" = 1 ] && [ "$names_account" -gt 0 ] && echo yes)" \
  "check exit $fixture_exit; after a rename of account.me in the contract: exit $broken_exit, $names_account lines name fixtures/account.ts"

h1_id="$(grep -o '<h1 data-easel-id="[0-9a-f]\{8\}"' "$home_tsx" | head -n 1 | grep -o '[0-9a-f]\{8\}')"
h2_id="$(grep -o '<h2 data-easel-id="[0-9a-f]\{8\}"' "$home_tsx" | head -n 1 | grep -o '[0-9a-f]\{8\}')"
cat >"$app/design/annotations.json" <<JSON
[
  { "id": "$h1_id", "view": "src/home/home.tsx#HomePage", "base": "$base", "text": "the title is too small on a phone" },
  { "id": "$h2_id", "view": "src/home/home.tsx#Cards", "base": "$base", "text": "more space above each group" }
]
JSON
stage() { (cd "$app" && ./node_modules/.bin/easel-annotations); }
stage >"$work/stage-0.log" 2>&1; clean_exit=$?
cp "$home_tsx" "$work/home.tsx.orig"
bun -e 'const p = process.argv[1]; const t = await Bun.file(p).text(); await Bun.write(p, t.replace(/(<h1 [\s\S]*?<\/h1>)/, "<div>$1</div>"));' "$home_tsx"
stage >"$work/stage-wrap.log" 2>&1; wrap_exit=$?
cp "$work/home.tsx.orig" "$home_tsx"
edit_all "$home_tsx" '\bCards\b' 'CardGroups'
stage >"$work/stage-rename.log" 2>&1; rename_exit=$?
cp "$work/home.tsx.orig" "$home_tsx"
edit_text "$home_tsx" "data-easel-id=\"$h1_id\"" 'data-easel-id="00000000"'
stage >"$work/stage-delete.log" 2>&1; delete_exit=$?
cp "$work/home.tsx.orig" "$home_tsx"
stage_line='^[^ ]+:[0-9]+ easel/annotation-(moved|gone) '
moved="$(grep -cE "$stage_line" "$work/stage-rename.log")"
gone="$(grep -cE "$stage_line" "$work/stage-delete.log")"
check annotations "$([ "$clean_exit" = 0 ] && [ "$wrap_exit" = 0 ] && [ "$rename_exit" = 1 ] && [ "$moved" = 1 ] && [ "$delete_exit" = 1 ] && [ "$gone" = 1 ] && echo yes)" \
  "stage bin: clean $clean_exit, wrap $wrap_exit, rename $rename_exit ($moved line), delete $delete_exit ($gone line)"

session="embed-check"
ab() { agent-browser --session "$session" "$@"; }
set -m
dev_pid=""
trap 'kill -- -"$dev_pid" 2>/dev/null; agent-browser --session "$session" close >/dev/null 2>&1' EXIT
serve() {
  local start_ms
  start_ms="$(date +%s%3N)"
  (cd "$app" && exec bun --bun vp dev --config "design/$config") >>"$work/dev.log" 2>&1 &
  dev_pid=$!
  for _ in $(seq 1 1200); do
    [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/easel")" = 200 ] && break
    sleep 0.1
  done
  local server_ms paint_ms
  server_ms=$(( $(date +%s%3N) - start_ms ))
  ab open "http://127.0.0.1:$port/easel" >/dev/null
  paint_ms="$(ab eval 'Math.round(performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 99999)')"
  canvas_ms=$(( server_ms + paint_ms ))
  frame_ms="none"
  for _ in $(seq 1 300); do
    if [ "$(ab eval '[...document.querySelectorAll("iframe")].some((f) => (f.contentDocument?.querySelectorAll("[data-easel-id]").length ?? 0) > 0)')" = "true" ]; then
      frame_ms=$(( $(date +%s%3N) - start_ms ))
      break
    fi
    sleep 0.1
  done
}
unserve() {
  kill -- -"$dev_pid" 2>/dev/null
  for _ in $(seq 1 100); do
    curl -s -o /dev/null "http://127.0.0.1:$port/easel" || break
    sleep 0.1
  done
}
ab set viewport 1440 900 >/dev/null
serve
cold_ms="$canvas_ms"
unserve
serve
check start "$([ "$canvas_ms" -lt 5000 ] && echo yes)" "the canvas at /easel paints $canvas_ms ms after the start of the Vite server; the first frame has content at $frame_ms ms (the first start after the install: $cold_ms ms, as Vite optimizes the packages)"

cat >"$work/canvas.js" <<'JS'
JSON.stringify((() => {
  const live = [...document.querySelectorAll("iframe[data-easel-live]")];
  const settled = live.filter((f) => (f.contentDocument?.querySelectorAll("[data-easel-id]").length ?? 0) > 0).length;
  const failed = live.filter((f) => f.contentDocument?.querySelector("[data-error-page]")).map((f) => f.title);
  const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
  return { live: live.length, settled, failed, names: live.map((f) => f.title), bottom, all: document.querySelectorAll("iframe").length };
})())
JS
: >"$work/canvas.jsonl"
scan_start="$(date +%s)"
for _ in $(seq 1 300); do
  for _ in $(seq 1 120); do
    seen="$(ab eval "$(cat "$work/canvas.js")" | bun -e 'console.log(JSON.parse(await Bun.stdin.text()))')"
    echo "$seen" | bun -e 'const s = JSON.parse(await Bun.stdin.text()); process.exit(s.live > 0 && s.settled === s.live ? 0 : 1)' && break
    sleep 0.5
  done
  echo "$seen" >>"$work/canvas.jsonl"
  echo "$seen" | bun -e 'process.exit(JSON.parse(await Bun.stdin.text()).bottom ? 0 : 1)' && break
  ab eval 'window.scrollBy(0, innerHeight)' >/dev/null
  sleep 0.3
done
scan_s=$(( $(date +%s) - scan_start ))
read -r canvas_all canvas_seen canvas_failed failed_names <<<"$(bun -e '
const rows = (await Bun.file(process.argv[1]).text()).trim().split("\n").map((line) => JSON.parse(line));
const seen = new Set(rows.flatMap((r) => r.names));
const failed = new Set(rows.flatMap((r) => r.failed));
console.log(rows.at(-1)?.all ?? 0, seen.size, failed.size, [...failed].join(",").replaceAll(" ", "_") || "none");
' "$work/canvas.jsonl")"
check canvas "$([ "$canvas_all" -ge 20 ] && [ "$canvas_seen" = "$canvas_all" ] && [ "$canvas_failed" = 0 ] && echo yes)" \
  "a scroll through the whole canvas shows $canvas_seen of $canvas_all frames in $scan_s s; $canvas_failed show the error page of the app ([data-error-page]: $failed_names; each step: $work/canvas.jsonl)"
ab eval 'window.scrollTo(0, 0)' >/dev/null

frames="$(ab eval '[...document.querySelectorAll("iframe")].filter((f) => f.width === "1440").map((f) => f.dataset.easelSrc).join(" ")' | tr -d '"')"
cat >"$work/frame.js" <<JS
(() => {
  const shown = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const hosts = [...document.body.querySelectorAll("*")].filter((e) => e.parentElement !== document.body && !e.closest("svg") && !["SCRIPT", "STYLE", "ASIDE"].includes(e.tagName) && !e.closest("aside[data-easel-unnamed]") && shown(e));
  const named = hosts.filter((e) => e.hasAttribute("data-easel-id") && e.hasAttribute("data-easel-view"));
  const views = {};
  for (const e of named) { const v = e.getAttribute("data-easel-view"); views[v] = (views[v] ?? 0) + 1; }
  return JSON.stringify({ visible: hosts.length, named: named.length, views, unnamed: document.querySelector("aside[data-easel-unnamed]")?.textContent ?? null });
})()
JS
: >"$work/frames.jsonl"
mkdir -p "$work/console"
n=0
for src in $frames; do
  n=$(( n + 1 ))
  ab console --clear >/dev/null 2>&1
  ab open "http://127.0.0.1:$port$src" >/dev/null
  for _ in $(seq 1 150); do
    [ "$(ab eval 'document.querySelectorAll("[data-easel-id]").length > 0')" = "true" ] && break
    sleep 0.1
  done
  sleep 1
  seen="$(ab eval "$(cat "$work/frame.js")" | bun -e 'console.log(JSON.parse(await Bun.stdin.text()))')"
  ab console >"$work/console/$n.log" 2>&1
  shown="${src##*easel-case=}"
  for _ in $(seq 1 80); do
    [ -f "$app/design/.easel/snapshots/${shown%%&*}@1440x900.html" ] && break
    sleep 0.1
  done
  echo "{\"n\":$n,\"src\":\"$src\",\"seen\":$seen}" >>"$work/frames.jsonl"
done
bun -e '
const rows = (await Bun.file(process.argv[1]).text()).trim().split("\n").map((line) => JSON.parse(line));
const folder = process.argv[1].replace(/frames\.jsonl$/, "console/");
for (const r of rows) {
  const text = await Bun.file(folder + r.n + ".log").text();
  const faults = [...text.matchAll(/address: "([^"]+)", fault: "(\w+)"/g)].map((m) => m[1] + " " + m[2]);
  const unnamed = new Set((/does not name (.+)\. Name each/.exec(r.seen.unnamed ?? "")?.[1] ?? "").split(", "));
  r.faults = [...new Set(faults)];
  r.unnamed = [...unnamed].filter((one) => one !== "");
  r.real = r.faults;
}
const all = rows.length;
const fullyNamed = rows.filter((r) => r.seen.visible > 0 && r.seen.named === r.seen.visible).length;
const named = rows.reduce((n, r) => n + r.seen.named, 0);
const app = process.argv[2];
const graph = new Set((await Bun.file(app + "/tinker.graph").text()).split("\n").filter((line) => line.startsWith("view ")).map((line) => line.split(" ")[1]));
const counts = {};
for (const r of rows) for (const [v, n] of Object.entries(r.seen.views)) counts[v] = (counts[v] ?? 0) + n;
const inCode = async (v) => { const [path, decl] = v.split("#"); const source = Bun.file(app + "/design/copy/" + path); return decl !== undefined && (await source.exists()) && (await source.text()).includes(decl); };
let fromCode = 0;
let withLine = 0;
const noLine = [];
for (const [v, n] of Object.entries(counts)) {
  if (await inCode(v)) fromCode += n;
  if (graph.has(v)) withLine += n;
  else noLine.push(v.split("#")[1] + " " + n);
}
const quiet = rows.filter((r) => r.real.length === 0).length;
const strict = rows.filter((r) => r.seen.unnamed !== null).length;
const faultsSeen = rows.reduce((n, r) => n + r.faults.length, 0);
const real = rows.filter((r) => r.real.length > 0).map((r) => ({ src: r.src, real: r.real }));
console.log(JSON.stringify({ all, fullyNamed, named, fromCode, withLine, noLine: noLine.join(", "), quiet, strict, faultsSeen, real }));
' "$work/frames.jsonl" "$app" >"$work/frames.json"
read -r all fully named from_code with_line quiet strict seen_faults <<<"$(bun -e 'const s = await Bun.file(process.argv[1]).json(); console.log(s.all, s.fullyNamed, s.named, s.fromCode, s.withLine, s.quiet, s.strict, s.faultsSeen)' "$work/frames.json")"
no_line="$(bun -e 'console.log((await Bun.file(process.argv[1]).json()).noLine)' "$work/frames.json")"
check names "$([ "$all" -ge 20 ] && [ "$fully" = "$all" ] && [ "$from_code" = "$named" ] && [ "$with_line" -gt 0 ] && echo yes)" \
  "$fully of $all frames name each visible element; $from_code of $named named elements have a view from the code of the copy; $with_line get cells and ops from a tinker.graph line, the others are in views with no line, so with none ($no_line)"
check answers "$([ "$all" -ge 20 ] && [ "$quiet" = "$all" ] && echo yes)" \
  "$quiet of $all frames show with no server and no fault ($seen_faults faults seen, $strict frames list members that a strict case does not name; each fault and member: $work/frames.json)"

first="$(echo "$frames" | cut -d' ' -f1)"
ab open "http://127.0.0.1:$port$first" >/dev/null
sleep 3
ab eval 'document.documentElement.outerHTML' | bun -e 'await Bun.write(process.argv[1], JSON.parse(await Bun.stdin.text()))' "$work/frame.html"
mkdir -p "$app/frames"
cp "$work/frame.html" "$app/frames/first.html"
easel tokens check frames/first.html --baseline >"$work/look.log" 2>&1
easel tokens check frames/first.html >>"$work/look.log" 2>&1; look_same=$?
edit_text "$app/frames/first.html" '</body>' '<p style="color: #e11d48">Sale</p></body>'
easel tokens check frames/first.html >>"$work/look.log" 2>&1; look_raw=$?
check look "$([ "$look_same" = 0 ] && [ "$look_raw" = 1 ] && echo yes)" \
  "the tokens of the app judge the frame: the same frame exits $look_same, a raw color exits $look_raw ($work/look.log)"

live_src="$(echo "$frames" | tr ' ' '\n' | grep -m1 'projects-01' || echo "$first")"
ab open "http://127.0.0.1:$port$live_src" >/dev/null
for _ in $(seq 1 150); do
  [ "$(ab eval "document.querySelector('[data-easel-id=\"$h1_id\"]') !== null")" = "true" ] && break
  sleep 0.1
done
ab eval 'window.easelCheckMark = 1' >/dev/null
edit_start="$(date +%s%3N)"
edit_text "$home_tsx" "data-easel-id=\"$h1_id\"" "data-easel-id=\"$h1_id\" title=\"easel-live\""
live="no"
for _ in $(seq 1 60); do
  if [ "$(ab eval 'document.querySelector("[title=easel-live]") !== null && window.easelCheckMark === 1')" = "true" ]; then live="yes"; break; fi
  sleep 0.05
done
live_ms=$(( $(date +%s%3N) - edit_start ))
cp "$work/home.tsx.orig" "$home_tsx"
check live "$([ "$live" = yes ] && [ "$live_ms" -lt 3000 ] && echo yes)" "an edit of the copy shows in $live_ms ms with no reload"

no_shot=""
for src in $frames; do
  shown="${src##*easel-case=}"
  [ -f "$app/design/.easel/snapshots/${shown%%&*}@1440x900.html" ] || no_shot="$no_shot ${shown%%&*}"
done
[ -z "$no_shot" ] || echo "note remote: no wide snapshot for:$no_shot"
"$root/scripts/embed-remote.sh" "$app" "$port" "$all" | grep -E '^(PASS|FAIL) remote' || failed=1
echo "evidence: $work"
exit "$failed"
