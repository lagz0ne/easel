import { operation } from "@tinkered/core";
import { z } from "zod";
import { type $ZodType, toJSONSchema } from "zod/v4/core";

type JsonSchema = Readonly<Record<string, unknown>>;

const jsonSchema = z.record(z.string(), z.unknown());

const deepest = 6;

const fixedTime = "2026-12-01T09:30:00.000Z";

const refStart = "#/$defs/";

export const baseChance = operation({
  label: "embed.baseChance",
  input: z.string(),
  run: (_, { input: text }) => {
    const hash = [...text].reduce(
      (all, char) => Math.imul(all ^ char.charCodeAt(0), 16777619) >>> 0,
      2166136261,
    );
    const mixed = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0;
    return (Math.imul(mixed ^ (mixed >>> 13), 3266489909) >>> 0) / 4294967296;
  },
});

export const baseResolve = operation({
  label: "embed.baseResolve",
  input: z.object({ root: jsonSchema, node: jsonSchema }),
  run: (_, { input: { root, node } }): JsonSchema => {
    const ref = node.$ref;
    if (typeof ref !== "string" || !ref.startsWith(refStart)) return node;

    const defs = jsonSchema.safeParse(root.$defs);
    const found = jsonSchema.safeParse(defs.success ? defs.data[ref.slice(refStart.length)] : null);
    return found.success ? found.data : {};
  },
});

export const baseChoose = operation({
  label: "embed.baseChoose",
  input: z.object({ node: jsonSchema, chance: z.number() }),
  run: (_, { input: { node, chance } }): JsonSchema | null => {
    const options = z.array(jsonSchema).safeParse(node.anyOf ?? node.oneOf);
    if (options.success) {
      const filled = options.data.filter((option) => option.type !== "null");
      const list = filled.length > 0 ? filled : options.data;
      return list[Math.floor(chance * list.length)] ?? {};
    }

    const parts = z.array(jsonSchema).safeParse(node.allOf);
    if (!parts.success) return null;

    const properties = Object.assign({}, ...parts.data.map((part) => part.properties));
    return Object.assign({}, ...parts.data, { properties });
  },
});

export const baseText = operation({
  label: "embed.baseText",
  input: z.object({ node: jsonSchema, key: z.string(), chance: z.number() }),
  run: (_, { input: { node, key, chance } }) => {
    const formats: Readonly<Record<string, string>> = {
      "date-time": fixedTime,
      date: fixedTime.slice(0, 10),
      time: fixedTime.slice(11, 19),
      email: `${key || "lan"}@example.com`,
      uri: "https://example.com/",
      url: "https://example.com/",
      uuid: "00000000-0000-4000-8000-000000000000",
    };
    const format = typeof node.format === "string" ? formats[node.format] : undefined;
    if (format !== undefined) return format;

    const name = key || "text";
    const least = typeof node.minLength === "number" ? node.minLength : 0;
    const tries = [
      `${name} ${1 + Math.floor(chance * 9)}`,
      name,
      `${name}.one`,
      "a",
      "a1",
      "A",
      "0",
    ];
    const padded = tries.map((one) => one.padEnd(least, "x"));
    if (typeof node.pattern !== "string") return padded[0];

    const pattern = new RegExp(node.pattern);
    return padded.find((one) => pattern.test(one)) ?? padded[0];
  },
});

export const baseNumber = operation({
  label: "embed.baseNumber",
  input: z.object({ node: jsonSchema, whole: z.boolean(), chance: z.number() }),
  run: (_, { input: { node, whole, chance } }) => {
    const above = typeof node.exclusiveMinimum === "number" ? node.exclusiveMinimum + 1 : 0;
    const below = typeof node.exclusiveMaximum === "number" ? node.exclusiveMaximum - 1 : undefined;
    const low = typeof node.minimum === "number" ? node.minimum : above;
    const high = typeof node.maximum === "number" ? node.maximum : (below ?? low + 100);

    const value = low + chance * (high - low);
    return whole ? Math.ceil(value) : Math.round(value * 100) / 100;
  },
});

export const baseType = operation({
  label: "embed.baseType",
  input: jsonSchema,
  run: (_, { input: node }) => {
    if (Array.isArray(node.type)) return String(node.type.find((one) => one !== "null") ?? "null");
    if (typeof node.type === "string") return node.type;

    return node.properties === undefined ? "null" : "object";
  },
});

export const baseLeaf = operation({
  label: "embed.baseLeaf",
  input: z.object({ node: jsonSchema, type: z.string(), key: z.string(), chance: z.number() }),
  depends: { baseText, baseNumber },
  run: ({ baseText, baseNumber }, { input: { node, type, key, chance } }): unknown => {
    if ("const" in node) return node.const;
    if (Array.isArray(node.enum)) return node.enum[Math.floor(chance * node.enum.length)];
    if (type === "string") return baseText.run({ input: { node, key, chance } });
    if (type === "integer" || type === "number") {
      return baseNumber.run({ input: { node, whole: type === "integer", chance } });
    }

    return type === "boolean" ? chance < 0.5 : null;
  },
});

const jobShape = z.object({
  node: jsonSchema,
  path: z.string(),
  key: z.string(),
  depth: z.number(),
});

type Job = z.infer<typeof jobShape>;

