import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { serve } from "@tinkered/bun";
import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { build } from "vite-plus";
import type { InlineConfig } from "vite-plus";
import { afterEach, expect, test } from "vite-plus/test";

import { cli } from "@/cli";
import { designHome, designRun } from "@/cli/design";
import { reviewVite } from "@/cli/review";
import type { ReviewCommand } from "@/cli/review";
import { reviewAnswer, reviewParts } from "@/embed/review.server";
import { snapKeep } from "@/embed/site-snap.server";
import { reviewItemFiles, reviewItemModule } from "@/embed/site.server";
import { hotChannel, verdictFetch, verdictHot } from "@/embed/verdict";
import {
  easel,
  resolveAsk,
  reviewFile,
  reviewKey,
  reviewOwnId,
  reviewRecord,
} from "@/embed/vite.server";

type ReviewCmd = typeof import("../cmds/easel-review");

const reviewCmd: ReviewCmd = await import(new URL("../cmds/easel-review.ts", import.meta.url).href);

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

type Tags = Array<
  | ReturnType<typeof verdictHot>
  | ReturnType<typeof verdictFetch>
  | ReturnType<typeof reviewVite>
  | ReturnType<typeof designHome>
>;

async function scopeOf(...tags: Tags) {
  const scope = await createScope({
    tags,
    capsules: [exits({ file: process.env.TINKER_EXITS })],
  }).ready;
  closers.push(() => scope.close());
  return scope;
}

async function git(cwd: string, ...args: string[]) {
  const ran = Bun.spawn(["git", "-C", cwd, ...args], { stdout: "pipe", stderr: "pipe" });
  return ran.exited;
}

