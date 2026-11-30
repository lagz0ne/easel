import { mkdir } from "node:fs/promises";
import { join } from "node:path";

import { createScope, operation } from "@tinkered/core";
import type { Operation } from "@tinkered/core";
import { z } from "zod";

import { deriveOf } from "@/map/source.server";
import type { Derived } from "@/map/source.server";
import { cellShape } from "@/map/units";

import { bundleScreen, stageScreen } from "./bundle.server";
import { findingText, framesOfLayout, stageCheck } from "./check";
import type { StageMember } from "./contract";
import { stageLayout, stageSkip } from "./layout";
import type { StageFinding } from "./layout";
import { membersOf } from "./members";
import { recordFrames, screenCall, worldShape } from "./record.server";

const unitShape = z.custom<Operation.Handle<unknown, unknown>>(
  (value) => typeof value === "object" && value !== null && "run" in value && "depends" in value,
);

export const appScreen = stageScreen.extend({ calls: z.array(screenCall).default([]) });

export type AppScreen = z.infer<typeof appScreen>;

export const stageApp = z.object({
  world: unitShape,
  screens: z.array(appScreen),
  roles: z.record(z.string(), z.string().nullable()),
  skip: z.array(stageSkip).default([]),
  layout: unitShape,
});

export type StageApp = z.infer<typeof stageApp>;

const errorText = z
  .unknown()
  .transform((error) => (error instanceof Error ? error.message : String(error)));

export const cellRefusal = operation({
  label: "stage.cellRefusal",
  input: cellShape,
  run: (_, { input: cell }) => {
    const parse = cell.parse;
    return (value: unknown): string | null => {
      if (parse === undefined) return null;

      if (typeof parse === "function") {
        try {
          parse(value);
          return null;
        } catch (error) {
          return errorText.parse(error);
        }
      }

      const result = parse["~standard"].validate(value);
      if (result instanceof Promise) return "the schema of the cell is async";
      return result.issues ? result.issues.map((issue) => issue.message).join("; ") : null;
    };
  },
});

export const deriveScreens = operation({
  label: "stage.deriveScreens",
  input: z.object({ root: z.string(), screens: z.array(appScreen) }),
  depends: { deriveOf },
  run: async ({ deriveOf }, { input: { root, screens } }) => {
    const found = await Promise.all(
      screens.map(async (screen) => ({
        screen,
        found: await deriveOf.run({ input: { root, label: screen.cell } }),
      })),
    );

    const derived: Array<{ screen: AppScreen; derived: Derived }> = [];
    const findings: StageFinding[] = [];
    for (const { screen, found: one } of found) {
      if (one.kind === "derived") {
        derived.push({ screen, derived: one.derived });
        continue;
      }

      findings.push({
        at: screen.name,
        rule: "stage/no-cell",
        what: `no cell ${screen.cell} in src/`,
        fix: "Give the label of a cell in src/, as in data({ label }).",
      });
    }
    return { derived, findings };
  },
});

export const layoutOf = operation({
  label: "stage.layoutOf",
  input: z.object({
    layout: unitShape,
    given: z.object({
      screens: z.array(z.object({ name: z.string(), states: z.array(z.string()) })),
      roles: z.array(z.string()),
    }),
  }),
  run: async (_, { input: { layout, given } }) => {
    const host = createScope();
    const made = stageLayout.safeParse(await host.run(layout, { input: given }));
    await host.close();
    if (made.success) return { kind: "layout", layout: made.data } as const;

    const what = made.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    const finding: StageFinding = {
      at: "layout",
      rule: "stage/layout",
      what: `the layout operation gave no layout: ${what}`,
      fix: "Return { pages: [{ name, sections: [{ name, frames }] }] } from the layout operation.",
    };
    return { kind: "refused", finding } as const;
  },
});

export const planStage = operation({
  label: "stage.plan",
  input: z.object({ root: z.string(), app: stageApp }),
  depends: { deriveScreens, cellRefusal, layoutOf, stageCheck },
  run: async (deps, { input: { root, app } }) => {
    const { derived, findings } = await deps.deriveScreens.run({
      input: { root, screens: app.screens },
    });
    if (findings.length) return { kind: "findings", findings } as const;

    const screens = derived.map((one) => ({
      name: one.screen.name,
      states: one.derived.map.states.map((state) => state.state),
    }));
    const roles = Object.keys(app.roles);
    const made = await deps.layoutOf.run({
      input: { layout: app.layout, given: { screens, roles } },
    });
    if (made.kind === "refused") {
      return { kind: "findings", findings: Array.of(made.finding) } as const;
    }

    const refusals = Object.fromEntries(
      derived.map((one) => [
        one.screen.name,
        deps.cellRefusal.run({ input: one.derived.cell.value }),
      ]),
    );
    const given = { layout: made.layout, screens, roles, skip: app.skip, refusals, lastKeys: null };
    const found = deps.stageCheck.run({ input: given });
    if (found.length) return { kind: "findings", findings: found } as const;
    return { kind: "planned", layout: made.layout, derived } as const;
  },
});

