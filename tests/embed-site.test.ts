import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { createServer } from "vite-plus";
import { afterEach, expect, test } from "vite-plus/test";

import {
  itemModule,
  pageTree,
  shellModule,
  shellPage,
  siteModule,
  sitePage,
  siteShown,
} from "@/embed/site.server";
import { easel } from "@/embed/vite.server";
import { designChange, itemStamps } from "@/embed/walk.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeOf() {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return scope;
}

const page = (text: string) => `export default function Page() {\n  return <p>${text}</p>;\n}\n`;

async function appWithPages(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "easel-site-"));
  closers.push(() => rmSync(root, { recursive: true, force: true }));

  const app = join(root, "apps", "app");
  const design = join(app, "design");
  const base: Record<string, string> = {
    [join(app, "cmds", "browser.tsx")]: 'Reflect.set(globalThis, "start", { capsules: [] });\n',
    [join(app, "cmds", "index.html")]:
      '<!doctype html><html><body><script type="module" src="./browser.tsx"></script></body></html>',
    [join(design, "cases", "home.ts")]: 'export default { route: "/", answers: {} };\n',
    [join(app, "src", "ui", "Badge.tsx")]: "export const Badge = () => <b>badge</b>;\n",
  };
  const all = {
    ...base,
    ...Object.fromEntries(
      Object.entries(files).map(([path, text]) => [join(design, "pages", path), text]),
    ),
  };
  await Promise.all(Object.entries(all).map(([path, text]) => Bun.write(path, text)));
  return { root, app, design };
}

test("the page tree lists each .tsx file of design/pages with its route, and a new file shows at the next read", async () => {
  const scope = await scopeOf();
  const { design } = await appWithPages({
    "index.tsx": page("home"),
    "a/index.tsx": page("a"),
    "a/b.tsx": page("b"),
    "a/notes.md": "not a page",
  });

  const tree = await scope.run(pageTree, { input: design });
  expect(tree.map(({ path, route, file }) => ({ path, route, file }))).toEqual([
    { path: "", route: "/easel", file: "design/pages/index.tsx" },
    { path: "a", route: "/easel/a", file: "design/pages/a/index.tsx" },
    { path: "a/b", route: "/easel/a/b", file: "design/pages/a/b.tsx" },
  ]);

  await Bun.write(join(design, "pages", "a", "c.tsx"), page("c"));
  const again = await scope.run(pageTree, { input: design });
  expect(again.map((one) => one.route)).toContain("/easel/a/c");
  expect(await scope.run(pageTree, { input: join(design, "none") })).toEqual([]);
});

test("/easel gives the canvas when design/pages has no index.tsx, a path under /easel gives the site when design/pages has a page, and another path is not easel", async () => {
  const scope = await scopeOf();
  const { design } = await appWithPages({ "a/b.tsx": page("b") });
  const pages = await scope.run(pageTree, { input: design });
  const shown = (url: string) => scope.run(siteShown, { input: { url, pages } }).kind;

  expect(shown("/easel")).toBe("canvas");
  expect(shown("/easel/")).toBe("canvas");
  expect(shown("/easel/a/b?x=1")).toBe("site");
  expect(shown("/easel/a/none")).toBe("site");
  expect(scope.run(siteShown, { input: { url: "/easel/a/b", pages: [] } }).kind).toBe("other");
  expect(shown("/easels")).toBe("other");
  expect(shown("/_easel/item?item=a")).toBe("item");
  expect(scope.run(sitePage, { input: "/@easel/site" })).toContain(
    '<script type="module" src="/@easel/site"></script>',
  );

  const withIndex = [
    ...pages,
    { path: "", route: "/easel", file: "design/pages/index.tsx", at: "" },
  ];
  expect(scope.run(siteShown, { input: { url: "/easel", pages: withIndex } }).kind).toBe("site");
});

test("the site module imports the shell and one loader for each page", async () => {
  const scope = await scopeOf();
  const { design } = await appWithPages({ "a/b.tsx": page("b") });
  const pages = await scope.run(pageTree, { input: design });

  const code = scope.run(siteModule, {
    input: {
      site: "/easel/site.tsx",
      load: "/easel/site-pages.ts",
      verdict: "/easel/verdict.ts",
      pages,
    },
  });
  expect(code).toContain('import { EaselSite } from "/easel/site.tsx";');
  expect(code).toContain('import { sitePagesLoad } from "/easel/site-pages.ts";');
  expect(code).toContain('import { verdictStart } from "/easel/verdict.ts";');
  expect(code).toContain(
    "scope.run(verdictStart, { input: { root: document.body, page: current } });",
  );
  expect(code).toContain(
    `{ path: "a/b", file: "design/pages/a/b.tsx", load: () => import(${JSON.stringify(join(design, "pages", "a", "b.tsx"))}) }`,
  );
});

test("a change in design/pages is a change of the pages", async () => {
  const scope = await scopeOf();
  const change = (path: string) =>
    scope.run(designChange, { input: { design: "/app/design", path } }).kind;

  expect(change("/app/design/pages/a/b.tsx")).toBe("pages");
  expect(change("/app/design/cases/home.ts")).toBe("layers");
  expect(change("/app/src/list.tsx")).toBe("other");
});

