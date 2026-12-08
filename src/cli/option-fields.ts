import { basename, dirname, extname, join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";
import { type $ZodType, toJSONSchema } from "zod/v4/core";

import { optionGit } from "./option-git";

const schemaNode = z
  .object({
    type: z.union([z.string(), z.array(z.string())]).optional(),
    properties: z.record(z.string(), z.unknown()).optional(),
    items: z.unknown().optional(),
    oneOf: z.array(z.unknown()).optional(),
    anyOf: z.array(z.unknown()).optional(),
    const: z.unknown().optional(),
    enum: z.array(z.unknown()).optional(),
  })
  .loose();

const kindConst = z.object({ properties: z.object({ kind: z.object({ const: z.string() }) }) });

const fieldAt = z.object({ path: z.string(), node: z.unknown() });

const zodCore = z.custom<$ZodType>(
  (value) => typeof value === "object" && value !== null && "_zod" in value,
);

const contractMembers = z.record(
  z.string(),
  z.object({ input: zodCore.optional(), output: zodCore.optional() }).loose(),
);

const maxSteps = 5000;

export const fieldLeaf = operation({
  label: "cli.optionFieldLeaf",
  input: schemaNode,
  run: (_, { input: node }) => {
    if (node.const !== undefined) return JSON.stringify(node.const);
    if (node.enum !== undefined) return node.enum.map((one) => JSON.stringify(one)).join("|");

    return [node.type ?? "unknown"].flat().join("|");
  },
});

export const fieldVariants = operation({
  label: "cli.optionFieldVariants",
  input: z.object({ path: z.string(), variants: z.array(z.unknown()) }),
  run: (_, { input: { path, variants } }) =>
    variants.map((node) => {
      const kind = kindConst.safeParse(node);
      return {
        path: kind.success ? `${path}<${kind.data.properties.kind.const}>` : path,
        node,
      };
    }),
});

export const fieldStep = operation({
  label: "cli.optionFieldStep",
  input: fieldAt,
  depends: { fieldLeaf, fieldVariants },
  run: (deps, { input: { path, node } }) => {
    const parsed = schemaNode.safeParse(node);
    if (!parsed.success) return { leaves: [`${path}:unknown`], next: [] };

    const { properties, items, oneOf, anyOf } = parsed.data;
    const variants = oneOf ?? anyOf;
    if (variants !== undefined) {
      return { leaves: [], next: deps.fieldVariants.run({ input: { path, variants } }) };
    }

    if (properties !== undefined) {
      const next = Object.entries(properties).map(([key, one]) => ({
        path: `${path}.${key}`,
        node: one,
      }));
      return { leaves: [], next };
    }

    if (items !== undefined) return { leaves: [], next: [{ path: `${path}[]`, node: items }] };

    return { leaves: [`${path}:${deps.fieldLeaf.run({ input: parsed.data })}`], next: [] };
  },
});

export const fieldWalk = operation({
  label: "cli.optionFieldWalk",
  input: fieldAt,
  depends: { fieldStep },
  run: ({ fieldStep }, { input }) => {
    const leaves: string[] = [];
    const open = [input];
    for (let steps = 0, at = open.pop(); at !== undefined && steps < maxSteps; steps += 1) {
      const step = fieldStep.run({ input: at });
      leaves.push(...step.leaves);
      open.push(...step.next);
      at = open.pop();
    }

    return leaves;
  },
});

export const contractFieldSet = operation({
  label: "cli.optionContractFieldSet",
  input: z.string(),
  depends: { fieldWalk },
  run: async ({ fieldWalk }, { input: path }) => {
    const loaded = await import(path).then(
      (module: Record<string, unknown>) => ({
        kind: "read" as const,
        values: Object.values(module),
      }),
      (error: unknown) => ({ kind: "unread" as const, reason: String(error) }),
    );
    if (loaded.kind === "unread") return loaded;

    const lines = loaded.values.flatMap((value) => {
      const held = typeof value === "function" ? Reflect.get(value, "contracts") : undefined;
      const members = contractMembers.safeParse(held);
      if (!members.success) return [];

      return Object.entries(members.data).flatMap(([call, member]) =>
        (["input", "output"] as const).flatMap((io) => {
          const schema = member[io];
          if (schema === undefined) return [];

          const options = { target: "draft-2020-12", unrepresentable: "any", io } as const;
          const node = toJSONSchema(schema, options);
          return fieldWalk.run({ input: { path: `${call} ${io}`, node } });
        }),
      );
    });
    return { kind: "read" as const, lines: lines.sort() };
  },
});

export const contractFields = operation({
  label: "cli.optionContractFields",
  input: z.object({ kind: z.string(), before: z.string().nullable(), after: z.string() }),
  depends: { contractFieldSet },
  run: async ({ contractFieldSet }, { input: { kind, before, after } }) => {
    if (kind !== "data") return [];

    const none = { kind: "read" as const, lines: [] };
    const [was, now] = await Promise.all([
      before === null ? none : contractFieldSet.run({ input: before }),
      contractFieldSet.run({ input: after }),
    ]);
    if (was.kind === "unread") return [`fields: the contract of src does not load: ${was.reason}`];
    if (now.kind === "unread") return [`fields: the contract does not load: ${now.reason}`];
    if (was.lines.length + now.lines.length === 0) return ["fields: no rpc contract in this file"];

    const had = new Set(was.lines);
    const has = new Set(now.lines);
    return [
      ...now.lines.filter((line) => !had.has(line)).map((line) => `+ ${line}`),
      ...was.lines.filter((line) => !has.has(line)).map((line) => `- ${line}`),
    ];
  },
});

const transpiler = new Bun.Transpiler({ loader: "tsx" });

export const importsFile = operation({
  label: "cli.optionImportsFile",
  input: z.object({ from: z.string(), target: z.string() }),
  run: async (_, { input: { from, target } }) => {
    const imports = transpiler.scanImports(await Bun.file(from).text());
    return imports.some(({ path }) => {
      try {
        return Bun.resolveSync(path, dirname(from)) === target;
      } catch {
        return false;
      }
    });
  },
});

export const designUsers = operation({
  label: "cli.optionDesignUsers",
  input: z.object({ root: z.string(), path: z.string() }),
  depends: { optionGit, importsFile },
  run: async (deps, { input: { root, path } }) => {
    const stem = basename(path, extname(path));
    const args = ["grep", "-l", "-F", stem, "--", "*.ts", "*.tsx", "*.js", "*.jsx"];
    const found = await deps.optionGit.run({ input: { cwd: root, args } });

    const target = join(root, path);
    const candidates = found.text
      .split("\n")
      .filter(
        (one) => one.length > 0 && one !== path && !/(^|\/)design\/(options|\.easel)\//.test(one),
      );
    const checked = await Promise.all(
      candidates.map(async (one) => {
        const from = join(root, one);
        return (await deps.importsFile.run({ input: { from, target } })) ? [one] : [];
      }),
    );
    return checked.flat().sort();
  },
});

export const layerLines = operation({
  label: "cli.optionLayerLines",
  input: z.object({ root: z.string(), path: z.string() }),
  depends: { designUsers },
  run: async ({ designUsers }, { input }) => {
    const layer = /src\/ui\/(atoms|molecules|organisms|templates|tokens)\//.exec(input.path)?.[1];
    if (layer === undefined) return [];

    const users = await designUsers.run({ input });
    const head = `      design system, layer ${layer}`;
    return users.length === 0
      ? [`${head}: no file uses it`]
      : [`${head}: ${users.length} files use it`, ...users.map((one) => `        ${one}`)];
  },
});

const checkResult = z.object({ owed: z.array(z.string()) });

export const owedLines = operation({
  label: "cli.optionOwedLines",
  input: z.object({ options: z.string(), name: z.string() }),
  run: async (_, { input: { options, name } }) => {
    const saved = Bun.file(join(dirname(options), ".easel", "options", `${name}.json`));
    const result = (await saved.exists()) ? checkResult.safeParse(await saved.json()) : null;
    if (result === null || !result.success) {
      return [`owed: not known: run easel option check ${name}`];
    }

    const { owed } = result.data;
    return owed.length === 0
      ? ["owed (last check): none"]
      : [
          `owed (last check): ${owed.length} files outside the option that delivery must change`,
          ...owed.map((one) => `  ${one}`),
        ];
  },
});
