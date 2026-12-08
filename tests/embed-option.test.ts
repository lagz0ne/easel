import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { createServer } from "vite-plus";
import { afterEach, expect, test } from "vite-plus/test";

import {
  optionAdded,
  optionAsked,
  optionHtml,
  optionLayers,
  optionPlace,
  optionResolve,
  optionRootPath,
  optionShown,
  optionStale,
  optionTarget,
  stampFile,
  withOption,
  withoutOption,
} from "@/embed/option.server";
import { easel, virtualId } from "@/embed/vite.server";
import { stampSrc } from "@/embed/walk.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeOf() {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return scope;
}

const list = [
  'import { Badge } from "./badge";',
  "",
  "export function List() {",
  "  return (",
  '    <section className="list">',
  "      <h1>People</h1>",
  "      <p>one</p>",
  "      <p>two</p>",
  "      <Badge />",
  "    </section>",
  "  );",
  "}",
  "",
].join("\n");

const idsOf = (source: string) =>
  [...source.matchAll(/<(\w+) data-easel-id="([0-9a-f]{8})" data-easel-view="([^"]+)"/g)].map(
    (found) => ({ tag: found[1], id: found[2], view: found[3] }),
  );

test("an element of src gets an id from its view, its tag, its static class and its count, so the id is equal at each run and stays after a wrap", async () => {
  const scope = await scopeOf();
  const input = { path: "/app/src/list.tsx", source: list, file: "src/list.tsx" };
  const first = await scope.run(stampSrc, { input });
  const again = await scope.run(stampSrc, { input });

  const ids = idsOf(first.source);
  expect(ids.map((one) => one.tag)).toEqual(["section", "h1", "p", "p"]);
  expect(new Set(ids.map((one) => one.id)).size).toBe(4);
  expect(ids.every((one) => one.view === "src/list.tsx#List")).toBe(true);
  expect(first.source).toContain("<Badge />");
  expect(again.source).toBe(first.source);

  const wrapped = list.replace("<h1>People</h1>", "<div><h1>People</h1></div>");
  const after = await scope.run(stampSrc, { input: { ...input, source: wrapped } });
  const heading = (source: string) => idsOf(source).find((one) => one.tag === "h1")?.id;
  expect(heading(after.source)).toBe(heading(first.source));
});

test("an element with an id of a copy keeps its id, so the view stamp of the copy stays the only stamp", async () => {
  const scope = await scopeOf();
  const source = list.replace("<h1>", '<h1 data-easel-id="0000000a">');
  const out = await scope.run(stampSrc, {
    input: { path: "/app/src/list.tsx", source, file: "src/list.tsx" },
  });
  expect(out.source).toContain('<h1 data-easel-id="0000000a">');
  expect(idsOf(out.source).map((one) => one.tag)).toEqual(["section", "p", "p"]);
});

async function appWithOptions() {
  const root = mkdtempSync(join(tmpdir(), "easel-option-"));
  closers.push(() => rmSync(root, { recursive: true, force: true }));

  const app = join(root, "apps", "app");
  const options = join(app, "design", "options");
  const files: Record<string, string> = {
    [join(app, "src", "list.tsx")]: list,
    [join(app, "src", "badge.tsx")]: 'export const Badge = () => <b className="badge">src</b>;\n',
    [join(app, "src", "foot.tsx")]: "export const Foot = () => <footer>src</footer>;\n",
    [join(root, "packages", "words", "list.ts")]: 'export default { title: "People" };\n',
    [join(app, "cmds", "browser.tsx")]:
      'import { List } from "../src/list";\nReflect.set(globalThis, "start", { capsules: [], List });\n',
    [join(app, "cmds", "index.html")]:
      '<!doctype html><html><body><script type="module" src="./browser.tsx"></script></body></html>',
    [join(app, "design", "cases", "home.ts")]: 'export default { route: "/", answers: {} };\n',
    [join(app, "design", "fixtures", "people.ts")]: "export default [];\n",
    [join(options, "wide", "option.json")]: JSON.stringify({
      files: { "apps/app/src/badge.tsx": "1111111111111111111111111111111111111111" },
      removed: ["apps/app/src/foot.tsx"],
    }),
    [join(options, "wide", "apps", "app", "src", "badge.tsx")]:
      'export const Badge = () => <b className="badge wide">wide</b>;\n',
    [join(options, "wide", "packages", "words", "list.ts")]:
      'export default { title: "All people" };\n',
    [join(options, "wide", "apps", "app", "design", "cases", "wide-only.ts")]:
      'export default { route: "/", answers: {} };\n',
    [join(options, "wide", "apps", "app", "design", "fixtures", "people.ts")]:
      "export default [1];\n",
    [join(options, "wider", "option.json")]: JSON.stringify({ from: "wide", files: {} }),
    [join(options, "wide", "apps", "app", "src", "extra.tsx")]:
      "export const Extra = () => <i>extra</i>;\n",
    [join(options, "loop-a", "option.json")]: JSON.stringify({ from: "loop-b", files: {} }),
    [join(options, "loop-b", "option.json")]: JSON.stringify({ from: "loop-a", files: {} }),
  };
  await Promise.all(Object.entries(files).map(([path, text]) => Bun.write(path, text)));
  return { root, app, options };
}

