import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterAll, expect, onTestFinished, test } from "vite-plus/test";

import { startJs } from "@/speed/start-js.server";

const folder = mkdtempSync(join(tmpdir(), "speed-start-js-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const lettersThatDoNotCompress = (count: number) => randomBytes(count).toString("base64");

const client = join(folder, "client");
mkdirSync(join(client, "assets"), { recursive: true });

writeFileSync(
  join(client, "index.html"),
  [
    "<!doctype html><html><head>",
    '<script type="module" crossorigin src="/assets/index-AAAA1111.js"></script>',
    '<link rel="modulepreload" crossorigin href="/assets/vendor-BBBB2222.js">',
    '<link rel="stylesheet" crossorigin href="/assets/index-CCCC3333.css">',
    "</head><body></body></html>",
  ].join("\n"),
);

writeFileSync(join(client, "assets/index-AAAA1111.js"), lettersThatDoNotCompress(20_000));
writeFileSync(join(client, "assets/vendor-BBBB2222.js"), lettersThatDoNotCompress(40_000));
writeFileSync(join(client, "assets/index-CCCC3333.css"), lettersThatDoNotCompress(90_000));
writeFileSync(join(client, "assets/lazy-DDDD4444.js"), lettersThatDoNotCompress(90_000));

async function measured(input: { client: string; kb: number }) {
  const scope = createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] });
  onTestFinished(async () => {
    await scope.close();
  });
  const live = await scope.ready;
  return live.run(startJs, { input });
}

test("the start JS is the gzip size of the script and the module preloads of the page, not its CSS and not a chunk that loads later", async () => {
  const within = await measured({ client, kb: 1000 });

  expect(within.kind).toBe("inTime");
  expect(within.steps).toEqual([]);
  expect(within.line).toMatch(
    /^speed: start JS [\d.]+ KB gzip, budget 1000 KB \(index-AAAA1111\.js [\d.]+, vendor-BBBB2222\.js [\d.]+\)  inTime$/,
  );
  expect(within.line).not.toContain("lazy-");
  expect(within.line).not.toContain(".css");
});

test("start JS over its budget is a red step of the gate, and the line says how to go on", async () => {
  const over = await measured({ client, kb: 1 });

  expect(over.kind).toBe("overBudget");
  expect(over.steps).toEqual(["overBudget"]);
  expect(over.line).toContain(
    "overBudget: lower the JS, or raise startJs in speed.json with its reason",
  );
});

test("a tree with no client build gives no verdict on the start JS", async () => {
  const none = await measured({ client: join(folder, "no-build"), kb: 1000 });
  expect(none).toEqual({
    kind: "noBuild",
    line: "speed: start JS not measured: no client build",
    steps: [],
  });
});
