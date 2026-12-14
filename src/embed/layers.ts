import { operation } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { z } from "zod";

import { contractBase } from "./base";

type OutputOf<S> = S extends { "~standard": { types?: infer T } }
  ? NonNullable<T> extends { output: infer O }
    ? O
    : unknown
  : unknown;

export const faultKinds = z.enum([
  "refused",
  "failed",
  "invalid",
  "encode",
  "decode",
  "missing",
  "link",
]);

export type Fault = { kind: z.infer<typeof faultKinds>; payload?: unknown };

export type Variant<T> = { from?: string; set: (value: T) => T } | { fault: Fault };

export type PageMeta = { title?: string; order?: number };

export type Fixture<A extends { contracts: Readonly<Record<string, { output: unknown }>> }> = {
  api: A;
  answers: {
    [K in keyof A["contracts"]]?: Readonly<
      Record<string, Variant<OutputOf<A["contracts"][K]["output"]>>>
    >;
  };
};

type BoardAnswers<C> = {
  [K in keyof C & string as C[K] extends { of: unknown } ? `${K}.ask` : K]?: Readonly<
    Record<string, Variant<C[K] extends { initial: infer T } ? T : never>>
  >;
};

export type BoardFixture<C> = { cells: C; answers: BoardAnswers<C> };

export type Viewport = `${number}x${number}`;

export type ActStep = { click: string; on?: "wide" | "phone" };

export const actStep = z.object({
  click: z.string().min(1),
  on: z.enum(["wide", "phone"]).optional(),
});

export type AnswerRule = { when?: Readonly<Record<string, unknown>>; use: string };

export type CaseAnswer = string | readonly AnswerRule[];

export type Case = {
  route: string;
  answers: Readonly<Record<string, CaseAnswer>>;
  strict?: boolean;
  at?: string;
  widths?: readonly Viewport[];
  presets?: readonly Scope.Preset[];
  act?: readonly ActStep[];
};

export type Layers = {
  fixtures: readonly unknown[];
  variants: Readonly<Record<string, CaseAnswer>>;
  strict?: boolean;
  presets?: readonly Scope.Preset[];
};

const anyRecord = z.record(z.string(), z.unknown());

export const caseAnswer = z.union([
  z.string(),
  z.array(z.object({ when: anyRecord.optional(), use: z.string() })).readonly(),
]);

const standardOutput = z.custom<{
  "~standard": {
    validate: (value: unknown) => unknown;
    jsonSchema?: { output: (options: { target: string }) => Record<string, unknown> };
  };
}>((value) => typeof value === "object" && value !== null && "~standard" in value);

const variantShape = z.union([
  z.object({
    from: z.string().optional(),
    set: z.custom<(value: unknown) => unknown>((value) => typeof value === "function"),
  }),
  z.object({ fault: z.object({ kind: faultKinds, payload: z.unknown().optional() }) }),
]);

const variantsShape = z.record(z.string(), variantShape);

const apiShape = z.custom<{ contracts: Readonly<Record<string, { output: unknown }>> }>(
  (value) =>
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    "contracts" in value,
);

const cellShape = z.custom<{ mode: string; parse: unknown; keyed?: { parse?: unknown } }>(
  (value) =>
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    "mode" in value &&
    "parse" in value,
);

const zodSchema = z.custom<z.core.$ZodType>(
  (value) => typeof value === "object" && value !== null && "_zod" in value,
);

export const fixtureShape = z.union([
  z.object({ api: apiShape, answers: z.record(z.string(), variantsShape) }),
  z.object({
    cells: z.record(z.string(), cellShape),
    answers: z.record(z.string(), variantsShape),
  }),
]);

export const caseShape = z.object({
  route: z.string(),
  answers: z.record(z.string(), caseAnswer),
  strict: z.boolean().optional(),
  at: z.iso.datetime({ offset: true }).optional(),
  act: z.array(actStep).optional(),
  presets: z
    .array(z.custom<Scope.Preset>((value) => typeof value === "object" && value !== null))
    .optional(),
  widths: z
    .array(
      z.custom<Viewport>((value) => typeof value === "string" && /^[1-9]\d*x[1-9]\d*$/.test(value)),
    )
    .optional(),
});

