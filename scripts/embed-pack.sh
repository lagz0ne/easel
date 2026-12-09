#!/usr/bin/env bash
set -euo pipefail

usage="usage: scripts/embed-pack.sh <out-dir>
Packs easel for the design part of a Tinker app, and prints the path of the .tgz.
The package has the Vite plugin (easel/vite), the types (easel/embed), the CLI (easel)
and the bin easel-annotations for the stages of tinker.json. Its README is docs/embed-guide.md. The plugin and the CLI
hold their own @tinkered/core; the client files use the core of the app (a peer)."

if [ "${1:-}" = "" ] || [ "${1:-}" = "--help" ]; then
  echo "$usage"
  exit 64
fi

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$(realpath -m "$1")"
pkg="$out/easel"
sha="$(git -C "$root" rev-parse --short HEAD 2>/dev/null || echo local)"
rm -rf "$pkg"
mkdir -p "$pkg/src/embed" "$pkg/bin"

for name in annotations.ts base.ts canvas.tsx client.ts frames.ts frame.tsx layers.ts site.tsx site-canvas.ts site-css.ts site-pages.ts site-snap.ts site-ui.tsx stage.ts verdict.ts wire.ts; do
  cp "$root/src/embed/$name" "$pkg/src/embed/$name"
done
cp "$root/docs/embed-guide.md" "$pkg/README.md"

outside=(--external oxc-parser --external "@oxc-parser/*" --external lightningcss --external "lightningcss-*"
  --external vite --external vite-plus)
bun build "$root/src/embed/vite.server.ts" --target=bun --outfile "$pkg/src/embed/vite.js" "${outside[@]}" >/dev/null
bun build "$root/cmds/easel.ts" --target=bun --splitting --outdir "$pkg/bin" --entry-naming easel.js \
  "${outside[@]}" >/dev/null
{ echo "#!/usr/bin/env bun"; cat "$pkg/bin/easel.js"; } >"$pkg/bin/easel.tmp"
mv "$pkg/bin/easel.tmp" "$pkg/bin/easel.js"

cat >"$pkg/bin/easel-annotations.js" <<'SHIM'
#!/usr/bin/env bun
import { join } from "node:path";
const easel = join(import.meta.dir, "easel.js");
const run = Bun.spawnSync([process.execPath, easel, "annotations", "check"], { stdio: ["inherit", "inherit", "inherit"] });
process.exit(run.exitCode ?? 1);
SHIM
cat >"$pkg/bin/easel-check.js" <<'SHIM'
#!/usr/bin/env bun
import { join } from "node:path";
const easel = join(import.meta.dir, "easel.js");
const run = Bun.spawnSync([process.execPath, easel, "check"], { stdio: ["inherit", "inherit", "inherit"] });
process.exit(run.exitCode ?? 1);
SHIM
chmod +x "$pkg/bin/easel.js" "$pkg/bin/easel-annotations.js" "$pkg/bin/easel-check.js"

version() {
  bun -e 'console.log(require(process.argv[1]).dependencies[process.argv[2]])' "$root/package.json" "$1"
}

cat >"$pkg/package.json" <<JSON
{
  "name": "easel",
  "version": "0.0.0-$sha",
  "type": "module",
  "exports": { "./vite": "./src/embed/vite.js", "./embed": "./src/embed/layers.ts", "./frame": "./src/embed/frame.tsx" },
  "bin": { "easel": "./bin/easel.js", "easel-annotations": "./bin/easel-annotations.js", "easel-check": "./bin/easel-check.js" },
  "peerDependencies": { "@tinkered/core": ">=0.36.12 <0.38" },
  "dependencies": {
    "zod": "$(version zod)",
    "oxc-parser": "$(version oxc-parser)",
    "lightningcss": "$(version lightningcss)"
  }
}
JSON

(cd "$pkg" && bun pm pack --destination "$out" --quiet >/dev/null)
echo "$out/easel-0.0.0-$sha.tgz"
