import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { liveArgs, liveEnvs } from "@/live/args";
import { readLive } from "@/live/board.server";
import { liveScreens } from "@/live/run.server";
import { screens, statusName } from "@/live/screens";
import { waitDefaults } from "@/live/settings";

const root = join(import.meta.dirname, "..");
const folder = mkdtempSync(join(tmpdir(), "live-screens-"));
const binary = join(folder, "easel");
const support = join(import.meta.dirname, "support");
const kept = join(folder, "kept");
const fakeDir = join(folder, "state");

mkdirSync(kept);

writeFileSync(
  binary,
  `#!/bin/sh
case "$1" in
  serve|login|agree) exec "${process.execPath}" "${join(support, "fake-live-easel.ts")}" "$@" ;;
  *) exec "${process.execPath}" "${join(support, "fake-easel-cli.ts")}" "$@" ;;
esac
`,
);

chmodSync(binary, 0o755);

const dot = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

const designFrames = screens.map((screen) => ({
  id: screen.design.id,
  name: screen.design.name,
  page: "designs",
  version: 1,
  w: 1,
  h: 1,
}));

const seedTheBoard = (dir: string) => {
  mkdirSync(join(dir, "frames"), { recursive: true });
  for (const frame of designFrames) writeFileSync(join(dir, "frames", frame.id), dot);

  writeFileSync(
    join(dir, "frames", "ds1"),
    "<style data-doop-tokens>:root{--primary:#2563eb;--font-sans:Inter;--text-sm:14px}</style>",
  );

  writeFileSync(
    join(dir, "state.json"),
    JSON.stringify({
      n: 0,
      calls: [],
      pages: [],
      frames: [...designFrames, { id: "ds1", name: "Tokens", page: null, version: 1, w: 1, h: 1 }],
      sections: [],
    }),
  );
};

seedTheBoard(fakeDir);

const said: string[] = [];
const output = { write: (text: string) => said.push(text) };
const env = { ...process.env, FAKE_EASEL_DIR: fakeDir };
const shortClockWaits = { ...waitDefaults, still: 100, retry: 1_000 };
const callsAtOnce = 4;

const config = {
  output,
  binary,
  writerEnv: env,
  fixtureEnv: env,
  kept,
  warn: true,
  waits: shortClockWaits,
  calls: callsAtOnce,
};

const scope = await createScope({
  capsules: [exits({ file: process.env.TINKER_EXITS }), liveScreens(config)],
}).ready;

const shortWaits = { ...shortClockWaits, pins: 300 };

const strict = await createScope({
  capsules: [
    exits({ file: process.env.TINKER_EXITS }),
    liveScreens({
      ...config,
      writerEnv: { ...env, FAKE_EASEL_REFUSE: "ls" },
      pins: 9,
      waits: shortWaits,
    }),
  ],
}).ready;

const oneAtATime = await createScope({
  capsules: [exits({ file: process.env.TINKER_EXITS }), liveScreens({ ...config, calls: 1 })],
}).ready;

const requestsTake = (take: string) => `${screens[0].design.name} · live · ${take}`;
const firstRefused = requestsTake("desktop light");
const goodAfterTheRefusals = requestsTake("desktop dark");
const laterRefused = requestsTake("phone light");
const putFailDir = join(folder, "put-fail");

seedTheBoard(putFailDir);

const putFails = await createScope({
  capsules: [
    exits({ file: process.env.TINKER_EXITS }),
    liveScreens({
      ...config,
      writerEnv: {
        ...env,
        FAKE_EASEL_DIR: putFailDir,
        FAKE_EASEL_REFUSE_NAMES: JSON.stringify([firstRefused, laterRefused]),
        FAKE_EASEL_END_ORDER: JSON.stringify([laterRefused, firstRefused, goodAfterTheRefusals]),
      },
    }),
  ],
}).ready;

afterAll(async () => {
  await scope.close();
  await strict.close();
  await oneAtATime.close();
  await putFails.close();
  rmSync(folder, { recursive: true, force: true });
});

const fakeState = z.object({
  frames: z.array(z.object({ id: z.string(), name: z.string(), version: z.number() })),
});

const framesNow = () =>
  fakeState.parse(JSON.parse(readFileSync(join(fakeDir, "state.json"), "utf8"))).frames;

const linesOf = () => said.join("").split("\n").filter(Boolean);

const timesFile = join(fakeDir, "times.jsonl");
const callTimes = z.array(z.object({ start: z.number(), end: z.number() }));

const timesNow = () =>
  callTimes.parse(
    readFileSync(timesFile, "utf8")
      .trim()
      .split("\n")
      .map((line): unknown => JSON.parse(line)),
  );

const mostAtOnce = (times: z.infer<typeof callTimes>) => {
  const steps = times
    .flatMap((call) => [
      { at: call.start, step: 1 },
      { at: call.end, step: -1 },
    ])
    .toSorted((a, b) => a.at - b.at || a.step - b.step);
  const running = { now: 0, most: 0 };
  for (const each of steps) {
    running.now += each.step;
    running.most = Math.max(running.most, running.now);
  }
  return running.most;
};