export const bundleScreens = operation({
  label: "stage.bundleScreens",
  input: z.object({
    root: z.string(),
    derived: z.custom<Array<{ screen: AppScreen; derived: Derived }>>(),
  }),
  depends: { bundleScreen },
  run: async ({ bundleScreen }, { input: { root, derived } }) => {
    const built = await Promise.all(
      derived.map((one) =>
        bundleScreen.run({ input: { root, screen: one.screen, derived: one.derived } }),
      ),
    );

    const findings: StageFinding[] = built.flatMap((one) =>
      one.kind === "failed"
        ? [
            {
              at: one.screen,
              rule: "stage/build" as const,
              what: `the view does not build: ${one.logs}`,
              fix: "Fix the view, its cell or its actions, then run the stage again.",
            },
          ]
        : [],
    );
    const modules = built.flatMap((one) => (one.kind === "built" ? [one] : []));
    const names = Object.fromEntries(modules.map((one) => [one.screen, one.name]));
    return { findings, names, modules: modules.map(({ name, code }) => ({ name, code })) };
  },
});

const worldFinding = z.string().transform((what): StageFinding => ({
  at: "world",
  rule: "stage/world",
  what,
  fix: "Fix the world operation: return { peer, headersOf }, with each operation of the product.",
}));

export const worldOf = operation({
  label: "stage.worldOf",
  input: unitShape,
  run: async (_, { input: world }) => {
    const host = createScope();
    const settled = await host.settle(world, { input: undefined });
    await host.close();

    if (settled.status === "failed") {
      const finding = worldFinding.parse(`the world failed: ${errorText.parse(settled.error)}`);
      return { kind: "failed", finding } as const;
    }
    const read = worldShape.safeParse(settled.status === "success" ? settled.value : null);
    if (read.success) return { kind: "world", world: read.data } as const;
    return {
      kind: "failed",
      finding: worldFinding.parse("the world gave no { peer, headersOf }"),
    } as const;
  },
});

export const answersOf = operation({
  label: "stage.answersOf",
  input: z.object({
    app: stageApp,
    layout: stageLayout,
    derived: z.custom<Array<{ screen: AppScreen; derived: Derived }>>(),
  }),
  depends: { worldOf, framesOfLayout, recordFrames },
  run: async (deps, { input: { app, layout, derived } }) => {
    const made = await deps.worldOf.run({ input: app.world });
    if (made.kind === "failed") {
      return { kind: "findings", findings: Array.of(made.finding) } as const;
    }

    const frames = deps.framesOfLayout.run({ input: layout });
    const calls = Object.fromEntries(derived.map((one) => [one.screen.name, one.screen.calls]));
    const samples = Object.fromEntries(
      derived.map((one) => [
        one.screen.name,
        Object.fromEntries(one.derived.map.states.map((state) => [state.state, state.sample])),
      ]),
    );
    const input = { world: made.world, frames, calls, roles: app.roles, samples };
    const answers = await deps.recordFrames.run({ input });
    await made.world.peer.close();
    return { kind: "answers", answers } as const;
  },
});

export const stageRun = operation({
  label: "stage.run",
  input: z.object({ root: z.string(), app: stageApp }),
  depends: { planStage, bundleScreens, answersOf, membersOf },
  run: async (deps, { input: { root, app } }) => {
    const plan = await deps.planStage.run({ input: { root, app } });
    if (plan.kind === "findings") return plan;

    const { layout, derived } = plan;
    const built = await deps.bundleScreens.run({ input: { root, derived } });
    if (built.findings.length) return { kind: "findings", findings: built.findings } as const;

    const recorded = await deps.answersOf.run({ input: { app, layout, derived } });
    if (recorded.kind === "findings") return recorded;

    const members = deps.membersOf.run({
      input: { layout, modules: built.names, answers: recorded.answers },
    });
    return { kind: "ready", members, modules: built.modules } as const;
  },
});

export const writeOut = operation({
  label: "stage.writeOut",
  input: z.object({
    out: z.string(),
    members: z.custom<StageMember[]>(),
    modules: z.array(z.object({ name: z.string(), code: z.string() })),
  }),
  run: async (_, { input: { out, members, modules } }) => {
    await mkdir(join(out, "m"), { recursive: true });
    await Promise.all(modules.map((one) => Bun.write(join(out, "m", one.name), one.code)));

    const names = modules.map((one) => one.name);
    await Bun.write(join(out, "stage.json"), JSON.stringify({ members, modules: names }));
    return names.length;
  },
});

const mainArgs = z.object({ out: z.string().min(1) });

export const stageMain = operation({
  label: "stage.main",
  input: z.object({ root: z.string(), app: stageApp, argv: z.array(z.string()) }),
  depends: { stageRun, findingText, writeOut },
  run: async (deps, { input: { root, app, argv } }) => {
    const at = argv.indexOf("--out");
    const args = mainArgs.safeParse({ out: at === -1 ? undefined : argv[at + 1] });
    if (!args.success) return { exit: 2, text: "Usage: bun cmds/stage.ts --out <dir>" } as const;

    const ran = await deps.stageRun.run({ input: { root, app } });
    if (ran.kind === "findings") {
      return { exit: 1, text: deps.findingText.run({ input: ran.findings }) } as const;
    }

    const { members, modules } = ran;
    const written = await deps.writeOut.run({ input: { out: args.data.out, members, modules } });
    const text = `stage check: OK\n${members.length} members, ${written} modules in ${args.data.out}`;
    return { exit: 0, text } as const;
  },
});