const issueList = z.object({
  issues: z
    .array(z.object({ message: z.string(), path: z.array(z.unknown()).optional() }))
    .optional(),
  value: z.unknown().optional(),
});

export const layerCellSchema = operation({
  label: "embed.layerCellSchema",
  input: z.object({ cells: z.record(z.string(), cellShape), address: z.string() }),
  run: (_, { input: { cells, address } }) => {
    const keyed = address.endsWith(".ask");
    const key = keyed ? address.slice(0, -".ask".length) : address;
    const cell = Object.hasOwn(cells, key) ? cells[key] : undefined;
    if (cell === undefined || (cell.mode === "keyed") !== keyed) return null;

    return { keyed, schema: keyed ? cell.keyed?.parse : cell.parse };
  },
});

export const layerCellOutput = operation({
  label: "embed.layerCellOutput",
  input: z.object({ cells: z.record(z.string(), cellShape), address: z.string() }),
  depends: { layerCellSchema },
  run: ({ layerCellSchema }, { input }) => {
    const found = layerCellSchema.run({ input });
    if (found === null) return null;

    const parse = zodSchema.safeParse(found.schema);
    const shape = parse.success ? parse.data : z.unknown();
    return found.keyed ? z.array(shape) : shape;
  },
});

export const layerOutput = operation({
  label: "embed.layerOutput",
  input: z.object({ fixture: fixtureShape, address: z.string() }),
  depends: { layerCellOutput },
  run: ({ layerCellOutput }, { input: { fixture, address } }) => {
    if ("cells" in fixture) {
      return layerCellOutput.run({ input: { cells: fixture.cells, address } });
    }

    const contracts = fixture.api.contracts;
    return Object.hasOwn(contracts, address) ? contracts[address]?.output : null;
  },
});

export const layerFind = operation({
  label: "embed.layerFind",
  input: z.object({ fixtures: z.array(z.unknown()), address: z.string() }),
  depends: { layerOutput },
  run: ({ layerOutput }, { input: { fixtures, address } }) => {
    for (const raw of fixtures) {
      const fixture = fixtureShape.safeParse(raw);
      if (!fixture.success) continue;

      const found = layerOutput.run({ input: { fixture: fixture.data, address } });
      const output = standardOutput.safeParse(found);
      if (!output.success) continue;

      return { output: output.data, variants: fixture.data.answers[address] ?? {} };
    }
    return null;
  },
});

export const layerMatch = operation({
  label: "embed.layerMatch",
  input: z.object({ when: anyRecord, input: z.unknown() }),
  run: (_, { input: { when, input } }) => {
    const pairs: [unknown, unknown][] = [[when, input]];

    for (let pair = pairs.pop(); pair !== undefined; pair = pairs.pop()) {
      const [want, got] = pair;
      const wanted = anyRecord.safeParse(want);
      const given = anyRecord.safeParse(got);
      if (!wanted.success) {
        if (JSON.stringify(want) !== JSON.stringify(got)) return false;
        continue;
      }

      if (!given.success) return false;

      for (const [key, value] of Object.entries(wanted.data)) pairs.push([value, given.data[key]]);
    }

    return true;
  },
});

export const layerPick = operation({
  label: "embed.layerPick",
  input: z.object({ answer: caseAnswer.optional(), input: z.unknown() }),
  depends: { layerMatch },
  run: ({ layerMatch }, { input: { answer, input } }) => {
    if (answer === undefined) return "base";
    if (typeof answer === "string") return answer;

    const rule = answer.find(
      (one) => one.when === undefined || layerMatch.run({ input: { when: one.when, input } }),
    );
    return rule?.use ?? "base";
  },
});

export const layerChain = operation({
  label: "embed.layerChain",
  input: z.object({ variants: variantsShape, name: z.string() }),
  run: (_, { input: { variants, name } }) => {
    const names: string[] = [];
    for (let current = name; current !== "base";) {
      if (names.includes(current)) return { kind: "loop" as const, name: current };

      const variant = variants[current];
      if (variant === undefined) return { kind: "unknown" as const, name: current };

      names.unshift(current);
      current = "from" in variant ? (variant.from ?? "base") : "base";
    }
    return { kind: "chain" as const, names };
  },
});

