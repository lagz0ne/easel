import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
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

const appTsconfig = {
  compilerOptions: {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    module: "preserve",
    moduleResolution: "bundler",
    target: "es2022",
    jsx: "react-jsx",
    paths: {
      "easel/frame": [join(process.cwd(), "src", "embed", "frame.tsx")],
      "@/*": ["./src/*"],
    },
  },
  include: ["src"],
};

const designTsconfig = {
  extends: "../tsconfig.json",
  compilerOptions: {
    paths: {
      "easel/frame": [join(process.cwd(), "src", "embed", "frame.tsx")],
      "@/*": ["../src/*"],
    },
  },
  include: ["pages", "cases", "easel-env.d.ts"],
};

const badge =
  'export function Badge({ tone }: { tone: "plain" | "danger" }) {\n  return <b>{tone}</b>;\n}\n';

async function app(
  pages: Record<string, string>,
  tsconfig: object | null = designTsconfig,
  extra: Record<string, string> = {},
) {
  const root = mkdtempSync(join(tmpdir(), "easel-cli-design-check-"));
  closers.push(() => rmSync(root, { recursive: true, force: true }));
  symlinkSync(join(process.cwd(), "node_modules"), join(root, "node_modules"));

  const files: Record<string, string> = {
    "tsconfig.json": JSON.stringify(appTsconfig),
    "src/ui/Badge.tsx": badge,
    "design/cases/home.ts": 'export default { route: "/", answers: {} };\n',
    ...(tsconfig === null ? {} : { "design/tsconfig.json": JSON.stringify(tsconfig) }),
    ...Object.fromEntries(
      Object.entries(pages).map(([path, text]) => [`design/pages/${path}`, text]),
    ),
    ...extra,
  };
  await Promise.all(Object.entries(files).map(([path, text]) => Bun.write(join(root, path), text)));
  return root;
}

