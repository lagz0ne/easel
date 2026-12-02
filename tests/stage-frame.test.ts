import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { afterEach, beforeEach, expect, test } from "vite-plus/test";

import { ownerContracts } from "@/access/contract";
import { maps } from "@/live/screens";
import { deriveOf } from "@/map/source.server";
import { bundleScreen, cellEntry, frameEntrySource, plainEntry } from "@/stage/bundle.server";
import { stageReplies } from "@/stage/frame";
import { sha256Of } from "@/stage/hash";

import { provesNothingIn } from "./support/wait";

let scope: Scope.Handle;

beforeEach(async () => {
  scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
});

afterEach(async () => {
  await scope.close();
});

const root = join(import.meta.dirname, "..");

test("a stage frame answers each call with its recorded replies in order, then the decision of the stage, then the example, else never", async () => {
  const answer = {
    replies: {
      "browser.start": [
        { ok: true as const, value: { kind: "code", code: "AB12" } },
        { ok: false as const, kind: "link" as const, payload: null },
      ],
    },
  };
  const examples = {
    "browser.start": { ok: true as const, value: { kind: "slow" } },
    "users.me": { ok: true as const, value: { name: "ann" } },
  };
  const picked = { ok: true as const, value: { kind: "picked" } };
  const wait = (address: string) => (address === "login.start" ? Promise.resolve(picked) : null);
  const reply = scope.run(stageReplies, { input: { answer, examples, wait } });

  expect(await reply("login.start")).toEqual(picked);

  expect(await reply("browser.start")).toEqual({ ok: true, value: { kind: "code", code: "AB12" } });
  expect(await reply("browser.start")).toEqual({ ok: false, kind: "link", payload: null });
  expect(await reply("browser.start")).toEqual({ ok: true, value: { kind: "slow" } });
  expect(await reply("users.me")).toEqual({ ok: true, value: { name: "ann" } });

  const unknownCall = { answered: false };
  void reply("canvas.list").then(() => {
    unknownCall.answered = true;
  });
  await provesNothingIn("a reply to canvas.list", () => unknownCall.answered, 50);
});

test("the module of a screen is named by the hash of its code, and the same code gives the same name", async () => {
  const [entry] = maps;
  const found = await scope.run(deriveOf, { input: { root, label: entry.cell } });
  if (found.kind !== "derived") throw new Error(`no map of ${entry.cell}`);

  const screen = { name: entry.name, view: entry.view };
  const made = scope.run(cellEntry, { input: found.derived });
  expect(made).toMatchObject({ cell: { name: "signInStep" }, scope: null });
  expect(made.view.endsWith("src/home/home.tsx")).toBe(true);
  expect(made.actions.length).toBeGreaterThan(0);
  expect(Object.keys(made.examples).length).toBeGreaterThan(0);
  expect(Object.keys(made.choices)).toEqual(expect.arrayContaining(Object.keys(made.examples)));

  const one = await scope.run(bundleScreen, { input: { root, screen, entry: made } });
  if (one.kind !== "built") throw new Error(one.logs);

  expect(one.name).toBe(scope.run(sha256Of, { input: one.code }));
  expect(one.code).toContain("easel-stage");
  expect(one.code.startsWith('const style = document.createElement("style");')).toBe(true);

  const two = await scope.run(bundleScreen, { input: { root, screen, entry: made } });
  expect(two.kind === "built" && two.name).toBe(one.name);
}, 120_000);

test("a screen with no cell gets the answer kinds of the contracts that it names, so a click on it waits for the decision of the stage", () => {
  const screen = {
    name: "home",
    view: { name: "HomeShown", props: {}, file: "src/ia/frames.tsx" },
    scope: { name: "homeScope", file: "src/ia/frames.tsx" },
    contracts: [ownerContracts],
  };
  const made = scope.run(plainEntry, { input: { root, screen } });
  expect(made).toMatchObject({ cell: null, examples: {} });
  expect(made.choices["users.approve"]?.map((choice) => choice.kind)).toContain("approved");
  expect(made.choices["users.deny"]?.map((choice) => choice.kind)).toContain("denied");

  const bare = scope.run(plainEntry, {
    input: { root, screen: { ...screen, contracts: undefined } },
  });
  expect(bare.choices).toEqual({});
});

test("a frame entry takes the frame of the runner from the folder of the runner, so an app can keep the runner in a package", () => {
  const source = scope.run(frameEntrySource, {
    input: {
      root: "/app",
      view: { name: "Shown", props: {} },
      entry: {
        view: "/app/src/shown.tsx",
        cell: null,
        actions: [],
        scope: null,
        examples: {},
        choices: {},
      },
    },
  });

  expect(source).toContain(JSON.stringify(join(root, "src/stage/frame.tsx")));
  expect(source).toContain(JSON.stringify("/app/src/style.css"));
});

test("a screen whose view does not build gives failed, with the log", async () => {
  const [entry] = maps;
  const found = await scope.run(deriveOf, { input: { root, label: entry.cell } });
  if (found.kind !== "derived") throw new Error(`no map of ${entry.cell}`);

  const screen = { name: "broken", view: { name: "NoSuchView", props: {} } };
  const made = scope.run(cellEntry, { input: found.derived });
  const built = await scope.run(bundleScreen, { input: { root, screen, entry: made } });
  expect(built).toMatchObject({ kind: "failed", screen: "broken" });
}, 120_000);