test("the Vite server serves a page route, the canvas at /easel with no index page, and a new page or preview with no restart", async () => {
  const { root, app, design } = await appWithPages({ "a/b.tsx": page("b") });
  const server = await createServer({
    root: join(app, "cmds"),
    logLevel: "silent",
    configFile: false,
    server: { port: 0, host: "127.0.0.1", ws: false, fs: { allow: [root, process.cwd()] } },
    resolve: {
      alias: {
        react: join(process.cwd(), "node_modules", "react"),
        "react-dom": join(process.cwd(), "node_modules", "react-dom"),
        "@tinkered/core": join(process.cwd(), "node_modules", "@tinkered", "core"),
      },
    },
    plugins: [easel({ app, root, design, entry: join(app, "cmds", "browser.tsx") })],
  });
  closers.push(() => server.close());
  await server.listen();
  const origin = server.resolvedUrls?.local[0] ?? "";
  const get = async (path: string) => {
    const response = await fetch(new URL(path, origin));
    return { text: await response.text() };
  };

  expect((await get("/easel")).text).toContain('src="/@easel/canvas"');
  expect((await get("/easel/a/b")).text).toContain('src="/@easel/site"');
  expect((await get("/_easel/item?item=x")).text).toContain(
    "<script>performance.setResourceTimingBufferSize(10000);</script>",
  );
  expect((await get("/easel/a/none")).text).toContain('src="/@easel/site"');

  expect((await get("/_easel/item?item=x")).text).toContain('src="/@easel/item"');
  expect((await get("/_easel/given?name=live&state=list")).text).toContain("no state list in live");

  const added = new Promise((resolve) => server.watcher.once("add", resolve));
  await Bun.write(join(design, "pages", "a", "c.tsx"), page("c"));
  expect((await get("/easel/a/c")).text).toContain('src="/@easel/site"');
  const badge = await server.transformRequest(`/@fs${join(app, "src", "ui", "Badge.tsx")}`);
  expect(String(badge?.code)).toContain(
    'Reflect.set(Badge, "easelItem", "apps/app/src/ui/Badge.tsx#Badge")',
  );
  await added;
  const code = await server.transformRequest("/@easel/site");
  expect(String(code?.code)).toContain('path: "a/c"');

  const plainItem = await server.transformRequest("/@easel/item");
  expect(String(plainItem?.code)).not.toContain("preview.tsx");
  await Bun.write(
    join(design, "preview.tsx"),
    "export default function Preview() {\n  return null;\n}\n",
  );
  expect((await get("/_easel/item?item=x")).text).toContain('src="/@easel/item"');
  const item = await server.transformRequest("/@easel/item");
  expect(String(item?.code)).toContain("preview.tsx");
}, 60_000);

test("the shell page of each kind loads its own script, and the item module mounts the item of the query in the preview of the design part", async () => {
  const scope = await scopeOf();
  const script = (kind: "site" | "canvas" | "item") =>
    /src="([^"]+)"/.exec(scope.run(shellPage, { input: kind }))?.[1];

  expect([script("site"), script("canvas"), script("item")]).toEqual([
    "/@easel/site",
    "/@easel/canvas",
    "/@easel/item",
  ]);

  const plain = scope.run(itemModule, { input: { root: "/repo", preview: null } });
  expect(plain).toContain("const Preview = Fragment;");
  expect(plain).toContain("await import(/* @vite-ignore */ `/@fs/repo/${file}");
  const wrapped = scope.run(itemModule, {
    input: { root: "/repo", preview: "/repo/apps/app/design/preview.tsx" },
  });
  expect(wrapped).toContain('import Preview from "/repo/apps/app/design/preview.tsx";');
});

test("each exported component of a file of src gets its source, so a frame can ask for it", async () => {
  const scope = await scopeOf();
  const source = [
    "export function Badge() {}",
    "export const Tone = 3;",
    "export function helper() {}",
    "function Inner() {}",
    "",
  ].join("\n");

  const text = scope.run(itemStamps, {
    input: { source, path: "apps/app/src/ui/atoms/Badge.tsx" },
  });
  expect(text.trim().split("\n")).toEqual([
    'if (Object(Badge) === Badge) Reflect.set(Badge, "easelItem", "apps/app/src/ui/atoms/Badge.tsx#Badge");',
    'if (Object(Tone) === Tone) Reflect.set(Tone, "easelItem", "apps/app/src/ui/atoms/Badge.tsx#Tone");',
  ]);
});

test("the shell module of the site lists the pages, and the one of an item takes design/preview.tsx when it exists", async () => {
  const scope = await scopeOf();
  const { root, design } = await appWithPages({ "a/b.tsx": page("b") });
  const input = { design, root, site: "/s.tsx", load: "/l.ts", verdict: "/v.ts" };

  expect(await scope.run(shellModule, { input: { ...input, kind: "site" } })).toContain(
    'path: "a/b"',
  );
  expect(await scope.run(shellModule, { input: { ...input, kind: "item" } })).toContain(
    "const Preview = Fragment;",
  );
  await Bun.write(join(design, "preview.tsx"), "export default function Preview() {}\n");
  expect(await scope.run(shellModule, { input: { ...input, kind: "item" } })).toContain(
    `import Preview from ${JSON.stringify(join(design, "preview.tsx"))};`,
  );
});
