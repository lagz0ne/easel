import { join, relative } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { caseShape, fixtureShape, layerAnswer, layerFind } from "@/embed/layers";
import { designLayers } from "@/embed/walk.server";

import { exits } from "./exit";
import { say } from "./output";

export const fixtureCommand = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("new"),
    area: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/, "an area name: lowercase words with - between them"),
    api: z
      .string()
      .regex(/^[^#\s]+#[A-Za-z_$][\w$]*$/, "<module>#<export>, as @/project/contract#projectApi"),
  }),
  z.object({ kind: z.literal("list") }),
  z.object({ kind: z.literal("check") }),
]);

export type FixtureCommand = z.infer<typeof fixtureCommand>;

export const fixtureLoad = operation({
  label: "cli.fixtureLoad",
  input: z.string(),
  depends: { designLayers },
  run: async ({ designLayers }, { input: design }) => {
    const files = await designLayers.run({ input: design });
    const fixtures = await Promise.all(
      files.fixtures.map(async (path) => {
        const loaded = fixtureShape.safeParse((await import(path)).default);
        return {
          path,
          text: await Bun.file(path).text(),
          fixture: loaded.success ? loaded.data : null,
        };
      }),
    );

    const cases = await Promise.all(
      Object.entries(files.cases).map(async ([name, path]) => {
        const loaded = caseShape.safeParse((await import(path)).default);
        return {
          name,
          path,
          text: await Bun.file(path).text(),
          shown: loaded.success ? loaded.data : null,
        };
      }),
    );
    return { fixtures, cases };
  },
});

export const fixtureLine = operation({
  label: "cli.fixtureLine",
  input: z.object({ text: z.string(), words: z.array(z.string()) }),
  run: (_, { input: { text, words } }) => {
    const at = words.reduce((from, word) => {
      const found = text.indexOf(word, from);
      return found < 0 ? from : found;
    }, 0);
    return text.slice(0, at).split("\n").length;
  },
});

const loadedFixture = z.object({
  path: z.string(),
  text: z.string(),
  fixture: fixtureShape.nullable(),
});

const loadedCase = z.object({
  name: z.string(),
  path: z.string(),
  text: z.string(),
  shown: caseShape.nullable(),
});

export const answerFindings = operation({
  label: "cli.fixtureAnswerFindings",
  input: z.object({
    file: z.string(),
    text: z.string(),
    fixture: fixtureShape,
    address: z.string(),
    named: z.array(z.string()),
  }),
  depends: { fixtureLine, layerAnswer, layerFind },
  run: (deps, { input: { file, text, fixture, address, named } }) => {
    const variants = fixture.answers[address] ?? {};
    const found = deps.layerFind.run({ input: { fixtures: [fixture], address } });
    const own = Object.keys(variants);
    const base = own.length === 0 || named.includes(`${address} base`);
    const names = base ? ["base", ...own] : own;
    if (found === null) {
      const line = deps.fixtureLine.run({ input: { text, words: [`"${address}"`] } });
      return {
        answers: names.length,
        findings: [`${file}:${line} easel/answer ${address} the api has no such address`],
      };
    }

    const findings = names.flatMap((name) => {
      const answered = deps.layerAnswer.run({
        input: { address, name, output: found.output, variants },
      });
      if (answered.kind !== "bad") return [];

      const line = deps.fixtureLine.run({ input: { text, words: [`"${address}"`, `${name}:`] } });
      return answered.issues.map((issue) => `${file}:${line} easel/answer ${address} ${issue}`);
    });
    return { answers: names.length, findings };
  },
});

export const fixtureFileFindings = operation({
  label: "cli.fixtureFileFindings",
  input: z.object({ home: z.string(), loaded: loadedFixture, named: z.array(z.string()) }),
  depends: { answerFindings },
  run: ({ answerFindings }, { input: { home, loaded, named } }) => {
    const file = relative(home, loaded.path);
    const { fixture, text } = loaded;
    if (fixture === null) {
      return {
        answers: 0,
        findings: [`${file}:1 easel/fixture its default export is not { api, answers }`],
      };
    }

    const each = Object.keys(fixture.answers).map((address) =>
      answerFindings.run({ input: { file, text, fixture, address, named } }),
    );
    return {
      answers: each.reduce((all, one) => all + one.answers, 0),
      findings: each.flatMap((one) => one.findings),
    };
  },
});

