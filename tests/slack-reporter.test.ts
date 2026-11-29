import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test } from "vite-plus/test";

import { timeSuiteHooks, trapDeadlines } from "./support/slack-hooks.setup";
import SlackReporter, {
  type Calibration,
  type CalibrationSample,
  startCalibration,
} from "./support/slack-reporter";

const project = { name: "server", config: { testTimeout: 5_000, hookTimeout: 10_000 } };
const module = { type: "module" as const, id: "m1", relativeModuleId: "tests/a.test.ts", project };

const quietUnitMs = 20;

function finishedTest(
  name: string,
  timeout: number | undefined,
  timing: { startTime: number; duration: number },
  state = "passed",
) {
  return {
    type: "test" as const,
    id: `t-${name}`,
    name,
    fullName: `suite > ${name}`,
    module,
    project,
    options: { timeout },
    result: () => ({ state }),
    diagnostic: () => timing,
  };
}

function clockAt(times: number[]) {
  const queue = [...times];
  return () => queue.shift() ?? 0;
}

const quietSamples: CalibrationSample[] = [
  { atMs: 0, ms: quietUnitMs },
  { atMs: 100_000, ms: quietUnitMs },
];

function fixedCalibration(samples: CalibrationSample[]): Calibration {
  return { samples: () => samples, failure: () => undefined, stop: () => undefined };
}

function tenQuietSamples() {
  return Array.from({ length: 10 }, (_, index) => ({ atMs: index * 10_000, ms: quietUnitMs }));
}

function failingWorker(sampleCount: number) {
  const worker = Object.assign(new EventEmitter(), {
    unref: () => undefined,
    terminate: () => undefined,
  });
  const calibration = startCalibration(worker);
  for (let index = 0; index < sampleCount; index++) {
    worker.emit("message", { atMs: index * 2_000, ms: quietUnitMs });
  }
  worker.emit("error", new Error("worker out of memory"));
  return calibration;
}

type ExtraTest = ReturnType<typeof finishedTest>;

const quietRawTest = finishedTest("quiet raw", undefined, { startTime: 10_000, duration: 700 });
const noisyRawTest = finishedTest("noisy raw", undefined, { startTime: 20_000, duration: 700 });

const mixedWindows: CalibrationSample[] = [
  { atMs: 0, ms: quietUnitMs },
  { atMs: 10_350, ms: 1.2 * quietUnitMs },
  { atMs: 15_000, ms: quietUnitMs },
  { atMs: 20_350, ms: 1.3 * quietUnitMs },
  { atMs: 100_000, ms: quietUnitMs },
];

async function moduleWithTimedHooks() {
  const runnerPrototype = {};
  const trap = trapDeadlines(runnerPrototype);
  const runner = Object.create(runnerPrototype);
  const suite = { meta: {} };

  const ownTimeoutHook = async () => {
    Reflect.set(runner, "_deadline", { startTime: 500, endTime: 30_500 });
  };
  const defaultTimeoutHook = async () => undefined;
  const hooks = {
    beforeAll: [ownTimeoutHook, defaultTimeoutHook],
    afterAll: [],
    beforeEach: [],
    afterEach: [],
  };

  timeSuiteHooks(suite, hooks, trap, {
    wallMs: clockAt([1_000, 4_000]),
    monoMs: clockAt([0, 2_000, 3_000, 3_500]),
  });
  await hooks.beforeAll[0]?.();
  await hooks.beforeAll[1]?.();

  return { ...module, meta: () => suite.meta, children: { allSuites: () => [] } };
}

async function runReporter(
  samples = quietSamples,
  extraTests: ExtraTest[] = [],
  calibration = fixedCalibration(samples),
) {
  const out = join(mkdtempSync(join(tmpdir(), "slack-")), "slack.json");
  const printed: string[] = [];

  const reporter = new SlackReporter({
    out,
    min: 8,
    calibration,
    print: (line) => printed.push(line),
  });

  reporter.onTestCaseResult(
    finishedTest("own timeout", 30_000, { startTime: 1_000, duration: 1_000 }),
  );
  reporter.onTestCaseResult(
    finishedTest("project default", undefined, { startTime: 3_000, duration: 1_250 }),
  );
  reporter.onTestCaseResult(
    finishedTest("skipped", undefined, { startTime: 5_000, duration: 0 }, "skipped"),
  );
  for (const extra of extraTests) reporter.onTestCaseResult(extra);
  reporter.onTestRunEnd([await moduleWithTimedHooks()]);

  const written = JSON.parse(readFileSync(out, "utf8"));
  return { rows: written.rows, calibrated: written.calibrated, printed };
}

test("a test with its own timeout gets that timeout as its limit", async () => {
  const { rows } = await runReporter();
  expect(rows).toContainEqual(
    expect.objectContaining({
      kind: "test",
      file: "tests/a.test.ts",
      title: "suite > own timeout",
      project: "server",
      durationMs: 1_000,
      limitMs: 30_000,
      slack: 30,
    }),
  );
});

