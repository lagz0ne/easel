import { stat, readFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { designLayers, itemStamps, stampSrc, stampViews } from "./walk.server";

export const optionTag = "option";

export const optionRecord = z.object({
  from: z.string().optional(),
  files: z.record(z.string(), z.string()),
  removed: z.array(z.string()).optional(),
});

const optionAt = z.object({ options: z.string(), option: z.string() });

export const optionRead = operation({
  label: "embed.optionRead",
  input: optionAt,
  run: async (_, { input: { options, option } }) => {
    const path = join(options, option, "option.json");
    const text = await readFile(path, "utf8").catch(() => {
      throw new Error(`easel/option: ${path} does not exist. Run: easel option new ${option}`);
    });
    return optionRecord.parse(JSON.parse(text));
  },
});

export const optionChain = operation({
  label: "embed.optionChain",
  input: optionAt,
  depends: { optionRead },
  run: async ({ optionRead }, { input: { options, option } }) => {
    const chain: Array<{ name: string; removed: string[] }> = [];
    let next: string | undefined = option;
    while (next !== undefined) {
      const name: string = next;
      if (chain.some((one) => one.name === name)) {
        const names = [...chain.map((one) => one.name), name].join(" -> ");
        throw new Error(`easel/option: the from of ${option} makes a loop: ${names}`);
      }

      const record = await optionRead.run({ input: { options, option: name } });
      chain.push({ name, removed: record.removed ?? [] });
      next = record.from;
    }

    return chain;
  },
});

export const fileExists = operation({
  label: "embed.fileExists",
  input: z.string(),
  run: (_, { input: path }) =>
    stat(path).then(
      (found) => found.isFile(),
      () => false,
    ),
});

export const optionPlace = operation({
  label: "embed.optionPlace",
  input: optionAt.extend({ root: z.string(), file: z.string() }),
  depends: { optionChain, fileExists },
  run: async ({ optionChain, fileExists }, { input: { root, options, option, file } }) => {
    const path = relative(root, file);
    for (const one of await optionChain.run({ input: { options, option } })) {
      if (one.removed.includes(path)) return { kind: "removed" as const, by: one.name };

      const shadow = join(options, one.name, path);
      if (await fileExists.run({ input: shadow })) return { kind: "shadow" as const, path: shadow };
    }

    return { kind: "repo" as const };
  },
});

export const optionRootPath = operation({
  label: "embed.optionRootPath",
  input: z.object({ root: z.string(), options: z.string(), file: z.string() }),
  run: (_, { input: { root, options, file } }) => {
    if (!file.startsWith(`${options}/`)) return file;

    const [, ...rest] = relative(options, file).split("/");
    return join(root, ...rest);
  },
});

export const optionAsked = operation({
  label: "embed.optionAsked",
  input: z.string().optional(),
  run: (_, { input: id }) => {
    const query = id?.split("?")[1];
    if (query === undefined) return null;

    return new URLSearchParams(query).get(optionTag);
  },
});

export const withoutOption = operation({
  label: "embed.withoutOption",
  input: z.string(),
  run: (_, { input: id }) => {
    const [path = id, query] = id.split("?");
    if (query === undefined) return id;

    const rest = new URLSearchParams(query);
    rest.delete(optionTag);
    const left = rest.toString();
    return left.length > 0 ? `${path}?${left}` : path;
  },
});

export const withOption = operation({
  label: "embed.withOption",
  input: z.object({ id: z.string(), option: z.string() }),
  run: (_, { input: { id, option } }) => {
    const [path = id, query] = id.split("?");
    const rest = new URLSearchParams(query ?? "");
    rest.set(optionTag, option);
    return `${path}?${rest.toString()}`;
  },
});

export const optionTarget = operation({
  label: "embed.optionTarget",
  input: z.object({
    plain: z.string(),
    from: z.string().optional(),
    root: z.string(),
    aliases: z.array(z.object({ find: z.string(), replacement: z.string() })),
  }),
  run: (_, { input: { plain, from, root, aliases } }) => {
    if (plain.startsWith(`${root}/`)) return plain;
    if (plain.startsWith(".")) return from === undefined ? null : resolve(dirname(from), plain);

    const hit = aliases.find((one) => plain === one.find || plain.startsWith(`${one.find}/`));
    return hit === undefined ? null : hit.replacement + plain.slice(hit.find.length);
  },
});

type Resolved = { id: string } | null;

const resolver = z.custom<(id: string, importer?: string) => Promise<Resolved>>(
  (value) => typeof value === "function",
);

const resolveInput = z.object({
  plain: z.string(),
  option: z.string(),
  root: z.string(),
  options: z.string(),
  aliases: z.array(z.object({ find: z.string(), replacement: z.string() })),
  resolve: resolver,
});

export const optionAdded = operation({
  label: "embed.optionAdded",
  input: resolveInput.extend({ from: z.string().optional() }),
  depends: { optionTarget, optionChain },
  run: async ({ optionTarget, optionChain }, { input }) => {
    const { plain, from, root, options, option, aliases } = input;
    const target = optionTarget.run({ input: { plain, from, root, aliases } });
    if (target === null || !target.startsWith(`${root}/`)) return null;

    for (const one of await optionChain.run({ input: { options, option } })) {
      const found = await input.resolve(join(options, one.name, relative(root, target)));
      if (found !== null) return found;
    }

    return null;
  },
});

export const optionShown = operation({
  label: "embed.optionShown",
  input: z.object({
    id: z.string(),
    from: z.string().optional(),
    option: z.string(),
    root: z.string(),
    options: z.string(),
  }),
  depends: { optionRootPath, optionPlace, withOption },
  run: async (deps, { input: { id, from, option, root, options } }) => {
    const [path = id] = id.split("?");
    const file = deps.optionRootPath.run({ input: { root, options, file: path } });
    if (!file.startsWith(`${root}/`) || file.includes("/node_modules/")) return id;

    const place = await deps.optionPlace.run({ input: { root, options, option, file } });
    if (place.kind === "removed") {
      const importer = relative(root, from ?? "");
      throw new Error(
        `easel/option-removed: the option ${option} removes ${relative(root, file)}, and ${importer} imports it. Change the importer in the option.`,
      );
    }

    const shown = place.kind === "shadow" ? place.path : file;
    return deps.withOption.run({ input: { id: `${shown}${id.slice(path.length)}`, option } });
  },
});

export const optionResolve = operation({
  label: "embed.optionResolve",
  input: resolveInput.extend({ importer: z.string().optional() }),
  depends: { optionRootPath, withoutOption, optionAdded, optionShown },
  run: async (deps, { input }) => {
    const { importer, plain, root, options, option } = input;
    const bare = importer === undefined ? undefined : deps.withoutOption.run({ input: importer });
    const file = bare?.split("?")[0];
    const from =
      file === undefined ? undefined : deps.optionRootPath.run({ input: { root, options, file } });
    const found =
      (await input.resolve(plain, from)) ??
      (await deps.optionAdded.run({ input: { ...input, from } }));
    if (found === null) return null;

    return deps.optionShown.run({ input: { id: found.id, from, option, root, options } });
  },
});

export const optionStale = operation({
  label: "embed.optionStale",
  input: z.object({ path: z.string(), options: z.string(), ids: z.array(z.string()) }),
  depends: { optionAsked },
  run: ({ optionAsked }, { input: { path, options, ids } }) => {
    if (!path.startsWith(`${options}/`)) return [];

    return ids.filter((id) => optionAsked.run({ input: id }) !== null);
  },
});

export const stampFile = operation({
  label: "embed.stampFile",
  input: z.object({
    file: z.string(),
    code: z.string(),
    app: z.string(),
    copy: z.string().optional(),
    root: z.string(),
    options: z.string(),
  }),
  depends: { stampViews, stampSrc, itemStamps, optionRootPath },
  run: (deps, { input: { file, code, app, copy, root, options } }) => {
    if (!file.endsWith(".tsx")) return null;

    if (copy !== undefined) {
      if (!file.startsWith(`${join(copy, "src")}/`)) return null;

      const input = { path: file, source: code, file: relative(copy, file) };
      const out = deps.stampViews.run({ input });
      return out.stamped > 0 ? out.source : null;
    }

    const real = deps.optionRootPath.run({ input: { root, options, file } });
    if (!real.startsWith(`${join(app, "src")}/`)) return null;

    const out = deps.stampSrc.run({
      input: { path: file, source: code, file: relative(app, real) },
    });
    const items = deps.itemStamps.run({ input: { source: code, path: relative(root, real) } });
    return out.stamped > 0 || items !== "" ? `${out.source}${items}` : null;
  },
});

export const optionHtml = operation({
  label: "embed.optionHtml",
  input: z.object({ html: z.string(), option: z.string() }),
  depends: { withOption },
  run: ({ withOption }, { input: { html, option } }) =>
    html.replace(
      /<script type="module" src="([^"]+)"/g,
      (_found, src: string) =>
        `<script type="module" src="${withOption.run({ input: { id: src, option } })}"`,
    ),
});

export const optionLayers = operation({
  label: "embed.optionLayers",
  input: optionAt.extend({ root: z.string(), design: z.string() }),
  depends: { designLayers, optionChain },
  run: async ({ designLayers, optionChain }, { input: { root, design, options, option } }) => {
    const base = await designLayers.run({ input: design });
    const chain = await optionChain.run({ input: { options, option } });
    const cases = { ...base.cases };
    const fixtures = [...base.fixtures];
    const names = new Set(fixtures.map((path) => path.slice(path.lastIndexOf("/") + 1)));
    for (const one of chain) {
      const own = await designLayers.run({
        input: join(options, one.name, relative(root, design)),
      });
      for (const [name, path] of Object.entries(own.cases)) cases[name] ??= path;
      for (const path of own.fixtures) {
        const name = path.slice(path.lastIndexOf("/") + 1);
        if (names.has(name)) continue;

        names.add(name);
        fixtures.push(path);
      }
    }

    return { fixtures, cases, annotations: base.annotations };
  },
});