function tempDir(name: string) {
  const dir = mkdtempSync(join(tmpdir(), name));
  closers.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function appWithOption() {
  const root = tempDir("easel-review-");
  const app = join(root, "apps", "app");
  const design = join(app, "design");

  const files: Record<string, string> = {
    [join(app, "cmds", "browser.tsx")]:
      'import { Badge } from "../src/ui/Badge";\nReflect.set(globalThis, "start", { capsules: [], Badge });\n',
    [join(app, "cmds", "index.html")]:
      '<!doctype html><html><head><style>body { margin: 0 }</style></head><body><script type="module" src="./browser.tsx"></script></body></html>',
    [join(app, "src", "ui", "Badge.tsx")]: "export const Badge = () => <b>plain badge</b>;\n",
    [join(app, "src", "ui", "Badge.test.tsx")]: "export {};\n",
    [join(design, "cases", "home.ts")]: 'export default { route: "/", answers: {} };\n',
    [join(design, "pages", "index.tsx")]:
      "export default function Page() {\n  return <p>home</p>;\n}\n",
    [join(design, "options", "wide", "option.json")]: '{ "files": {} }\n',
    [join(design, "options", "wide", "apps", "app", "src", "ui", "Badge.tsx")]:
      "export const Badge = () => <b>wide badge</b>;\n",
    [join(design, "options", "notes", "readme.md")]: "not an option\n",
  };
  await Promise.all(Object.entries(files).map(([path, text]) => Bun.write(path, text)));
  return { root, app, design };
}

const outside = [/^react/, /^@tinkered\/(core|react)/, /^zod/];

async function reviewBuilt(review: { part: "site" | "app"; option: string | null }) {
  const { root, app, design } = await appWithOption();
  const inline = {
    root: join(app, "cmds"),
    logLevel: "silent" as const,
    configFile: false as const,
    plugins: [easel({ app, design, root, entry: join(app, "cmds", "browser.tsx") })],
    [reviewKey]: review,
    build: { write: false, minify: false, rollupOptions: { external: outside } },
  };
  const built = await build(inline);
  if (Array.isArray(built) || !("output" in built)) throw new Error("one build output expected");

  const code = built.output.map((part) => (part.type === "chunk" ? part.code : "")).join("\n");
  const record = built.output.find((part) => part.fileName === reviewFile);
  const source = record?.type === "asset" ? String(record.source) : "{}";
  return {
    root,
    app,
    design,
    code,
    record: JSON.parse(source),
    files: built.output.map((part) => part.fileName),
  };
}

test("a review build of the app with an option shows the option file, keeps its files under _easel/review/v/<option>, and records the source files of each chunk", async () => {
  const { app, design, code, record, files } = await reviewBuilt({ part: "app", option: "wide" });

  expect(code).toContain("wide badge");
  expect(code).not.toContain("plain badge");
  expect(code).toContain('"apps/app/src/ui/Badge.tsx":');
  expect(code).not.toContain("Badge.test.tsx");
  expect(
    files
      .filter((file) => file.endsWith(".js"))
      .every((file) => file.startsWith("_easel/review/v/wide/")),
  ).toBe(true);
  expect(record.entries.map((entry: { name: string }) => entry.name).sort()).toEqual([
    "app",
    "item",
  ]);
  const sources: string[] = Object.values(record.modules).flat().map(String);
  expect(sources).toContain(
    join(design, "options", "wide", "apps", "app", "src", "ui", "Badge.tsx"),
  );
  expect(sources).toContain(join(app, "cmds", "browser.tsx"));
  expect(sources.some((one) => one.startsWith("\0") || one.includes("?"))).toBe(false);
}, 60_000);

test("a review build of the site has one entry, and its files go under _easel/review/site", async () => {
  const { record, files } = await reviewBuilt({ part: "site", option: null });

  expect(record.entries.map((entry: { name: string }) => entry.name)).toEqual(["site"]);
  expect(
    files
      .filter((file) => file.endsWith(".js"))
      .every((file) => file.startsWith("_easel/review/site/")),
  ).toBe(true);
}, 60_000);

test("the review record keeps the entries, and drops virtual ids and queries from the source files", async () => {
  const scope = await scopeOf();
  const chunks = [
    {
      fileName: "a.js",
      name: "app",
      isEntry: true,
      moduleIds: ["/x/a.tsx?option=wide", "\0virtual:easel/answers", "/x/a.tsx"],
      css: ["a.css"],
      imports: [],
    },
    { fileName: "b.js", name: "b", isEntry: false, moduleIds: ["/x/b.tsx"], css: [], imports: [] },
  ];
  expect(scope.run(reviewRecord, { input: { chunks } })).toEqual({
    entries: [{ name: "app", file: "a.js", css: ["a.css"] }],
    modules: { "a.js": ["/x/a.tsx"], "b.js": ["/x/b.tsx"] },
  });
});

test("an entry of the review record has the CSS of each chunk that it imports, also through other chunks, and the CSS of an import comes first", async () => {
  const scope = await scopeOf();
  const chunk = (fileName: string, css: string[], imports: string[], isEntry = false) => ({
    fileName,
    name: fileName.replace(".js", ""),
    isEntry,
    moduleIds: [],
    css,
    imports,
  });
  const chunks = [
    chunk("item.js", [], ["preview.js", "shared.js"], true),
    chunk("preview.js", [], ["style.js"]),
    chunk("style.js", ["style.css"], ["shared.js"]),
    chunk("shared.js", ["shared.css", "style.css"], ["style.js"]),
    chunk("lazy.js", ["lazy.css"], []),
  ];

  const record = scope.run(reviewRecord, { input: { chunks } });

  expect(record.entries).toEqual([
    { name: "item", file: "item.js", css: ["shared.css", "style.css"] },
  ]);
});

async function builtPlace() {
  const root = tempDir("easel-review-serve-");
  const app = join(root, "apps", "app");
  const design = join(app, "design");
  const out = join(design, ".easel", "review");

  const files: Record<string, string> = {
    [join(out, "site", reviewFile)]: JSON.stringify({
      entries: [
        {
          name: "site",
          file: "_easel/review/site/site-1.js",
          css: ["_easel/review/site/site-1.css"],
        },
      ],
      modules: {},
    }),
    [join(out, "site", "_easel", "review", "site", "site-1.js")]: "export {};",
    [join(out, "v", "src", reviewFile)]: JSON.stringify({
      entries: [{ name: "item", file: "_easel/review/v/src/item-1.js", css: [] }],
      modules: {
        "_easel/review/v/src/app-1.js": [
          join(app, "src", "admin.tsx"),
          join(app, "node_modules", "x.js"),
        ],
      },
    }),
    [join(out, "v", "src", "index.html")]: "<!doctype html><title>app</title>",
    [join(out, "v", "src", "favicon.svg")]: "<svg/>",
    [join(out, "v", "src", "_easel", "review", "v", "src", "app-1.js")]: "export {};",
    [join(out, "v", "bare", "index.txt")]: "no build",
    [join(out, "v", "late", "refused.txt")]: 'the export "adminBoard" <is> missing',
    [join(app, "src", "admin.tsx")]: "export const a = 1;",
    [join(design, "given", "live", "list.png")]: "png",
  };
  await Promise.all(Object.entries(files).map(([path, text]) => Bun.write(path, text)));
  return { out, design, app, root };
}

async function answer(place: Awaited<ReturnType<typeof builtPlace>>, path: string, body?: unknown) {
  const scope = await scopeOf();
  const init = body === undefined ? undefined : { method: "POST", body: JSON.stringify(body) };
  const request = new Request(`http://127.0.0.1:5394${path}`, init);
  return scope.run(reviewAnswer, { input: { place, request } });
}

test("the review server gives the site shell for each page, the item shell and the index of the app for the asked option, and 404 with the fix when no build is there", async () => {
  const place = await builtPlace();

  const site = await answer(place, "/easel/screens/admin");
  const html = await site.text();
  expect(html).toContain('<html lang="en" data-easel-review>');
  expect(html).toContain('<script type="module" src="/_easel/review/site/site-1.js"></script>');
  expect(html).toContain('<link rel="stylesheet" href="/_easel/review/site/site-1.css" />');
  expect(site.headers.get("cache-control")).toBe("no-cache");

  expect(await (await answer(place, "/_easel/item?item=a#B")).text()).toContain(
    "/_easel/review/v/src/item-1.js",
  );
  expect(await (await answer(place, "/_admin?easel-case=admin")).text()).toBe(
    "<!doctype html><title>app</title>",
  );
  expect(await (await answer(place, "/favicon.svg")).text()).toBe("<svg/>");

  const none = await answer(place, "/_admin?option=gone");
  expect(none.status).toBe(404);
  expect(await none.text()).toBe("easel review: no build. Run: easel review build");
  expect((await answer(place, "/_admin?option=Bad!")).status).toBe(404);
  expect((await answer(place, "/_easel/item?option=bare")).status).toBe(404);
  expect((await answer(place, "/_easel/item?option=Bad!")).status).toBe(404);
  expect((await answer({ ...place, out: join(place.root, "none") }, "/easel")).status).toBe(404);
});

test("the review server keeps hashed files for a year, and refuses a path outside the build or outside design/given", async () => {
  const place = await builtPlace();

  const kept = await answer(place, "/_easel/review/v/src/app-1.js");
  expect(kept.status).toBe(200);
  expect(kept.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
  expect((await answer(place, "/_easel/review/v/src/gone.js")).status).toBe(404);
  expect((await answer(place, "/_easel/review/v/Bad!/app-1.js")).status).toBe(404);
  expect((await answer(place, "/_easel/review/v/src/..%2F..%2F..%2Fsrc%2Fadmin.tsx")).status).toBe(
    404,
  );

  expect(
    await (await answer(place, `/@fs${join(place.design, "given", "live", "list.png")}`)).text(),
  ).toBe("png");
  expect((await answer(place, `/@fs${join(place.app, "src", "admin.tsx")}`)).status).toBe(404);
  expect(
    (await answer(place, `/@fs${join(place.design, "given", "..", "..", "src", "admin.tsx")}`))
      .status,
  ).toBe(404);
  expect(await (await answer(place, "/_easel/given?name=live&state=gone")).text()).toContain(
    "no state gone in live",
  );
});

test("the review server answers the verdict channel over HTTP: the list, a save, and the code from the source files of the loaded chunks", async () => {
  const place = await builtPlace();
  const verdict = { page: "screens/admin/check", state: "list", value: "ok", code: "c1" };

  expect(
    await (await answer(place, "/_easel/hot", { event: "easel:verdicts-ask", body: {} })).json(),
  ).toEqual([{ event: "easel:verdicts", body: { verdicts: [] } }]);
  expect(
    await (await answer(place, "/_easel/hot", { event: "easel:verdict", body: verdict })).json(),
  ).toEqual([{ event: "easel:verdicts", body: { verdicts: [verdict] } }]);
  expect(await Bun.file(join(place.design, "verdicts.json")).json()).toEqual([verdict]);
  expect(
    await (
      await answer(place, "/_easel/hot", { event: "easel:verdict", body: { page: "p" } })
    ).json(),
  ).toEqual([]);

  const ask = {
    page: "p",
    state: "list",
    urls: [
      "http://127.0.0.1:5394/_admin",
      "http://127.0.0.1:5394/_easel/review/v/src/app-1.js",
      "http://127.0.0.1:5394/_easel/review/v/Bad!/x.js",
      "http://127.0.0.1:5394/other.js",
    ],
  };
  const first = await (
    await answer(place, "/_easel/hot", { event: "easel:code", body: ask })
  ).json();
  await Bun.write(join(place.app, "src", "admin.tsx"), "export const a = 2;");
  const second = await (
    await answer(place, "/_easel/hot", { event: "easel:code", body: ask })
  ).json();
  expect(first).toEqual([
    { event: "easel:code", body: { state: "list", code: expect.stringMatching(/^[0-9a-f]{16}$/) } },
  ]);
  expect(second[0].body.code).not.toBe(first[0].body.code);

  expect(
    await (await answer(place, "/_easel/hot", { event: "easel:code", body: { urls: 1 } })).json(),
  ).toEqual([]);
  expect(await (await answer(place, "/_easel/hot", { event: "other", body: {} })).json()).toEqual(
    [],
  );
  expect(await (await answer(place, "/_easel/hot", { nothing: true })).json()).toEqual([]);
  const scope = await scopeOf();
  const broken = new Request("http://127.0.0.1:5394/_easel/hot", {
    method: "POST",
    body: "not json",
  });
  expect(
    await (await scope.run(reviewAnswer, { input: { place, request: broken } })).json(),
  ).toEqual([]);
});

test("the review server keeps the snapshot of a frame with the build: a save gives it back, the site shell lists it, its file runs no script, and a bad save keeps nothing", async () => {
  const place = await builtPlace();
  const html = "<!doctype html><html><head></head><body><p>admin list</p></body></html>";
  const saved = {
    src: "/_admin?easel-case=admin",
    html,
    urls: ["http://127.0.0.1:5394/_easel/review/v/src/app-1.js"],
  };

  const replies = await (
    await answer(place, "/_easel/hot", { event: "easel:snap-save", body: saved })
  ).json();
  expect(replies).toEqual([
    {
      event: "easel:snaps",
      body: {
        snaps: [
          {
            src: saved.src,
            url: expect.stringMatching(/^\/_easel\/review\/site\/snap\/[0-9a-f]+\.html$/),
            urls: saved.urls,
          },
        ],
      },
    },
  ]);
  const url: string = replies[0].body.snaps[0].url;
  const kept = await answer(place, url);
  expect(await kept.text()).toBe(html);
  expect(kept.headers.get("content-security-policy")).toBe(
    "sandbox allow-same-origin; script-src 'none'",
  );
  expect(kept.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");

  await answer(place, "/_easel/hot", {
    event: "easel:snap-save",
    body: { ...saved, src: "/_easel/item?args=<b>" },
  });
  const shell = await (await answer(place, "/easel/screens/admin")).text();
  expect(shell).toContain('<script type="application/json" data-easel-snaps>[');
  expect(shell).toContain(JSON.stringify({ src: saved.src, url, urls: saved.urls }));
  expect(shell).toContain("/_easel/item?args=\\u003cb>");
  expect(shell).not.toContain("args=<b>");
  expect(await (await answer(place, "/_easel/item?item=a#B")).text()).not.toContain(
    "data-easel-snaps",
  );

  expect(
    await (
      await answer(place, "/_easel/hot", { event: "easel:snap-save", body: { src: "x" } })
    ).json(),
  ).toEqual([]);
  const scope = await scopeOf();
  expect(
    await scope.run(snapKeep, { input: { out: join(place.root, "none"), body: saved } }),
  ).toEqual({ kind: "missing" });
});

test("the review parts are the folders of design/options with an option.json, in order", async () => {
  const { design } = await appWithOption();
  await Bun.write(join(design, "options", "audit", "option.json"), '{ "files": {} }');
  const scope = await scopeOf();

  expect(await scope.run(reviewParts, { input: join(design, "options") })).toEqual([
    "audit",
    "wide",
  ]);
  expect(await scope.run(reviewParts, { input: join(design, "none") })).toEqual([]);
});

test("with no HMR channel and a review page, the verdict channel goes over HTTP: one channel for each page, and each reply goes to its handler", async () => {
  const posts: unknown[] = [];
  const replies = [
    { event: "easel:verdicts", body: { verdicts: [] } },
    { event: "easel:other", body: 1 },
  ];
  const fake: typeof fetch = Object.assign(
    async (_url: string | URL | Request, init?: RequestInit) => {
      posts.push(JSON.parse(typeof init?.body === "string" ? init.body : ""));
      return Response.json(replies);
    },
    { preconnect: fetch.preconnect },
  );
  const scope = await scopeOf(
    verdictHot(() => undefined),
    verdictFetch(() => fake),
  );
  const first = scope.run(hotChannel);
  const second = scope.run(hotChannel);
  if (first.kind !== "on" || second.kind !== "on") throw new Error("an HTTP channel expected");

  const told = Promise.withResolvers<unknown>();
  Reflect.apply(second.on, second.hot, ["easel:verdicts", told.resolve]);
  Reflect.apply(first.send, first.hot, ["easel:verdicts-ask", { page: "p" }]);
  expect(await told.promise).toEqual({ verdicts: [] });
  expect(first.hot).toBe(second.hot);
  expect(posts).toEqual([{ event: "easel:verdicts-ask", body: { page: "p" } }]);

  const off = await scopeOf(verdictHot(() => undefined));
  expect(off.run(hotChannel)).toEqual({ kind: "off" });
});

async function easelAt(home: string, ...tags: Tags) {
  const out: string[] = [];
  const err: string[] = [];
  const scope = await createScope({
    tags: [designHome(home), ...tags],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      cli({
        stdout: { write: (chunk: string) => out.push(chunk) },
        stderr: { write: (chunk: string) => err.push(chunk) },
        json: false,
        server: "https://easel.test",
        hosts: join(home, "hosts.json"),
      }),
    ],
  }).ready;
  closers.push(() => scope.close());
  return {
    run: (act: ReviewCommand) => scope.run(designRun, { input: { kind: "review", act } }),
    out: () => out.splice(0).join(""),
    err: () => err.splice(0).join(""),
  };
}

test("easel review build builds the site, src and each option into design/.easel/review, and refuses an app with no site config or no repo", async () => {
  const { root, app, design } = await appWithOption();
  const seen: InlineConfig[] = [];
  const fakeBuild = async (config: InlineConfig) => {
    seen.push(config);
  };
  const easelIn = await easelAt(
    app,
    reviewVite(async () => fakeBuild),
  );

  expect(await easelIn.run({ kind: "build" })).toBe(76);
  expect(easelIn.err()).toContain("review build: no design/vite.config.ts.");

  await Bun.write(join(design, "vite.config.ts"), "export default {};\n");
  expect(await easelIn.run({ kind: "build" })).toBe(1);
  expect(easelIn.err()).toContain("review build: the app is not in a git repo:");

  expect(await git(root, "init", "-q", "-b", "main")).toBe(0);
  expect(await easelIn.run({ kind: "build" })).toBe(0);
  expect(easelIn.out()).toBe(
    [
      "review build: site",
      "review build: v/src",
      "review build: v/wide",
      "review build: 3 parts in design/.easel/review. Serve them: easel review serve",
      "",
    ].join("\n"),
  );
  expect(seen.map((config) => [Reflect.get(config, reviewKey), config.build?.outDir])).toEqual([
    [{ part: "site", option: null }, join(design, ".easel", "review", "site")],
    [{ part: "app", option: null }, join(design, ".easel", "review", "v", "src")],
    [{ part: "app", option: "wide" }, join(design, ".easel", "review", "v", "wide")],
  ]);
  expect(await Bun.file(join(design, ".easel", "review", "review.json")).json()).toEqual({
    out: join(design, ".easel", "review"),
    design,
    app,
    root: expect.stringContaining("easel-review-"),
  });
}, 60_000);

test("the review server answers each frame of a refused option with its finding, and no code of the app", async () => {
  const place = await builtPlace();

  const frames = [
    await answer(place, "/_admin?option=late&easel-case=admin"),
    await answer(place, "/_easel/item?option=late&item=a#B"),
  ];
  const pages = await Promise.all(frames.map((page) => page.text()));
  expect(frames.map((page) => page.status)).toEqual([200, 200]);
  expect(pages[0]).toBe(pages[1]);
  expect(pages[0]).toContain(
    "easel/option-refused late: the review build of this option failed. Run: easel option check late",
  );
  expect(pages[0]).toContain("the export &quot;adminBoard&quot; &lt;is&gt; missing");
  expect(pages[0]).not.toContain("<script");
});

test("easel review build goes on when an option does not build: it gives the finding, and keeps it for the frames of that option", async () => {
  const { root, app, design } = await appWithOption();
  await Bun.write(join(design, "vite.config.ts"), "export default {};\n");
  expect(await git(root, "init", "-q", "-b", "main")).toBe(0);
  const why = `Build failed with 2 errors:\n\n${String.fromCharCode(27)}[31m[MISSING_EXPORT]${String.fromCharCode(27)}[0m "adminBoard" is not exported\n  at contract.ts`;
  const failing = async (config: InlineConfig) => {
    const review = Reflect.get(config, reviewKey);
    if (JSON.stringify(review).includes("wide")) throw new Error(why);
  };
  const easelIn = await easelAt(
    app,
    reviewVite(async () => failing),
  );

  expect(await easelIn.run({ kind: "build" })).toBe(0);
  expect(easelIn.out()).toContain("review build: site\nreview build: v/src\nreview build: 3 parts");
  expect(easelIn.err()).toBe(
    'review build: v/wide is refused: [MISSING_EXPORT] "adminBoard" is not exported. Its frames show it. Run: easel option check wide\n',
  );
  expect(await Bun.file(join(design, ".easel", "review", "v", "wide", "refused.txt")).text()).toBe(
    'Build failed with 2 errors:\n\n[MISSING_EXPORT] "adminBoard" is not exported\n  at contract.ts',
  );
}, 60_000);

test("easel review serve serves the build on its port until the stop, and refuses when no build is there", async () => {
  const place = await builtPlace();
  const out: string[] = [];
  const codes: number[] = [];
  const stop = new AbortController();
  closers.push(() => stop.abort());
  const context = (cwd: string) => ({
    env: {},
    args: ["--port", "0"],
    cwd,
    signal: stop.signal,
    stdout: { write: (chunk: string) => out.push(chunk) },
    stderr: { write: (chunk: string) => out.push(chunk) },
    exit: (code: number) => {
      codes.push(code);
    },
  });

  await (
    await reviewCmd.default(context(place.app))
  ).closed;
  expect(codes).toEqual([76]);
  expect(out.splice(0).join("")).toBe(
    "review serve: no build in design/.easel/review. Run: easel review build\n",
  );

  await Bun.write(
    join(place.out, "review.json"),
    JSON.stringify({ out: place.out, design: place.design, app: place.app, root: place.root }),
  );
  const app = await reviewCmd.default(context(place.app));
  if (!("resolve" in app)) throw new Error("the review server did not start");
  const port = app.resolve(serve.url).get()?.port;
  const page = await fetch(`http://127.0.0.1:${port}/easel/atoms/badge`);
  expect(await page.text()).toContain("data-easel-review");
  expect(out.join("")).toBe(`review serve: http://127.0.0.1:${port}/easel\n`);
  stop.abort();
  await app.closed;
}, 60_000);

test("in a review build, one option holds for each id, and an entry or an html id stays plain", async () => {
  const scope = await scopeOf();
  const review = { part: "app" as const, option: "wide" };

  const entry = scope.run(resolveAsk, {
    input: { id: "/app/index.html", review, front: "/app/src/" },
  });
  const inner = scope.run(resolveAsk, {
    input: { id: "./x", importer: "/app/src/main.tsx", review, front: "/app/src/" },
  });
  const dev = scope.run(resolveAsk, {
    input: { id: "./x", importer: "/app/a.tsx", review: null, front: "/app/src/" },
  });

  expect(entry).toMatchObject({ option: "wide", own: true });
  expect(inner).toMatchObject({ option: "wide", own: false, fromFront: true });
  expect(dev).toMatchObject({ option: null, plain: "./x", own: false, fromFront: false });
  expect(
    scope.run(reviewOwnId, { input: { id: "/a.html?x", importer: "/b.ts", review: true } }),
  ).toBe(true);
  expect(scope.run(reviewOwnId, { input: { id: "/a.ts", importer: "/b.ts", review: true } })).toBe(
    false,
  );
});

test("the item module of a review build imports each item of src/ui, and no test or spec file", async () => {
  const scope = await scopeOf();
  const app = tempDir("easel-review-items-");
  await Bun.write(join(app, "src/ui/atoms/Badge.tsx"), "export const Badge = () => null;");
  await Bun.write(join(app, "src/ui/atoms/Badge.test.tsx"), "");
  await Bun.write(join(app, "src/ui/atoms/Badge.spec.tsx"), "");

  const files = await scope.run(reviewItemFiles, { input: app });
  const plain = scope.run(reviewItemModule, { input: { root: app, preview: null, files } });
  const framed = scope.run(reviewItemModule, {
    input: { root: app, preview: "/app/design/preview.tsx", files },
  });

  expect(files).toEqual([join(app, "src/ui/atoms/Badge.tsx")]);
  expect(plain).toContain('"src/ui/atoms/Badge.tsx": () => import(');
  expect(plain).toContain("const Preview = Fragment;");
  expect(framed).toContain('import Preview from "/app/design/preview.tsx";');
});