test("a test with no timeout of its own gets the testTimeout of its project", async () => {
  const { rows } = await runReporter();
  expect(rows).toContainEqual(
    expect.objectContaining({ title: "suite > project default", limitMs: 5_000, slack: 4 }),
  );
});

test("a test in a window where the unit took 3 times its quiet time gets factor 3", async () => {
  const slowWindow = [
    { atMs: 0, ms: quietUnitMs },
    { atMs: 1_200, ms: 3 * quietUnitMs },
    { atMs: 1_800, ms: 3 * quietUnitMs },
    { atMs: 100_000, ms: quietUnitMs },
  ];
  const { rows } = await runReporter(slowWindow);
  expect(rows).toContainEqual(
    expect.objectContaining({
      title: "suite > own timeout",
      durationMs: 1_000,
      factor: 3,
      quietMs: 333.33,
      rawSlack: 30,
      slack: 90,
    }),
  );
});

test("a test with no sample in its window gets the factor between the samples next to it", async () => {
  const neighbours = [
    { atMs: 0, ms: quietUnitMs },
    { atMs: 3_000, ms: 4 * quietUnitMs },
  ];
  const { rows } = await runReporter(neighbours);
  expect(rows).toContainEqual(
    expect.objectContaining({ title: "suite > own timeout", factor: 2.5, quietMs: 400 }),
  );
});

test("a hook with its own timeout gets that timeout as its limit and only its own time", async () => {
  const { rows } = await runReporter();
  expect(rows).toContainEqual(
    expect.objectContaining({
      kind: "hook",
      file: "tests/a.test.ts",
      title: "beforeAll #1",
      project: "server",
      durationMs: 2_000,
      limitMs: 30_000,
      slack: 15,
    }),
  );
});

test("a hook with no timeout of its own gets the hookTimeout of its project", async () => {
  const { rows } = await runReporter();
  expect(rows).toContainEqual(
    expect.objectContaining({ title: "beforeAll #2", durationMs: 500, limitMs: 10_000, slack: 20 }),
  );
});

test("a skipped test gives no row", async () => {
  const { rows } = await runReporter();
  expect(rows).toHaveLength(4);
});

test("a row under the minimum by calibrated slack is risk, and a row above it in both is ok", async () => {
  const { rows } = await runReporter();
  expect(rows).toContainEqual(
    expect.objectContaining({ title: "suite > project default", slack: 4, class: "risk" }),
  );
  expect(rows).toContainEqual(
    expect.objectContaining({ title: "suite > own timeout", slack: 30, class: "ok" }),
  );
});

test("a row under the minimum only by raw slack at factor 1.25 or less is risk: a quiet window keeps the raw time", async () => {
  const { rows } = await runReporter(mixedWindows, [quietRawTest]);
  expect(rows).toContainEqual(
    expect.objectContaining({
      title: "suite > quiet raw",
      factor: 1.2,
      rawSlack: 7.14,
      slack: 8.57,
      class: "risk",
    }),
  );
});

test("a row under the minimum only by raw slack at a factor above 1.25 is noisy, as a CPU factor also shrinks I/O and timer waits", async () => {
  const { rows } = await runReporter(mixedWindows, [noisyRawTest]);
  expect(rows).toContainEqual(
    expect.objectContaining({
      title: "suite > noisy raw",
      factor: 1.3,
      rawSlack: 7.14,
      slack: 9.29,
      class: "noisy",
    }),
  );
});

test("the print gives the count of each class, then the risk rows and the noisy rows, worst first", async () => {
  const { printed } = await runReporter(mixedWindows, [noisyRawTest, quietRawTest]);
  const listed = printed.filter((line) => line.includes("tests/a.test.ts"));

  expect(printed.join("\n")).toContain("2 risk, 1 noisy, 3 ok");
  expect(listed).toHaveLength(3);
  expect(listed[0]).toContain("project default");
  expect(listed[1]).toContain("quiet raw");
  expect(listed[2]).toContain("noisy raw");
});

test("the print says that a test time includes its beforeEach and afterEach hooks", async () => {
  const { printed } = await runReporter();
  expect(printed).toContainEqual(expect.stringContaining("includes its beforeEach and afterEach"));
});

test("a failed calibration worker gives a warning with its sample count, and under 10 samples the run is uncalibrated", async () => {
  const { printed, calibrated } = await runReporter(quietSamples, [], failingWorker(3));
  const text = printed.join("\n");

  expect(text).toContain("calibration worker failed after 3 samples: worker out of memory");
  expect(text).toContain("uncalibrated");
  expect(calibrated).toBe(false);
});

test("a run with 10 samples and no worker error is calibrated and gives no warning", async () => {
  const { printed, calibrated } = await runReporter(tenQuietSamples());
  const text = printed.join("\n");

  expect(calibrated).toBe(true);
  expect(text).not.toContain("uncalibrated");
  expect(text).not.toContain("calibration worker failed");
});