export const caseFindings = operation({
  label: "cli.fixtureCaseFindings",
  input: z.object({ home: z.string(), loaded: loadedCase, fixtures: z.array(fixtureShape) }),
  depends: { fixtureLine, layerFind },
  run: ({ fixtureLine, layerFind }, { input: { home, loaded, fixtures } }) => {
    const file = relative(home, loaded.path);
    const { shown, text, name } = loaded;
    if (shown === null) {
      return [`${file}:1 easel/case its default export is not { route, answers }`];
    }

    const named = Object.entries(shown.answers).flatMap(([address, answer]) =>
      (typeof answer === "string" ? [answer] : answer.map((rule) => rule.use)).map(
        (variant) => [address, variant] as const,
      ),
    );

    return named.flatMap(([address, variant]) => {
      const found = layerFind.run({ input: { fixtures, address } });
      const known =
        variant === "base" || (found !== null && Object.hasOwn(found.variants, variant));
      if (known) return [];

      const line = fixtureLine.run({ input: { text, words: [`"${address}"`] } });
      return [`${file}:${line} easel/case ${name}: ${address} has no variant ${variant}`];
    });
  },
});

export const fixtureFindings = operation({
  label: "cli.fixtureFindings",
  input: z.string(),
  depends: { fixtureLoad, fixtureFileFindings, caseFindings },
  run: async (deps, { input: home }) => {
    const { fixtures, cases } = await deps.fixtureLoad.run({ input: join(home, "design") });
    const named = cases.flatMap(({ shown }) =>
      Object.entries(shown?.answers ?? {}).flatMap(([address, answer]) =>
        (typeof answer === "string" ? [answer] : answer.map((rule) => rule.use)).map(
          (variant) => `${address} ${variant}`,
        ),
      ),
    );

    const each = fixtures.map((loaded) =>
      deps.fixtureFileFindings.run({ input: { home, loaded, named } }),
    );

    const all = fixtures.flatMap((one) => (one.fixture === null ? [] : [one.fixture]));
    const caseLines = cases.flatMap((loaded) =>
      deps.caseFindings.run({ input: { home, loaded, fixtures: all } }),
    );

    const answers = each.reduce((total, one) => total + one.answers, 0);
    const findings = [...each.flatMap((one) => one.findings), ...caseLines];
    return { fixtures: fixtures.length, cases: cases.length, answers, findings };
  },
});

export const fixtureCheck = operation({
  label: "cli.fixtureCheck",
  input: z.string(),
  depends: { fixtureFindings, say },
  run: async ({ fixtureFindings, say }, { input: home }) => {
    const found = await fixtureFindings.run({ input: home });
    const head = `fixture check: ${found.fixtures} fixtures, ${found.cases} cases, ${found.answers} answers, ${found.findings.length} bad`;
    const text = [head, ...found.findings].join("\n");
    say.run({ input: { json: found, text, error: found.findings.length > 0 } });

    return found.findings.length > 0 ? exits.no : exits.ok;
  },
});

export const fixtureList = operation({
  label: "cli.fixtureList",
  input: z.string(),
  depends: { fixtureLoad, say },
  run: async ({ fixtureLoad, say }, { input: home }) => {
    const { fixtures, cases } = await fixtureLoad.run({ input: join(home, "design") });
    const fixtureRows = fixtures.flatMap(({ path, fixture }) =>
      Object.entries(fixture?.answers ?? {}).map(([address, variants]) => ({
        file: relative(home, path),
        address,
        variants: ["base", ...Object.keys(variants)],
      })),
    );
    const caseRows = cases.map(({ name, shown }) => ({
      name,
      route: shown?.route ?? "?",
      answers: shown?.answers ?? {},
    }));

    const lines = [
      ...fixtureRows.map((row) => `${row.file}  ${row.address}  ${row.variants.join(" ")}`),
      ...caseRows.map(
        (row) => `case ${row.name}  ${row.route}  ${Object.keys(row.answers).length} answers`,
      ),
    ];
    const text =
      lines.length > 0
        ? lines.join("\n")
        : "no fixtures and no cases in design/. Run easel fixture new.";
    say.run({ input: { json: { fixtures: fixtureRows, cases: caseRows }, text } });
    return exits.ok;
  },
});

export const fixtureNew = operation({
  label: "cli.fixtureNew",
  input: z.object({ home: z.string(), area: z.string(), api: z.string() }),
  depends: { say },
  run: async ({ say }, { input: { home, area, api } }) => {
    const path = join(home, "design", "fixtures", `${area}.ts`);
    const file = relative(home, path);
    if (await Bun.file(path).exists()) {
      say.run({
        input: {
          json: { exists: file },
          text: `fixture new: ${file} is there. Edit it.`,
          error: true,
        },
      });
      return exits.no;
    }

    const [module, name] = api.split("#");
    const lines = [
      'import type { Fixture } from "easel/embed";',
      "",
      `import { ${name} } from ${JSON.stringify(module)};`,
      "",
      `export default { api: ${name}, answers: {} } satisfies Fixture<typeof ${name}>;`,
      "",
    ];
    await Bun.write(path, lines.join("\n"));
    say.run({ input: { json: { file }, text: `fixture new: ${file}` } });
    return exits.ok;
  },
});
