import { readdir } from "node:fs/promises";
import { basename, join, normalize } from "node:path";

import type { Handler } from "@tinkered/bun";
import { capsule, operation, tag } from "@tinkered/core";
import { z } from "zod";

import { givenPath, givenServe } from "./given.server";
import { snapSave, snapShape } from "./site-snap";
import { snapHeaders, snapHot, snapsRead, snapUrlPath } from "./site-snap.server";
import { itemPath, sitePath } from "./site.server";
import { codeEvent, hotPath, verdictEvent, verdictsAsk, verdictsEvent } from "./verdict";
import { codeAnswer, verdictRead, verdictSave } from "./verdict.server";
import { reviewFile } from "./vite.server";

export const reviewFolder = "review";

export const refusedFile = "refused.txt";

export const reviewPrefix = "/_easel/review/";

export const reviewPlace = z.object({
  out: z.string(),
  design: z.string(),
  app: z.string(),
  root: z.string(),
});

export type ReviewPlace = z.infer<typeof reviewPlace>;

const reviewEntry = z.object({ name: z.string(), file: z.string(), css: z.array(z.string()) });

const reviewBuilt = z.object({
  entries: z.array(reviewEntry),
  modules: z.record(z.string(), z.array(z.string())),
});

const hotAsk = z.object({ event: z.string(), body: z.unknown() });

const plainPart = /^[a-z0-9][a-z0-9-]*$/;

const noStore = { "cache-control": "no-cache" };

const kept = { "cache-control": "public, max-age=31536000, immutable" };

export const reviewPartDir = operation({
  label: "embed.reviewPartDir",
  input: z.object({ out: z.string(), part: z.string() }),
  run: (_, { input: { out, part } }) => {
    if (part === "site") return join(out, "site");
    if (part === "src" || plainPart.test(part)) return join(out, "v", part);

    return null;
  },
});

export const reviewInside = operation({
  label: "embed.reviewInside",
  input: z.object({ dir: z.string(), path: z.string() }),
  run: (_, { input: { dir, path } }) => {
    const full = normalize(join(dir, path));
    return full.startsWith(`${dir}/`) ? full : null;
  },
});

export const reviewBuiltRead = operation({
  label: "embed.reviewBuiltRead",
  input: z.string(),
  run: async (_, { input: dir }) => {
    const held = Bun.file(join(dir, reviewFile));
    if (!(await held.exists())) return null;

    const read = reviewBuilt.safeParse(await held.json());
    return read.success ? read.data : null;
  },
});

export const reviewHtml = operation({
  label: "embed.reviewHtml",
  input: z.object({
    title: z.string(),
    entry: reviewEntry,
    snaps: z.array(snapShape).nullable(),
  }),
  run: (_, { input: { title, entry, snaps } }) =>
    [
      "<!doctype html>",
      '<html lang="en" data-easel-review>',
      "  <head>",
      '    <meta charset="utf-8" />',
      '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
      `    <title>${title}</title>`,
      "    <script>performance.setResourceTimingBufferSize(10000);</script>",
      ...entry.css.map((css) => `    <link rel="stylesheet" href="/${css}" />`),
      ...(snaps === null
        ? []
        : [
            `    <script type="application/json" data-easel-snaps>${JSON.stringify(snaps).replaceAll("<", "\\u003c")}</script>`,
          ]),
      `    <script type="module" src="/${entry.file}"></script>`,
      "  </head>",
      '  <body style="margin: 0">',
      '    <div id="easel"></div>',
      "  </body>",
      "</html>",
      "",
    ].join("\n"),
});

export const reviewShell = operation({
  label: "embed.reviewShell",
  input: z.object({ dir: z.string(), name: z.enum(["site", "item"]), title: z.string() }),
  depends: { reviewBuiltRead, reviewHtml, snapsRead },
  run: async (deps, { input: { dir, name, title } }) => {
    const built = await deps.reviewBuiltRead.run({ input: dir });
    const entry = built?.entries.find((one) => one.name === name);
    if (entry === undefined) {
      return { kind: "missing" as const };
    }

    const snaps = name === "site" ? await deps.snapsRead.run({ input: dir }) : null;
    return { kind: "html" as const, html: deps.reviewHtml.run({ input: { title, entry, snaps } }) };
  },
});

