import { basename, dirname, extname, join, relative } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

const layerOrder = ["tokens", "atoms", "molecules", "organisms", "templates"] as const;

const transpiler = new Bun.Transpiler({ loader: "tsx" });

export const layerOf = operation({
  label: "cli.layerOf",
  input: z.string(),
  run: (_, { input: path }) => {
    const name = /^src\/ui\/([^/]+)\//.exec(path)?.[1] ?? "";
    const rank = layerOrder.findIndex((one) => one === name);
    return rank < 0 ? null : { name, rank };
  },
});

export const layerUses = operation({
  label: "cli.layerUses",
  input: z.object({ home: z.string(), file: z.string() }),
  run: async (_, { input: { home, file } }) => {
    const at = join(home, file);
    const text = await Bun.file(at).text();

    return transpiler.scanImports(text).flatMap(({ path }) => {
      const quoted = Math.max(text.indexOf(`"${path}"`), text.indexOf(`'${path}'`));
      const line = text.slice(0, quoted).split("\n").length;
      try {
        return [{ file: relative(home, Bun.resolveSync(path, dirname(at))), line }];
      } catch {
        return [];
      }
    });
  },
});

export const layerRead = operation({
  label: "cli.layerRead",
  input: z.string(),
  depends: { layerOf, layerUses },
  run: async (deps, { input: home }) => {
    const files = await Array.fromAsync(new Bun.Glob("src/ui/**/*.{ts,tsx}").scan({ cwd: home }));
    const items = files.filter((file) => !/\.(behavior|test)\.tsx?$/.test(file)).sort();

    return Promise.all(
      items.flatMap((file) => {
        const layer = deps.layerOf.run({ input: file });
        if (layer === null) {
          return [];
        }

        return [
          deps.layerUses.run({ input: { home, file } }).then((uses) => ({
            file,
            item: basename(file, extname(file)),
            layer,
            uses: uses.flatMap((use) => {
              const used = deps.layerOf.run({ input: use.file });
              return used === null
                ? []
                : [{ ...use, item: basename(use.file, extname(use.file)), layer: used }];
            }),
          })),
        ];
      }),
    );
  },
});

export const layerFindings = operation({
  label: "cli.layerFindings",
  input: z.string(),
  depends: { layerRead },
  run: async (deps, { input: home }) => {
    const items = await deps.layerRead.run({ input: home });

    return items.flatMap((one) =>
      one.uses
        .filter((use) => use.layer.rank > one.layer.rank)
        .map(
          (use) =>
            `${one.file}:${use.line} easel/layer ${one.item} (${one.layer.name}) uses ${use.item} (${use.layer.name})\n  fix: move ${one.item} to the layer ${use.layer.name} or higher, or move the use of ${use.item} out of ${one.item}`,
        ),
    );
  },
});