export const baseArray = operation({
  label: "embed.baseArray",
  input: jobShape,
  run: (_, { input: { node, path, key, depth } }) => {
    const least = typeof node.minItems === "number" ? node.minItems : 0;
    const most = typeof node.maxItems === "number" ? node.maxItems : 3;
    const count = depth >= deepest ? least : Math.min(most, Math.max(least, 2));

    const tuple = z.array(jsonSchema).safeParse(node.prefixItems);
    const items = jsonSchema.safeParse(node.items);
    const each = items.success ? items.data : {};
    const kids = tuple.success ? tuple.data : Array.from({ length: count }, () => each);

    const jobs = kids.map((child, index): Job => ({
      node: child,
      path: `${path}/${index}`,
      key,
      depth: depth + 1,
    }));
    return { value: [], jobs };
  },
});

export const baseObject = operation({
  label: "embed.baseObject",
  input: jobShape,
  run: (_, { input: { node, path, depth } }) => {
    const properties = jsonSchema.safeParse(node.properties);
    const fields = Object.entries(properties.success ? properties.data : {});

    const jobs = fields.map(([field, child]): Job => {
      const parsed = jsonSchema.safeParse(child);
      return {
        node: parsed.success ? parsed.data : {},
        path: `${path}/${field}`,
        key: field,
        depth: depth + 1,
      };
    });
    return { value: {}, jobs };
  },
});

export const baseStep = operation({
  label: "embed.baseStep",
  input: jobShape.extend({ seed: z.string() }),
  depends: { baseChance, baseType, baseLeaf, baseArray, baseObject },
  run: (deps, { input: { seed, ...job } }) => {
    const { node, path, key } = job;
    const chance = deps.baseChance.run({ input: `${seed}${path}` });
    const type = deps.baseType.run({ input: node });
    const fixed = "const" in node || Array.isArray(node.enum);
    if (!fixed && type === "array") return deps.baseArray.run({ input: job });
    if (!fixed && type === "object") return deps.baseObject.run({ input: job });

    const jobs: Job[] = [];
    return { value: deps.baseLeaf.run({ input: { node, type, key, chance } }), jobs };
  },
});

export const baseValue = operation({
  label: "embed.baseValue",
  input: z.object({ root: jsonSchema, seed: z.string() }),
  depends: { baseResolve, baseChoose, baseChance, baseStep },
  run: ({ baseResolve, baseChoose, baseChance, baseStep }, { input: { root, seed } }) => {
    const box: Record<string, unknown> = {};
    const stack: Array<Job & { holder: object; slot: string }> = [
      { node: root, path: "", key: "", depth: 0, holder: box, slot: "value" },
    ];
    for (let job = stack.pop(); job !== undefined; job = stack.pop()) {
      let node = baseResolve.run({ input: { root, node: job.node } });
      for (let turn = 0; turn < deepest; turn += 1) {
        const chance = baseChance.run({ input: `${seed}${job.path}#${turn}` });
        const chosen = baseChoose.run({ input: { node, chance } });
        if (chosen === null) break;

        node = baseResolve.run({ input: { root, node: chosen } });
      }

      const made = baseStep.run({ input: { ...job, node, seed } });
      Reflect.set(job.holder, job.slot, made.value);
      const holder = made.value;
      if (typeof holder !== "object" || holder === null) continue;

      stack.push(
        ...made.jobs.map((child) => ({
          ...child,
          holder,
          slot: child.path.slice(job.path.length + 1),
        })),
      );
    }

    return box.value;
  },
});

const standardOutput = z.custom<{
  "~standard": {
    validate: (value: unknown) => unknown;
    jsonSchema?: { output: (options: { target: string }) => Record<string, unknown> };
  };
}>();

const issueList = z.object({
  issues: z
    .array(z.object({ message: z.string(), path: z.array(z.unknown()).optional() }))
    .optional(),
  value: z.unknown().optional(),
});

const zodCore = z.custom<$ZodType>(
  (value) => typeof value === "object" && value !== null && "_zod" in value,
);

export const schemaOf = operation({
  label: "embed.schemaOf",
  input: standardOutput,
  run: (_, { input: output }) => {
    const converter = output["~standard"].jsonSchema;
    if (converter !== undefined) return converter.output({ target: "draft-2020-12" });

    const core = zodCore.safeParse(output);
    if (!core.success) return null;

    const root = toJSONSchema(core.data, {
      target: "draft-2020-12",
      unrepresentable: "any",
      io: "output",
    });
    return Object.fromEntries(Object.entries(root));
  },
});

export const contractBase = operation({
  label: "embed.contractBase",
  input: z.object({ address: z.string(), output: standardOutput }),
  depends: { baseValue, schemaOf },
  run: ({ baseValue, schemaOf }, { input: { address, output } }) => {
    const root = schemaOf.run({ input: output });
    if (root === null) return { kind: "noSchema" as const, address };

    const made = baseValue.run({ input: { root, seed: address } });
    const result = output["~standard"].validate(made);
    const checked = issueList.safeParse(result);
    if (result instanceof Promise || !checked.success) {
      return {
        kind: "unmade" as const,
        address,
        issues: ["the output schema checks values async"],
        draft: made,
      };
    }

    const issues = (checked.data.issues ?? []).map((issue) =>
      `${(issue.path ?? []).join(".")} ${issue.message}`.trim(),
    );
    if (issues.length > 0) return { kind: "unmade" as const, address, issues, draft: made };

    return { kind: "made" as const, address, value: checked.data.value };
  },
});