test("a file of an option wins, then a file of its from option, then the file of the repo, and a removed file is named", async () => {
  const scope = await scopeOf();
  const { root, options } = await appWithOptions();
  const place = (option: string, file: string) =>
    scope.run(optionPlace, { input: { root, options, option, file: join(root, file) } });

  expect(await place("wide", "apps/app/src/badge.tsx")).toEqual({
    kind: "shadow",
    path: join(options, "wide", "apps", "app", "src", "badge.tsx"),
  });
  expect(await place("wider", "packages/words/list.ts")).toEqual({
    kind: "shadow",
    path: join(options, "wide", "packages", "words", "list.ts"),
  });
  expect(await place("wide", "apps/app/src/list.tsx")).toEqual({ kind: "repo" });
  expect(await place("wider", "apps/app/src/foot.tsx")).toEqual({
    kind: "removed",
    by: "wide",
  });
});

test("a from that makes a loop, and an option with no option.json, each give one line with the fix", async () => {
  const scope = await scopeOf();
  const { root, options } = await appWithOptions();
  const place = (option: string) =>
    Promise.resolve().then(() =>
      scope.run(optionPlace, { input: { root, options, option, file: join(root, "a.ts") } }),
    );

  await expect(place("loop-a")).rejects.toThrow(
    "easel/option: the from of loop-a makes a loop: loop-a -> loop-b -> loop-a",
  );
  await expect(place("none")).rejects.toThrow(
    `easel/option: ${join(options, "none", "option.json")} does not exist. Run: easel option new none`,
  );
});

test("the answers of an option add the cases and fixtures that only the option has", async () => {
  const scope = await scopeOf();
  const { root, app, options } = await appWithOptions();
  const design = join(app, "design");

  const out = await scope.run(optionLayers, { input: { root, design, options, option: "wider" } });
  expect(out.cases).toEqual({
    home: join(design, "cases", "home.ts"),
    "wide-only": join(options, "wide", "apps", "app", "design", "cases", "wide-only.ts"),
  });
  expect(out.fixtures).toEqual([join(design, "fixtures", "people.ts")]);
});

async function serverOf() {
  const where = await appWithOptions();
  const { root, app } = where;
  const server = await createServer({
    root: join(app, "cmds"),
    logLevel: "silent",
    configFile: false,
    server: { port: 0, host: "127.0.0.1", ws: false, fs: { allow: [root, process.cwd()] } },
    resolve: {
      alias: { react: join(process.cwd(), "node_modules", "react"), "@": join(app, "src") },
    },
    plugins: [
      easel({ app, root, design: join(app, "design"), entry: join(app, "cmds", "browser.tsx") }),
    ],
  });
  closers.push(() => server.close());

  const list = `${join(app, "src", "list.tsx")}?option=wide`;
  const resolve = (id: string, importer: string) => server.pluginContainer.resolveId(id, importer);
  return { ...where, server, list, resolve };
}

const codeOf = (out: { code?: unknown } | string | null | undefined | void) =>
  typeof out === "string" ? out : String(out?.code);

test("the Vite server shows src with an id and a view on each element", async () => {
  const { app, server } = await serverOf();
  const plain = codeOf(await server.transformRequest(`/@fs${join(app, "src", "badge.tsx")}`));
  expect(plain).toContain('"data-easel-view": "src/badge.tsx#Badge"');
  expect(plain).toMatch(/"data-easel-id": "[0-9a-f]{8}"/);
}, 60_000);

test("with ?option a file of the option takes the place of the file of src, in one module graph beside src", async () => {
  const { app, options, server, list, resolve } = await serverOf();
  const listed = await resolve("./badge", list);
  const badge = join(options, "wide", "apps", "app", "src", "badge.tsx");
  expect(listed?.id).toBe(`${badge}?option=wide`);
  expect((await resolve("./badge", join(app, "src", "list.tsx")))?.id).toBe(
    join(app, "src", "badge.tsx"),
  );

  const shadowed = codeOf(await server.transformRequest(`/@fs${badge}?option=wide`));
  expect(shadowed).toContain("wide");
  expect(shadowed).toContain('"data-easel-view": "src/badge.tsx#Badge"');
}, 60_000);