export const reviewCodeUrls = operation({
  label: "embed.reviewCodeUrls",
  input: z.object({ out: z.string(), urls: z.array(z.string()) }),
  depends: { reviewPartDir, reviewBuiltRead },
  run: async (deps, { input: { out, urls } }) => {
    const files = await Promise.all(
      urls.map(async (url) => {
        const path = new URL(url, "http://easel.local").pathname;
        if (!path.startsWith(reviewPrefix)) return [];

        const parts = path.slice(reviewPrefix.length).split("/");
        const part = parts[0] === "v" ? (parts[1] ?? "") : (parts[0] ?? "");
        const dir = deps.reviewPartDir.run({ input: { out, part } });
        const built = dir === null ? null : await deps.reviewBuiltRead.run({ input: dir });
        return built?.modules[path.slice(1)] ?? [];
      }),
    );
    return [...new Set(files.flat())].map((file) => `/@fs${file}`);
  },
});

export const reviewCodeHot = operation({
  label: "embed.reviewCodeHot",
  input: z.object({ place: reviewPlace, body: z.unknown() }),
  depends: { reviewCodeUrls, codeAnswer },
  run: async (deps, { input: { place, body } }) => {
    const told = z
      .object({ page: z.string(), state: z.string(), urls: z.array(z.string()) })
      .safeParse(body);
    if (!told.success) return [];

    const urls = await deps.reviewCodeUrls.run({ input: { out: place.out, urls: told.data.urls } });
    const code = await deps.codeAnswer.run({
      input: { root: place.root, app: place.app, body: { ...told.data, urls } },
    });
    return code.kind === "code"
      ? [{ event: codeEvent, body: { state: code.state, code: code.code } }]
      : [];
  },
});

export const reviewHot = operation({
  label: "embed.reviewHot",
  input: z.object({ place: reviewPlace, body: z.unknown() }),
  depends: { verdictRead, verdictSave, reviewCodeHot, snapHot },
  run: async (deps, { input: { place, body } }) => {
    const asked = hotAsk.safeParse(body);
    if (!asked.success) return [];

    const { event } = asked.data;
    if (event === snapSave) {
      return deps.snapHot.run({ input: { out: place.out, body: asked.data.body } });
    }
    if (event === verdictsAsk) {
      const verdicts = await deps.verdictRead.run({ input: place.design });
      return [{ event: verdictsEvent, body: { verdicts } }];
    }

    if (event === verdictEvent) {
      const out = await deps.verdictSave.run({
        input: { design: place.design, body: asked.data.body },
      });
      return out.kind === "saved"
        ? [{ event: verdictsEvent, body: { verdicts: out.verdicts } }]
        : [];
    }

    return event === codeEvent
      ? deps.reviewCodeHot.run({ input: { place, body: asked.data.body } })
      : [];
  },
});

export const reviewFileAnswer = operation({
  label: "embed.reviewFileAnswer",
  input: z.object({ path: z.string(), headers: z.record(z.string(), z.string()) }),
  run: async (_, { input: { path, headers } }) => {
    const held = Bun.file(path);
    return (await held.exists())
      ? new Response(held, { headers })
      : new Response("not found", { status: 404, headers: noStore });
  },
});

export const reviewPage = operation({
  label: "embed.reviewPage",
  input: z.string(),
  run: (_, { input: text }) =>
    new Response(text, { headers: { ...noStore, "content-type": "text/html; charset=utf-8" } }),
});

export const reviewNone = operation({
  label: "embed.reviewNone",
  input: z.string(),
  run: (_, { input: text }) => new Response(text, { status: 404, headers: noStore }),
});

const noBuild = "easel review: no build. Run: easel review build";

export const reviewRoute = operation({
  label: "embed.reviewRoute",
  input: z.object({ method: z.string(), path: z.string() }),
  run: (_, { input: { method, path } }) => {
    if (method === "POST" && path === hotPath) return "hot" as const;
    if (path.startsWith(reviewPrefix)) return "built" as const;
    if (path === givenPath) return "given" as const;
    if (path.startsWith("/@fs/")) return "fs" as const;
    if (new RegExp(`^${sitePath}(/|$)`).test(path)) return "site" as const;

    return path === itemPath ? ("item" as const) : ("app" as const);
  },
});

