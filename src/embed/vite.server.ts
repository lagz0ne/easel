import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { createScope, operation } from "@tinkered/core";
import type { Plugin, UserConfig, ViteDevServer } from "vite-plus";
import { z } from "zod";

import { canvasModule, canvasPath, canvasScript } from "./canvas.server";
import { envWrite } from "./env.server";
import { givenPath, givenServe } from "./given.server";
import { layersModule } from "./layers";
import {
  optionAsked,
  optionHtml,
  optionLayers,
  optionResolve,
  optionStale,
  stampFile,
  withOption,
  withoutOption,
} from "./option.server";
import {
  itemPath,
  itemScript,
  pageTree,
  shellModule,
  shellPage,
  siteScript,
  siteShown,
} from "./site.server";
import { saveSnapshot } from "./snapshot.server";
import { snapshotEvent } from "./stage";
import { codeEvent, verdictEvent, verdictsAsk, verdictsEvent } from "./verdict";
import { codeAnswer, verdictRead, verdictSave } from "./verdict.server";
import { designChange, designLayers, dropEarlyRpc, graphViews, injectStage } from "./walk.server";

export const reviewShape = z.object({
  part: z.enum(["site", "app"]),
  option: z.string().nullable(),
});

export type ReviewPart = z.infer<typeof reviewShape>;

export const reviewKey = "easelReview";

export const reviewFile = "easel-review.json";

const reviewChunk = z.object({
  fileName: z.string(),
  name: z.string(),
  isEntry: z.boolean(),
  moduleIds: z.array(z.string()),
  css: z.array(z.string()),
  imports: z.array(z.string()),
});

export const reviewEntryCss = operation({
  label: "embed.reviewEntryCss",
  input: z.object({ entry: z.string(), chunks: z.array(reviewChunk) }),
  run: (_, { input: { entry, chunks } }) => {
    const none = { css: [], imports: [] };
    const byFile = new Map<string, { css: string[]; imports: string[] }>(
      chunks.map((chunk) => [chunk.fileName, chunk]),
    );
    const seen = new Set<string>();
    const css: string[] = [];
    const stack = [{ file: entry, done: false }];

    for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
      const chunk = byFile.get(top.file) ?? none;
      if (top.done) {
        css.push(...chunk.css);
        continue;
      }

      if (seen.has(top.file)) continue;
      seen.add(top.file);
      const next = chunk.imports.toReversed().map((file) => ({ file, done: false }));
      stack.push({ file: top.file, done: true }, ...next);
    }

    return [...new Set(css)];
  },
});

export const reviewRecord = operation({
  label: "embed.reviewRecord",
  input: z.object({ chunks: z.array(reviewChunk) }),
  depends: { reviewEntryCss },
  run: (deps, { input: { chunks } }) => {
    const entries = chunks
      .filter((chunk) => chunk.isEntry)
      .map((chunk) => ({
        name: chunk.name,
        file: chunk.fileName,
        css: deps.reviewEntryCss.run({ input: { entry: chunk.fileName, chunks } }),
      }));
    const modules = Object.fromEntries(
      chunks.map((chunk) => [
        chunk.fileName,
        [
          ...new Set(
            chunk.moduleIds
              .filter((id) => !id.startsWith("\0"))
              .map((id) => id.split("?")[0] ?? id),
          ),
        ].sort(),
      ]),
    );
    return { entries, modules };
  },
});

const resourceTimingTag = {
  tag: "script",
  children: "performance.setResourceTimingBufferSize(10000);",
  injectTo: "head-prepend" as const,
};

export type EaselViteOptions = {
  app: string;
  entry: string;
  copy?: string;
  design?: string;
  root?: string;
};

type AliasEntry = { find: string; replacement: string };

const graphModule = "virtual:easel/graph";

const answersModule = "virtual:easel/answers";

const transportModule = "@tinkered/bun/client";

const canvasId = "\0virtual:easel/canvas";

const siteId = "\0virtual:easel/site";

const itemId = "\0virtual:easel/item";

const shellIds = new Map([
  [siteId, "site" as const],
  [itemId, "item" as const],
]);

const fixedIds = new Map([
  [graphModule, `\0${graphModule}`],
  [canvasScript, canvasId],
  [siteScript, siteId],
  [itemScript, itemId],
]);

export const virtualId = operation({
  label: "embed.virtualId",
  input: z.object({
    plain: z.string(),
    option: z.string().nullable(),
    fromFront: z.boolean(),
    client: z.string(),
  }),
  depends: { withOption },
  run: ({ withOption }, { input: { plain, option, fromFront, client } }) => {
    const fixed = fixedIds.get(plain);
    if (fixed !== undefined) return fixed;
    if (plain === transportModule && fromFront) return client;
    if (plain !== answersModule) return null;

    const answers = `\0${plain}`;
    return option === null ? answers : withOption.run({ input: { id: answers, option } });
  },
});

export const reviewOwnId = operation({
  label: "embed.reviewOwnId",
  input: z.object({ id: z.string(), importer: z.string().optional(), review: z.boolean() }),
  run: (_, { input: { id, importer, review } }) => {
    if (!review) return false;

    return importer === undefined || (id.split("?")[0] ?? id).endsWith(".html");
  },
});