async function easel(home: string) {
  const out: string[] = [];
  const scope = await createScope({
    tags: [designHome(home)],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => out.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(home, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());

  return {
    check: () => scope.run(designRun, { input: { kind: "check" } }),
    out: () => out.splice(0).join(""),
  };
}

const framePage = (frame: string) =>
  [
    'import { Frame } from "easel/frame";',
    'import { Badge } from "@/ui/Badge";',
    "",
    "export default function Page() {",
    `  return ${frame};`,
    "}",
    "",
  ].join("\n");

test("easel check passes a page whose frames name a case of design/cases and args that fit the item", async () => {
  const home = await app({
    "home.tsx": framePage(
      '<><Frame route="/" case="home" /><Frame item={Badge} args={{ tone: "danger" }} /></>',
    ),
  });
  const easelIn = await easel(home);

  expect(await easelIn.check()).toBe(0);
  expect(easelIn.out()).toBe("easel check: OK\n");
  expect(await Bun.file(join(home, "design", "easel-env.d.ts")).text()).toContain('cases: "home";');
}, 120_000);

test("easel check gives one line for a frame with a case that design/cases has not, and for args that do not fit the item", async () => {
  const home = await app({
    "case.tsx": framePage('<Frame route="/" case="nope" />'),
    "args.tsx": framePage('<Frame item={Badge} args={{ tone: "loud" }} />'),
  });
  const easelIn = await easel(home);

  expect(await easelIn.check()).toBe(1);
  const text = easelIn.out();
  expect(text).toMatch(
    /^design\/pages\/case\.tsx:5 easel\/design-types TS2322: Type '"nope"' is not assignable to type '"home"'\.$/m,
  );
  expect(text).toMatch(
    /^design\/pages\/args\.tsx:5 easel\/design-types TS2322: Type '"loud"' is not assignable to type '"danger" \| "plain"'\.$/m,
  );
  expect(text).toContain("  fix: change the file so tsc passes: a case of design/cases");
  expect(text).toContain("easel check: 2 findings");
}, 120_000);

test("easel check names a design part with no tsconfig, and a page that its tsconfig does not read", async () => {
  const none = await app({ "home.tsx": framePage('<Frame route="/" case="home" />') }, null);
  const noneIn = await easel(none);
  expect(await noneIn.check()).toBe(1);
  expect(noneIn.out()).toContain(
    "design/tsconfig.json easel/design-types the design part has no tsconfig",
  );

  const narrow = await app(
    { "home.tsx": framePage('<Frame route="/" case="home" />') },
    { ...designTsconfig, include: ["cases"] },
  );
  const narrowIn = await easel(narrow);
  expect(await narrowIn.check()).toBe(1);
  const text = narrowIn.out();
  expect(text).toContain("design/pages/home.tsx easel/design-types tsc does not read this file");
  expect(text).toContain("design/easel-env.d.ts easel/design-types tsc does not read this file");
}, 120_000);

const badgeRecord = (move: string, test: string) =>
  [
    'import type { BehaviorRecord } from "easel/frame";',
    'import { Badge } from "./Badge";',
    "",
    "export default {",
    "  item: Badge,",
    '  states: { plain: { args: { tone: "plain" } }, late: { args: { tone: "danger" }, note: "past due" } },',
    `  moves: [{ from: "plain", to: "${move}", by: "the due date passes" }],`,
    '  hidden: ["a screen reader reads the tone"],',
    `  rules: [{ must: "show the tone", test: "${test}" }],`,
    '} satisfies BehaviorRecord<typeof Badge, "plain" | "late">;',
    "",
  ].join("\n");

const badgeTest = 'import { test } from "vite-plus/test";\n\ntest("shows the tone", () => {});\n';

const statePage = (state: string) =>
  [
    'import { Behavior, Frame } from "easel/frame";',
    'import record from "@/ui/Badge.behavior";',
    "",
    "export default function BadgePage() {",
    `  return <><Behavior of={record} /><Frame of={record} state="${state}" /></>;`,
    "}",
    "",
  ].join("\n");

test("easel check passes a behavior record whose moves name its states and whose rules name tests that exist", async () => {
  const home = await app({ "badge.tsx": statePage("late") }, designTsconfig, {
    "src/ui/Badge.behavior.ts": badgeRecord("late", "tests/badge.test.ts#shows the tone"),
    "tests/badge.test.ts": badgeTest,
  });
  const easelIn = await easel(home);

  expect(await easelIn.check()).toBe(0);
  expect(easelIn.out()).toBe("easel check: OK\n");
}, 120_000);

test("easel check gives one line for a move to a state that the record has not, a rule with no test, and a frame of no state", async () => {
  const home = await app({ "badge.tsx": statePage("gone") }, designTsconfig, {
    "src/ui/Badge.behavior.ts": badgeRecord("lost", "tests/badge.test.ts#hides the tone"),
    "tests/badge.test.ts": badgeTest,
  });
  const easelIn = await easel(home);

  expect(await easelIn.check()).toBe(1);
  const text = easelIn.out();
  expect(text).toMatch(
    /^src\/ui\/Badge\.behavior\.ts:7 easel\/behavior TS2322: Type '"lost"' is not assignable to type '"late" \| "plain"'\.$/m,
  );
  expect(text).toContain(
    "  fix: name only the states of the record in moves, and give each state args that fit the props of the item",
  );
  expect(text).toContain(
    "src/ui/Badge.behavior.ts:9 easel/behavior-test the test tests/badge.test.ts#hides the tone does not exist",
  );
  expect(text).toMatch(
    /^design\/pages\/badge\.tsx:5 easel\/design-types TS2322: Type '"gone"' is not assignable to type '"late" \| "plain"'\.$/m,
  );
  expect(text).toContain("easel check: 3 findings");
}, 120_000);

test("easel check names a rule whose test file does not exist, and counts one finding as one", async () => {
  const home = await app({}, designTsconfig, {
    "src/ui/Badge.behavior.ts": badgeRecord("late", "tests/none.test.ts#shows the tone"),
  });
  const easelIn = await easel(home);

  expect(await easelIn.check()).toBe(1);
  expect(easelIn.out()).toBe(
    "src/ui/Badge.behavior.ts:9 easel/behavior-test the test tests/none.test.ts#shows the tone does not exist\n  fix: name a test file of the app and the title of a test in it: <file>#<title>\neasel check: 1 finding\n",
  );
}, 120_000);

const layerApp = {
  "src/ui/atoms/Dot.tsx":
    'import { Card } from "@/ui/organisms/Card";\n\nexport function Dot() {\n  return <Card />;\n}\n',
  "src/ui/molecules/Field.tsx":
    'import { Dot } from "../atoms/Dot";\n\nexport function Field() {\n  return <Dot />;\n}\n',
  "src/ui/organisms/Card.tsx": "export function Card() {\n  return <div />;\n}\n",
  "src/ui/templates/ListPage.tsx":
    'import { Card } from "../organisms/Card";\nimport { Field } from "@/ui/molecules/Field";\n\nexport function ListPage() {\n  return <Card />;\n}\n',
  "src/admin/Admin.tsx":
    'import { ListPage } from "@/ui/templates/ListPage";\n\nexport function Admin() {\n  return <ListPage />;\n}\n',
};

test("easel check gives one line for an item that uses an item of a higher layer, and passes a use of a lower layer or by a screen", async () => {
  const home = await app({}, designTsconfig, layerApp);
  const easelIn = await easel(home);

  expect(await easelIn.check()).toBe(1);
  expect(easelIn.out()).toBe(
    "src/ui/atoms/Dot.tsx:1 easel/layer Dot (atoms) uses Card (organisms)\n  fix: move Dot to the layer organisms or higher, or move the use of Card out of Dot\neasel check: 1 finding\n",
  );
}, 120_000);