const routeAsk = z.object({ place: reviewPlace, path: z.string(), option: z.string() });

export const reviewBuiltFile = operation({
  label: "embed.reviewBuiltFile",
  input: routeAsk,
  depends: { reviewPartDir, reviewInside, reviewFileAnswer, reviewNone },
  run: (deps, { input: { place, path } }) => {
    const parts = path.slice(reviewPrefix.length).split("/");
    const part = parts[0] === "v" ? (parts[1] ?? "") : (parts[0] ?? "");
    const dir = deps.reviewPartDir.run({ input: { out: place.out, part } });
    const file = dir === null ? null : deps.reviewInside.run({ input: { dir, path } });
    return file === null
      ? deps.reviewNone.run({ input: "not found" })
      : deps.reviewFileAnswer.run({
          input: { path: file, headers: path.startsWith(snapUrlPath) ? snapHeaders : kept },
        });
  },
});

export const reviewGivenFile = operation({
  label: "embed.reviewGivenFile",
  input: routeAsk,
  depends: { reviewInside, reviewFileAnswer, reviewNone },
  run: (deps, { input: { place, path } }) => {
    const given = join(place.design, "given");
    const inside = path.startsWith(`/@fs${given}/`);
    const rest = path.slice(`/@fs${given}`.length);
    const file = inside ? deps.reviewInside.run({ input: { dir: given, path: rest } }) : null;
    return file === null
      ? deps.reviewNone.run({ input: "not found" })
      : deps.reviewFileAnswer.run({ input: { path: file, headers: noStore } });
  },
});

export const reviewRefused = operation({
  label: "embed.reviewRefused",
  input: z.string(),
  run: async (_, { input: dir }) => {
    const file = Bun.file(join(dir, refusedFile));
    if (!(await file.exists())) return { kind: "built" as const };

    const name = basename(dir);
    const why = Bun.escapeHTML((await file.text()).slice(0, 20_000));
    const html = [
      '<!doctype html><html lang="en"><meta charset="utf-8"><title>easel: refused</title>',
      '<body style="margin:0;padding:16px;font:13px/1.5 ui-monospace,monospace;color:#b45309;background:#fff">',
      `<p class="easel-finding">easel/option-refused ${name}: the review build of this option failed. Run: easel option check ${name}</p>`,
      `<pre style="white-space:pre-wrap;color:#57534e">${why}</pre></body></html>`,
    ].join("");
    return { kind: "refused" as const, html };
  },
});

export const reviewShellAnswer = operation({
  label: "embed.reviewShellAnswer",
  input: z.object({
    dir: z.string().nullable(),
    name: z.enum(["site", "item"]),
    title: z.string(),
  }),
  depends: { reviewShell, reviewPage, reviewNone, reviewRefused },
  run: async (deps, { input: { dir, name, title } }) => {
    const refused = dir === null ? null : await deps.reviewRefused.run({ input: dir });
    if (refused?.kind === "refused") return deps.reviewPage.run({ input: refused.html });

    const shell = dir === null ? null : await deps.reviewShell.run({ input: { dir, name, title } });
    return shell?.kind === "html"
      ? deps.reviewPage.run({ input: shell.html })
      : deps.reviewNone.run({ input: noBuild });
  },
});

export const reviewAppAnswer = operation({
  label: "embed.reviewAppAnswer",
  input: routeAsk,
  depends: { reviewPartDir, reviewInside, reviewFileAnswer, reviewPage, reviewNone, reviewRefused },
  run: async (deps, { input: { place, path, option } }) => {
    const dir = deps.reviewPartDir.run({ input: { out: place.out, part: option } });
    if (dir === null) return deps.reviewNone.run({ input: noBuild });

    const refused = await deps.reviewRefused.run({ input: dir });
    if (refused.kind === "refused") return deps.reviewPage.run({ input: refused.html });

    const own = deps.reviewInside.run({ input: { dir, path } });
    if (own !== null && path !== "/index.html" && (await Bun.file(own).exists())) {
      return deps.reviewFileAnswer.run({ input: { path: own, headers: noStore } });
    }

    const index = Bun.file(join(dir, "index.html"));
    return (await index.exists())
      ? deps.reviewPage.run({ input: await index.text() })
      : deps.reviewNone.run({ input: noBuild });
  },
});

