import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";

import { createScope } from "@tinkered/core";
import type { Plugin } from "vite-plus";

import { dropEarlyRpc, graphViews, injectStage, stampViews } from "./walk.server";

export type EaselViteOptions = { app: string; copy: string; entry: string };

const graphModule = "virtual:easel/graph";

export function easel(options: EaselViteOptions): Plugin {
  const scope = createScope();
  const stage = join(import.meta.dirname, "stage.ts");
  const src = join(options.copy, "src");
  return {
    name: "easel",
    enforce: "pre",
    config: () => ({ resolve: { dedupe: ["@tinkered/core", "@tinkered/react"] } }),
    configureServer: (server) => {
      server.httpServer?.on("upgrade", (request, socket) => {
        if (request.url?.startsWith("/rpc")) socket.destroy();
      });
    },
    transformIndexHtml: (html) => scope.run(dropEarlyRpc, { input: html }),
    resolveId: (id) => (id === graphModule ? `\0${graphModule}` : null),
    load: async (id) => {
      if (id !== `\0${graphModule}`) return null;
      const graph = await readFile(join(options.app, "tinker.graph"), "utf8");
      const views = await scope.run(graphViews, { input: graph });
      return `export default ${JSON.stringify(views)};`;
    },
    transform: async (code, id) => {
      const file = id.split("?")[0] ?? id;

      if (file === options.entry) {
        const out = await scope.run(injectStage, { input: { source: code, stage } });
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