test("a new file of an option resolves by its path and by an alias, and src does not see it", async () => {
  const { app, options, list, resolve } = await serverOf();
  const extra = `${join(options, "wide", "apps", "app", "src", "extra.tsx")}?option=wide`;
  expect((await resolve("./extra", list))?.id).toBe(extra);
  expect((await resolve("@/extra", list))?.id).toBe(extra);
  expect(await resolve("./extra", join(app, "src", "list.tsx"))).toBeNull();
}, 60_000);

test("an import of a file that the option removes stops with one line that names the option, the file and the importer", async () => {
  const { list, resolve } = await serverOf();
  await expect(resolve("./foot", list)).rejects.toThrow(
    "easel/option-removed: the option wide removes apps/app/src/foot.tsx, and apps/app/src/list.tsx imports it.",
  );
}, 60_000);

test("the page of an option loads its entry with the option, and its answers module has the cases of the option", async () => {
  const { app, server, resolve } = await serverOf();
  const page = '<script type="module" src="./browser.tsx"></script>';
  const html = await server.transformIndexHtml("/?option=wide", page, "/?option=wide");
  expect(html).toContain('src="./browser.tsx?option=wide"');

  const answers = await resolve(
    "virtual:easel/answers",
    `${join(app, "cmds", "browser.tsx")}?option=wide`,
  );
  expect(codeOf(await server.pluginContainer.load(answers?.id ?? ""))).toContain("wide-only");
}, 60_000);

test("each step of the overlay gives its value: the root path, the option of an id, the id with and without it, the target of an import, the page, and the stale modules", async () => {
  const scope = await scopeOf();
  const where = { root: "/r", options: "/r/apps/app/design/options" };

  expect(
    await scope.run(optionRootPath, {
      input: { ...where, file: "/r/apps/app/design/options/wide/apps/app/src/a.tsx" },
    }),
  ).toBe("/r/apps/app/src/a.tsx");
  expect(
    await scope.run(optionRootPath, { input: { ...where, file: "/r/apps/app/src/a.tsx" } }),
  ).toBe("/r/apps/app/src/a.tsx");

  expect(await scope.run(optionAsked, { input: "/r/a.tsx?v=1&option=wide" })).toBe("wide");
  expect(await scope.run(optionAsked, { input: "/r/a.tsx" })).toBeNull();

  expect(await scope.run(withoutOption, { input: "/r/a.tsx?v=1&option=wide" })).toBe(
    "/r/a.tsx?v=1",
  );
  expect(await scope.run(withoutOption, { input: "/r/a.tsx?option=wide" })).toBe("/r/a.tsx");
  expect(await scope.run(withoutOption, { input: "/r/a.tsx" })).toBe("/r/a.tsx");
  expect(await scope.run(withOption, { input: { id: "/r/a.tsx?v=1", option: "wide" } })).toBe(
    "/r/a.tsx?v=1&option=wide",
  );

  const aliases = [{ find: "@", replacement: "/r/apps/app/src" }];
  const target = (plain: string, from?: string) =>
    scope.run(optionTarget, { input: { plain, from, root: "/r", aliases } });

  expect(await target("/r/x.ts")).toBe("/r/x.ts");
  expect(await target("./b", "/r/apps/app/src/a.tsx")).toBe("/r/apps/app/src/b");
  expect(await target("./b")).toBeNull();

  expect(await target("@/b")).toBe("/r/apps/app/src/b");
  expect(await target("react")).toBeNull();

  const html = await scope.run(optionHtml, {
    input: { html: '<script type="module" src="./browser.tsx"></script>', option: "wide" },
  });
  expect(html).toBe('<script type="module" src="./browser.tsx?option=wide"></script>');
  const afterUpdate = await scope.run(optionHtml, {
    input: { html: '<script type="module" src="/browser.tsx?t=17"></script>', option: "wide" },
  });
  expect(afterUpdate).toBe('<script type="module" src="/browser.tsx?t=17&option=wide"></script>');

  const ids = ["/r/a.tsx?option=wide", "/r/b.tsx"];
  expect(
    await scope.run(optionStale, {
      input: { path: "/r/apps/app/design/options/wide/x.ts", options: where.options, ids },
    }),
  ).toEqual(["/r/a.tsx?option=wide"]);
  expect(
    await scope.run(optionStale, {
      input: { path: "/r/apps/app/src/x.ts", options: where.options, ids },
    }),
  ).toEqual([]);
});

