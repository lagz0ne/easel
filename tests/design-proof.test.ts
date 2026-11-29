import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterAll, expect, test } from "vite-plus/test";

import { designProof } from "@/design-proof/run.server";
import { NOT_SHOWN } from "@/design-proof/tables";
import { liveName } from "@/live/plan";
import { screens, takeKeys } from "@/live/screens";
import { liveStatusHtml } from "@/live/status";
import type { LiveStatus } from "@/live/status";

import { badLines } from "./design-proof/bad-lines";
import { callCount, fakeEasel } from "./design-proof/fake-easel";
import type { FakeEasel } from "./design-proof/fake-easel";
import { badEasel, cleanEasel, epicsMd, liveFrames } from "./design-proof/fixture";

type Cmd = typeof import("../cmds/design-proof");

const cmd: Cmd = await import(new URL("../cmds/design-proof.ts", import.meta.url).href);

const folder = mkdtempSync(join(tmpdir(), "design-proof-"));
const home = join(folder, "home");
const nobody = join(folder, "nobody");
const stranger = join(folder, "stranger");
const cwd = join(folder, "repo");
const epics = join(cwd, "docs/epics.md");

mkdirSync(join(home, "easel"), { recursive: true });
mkdirSync(join(stranger, "easel"), { recursive: true });
mkdirSync(nobody);
mkdirSync(join(cwd, "docs"), { recursive: true });
writeFileSync(epics, epicsMd);

const state: { now: FakeEasel } = { now: { canvases: {}, requests: [], parts: [], build: 1 } };
const server = fakeEasel(state);
const origin = server.url.origin;

const hosts = (user: boolean) => ({
  default: origin,
  hosts: user ? { [origin]: { user: { name: "tester", token: "t" } } } : {},
});

writeFileSync(join(home, "easel/hosts.json"), JSON.stringify(hosts(true)));
writeFileSync(join(stranger, "easel/hosts.json"), JSON.stringify(hosts(false)));

const said: Array<string> = [];
const output = { write: (text: string) => said.push(text) };

const scopeOf = async (configHome: string, epicsPath = epics) =>
  createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      designProof({ output, home: configHome, epics: epicsPath }),
    ],
  }).ready;

const scope = await scopeOf(home);

afterAll(async () => {
  await scope.close();
  await server.stop();
  rmSync(folder, { recursive: true, force: true });
});

const statusOf = (status: LiveStatus) => scope.run(liveStatusHtml, { input: status });

const liveNames = screens.flatMap((s) =>
  takeKeys.map((take) =>
    scope.run(liveName, { input: { role: "live", design: s.design.name, take } }),
  ),
);

const goodStatus = statusOf({
  build: 7,
  commit: "abc",
  designs: {},
  takes: [{ screen: "requests", take: "desktop light", word: "same", after: 7, before: null }],
  values: [
    { screen: "requests", take: "desktop light", colors: ["#111111"], sizes: [], fonts: [] },
  ],
  findings: [],
});

const badStatus = statusOf({
  build: 5,
  commit: "abc",
  designs: {},
  takes: [
    { screen: "requests", take: "desktop light", word: "differs", after: 5, before: 4 },
    {
      screen: "accepted",
      take: "phone dark",
      word: "failed",
      after: null,
      before: null,
      why: "no page",
    },
  ],
  values: [
    {
      screen: "requests",
      take: "desktop light",
      colors: ["#abcdef"],
      sizes: [],
      fonts: [],
      where: { "#abcdef": "a button" },
    },
  ],
  findings: [],
});

const linesOf = () => said.join("").split("\n");

const runOn = async (now: FakeEasel) => {
  state.now = now;
  said.length = 0;
  return scope.run(designProof.designProofRun);
};

const mainOn = async (now: FakeEasel, args: Array<string>, configHome = home) => {
  state.now = now;
  const out: Array<string> = [];
  const err: Array<string> = [];
  const codes: Array<number> = [];

  const stop = new AbortController();
  const started = await cmd.default({
    env: { EASEL_CONFIG_HOME: configHome },
    args,
    cwd,
    signal: stop.signal,
    stdout: { write: (text: string) => out.push(text) },
    stderr: { write: (text: string) => err.push(text) },
    exit: (code) => {
      codes.push(code);
      stop.abort();
    },
  });
  await started.closed;
  return { out: out.join(""), err: err.join(""), codes };
};

test("a clean easel: each check passes, and the last line is the OK line", async () => {
  const proved = await runOn(cleanEasel(liveFrames(liveNames, goodStatus)));
  expect(proved).toEqual({ kind: "proven" });
  expect(linesOf()).toEqual([
    `easel: ${origin} as tester`,
    "",
    "scope: 1 E3 frames, 3 E4 frames, 1 E8 kit frames, 2 system frames, 1 frames that ask for sign-off; 6 drafts not checked",
    "",
    "live: the page Live has build 7, the site serves build 7",
    "parts: each copy of a part on product shows one revision. The frames are read as a tab shows them: each linked copy has the part of the current kit version (SPEC-pieces-base, V5).",
    "",
    "trace: 3 of 4 E3 and E4 IDs show on a state; 20 are proven elsewhere",
    "  N1: Leave a comment",
    "  S1: Share a link",
    "  S2: Share a link",
    ...Object.entries(NOT_SHOWN).map(([id, why]) => `  ${id}: (elsewhere) ${why}`),
    "",
    "design proof: OK",
    "",
  ]);
});

