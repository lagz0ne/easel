import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const tinkerStageLine = /^(\S+):(\d+) (?!tinker\/)([\w-]+\/[\w-]+) (.+)$/;

const card = [
  "export function CardBody() {",
  "  return (",
  '    <div data-easel-id="0a1b2c3d">',
  '      <span data-easel-id="11112222">Name</span>',
  "    </div>",
  "  );",
  "}",
  "",
].join("\n");

const annotations = `${JSON.stringify(
  [
    {
      id: "11112222",
      view: "src/card.tsx#CardBody",
      base: "abc1234",
      text: "make the name bigger",
    },
  ],
  null,
  2,
)}\n`;

async function appWith(files: Readonly<Record<string, string>>) {
  const app = mkdtempSync(join(tmpdir(), "easel-annotations-"));
  closers.push(() => rmSync(app, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    await Bun.write(join(app, path), text);
  }

  const out: string[] = [];
  const err: string[] = [];
  const scope = await createScope({
    tags: [designHome(app)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => err.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(app, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  return {
    write: (path: string, text: string) => Bun.write(join(app, path), text),
    check: () => scope.run(designRun, { input: { kind: "annotations" } }),
    out: () => out.splice(0).join(""),
  };
}

function findingLines(text: string) {
  return text.split("\n").filter((line) => line.length > 0 && !line.startsWith("  fix: "));
}

test("an annotation stays on its element after a layout edit: a wrap in a new element gives no finding", async () => {
  const a = await appWith({
    "design/copy/src/card.tsx": card,
    "design/annotations.json": annotations,
  });

  expect(await a.check()).toBe(0);
  expect(a.out()).toContain("easel annotations: OK (1 annotations, 2 element ids)");

  await a.write(
    "design/copy/src/card.tsx",
    card.replace(
      '<span data-easel-id="11112222">Name</span>',
      '<section><span data-easel-id="11112222">Name</span></section>',
    ),
  );
  expect(await a.check()).toBe(0);
  expect(a.out()).toContain("easel annotations: OK (1 annotations, 2 element ids)");
});

test("a rename of the view gives one easel/annotation-moved finding with its fix, in the line form of a tinker stage", async () => {
  const a = await appWith({
    "design/copy/src/card.tsx": card.replace("CardBody", "ProjectBody"),
    "design/annotations.json": annotations,
  });

  expect(await a.check()).toBe(1);
  const text = a.out();
  const lines = findingLines(text);
  expect(lines).toEqual([
    "design/annotations.json:3 easel/annotation-moved 11112222: src/card.tsx#CardBody is now src/card.tsx#ProjectBody",
  ]);
  expect(lines.every((line) => tinkerStageLine.test(line))).toBe(true);
  expect(text).toContain('  fix: write "view": "src/card.tsx#ProjectBody" in the annotation');
});

test("a delete of the element gives one easel/annotation-gone finding with its fix", async () => {
  const a = await appWith({
    "design/copy/src/card.tsx": card.replace(
      '      <span data-easel-id="11112222">Name</span>\n',
      "",
    ),
    "design/annotations.json": annotations,
  });

  expect(await a.check()).toBe(1);
  const text = a.out();
  expect(findingLines(text)).toEqual([
    "design/annotations.json:3 easel/annotation-gone 11112222 in src/card.tsx#CardBody: no element of design/copy has this id",
  ]);
  expect(text).toContain(
    "  fix: close the annotation, or put it on an element of src/card.tsx#CardBody",
  );
});

test("an app with no design/annotations.json passes", async () => {
  const a = await appWith({ "design/copy/src/card.tsx": card });

  expect(await a.check()).toBe(0);
  expect(a.out()).toContain("easel annotations: OK (no design/annotations.json)");
});

test("a design/annotations.json of the wrong shape gives one easel/annotations-file finding and exits 65", async () => {
  const a = await appWith({ "design/annotations.json": '[{ "id": "nope" }]\n' });

  expect(await a.check()).toBe(65);
  const lines = findingLines(a.out());
  expect(lines[0]).toMatch(/^design\/annotations\.json:1 easel\/annotations-file /);
  expect(lines.every((line) => tinkerStageLine.test(line))).toBe(true);
});

test("a design/annotations.json that is not JSON gives one easel/annotations-file finding", async () => {
  const a = await appWith({ "design/annotations.json": "[{ id: 1" });

  expect(await a.check()).toBe(65);
  expect(a.out()).toMatch(/^design\/annotations\.json:1 easel\/annotations-file /);
});

test("annotations with no design/copy give one easel/no-copy finding and exit 1", async () => {
  const a = await appWith({ "design/annotations.json": annotations });

  expect(await a.check()).toBe(1);
  expect(a.out()).toContain(
    "design/annotations.json:1 easel/no-copy no design/copy, so no element has an easel id",
  );
});