const requests = screens[0];

const afterName = `${requests.design.name} · live · desktop light`;

const onlyRequestsDesktopLight = { screen: "requests", take: "desktop light" };

test("the args: help, a wrong one, and a run with the writer and the fixture env", () => {
  const base = { root, env: {} };
  expect(liveArgs.parse({ ...base, args: ["--help"] })).toEqual({ kind: "help" });
  expect(liveArgs.parse({ ...base, args: ["--build", "0", "--commit", "abc"] })).toEqual({
    kind: "wrong",
  });
  expect(
    liveArgs.parse({ ...base, args: ["--build", "3", "--commit", "abc", "--screen", "nope"] }),
  ).toEqual({ kind: "wrong" });

  const ran = liveArgs.parse({
    root,
    args: ["--build", "3", "--commit", "abc", "--take", "phone dark", "--dry", "out"],
    env: { HOME: "/home/x", EASEL_TOKEN: "t", RUNNER_TEMP: "/r", GITHUB_ACTIONS: "true" },
  });
  expect(ran).toMatchObject({
    kind: "run",
    binary: join(root, "dist/server"),
    input: { build: 3, commit: "abc", dry: "out", take: "phone dark" },
    writerEnv: { EASEL_CONFIG_HOME: "/home/x/.config/easel-agent" },
    fixtureEnv: { HOME: "/home/x" },
    kept: "/r",
    warn: true,
  });

  const signedIn = liveEnvs.parse({ EASEL_TOKEN: "t", EASEL_SERVER: "s" });
  expect(signedIn.writerEnv).toEqual({ EASEL_TOKEN: "t", EASEL_SERVER: "s" });
  expect(signedIn.fixtureEnv).toEqual({});
  expect(signedIn.warn).toBe(false);
});

const firstRun = async () => {
  said.length = 0;
  rmSync(timesFile, { force: true });
  const first = await scope.run(liveScreens.liveScreensRun, {
    input: { build: 7, commit: "abc" },
  });
  return { first, made: linesOf(), atOnce: mostAtOnce(timesNow()) };
};

let firstRunDone: ReturnType<typeof firstRun> | undefined;
const stateOfFirstRun = () => (firstRunDone ??= firstRun());

test("a first run puts each take as new, the designs and the status", async () => {
  const { first, made } = await stateOfFirstRun();
  expect(made.filter((line) => line.includes(": failed"))).toEqual([]);
  expect(first).toMatchObject({ takes: 12, bad: 0 });
  expect(made).toContain("live-screens: requests desktop light: new");
  expect(made.some((line) => line.startsWith("live-screens: V6 "))).toBe(true);
  expect(made.some((line) => line.startsWith("::warning::"))).toBe(true);
  expect(made.at(-1)).toMatch(/^live-screens: build 7: 12 of 12 takes good, \d+ values .*: OK$/);

  const names = framesNow().map((frame) => frame.name);
  expect(names).toContain("Live · status");
  expect(names).toContain(`${requests.design.name} · design`);
  expect(names).toContain(afterName);
}, 30_000);

test("a first run makes its easel calls at the same time, and not more than the bound", async () => {
  const { atOnce } = await stateOfFirstRun();
  expect(atOnce).toBeGreaterThan(1);
  expect(atOnce).toBeLessThanOrEqual(callsAtOnce);
}, 30_000);

describe("after the first run", () => {
  beforeAll(async () => {
    await stateOfFirstRun();
  }, 30_000);

  test("a second run of the same build puts nothing", async () => {
    said.length = 0;
    const versions = framesNow().map((frame) => frame.version);
    const second = await scope.run(liveScreens.liveScreensRun, {
      input: { build: 7, commit: "abc" },
    });

    expect(linesOf().filter((line) => /: (failed|differs)/.test(line))).toEqual([]);
    expect(second).toMatchObject({ takes: 12, bad: 0 });
    expect(linesOf()).toContain("live-screens: requests desktop light: same");
    expect(linesOf().filter((line) => line.endsWith(": new"))).toEqual([]);

    const status = framesNow().findIndex((frame) => frame.name === "Live · status");
    expect(framesNow().map((frame, at) => (at === status ? 0 : frame.version))).toEqual(
      versions.map((version, at) => (at === status ? 0 : version)),
    );
  }, 30_000);

  test("other pixels on the same build say differs and keep both", async () => {
    const after = framesNow().find((frame) => frame.name === afterName);
    writeFileSync(join(fakeDir, "frames", after?.id ?? ""), dot);

    said.length = 0;
    const differs = await scope.run(liveScreens.liveScreensRun, {
      input: { build: 7, commit: "abc", ...onlyRequestsDesktopLight },
    });
    expect(differs).toMatchObject({ takes: 1, bad: 1 });
    expect(linesOf()).toContain(
      "live-screens: requests desktop light: differs: a take of the same build has other pixels",
    );
    expect(existsSync(join(kept, "easel-live-requests-desktop-light-after.png"))).toBe(true);
  }, 30_000);

  test("a newer build moves the After to the Before", async () => {
    said.length = 0;
    const next = await scope.run(liveScreens.liveScreensRun, {
      input: { build: 8, commit: "def", ...onlyRequestsDesktopLight },
    });

    expect(next).toMatchObject({ takes: 1, bad: 0 });
    expect(linesOf()).toContain("live-screens: requests desktop light: next");

    const names = framesNow().map((frame) => frame.name);
    expect(names).toContain(`${requests.design.name} · before · desktop light`);
  }, 30_000);
});