test("an easel with faults: each rule gives its finding, and the last line counts them", async () => {
  const proved = await runOn(badEasel(badStatus));
  expect(proved).toMatchObject({ kind: "findings" });
  const lines = linesOf();
  const findings = lines.filter((line) => / [A-Z]+\d* /.test(line) && !line.startsWith(" "));
  const rules = new Set(findings.map((line) => line.split(" ")[1]));
  for (const rule of ["IO", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8", "S9", "S10"]) {
    expect(rules).toContain(rule);
  }
  for (const rule of ["S11", "S12", "S13", "S14", "T1", "R1", "R2", "R3", "R4", "R5", "R6"]) {
    expect(rules).toContain(rule);
  }
  for (const rule of ["K8", "V1", "V2", "V6"]) expect(rules).toContain(rule);

  expect(lines).toContain("product V1 the page Live has build 5, the site serves build 6");
  expect(lines).toContain("e4-bad S6 Popover has 2 primary buttons");
  expect(lines).toContain(
    "e8-low K8 light: foreground on background is 1.61:1, needs 4.5:1 (text on --background)",
  );
  expect(lines).toContain("design-system S14 --e-text on --e-bg (light) is 4.48:1, under 4.5:1");
  expect(lines).toContain(
    "parts: copies of a part differ: Button (2 copies). The frames are read as a tab shows them: each linked copy has the part of the current kit version (SPEC-pieces-base, V5).",
  );
  expect(lines.at(-2)).toBe(
    `design proof: ${proved.kind === "findings" ? proved.lines : 0} findings. Fix each in easel or in the code, then run it again.`,
  );
});

test("an easel with faults gives the same lines as the old script, line for line", async () => {
  const proved = await runOn(badEasel(badStatus));
  expect(proved).toEqual({ kind: "findings", lines: 101 });
  expect(linesOf()).toEqual(badLines(origin));
});

test("the epics file comes from the scope, and a missing file stops the proof", async () => {
  const missing = join(folder, "no-epics.md");
  const elsewhere = await scopeOf(home, missing);
  try {
    state.now = cleanEasel(liveFrames(liveNames, goodStatus));
    expect(await elsewhere.run(designProof.designProofRun)).toEqual({
      kind: "failed",
      said: `design proof: no file ${missing}`,
    });
  } finally {
    await elsewhere.close();
  }
});

test("no status frame on the page Live is a V1 finding", async () => {
  const proved = await runOn(cleanEasel(liveFrames(liveNames, undefined)));
  expect(proved).toEqual({ kind: "findings", lines: 1 });
  expect(linesOf()).toContain('product V1 no data in "Live · status" on the page Live');
});

test("a tool that easel refuses stops the proof with its name and the HTTP status", async () => {
  const now = { ...cleanEasel(liveFrames(liveNames, goodStatus)), fail: "list_parts" };
  expect(await runOn(now)).toEqual({
    kind: "failed",
    said: "design proof: list_parts failed (HTTP 500)",
  });
});

test.each([
  ["list_frames", "design proof: list_frames failed (HTTP 500)"],
  ["show_frame_parts", "design proof: show_frame_parts failed (HTTP 500)"],
  ["list_requests", "design proof: list_requests failed (HTTP 500)"],
  ["version", "design proof: /api/version failed (HTTP 500)"],
])("a refused %s stops the proof with one line", async (fail, line) => {
  const now = { ...cleanEasel(liveFrames(liveNames, goodStatus)), fail };
  expect(await runOn(now)).toEqual({ kind: "failed", said: line });
});

test("a kit frame that easel refuses after the frames load stops the E8 check", async () => {
  const clean = cleanEasel(liveFrames(liveNames, goodStatus));
  await runOn(clean);
  const failFrom = callCount(clean, "show_frame_parts") - 1;
  const now = {
    ...cleanEasel(liveFrames(liveNames, goodStatus)),
    fail: "show_frame_parts",
    failFrom,
  };
  expect(await runOn(now)).toEqual({
    kind: "failed",
    said: "design proof: show_frame_parts failed (HTTP 500)",
  });
});

test("no hosts file, or no login for the default host, is signed out", async () => {
  const none = await scopeOf(nobody);
  const strange = await scopeOf(stranger);
  try {
    expect(await none.run(designProof.designProofRun)).toEqual({
      kind: "signedOut",
      said: `design proof: no hosts file in ${nobody}`,
    });
    expect(await strange.run(designProof.designProofRun)).toEqual({
      kind: "signedOut",
      said: `design proof: no login for ${origin} in ${stranger}`,
    });
  } finally {
    await none.close();
    await strange.close();
  }
});

test("the cmd exits 0 on the OK line, 1 on a finding or no login, and 0 for --help", async () => {
  const ok = await mainOn(cleanEasel(liveFrames(liveNames, goodStatus)), []);
  expect(ok.codes).toEqual([0]);
  expect(ok.out.endsWith("\ndesign proof: OK\n")).toBe(true);

  const bad = await mainOn(badEasel(badStatus), []);
  expect(bad.codes).toEqual([1]);
  expect(bad.out).toMatch(
    /\ndesign proof: \d+ findings\. Fix each in easel or in the code, then run it again\.\n$/,
  );

  const out = await mainOn(cleanEasel([]), [], nobody);
  expect(out.codes).toEqual([1]);
  expect(out.err).toBe(`design proof: no hosts file in ${nobody}\n`);
  expect(out.out).toBe("");

  const refused = await mainOn(
    { ...cleanEasel(liveFrames(liveNames, goodStatus)), fail: "list_parts" },
    [],
  );
  expect(refused.codes).toEqual([1]);
  expect(refused.err).toBe("design proof: list_parts failed (HTTP 500)\n");

  const help = await mainOn(cleanEasel([]), ["--help"]);
  expect(help.codes).toEqual([0]);
  expect(help.out.startsWith("bun cmds/design-proof.ts\n")).toBe(true);
});