export const resolveAsk = operation({
  label: "embed.resolveAsk",
  input: z.object({
    id: z.string(),
    importer: z.string().optional(),
    review: reviewShape.nullable(),
    front: z.string(),
  }),
  depends: { optionAsked, withoutOption, reviewOwnId },
  run: (deps, { input: { id, importer, review, front } }) => {
    const option =
      review?.option ??
      deps.optionAsked.run({ input: id }) ??
      deps.optionAsked.run({ input: importer });
    const plain = option === null ? id : deps.withoutOption.run({ input: id });
    const fromFront = importer?.startsWith(front) === true;
    const own = deps.reviewOwnId.run({ input: { id, importer, review: review !== null } });
    return { option, plain, fromFront, own };
  },
});

export function easel(options: EaselViteOptions): Plugin {
  const scope = createScope();

  const stage = join(import.meta.dirname, "stage.ts");
  const wire = join(import.meta.dirname, "wire.ts");
  const client = join(import.meta.dirname, "client.ts");
  const canvas = join(import.meta.dirname, "canvas.tsx");
  const site = join(import.meta.dirname, "site.tsx");
  const sitePages = join(import.meta.dirname, "site-pages.ts");
  const verdictClient = join(import.meta.dirname, "verdict.ts");
  const front = options.copy ?? options.app;
  const design =
    options.design ??
    (options.copy === undefined ? join(options.app, "design") : dirname(options.copy));
  const root = options.root ?? options.app;
  const where = { root, options: join(design, "options") };
  const held: { server?: ViteDevServer; alias: AliasEntry[]; review: ReviewPart | null } = {
    alias: [],
    review: null,
  };

  return {
    name: "easel",
    enforce: "pre",
    config: (user): UserConfig => {
      const dedupe = ["@tinkered/core", "@tinkered/react", "zod", "react", "react-dom"];
      const asked = reviewShape.safeParse(Reflect.get(user, reviewKey));
      if (!asked.success) return { resolve: { dedupe } };

      const review = asked.data;
      held.review = review;
      const input: Record<string, string> =
        review.part === "site"
          ? { site: siteScript }
          : { app: join(user.root ?? ".", "index.html"), item: itemScript };
      return {
        resolve: { dedupe },
        build: {
          assetsDir:
            review.part === "site"
              ? "_easel/review/site"
              : `_easel/review/v/${review.option ?? "src"}`,
          rollupOptions: { input },
        },
      };
    },
    configResolved: (config) => {
      held.alias = config.resolve.alias.flatMap((one) =>
        typeof one.find === "string" ? [{ find: one.find, replacement: one.replacement }] : [],
      );
    },
    configureServer: (server) => {
      held.server = server;

      const layersChanged = (path: string) => {
        if (scope.run(designChange, { input: { design, path } }).kind === "other") return;

        for (const id of [`\0${answersModule}`, canvasId, siteId]) {
          const loaded = server.moduleGraph.getModuleById(id);
          if (loaded) server.moduleGraph.invalidateModule(loaded);
        }

        server.ws.send({ type: "full-reload" });
      };

      server.watcher.add([
        join(design, "fixtures"),
        join(design, "cases"),
        join(design, "annotations.json"),
        join(design, "pages"),
        where.options,
      ]);
      server.watcher.on("add", layersChanged);
      server.watcher.on("unlink", layersChanged);
      void scope.run(envWrite, { input: design });
      for (const event of ["add", "unlink", "addDir", "unlinkDir"] as const) {
        server.watcher.on(event, (path) => {
          if (path.startsWith(`${design}/`)) void scope.run(envWrite, { input: design });
        });
      }
      for (const event of ["add", "unlink"] as const) {
        server.watcher.on(event, (path) => {
          const ids = [...server.moduleGraph.idToModuleMap.keys()];
          const stale = scope.run(optionStale, { input: { path, options: where.options, ids } });
          for (const id of stale) {
            const loaded = server.moduleGraph.getModuleById(id);
            if (loaded) server.moduleGraph.invalidateModule(loaded);
          }

          if (stale.length > 0) server.ws.send({ type: "full-reload" });
        });
      }

      server.httpServer?.on("upgrade", (request, socket) => {
        if (request.url?.startsWith("/rpc")) socket.destroy();
      });
      server.ws.on(verdictsAsk, async (_body: unknown, client) => {
        const verdicts = await scope.run(verdictRead, { input: design });
        client.send(verdictsEvent, { verdicts });
      });
      server.ws.on(verdictEvent, async (body: unknown) => {
        const out = await scope.run(verdictSave, { input: { design, body } });
        if (out.kind === "saved") {
          server.ws.send(verdictsEvent, { verdicts: out.verdicts });
        }
      });
      server.ws.on(codeEvent, async (body: unknown, client) => {
        const input = { root: server.config.root, app: options.app, body };
        const out = await scope.run(codeAnswer, { input });
        if (out.kind === "code") {
          client.send(codeEvent, { state: out.state, code: out.code });
        }
      });
      server.ws.on(snapshotEvent, async (body: unknown) => {
        const origin =
          server.resolvedUrls?.local[0] ?? `http://127.0.0.1:${server.config.server.port}/`;
        const out = await scope.run(saveSnapshot, { input: { app: options.app, origin, body } });
        if (out.kind === "bad") {
          server.config.logger.warn(`easel: a snapshot was refused: ${out.why}`);
        }
      });
      server.middlewares.use(async (request, response, next) => {
        const asked = new URL(request.url ?? "", "http://easel.local");
        if (asked.pathname !== givenPath) return next();

        const name = asked.searchParams.get("name") ?? "";
        const state = asked.searchParams.get("state") ?? "";
        const html = await scope.run(givenServe, { input: { design, name, state } });
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(html);
      });
      server.middlewares.use(async (request, response, next) => {
        const url = request.url ?? "";
        if (!url.startsWith(canvasPath) && !url.startsWith(itemPath)) return next();

        const pages = await scope.run(pageTree, { input: design });
        const shown = scope.run(siteShown, { input: { url, pages } });
        if (shown.kind === "other") return next();

        const itemShell = server.moduleGraph.getModuleById(itemId);
        if (shown.kind === "item" && itemShell) {
          server.moduleGraph.invalidateModule(itemShell);
        }

        const page = scope.run(shellPage, { input: shown.kind });
        const html = await server.transformIndexHtml(url, page);
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(html);
      });
    },
    transformIndexHtml: (html, context) => {
      const plain = scope.run(dropEarlyRpc, { input: html });
      const option = scope.run(optionAsked, { input: context.originalUrl });
      const shown =
        option === null ? plain : scope.run(optionHtml, { input: { html: plain, option } });
      return { html: shown, tags: [resourceTimingTag] };
    },
    async resolveId(id, importer) {
      const asked = scope.run(resolveAsk, {
        input: { id, importer, review: held.review, front },
      });
      const { plain, option, fromFront } = asked;
      const virtual = scope.run(virtualId, { input: { plain, option, fromFront, client } });
      if (virtual !== null) return virtual;
      if (option === null || asked.own) return null;

      const container = held.server?.pluginContainer;
      const input = { ...where, plain, importer, option, aliases: held.alias };
      const resolve = (one: string, from?: string) =>
        container === undefined
          ? this.resolve(one, from, { skipSelf: true })
          : container.resolveId(one, from);
      return scope.run(optionResolve, { input: { ...input, resolve } });
    },
    load: async (id) => {
      if (id === canvasId) {
        const files = await scope.run(designLayers, { input: design });
        const input = { canvas, cases: files.cases, annotations: files.annotations };
        return scope.run(canvasModule, { input });
      }

      const shell = shellIds.get(id);
      if (shell !== undefined) {
        const review = held.review === null ? undefined : { app: options.app };
        const input = {
          kind: shell,
          design,
          root,
          site,
          load: sitePages,
          verdict: verdictClient,
          review,
        };
        return scope.run(shellModule, { input });
      }

      if (id === `\0${answersModule}`) {
        const files = await scope.run(designLayers, { input: design });
        return scope.run(layersModule, { input: files });
      }

      if (id.startsWith(`\0${answersModule}?`)) {
        const option = scope.run(optionAsked, { input: id }) ?? "";
        const files = await scope.run(optionLayers, { input: { ...where, design, option } });
        return scope.run(layersModule, { input: files });
      }

      if (id !== `\0${graphModule}`) return null;
      const graph = await readFile(join(options.app, "tinker.graph"), "utf8");
      const views = await scope.run(graphViews, { input: graph });
      return `export default ${JSON.stringify(views)};`;
    },
    transform: async (code, id) => {
      const file = id.split("?")[0] ?? id;

      if (file === options.entry) {
        const out = await scope.run(injectStage, {
          input: { source: code, stage, wire, answers: answersModule },
        });
        if (out.kind === "noCapsules") {
          const text = `easel: no "capsules: [" in ${file}. Name the entry that makes the scope of the client.`;
          throw new Error(text);
        }

        return { code: out.source, map: null };
      }

      const input = { ...where, file, code, app: options.app, copy: options.copy };
      const stamped = scope.run(stampFile, { input });
      return stamped === null ? null : { code: stamped, map: null };
    },
    generateBundle(_output, bundle) {
      if (held.review === null) return;

      const chunks = Object.values(bundle).flatMap((one) =>
        one.type === "chunk"
          ? [
              {
                fileName: one.fileName,
                name: one.name,
                isEntry: one.isEntry,
                moduleIds: one.moduleIds,
                css: [...(one.viteMetadata?.importedCss ?? [])],
                imports: one.imports,
              },
            ]
          : [],
      );
      const record = scope.run(reviewRecord, { input: { chunks } });
      this.emitFile({ type: "asset", fileName: reviewFile, source: JSON.stringify(record) });
    },
    closeBundle: async () => {
      await scope.close();
    },
  };
}
