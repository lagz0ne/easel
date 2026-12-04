import { operation } from "@tinkered/core";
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

export type Fixture<A extends { contracts: Readonly<Record<string, { output: unknown }>> }> = {
  api: A;
  answers: {
    [K in keyof A["contracts"]]?: Readonly<
      Record<string, Variant<OutputOf<A["contracts"][K]["output"]>>>
    >;
  };
};

export type Case = {
  route: string;
  answers: Readonly<Record<string, string>>;
  strict?: boolean;
  at?: string;
};

export type Layers = {
  fixtures: readonly unknown[];
  variants: Readonly<Record<string, string>>;
  strict?: boolean;
};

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

export const fixtureShape = z.object({
  api: apiShape,
  answers: z.record(z.string(), variantsShape),
});

export const caseShape = z.object({
  route: z.string(),
  answers: z.record(z.string(), z.string()),
  strict: z.boolean().optional(),
  at: z.iso.datetime({ offset: true }).optional(),
});

const issueList = z.object({
  issues: z
    .array(z.object({ message: z.string(), path: z.array(z.unknown()).optional() }))
    .optional(),
  value: z.unknown().optional(),
});

export const layerFind = operation({
  label: "embed.layerFind",
  input: z.object({ fixtures: z.array(z.unknown()), address: z.string() }),
  run: (_, { input: { fixtures, address } }) => {
    for (const raw of fixtures) {
      const fixture = fixtureShape.safeParse(raw);
      if (!fixture.success || !Object.hasOwn(fixture.data.api.contracts, address)) continue;

      const output = standardOutput.safeParse(fixture.data.api.contracts[address]?.output);
      if (!output.success) continue;

      return { output: output.data, variants: fixture.data.answers[address] ?? {} };
    }
    return null;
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
  input: z.object({ fixtures: z.array(z.string()), cases: z.record(z.string(), z.string()) }),
  run: (_, { input: { fixtures, cases } }) => {
    const names = Object.keys(cases).sort();
    const lines = [
      ...fixtures.map((path, index) => `import fixture${index} from ${JSON.stringify(path)};`),
      ...names.map((name, index) => `import case${index} from ${JSON.stringify(cases[name])};`),
      `const cases = { ${names.map((name, index) => `${JSON.stringify(name)}: case${index}`).join(", ")} };`,
      `const chosen = new URLSearchParams(globalThis.location?.search ?? "").get("easel-case") ?? ${JSON.stringify(names[0] ?? "")};`,
      "const shown = cases[chosen];",
      "const at = shown?.at === undefined ? NaN : Date.parse(shown.at);",
      "if (!Number.isNaN(at)) {",
      "  const RealDate = Date;",
      "  globalThis.Date = class extends RealDate {",
      "    constructor(...parts) { super(...(parts.length === 0 ? [at] : parts)); }",
      "    static now() { return at; }",
      "  };",
      "}",
      `export default { fixtures: [${fixtures.map((_, index) => `fixture${index}`).join(", ")}], variants: shown?.answers ?? {}, strict: shown?.strict === true };`,
      "",
    ];
    return lines.join("\n");
  },
});