export const layerStart = operation({
  label: "embed.layerStart",
  input: z.object({ address: z.string(), output: standardOutput, layered: z.boolean() }),
  depends: { contractBase },
  run: ({ contractBase }, { input: { address, output, layered } }) => {
    const base = contractBase.run({ input: { address, output } });
    if (base.kind === "made") return { kind: "start" as const, value: base.value };
    if (base.kind === "unmade" && layered) return { kind: "start" as const, value: base.draft };

    const issues = base.kind === "unmade" ? base.issues : ["no JSON schema"];
    return { kind: "bad" as const, address, issues };
  },
});

export const layerCheck = operation({
  label: "embed.layerCheck",
  input: z.object({
    address: z.string(),
    name: z.string(),
    output: standardOutput,
    value: z.unknown(),
  }),
  run: (_, { input: { address, name, output, value } }) => {
    const result = output["~standard"].validate(value);
    const checked = issueList.safeParse(result);
    const found = checked.success ? (checked.data.issues ?? []) : [];
    const issues = found.map((issue) =>
      `${name} ${(issue.path ?? []).join(".")} ${issue.message}`.trim(),
    );
    if (result instanceof Promise || !checked.success || issues.length > 0) {
      return { kind: "bad" as const, address, issues };
    }

    return { kind: "answer" as const, value: checked.data.value };
  },
});

export const layerAnswer = operation({
  label: "embed.layerAnswer",
  input: z.object({
    address: z.string(),
    output: standardOutput,
    variants: variantsShape,
    name: z.string(),
  }),
  depends: { layerChain, layerStart, layerCheck },
  run: (deps, { input: { address, output, variants, name } }) => {
    const named = variants[name];
    if (named !== undefined && "fault" in named) {
      return { kind: "fault" as const, address, fault: named.fault };
    }

    const chain = deps.layerChain.run({ input: { variants, name } });
    if (chain.kind !== "chain") {
      return { kind: "bad" as const, address, issues: [`variant ${chain.name}: ${chain.kind}`] };
    }

    const layered = chain.names.length > 0;
    const start = deps.layerStart.run({ input: { address, output, layered } });
    if (start.kind === "bad") return start;

    const value = chain.names.reduce((all, one) => {
      const step = variants[one];
      return step !== undefined && "set" in step ? step.set(all) : all;
    }, start.value);
    return deps.layerCheck.run({ input: { address, name, output, value } });
  },
});

export const layersModule = operation({
  label: "embed.layersModule",
  input: z.object({
    fixtures: z.array(z.string()),
    cases: z.record(z.string(), z.string()),
    annotations: z.string().nullable(),
  }),
  run: (_, { input: { fixtures, cases, annotations } }) => {
    const names = Object.keys(cases).sort();
    const notes =
      annotations === null
        ? "const annotations = [];"
        : `import annotations from ${JSON.stringify(annotations)};`;
    const lines = [
      notes,
      ...fixtures.map((path, index) => `import fixture${index} from ${JSON.stringify(path)};`),
      ...names.map((name, index) => `import case${index} from ${JSON.stringify(cases[name])};`),
      `const cases = { ${names.map((name, index) => `${JSON.stringify(name)}: case${index}`).join(", ")} };`,
      'const asked = new URLSearchParams(globalThis.location?.search ?? "").get("easel-case");',
      'const kept = /^easel-case:(.+)$/.exec(String(globalThis.name ?? ""))?.[1] ?? null;',
      'if (asked !== null) globalThis.name = "easel-case:" + asked;',
      `const chosen = asked ?? kept ?? ${JSON.stringify(names[0] ?? "")};`,
      "const shown = cases[chosen];",
      "const at = shown?.at === undefined ? NaN : Date.parse(shown.at);",
      "if (!Number.isNaN(at)) {",
      "  const RealDate = Date;",
      "  globalThis.Date = class extends RealDate {",
      "    constructor(...parts) { super(...(parts.length === 0 ? [at] : parts)); }",
      "    static now() { return at; }",
      "  };",
      "}",
      `export default { case: asked ?? kept ?? "", fixtures: [${fixtures.map((_, index) => `fixture${index}`).join(", ")}], variants: shown?.answers ?? {}, strict: shown?.strict === true, presets: shown?.presets ?? [], act: shown?.act ?? [], marks: annotations.map((one) => one.id) };`,
      "",
    ];
    return lines.join("\n");
  },
});