export const reviewGivenAnswer = operation({
  label: "embed.reviewGivenAnswer",
  input: z.object({
    place: reviewPlace,
    query: z.custom<URLSearchParams>((value) => value instanceof URLSearchParams),
  }),
  depends: { givenServe, reviewPage },
  run: async (deps, { input: { place, query } }) => {
    const name = query.get("name") ?? "";
    const state = query.get("state") ?? "";
    const html = await deps.givenServe.run({ input: { design: place.design, name, state } });
    return deps.reviewPage.run({ input: html });
  },
});

export const reviewHotAnswer = operation({
  label: "embed.reviewHotAnswer",
  input: z.object({
    place: reviewPlace,
    request: z.custom<Request>((value) => value instanceof Request),
  }),
  depends: { reviewHot },
  run: async (deps, { input: { place, request } }) => {
    const body: unknown = await request.json().catch(() => null);
    const replies = await deps.reviewHot.run({ input: { place, body } });
    return Response.json(replies, { headers: noStore });
  },
});

export const reviewAsked = operation({
  label: "embed.reviewAsked",
  input: z.object({ place: reviewPlace, url: z.custom<URL>((value) => value instanceof URL) }),
  run: (_, { input: { place, url } }) => ({
    place,
    path: decodeURIComponent(url.pathname),
    option: url.searchParams.get("option") ?? "src",
  }),
});

export const reviewAnswer = operation({
  label: "embed.reviewAnswer",
  input: z.object({
    place: reviewPlace,
    request: z.custom<Request>((value) => value instanceof Request),
  }),
  depends: {
    reviewAsked,
    reviewRoute,
    reviewHotAnswer,
    reviewBuiltFile,
    reviewGivenAnswer,
    reviewGivenFile,
    reviewShellAnswer,
    reviewPartDir,
    reviewAppAnswer,
  },
  run: (deps, { input: { place, request } }) => {
    const url = new URL(request.url);
    const asked = deps.reviewAsked.run({ input: { place, url } });
    const { path, option } = asked;
    const route = deps.reviewRoute.run({ input: { method: request.method, path } });

    switch (route) {
      case "hot":
        return deps.reviewHotAnswer.run({ input: { place, request } });
      case "built":
        return deps.reviewBuiltFile.run({ input: asked });
      case "given":
        return deps.reviewGivenAnswer.run({ input: { place, query: url.searchParams } });
      case "fs":
        return deps.reviewGivenFile.run({ input: asked });
      case "site":
        return deps.reviewShellAnswer.run({
          input: { dir: join(place.out, "site"), name: "site", title: "easel review" },
        });
      case "item":
        return deps.reviewShellAnswer.run({
          input: {
            dir: deps.reviewPartDir.run({ input: { out: place.out, part: option } }),
            name: "item",
            title: "easel item",
          },
        });
      case "app":
        return deps.reviewAppAnswer.run({ input: asked });
    }
  },
});

const placeTag = tag<ReviewPlace>({ label: "embed.reviewPlace" });

export const reviewDoor = capsule({
  label: "reviewDoor",
  config: { place: placeTag.required },
  hooks: {
    async start({ config, next }): Promise<Handler> {
      await next();
      return {
        fetch: (request, scope) =>
          scope.run(reviewAnswer, { input: { place: config.place, request } }),
      };
    },
  },
});

export const reviewParts = operation({
  label: "embed.reviewParts",
  input: z.string(),
  run: async (_, { input: options }) => {
    const entries = await readdir(options, { withFileTypes: true }).catch(() => []);
    const names = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && plainPart.test(entry.name))
        .map(async (entry) =>
          (await Bun.file(join(options, entry.name, "option.json")).exists()) ? entry.name : null,
        ),
    );
    return names.filter((name) => name !== null).sort();
  },
});