const dry = join(folder, "dry");

test("a dry run writes the takes and the status and puts nothing", async () => {
  const before = framesNow();
  said.length = 0;

  const ran = await scope.run(liveScreens.liveScreensRun, {
    input: { build: 9, commit: "abc", dry, screen: "accepted" },
  });
  expect(ran).toMatchObject({ takes: 4, bad: 0 });
  const files = readdirSync(dry);
  expect(files).toContain("status.html");
  expect(files).toContain("accepted-phone-dark.png");
  expect(framesNow()).toEqual(before);
}, 30_000);

test("a take that does not come says failed, and a look that easel refuses is not read", async () => {
  said.length = 0;
  const failed = await strict.run(liveScreens.liveScreensRun, {
    input: { build: 9, commit: "abc", dry, screen: "requests", take: "phone light" },
  });

  expect(failed).toMatchObject({ takes: 1, bad: 1 });
  expect(
    linesOf().some((line) => line.startsWith("live-screens: requests phone light: failed: ")),
  ).toBe(true);
  expect(existsSync(join(kept, "easel-live-requests-phone-light.png"))).toBe(true);
  expect(linesOf()).toContain(
    "live-screens: the look of design-system was not read: no check of the values",
  );
}, 30_000);

test("a bound of 1 makes the read of the live board one easel call at a time", async () => {
  rmSync(timesFile, { force: true });
  const read = await oneAtATime.run(readLive, { input: folder });
  expect(read.frames.length).toBeGreaterThan(0);
  expect(timesNow().length).toBeGreaterThan(1);
  expect(mostAtOnce(timesNow())).toBe(1);
}, 30_000);

const startLines = z.array(z.object({ pid: z.number(), name: z.string().nullable() }));

const endLines = z.array(
  z.object({ pid: z.number(), name: z.string().nullable(), refused: z.boolean().optional() }),
);

const jsonLinesOf = (path: string): unknown =>
  existsSync(path)
    ? readFileSync(path, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line): unknown => JSON.parse(line))
    : [];

const callsOfThePutFailBoard = () => ({
  starts: startLines.parse(jsonLinesOf(join(putFailDir, "starts.jsonl"))),
  ends: endLines.parse(jsonLinesOf(join(putFailDir, "times.jsonl"))),
});

const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const putFailRun = () =>
  putFails
    .run(liveScreens.liveScreensRun, { input: { build: 7, commit: "abc", screen: "requests" } })
    .then(
      (answer) => ({ answer, error: null, calls: callsOfThePutFailBoard() }),
      (error: unknown) => ({ answer: null, error, calls: callsOfThePutFailBoard() }),
    );

let putFailRunDone: ReturnType<typeof putFailRun> | undefined;
const stateOfPutFailRun = () => (putFailRunDone ??= putFailRun());

test("a refused put of a take gives the refusal of the first take in order, after each started call has ended", async () => {
  const { answer, error, calls } = await stateOfPutFailRun();

  expect(answer).toBeNull();
  expect(error).toBeInstanceOf(Error);
  expect(error instanceof Error ? error.message : String(error)).toMatch(
    new RegExp(
      `^live-screens: easel put \\S+ \\S+/take-requests-desktop-light\\.png --name ${literally(firstRefused)} --page \\S+ --at -?\\d+,-?\\d+: fake easel: refused ${literally(firstRefused)}\\n$`,
    ),
  );

  const ended = new Set(calls.ends.map((call) => call.pid));
  expect(calls.starts.filter((call) => !ended.has(call.pid))).toEqual([]);
  expect(calls.starts.map((call) => call.name)).not.toContain(statusName);
}, 30_000);

test("with a bound over 1, a later take is refused first, and a good put ends after both refusals", async () => {
  const { calls } = await stateOfPutFailRun();
  const endOf = (name: string) => calls.ends.findIndex((call) => call.name === name);

  expect(calls.ends.filter((call) => call.refused).map((call) => call.name)).toEqual([
    laterRefused,
    firstRefused,
  ]);
  expect(endOf(goodAfterTheRefusals)).toBeGreaterThan(endOf(firstRefused));
}, 30_000);
