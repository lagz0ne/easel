import { readFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import { createScope } from "@tinkered/core";
import type { Plugin } from "vite-plus";

import { canvasModule, canvasPage, canvasPath, canvasScript } from "./canvas.server";
import { layersModule } from "./layers";
import { saveSnapshot } from "./snapshot.server";
import { snapshotEvent } from "./stage";
import {
  designChange,
  designLayers,
  dropEarlyRpc,
  graphViews,
  injectStage,
  stampViews,
} from "./walk.server";

export type EaselViteOptions = { app: string; copy: string; entry: string };

const graphModule = "virtual:easel/graph";

const answersModule = "virtual:easel/answers";

const transportModule = "@tinkered/bun/client";

const canvasId = "\0virtual:easel/canvas";

export function easel(options: EaselViteOptions): Plugin {
  const scope = createScope();

  const stage = join(import.meta.dirname, "stage.ts");
  const wire = join(import.meta.dirname, "wire.ts");
  const client = join(import.meta.dirname, "client.ts");
  const canvas = join(import.meta.dirname, "canvas.tsx");
  const src = join(options.copy, "src");

  return {
    name: "easel",
    enforce: "pre",
    config: () => ({
      resolve: { dedupe: ["@tinkered/core", "@tinkered/react", "zod", "react", "react-dom"] },
    }),
    configureServer: (server) => {
      const design = dirname(options.copy);

      const layersChanged = (path: string) => {
        if (scope.run(designChange, { input: { design, path } }).kind === "other") return;

        for (const id of [`\0${answersModule}`, canvasId]) {
          const loaded = server.moduleGraph.getModuleById(id);
          if (loaded) server.moduleGraph.invalidateModule(loaded);
        }

        server.ws.send({ type: "full-reload" });
      };

      server.watcher.add([
        join(design, "fixtures"),
        join(design, "cases"),
        join(design, "annotations.json"),
      ]);
      server.watcher.on("add", layersChanged);
      server.watcher.on("unlink", layersChanged);

      server.httpServer?.on("upgrade", (request, socket) => {
        if (request.url?.startsWith("/rpc")) socket.destroy();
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
        const path = request.url?.split("?")[0];
        if (path !== canvasPath && path !== `${canvasPath}/`) return next();

        const page = scope.run(canvasPage);
        const html = await server.transformIndexHtml(canvasPath, page);
        response.setHeader("content-type", "text/html; charset=utf-8");
        response.end(html);
      });
    },
    transformIndexHtml: (html) => scope.run(dropEarlyRpc, { input: html }),
    resolveId: (id, importer) => {
      if (id === graphModule || id === answersModule) return `\0${id}`;
      if (id === canvasScript) return canvasId;
      if (id === transportModule && importer?.startsWith(options.copy)) return client;
      return null;
    },
    load: async (id) => {
      if (id === canvasId) {
        const files = await scope.run(designLayers, { input: dirname(options.copy) });
        const input = { canvas, cases: files.cases, annotations: files.annotations };
        return scope.run(canvasModule, { input });
      }

      if (id === `\0${answersModule}`) {
        const files = await scope.run(designLayers, { input: dirname(options.copy) });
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

      if (!file.startsWith(src) || !file.endsWith(".tsx")) return null;

      const input = { path: file, source: code, file: relative(options.copy, file) };
      const out = await scope.run(stampViews, { input });
      return out.stamped > 0 ? { code: out.source, map: null } : null;
    },
    closeBundle: async () => {
      await scope.close();
    },
  };
}