test("the resolve of an option gives the shadow, a module outside the repo as it is, or nothing", async () => {
  const scope = await scopeOf();
  const { root, app, options } = await appWithOptions();
  const where = { root, options, option: "wide", aliases: [] };
  const found = async (id: string) => ({ id });
  const none = async () => null;

  const importer = `${join(app, "src", "list.tsx")}?option=wide`;

  const shadow = await scope.run(optionResolve, {
    input: {
      ...where,
      plain: "./badge",
      importer,
      resolve: (id: string) => found(id === "./badge" ? join(app, "src", "badge.tsx") : id),
    },
  });
  expect(shadow).toBe(`${join(options, "wide", "apps", "app", "src", "badge.tsx")}?option=wide`);

  const outside = await scope.run(optionResolve, {
    input: {
      ...where,
      plain: "react",
      importer,
      resolve: () => found("/x/node_modules/react/index.js"),
    },
  });
  expect(outside).toBe("/x/node_modules/react/index.js");
  expect(
    await scope.run(optionResolve, { input: { ...where, plain: "react", resolve: none } }),
  ).toBeNull();

  expect(
    await scope.run(optionAdded, { input: { ...where, plain: "react", resolve: none } }),
  ).toBeNull();
  expect(
    await scope.run(optionAdded, {
      input: { ...where, plain: "./none", from: join(app, "src", "list.tsx"), resolve: none },
    }),
  ).toBeNull();
  expect(
    await scope.run(optionShown, {
      input: { id: join(app, "src", "list.tsx"), option: "wide", root, options },
    }),
  ).toBe(`${join(app, "src", "list.tsx")}?option=wide`);
});

test("the stamp of a file of src, of a copy, or of another file", async () => {
  const scope = await scopeOf();
  const where = { root: "/r", options: "/r/design/options", app: "/r" };
  const stamp = (file: string, copy?: string) =>
    scope.run(stampFile, { input: { ...where, file, code: list, copy } });

  expect(await stamp("/r/src/list.tsx")).toContain('data-easel-view="src/list.tsx#List"');
  expect(await stamp("/r/cmds/list.tsx")).toBeNull();
  expect(await stamp("/r/src/list.ts")).toBeNull();

  expect(await stamp("/r/design/copy/src/list.tsx", "/r/design/copy")).toBeNull();
  expect(await stamp("/r/other/list.tsx", "/r/design/copy")).toBeNull();

  const marked = list.replace("<h1>", '<h1 data-easel-id="0000000a">');
  const copied = await scope.run(stampFile, {
    input: { ...where, file: "/r/design/copy/src/list.tsx", code: marked, copy: "/r/design/copy" },
  });
  expect(copied).toContain('data-easel-view="src/list.tsx#List"');
  expect(
    await scope.run(stampFile, {
      input: { ...where, file: "/r/src/empty.tsx", code: "const a = 1;\n" },
    }),
  ).toBeNull();
  expect(
    await scope.run(stampFile, {
      input: { ...where, file: "/r/src/tone.tsx", code: "export const Tone = 1;\n" },
    }),
  ).toContain('Reflect.set(Tone, "easelItem", "src/tone.tsx#Tone")');
});

test("the virtual modules of easel: the graph, the canvas, the client of the copy, and the answers with or without an option", async () => {
  const scope = await scopeOf();
  const input = { option: null, fromFront: false, client: "/easel/client.ts" };
  expect(await scope.run(virtualId, { input: { ...input, plain: "virtual:easel/graph" } })).toBe(
    "\0virtual:easel/graph",
  );
  expect(await scope.run(virtualId, { input: { ...input, plain: "/@easel/canvas" } })).toBe(
    "\0virtual:easel/canvas",
  );

  expect(
    await scope.run(virtualId, {
      input: { ...input, plain: "@tinkered/bun/client", fromFront: true },
    }),
  ).toBe("/easel/client.ts");
  expect(
    await scope.run(virtualId, { input: { ...input, plain: "@tinkered/bun/client" } }),
  ).toBeNull();
  expect(await scope.run(virtualId, { input: { ...input, plain: "virtual:easel/answers" } })).toBe(
    "\0virtual:easel/answers",
  );
  expect(
    await scope.run(virtualId, {
      input: { ...input, plain: "virtual:easel/answers", option: "wide" },
    }),
  ).toBe("\0virtual:easel/answers?option=wide");
});
