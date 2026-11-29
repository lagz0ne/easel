import type { EventEmitter } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { Worker } from "node:worker_threads";

import type { Reporter } from "vite-plus/test/node";

export type HookName = "beforeAll" | "afterAll" | "beforeEach" | "afterEach";

export type HookTiming = {
  name: HookName;
  index: number;
  test?: string | undefined;
  startMs: number;
  durationMs: number;
  timeoutMs: number | undefined;
};

export type CalibrationSample = { atMs: number; ms: number };

export type Calibration = {
  samples(): readonly CalibrationSample[];
  failure(): string | undefined;
  stop(): void;
};

type CalibrationWorker = Pick<EventEmitter, "on"> & { unref(): void; terminate(): unknown };

type ProjectLike = { name: string; config: { testTimeout: number; hookTimeout: number } };

type SuiteLike = { fullName: string; meta(): object };

type ModuleLike = {
  relativeModuleId: string;
  project: ProjectLike;
  meta(): object;
  children: { allSuites(): Iterable<SuiteLike> };
};

type CaseLike = {
  fullName: string;
  module: { relativeModuleId: string };
  project: ProjectLike;
  options: { timeout?: number | undefined };
  result(): { state: string };
  diagnostic(): { startTime: number; duration: number } | undefined;
};

type TimedRow = {
  kind: "test" | "hook";
  file: string;
  title: string;
  project: string;
  startMs: number;
  durationMs: number;
  limitMs: number;
};

export type SlackClass = "risk" | "noisy" | "ok";

type Slacks = { factor: number; slack: number; rawSlack: number };

export type SlackRow = TimedRow & Slacks & { quietMs: number; class: SlackClass };

export type SlackSettings = {
  out?: string | undefined;
  min?: number;
  calibration?: Calibration;
  print?: (line: string) => void;
};

const defaultMinSlack = 8;
const unitIterations = 10_000_000;
const startSamples = 5;
const sampleEveryMs = 2_000;
const quietFactor = 1.25;
const minCalibrationSamples = 10;

const calibrationWorkerCode = `const { parentPort } = require("node:worker_threads");
function unit(n) {
  let x = 0x9e3779b9 | 0;
  for (let i = 0; i < n; i++) x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + i) | 0;
  return x;
}
function sample() {
  const atMs = Date.now();
  const start = performance.now();
  const x = unit(${unitIterations});
  const ms = performance.now() - start;
  parentPort.postMessage({ atMs: atMs + ms / 2, ms, x });
}
for (let k = 0; k < ${startSamples}; k++) sample();
setInterval(sample, ${sampleEveryMs});`;

function hasNumbers(value: unknown, keys: string[]): value is object {
  if (typeof value !== "object" || value === null) return false;
  return keys.every((key) => typeof Reflect.get(value, key) === "number");
}

function isSample(value: unknown): value is CalibrationSample {
  return hasNumbers(value, ["atMs", "ms"]);
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export function startCalibration(
  worker: CalibrationWorker = new Worker(calibrationWorkerCode, { eval: true }),
): Calibration {
  const samples: CalibrationSample[] = [];
  let failure: string | undefined;

  worker.on("message", (message: unknown) => {
    if (isSample(message)) samples.push({ atMs: message.atMs, ms: message.ms });
  });
  worker.on("error", (error: unknown) => {
    failure = messageOf(error);
  });
  worker.unref();

  return { samples: () => samples, failure: () => failure, stop: () => void worker.terminate() };
}

function toHundredths(value: number) {
  return Math.round(value * 100) / 100;
}

function unitMsAt(samples: readonly CalibrationSample[], atMs: number) {
  const before = samples.findLast((sample) => sample.atMs <= atMs);
  const after = samples.find((sample) => sample.atMs > atMs);

  if (!before) return after?.ms;
  if (!after) return before.ms;
  const share = (atMs - before.atMs) / (after.atMs - before.atMs);
  return before.ms + (after.ms - before.ms) * share;
}

function unitMsIn(samples: readonly CalibrationSample[], startMs: number, endMs: number) {
  const inside = samples.filter((sample) => sample.atMs >= startMs && sample.atMs <= endMs);
  if (inside.length === 0) return unitMsAt(samples, (startMs + endMs) / 2);
  return inside.reduce((sum, sample) => sum + sample.ms, 0) / inside.length;
}

function factorIn(samples: readonly CalibrationSample[], baselineMs: number, row: TimedRow) {
  const unitMs = unitMsIn(samples, row.startMs, row.startMs + row.durationMs);
  if (unitMs === undefined || baselineMs <= 0) return 1;
  return Math.max(unitMs / baselineMs, 1);
}

function isQuiet(row: Slacks) {
  return row.factor <= quietFactor;
}

export function classOf(row: Slacks, min: number): SlackClass {
  if (row.slack < min) return "risk";
  if (row.rawSlack >= min) return "ok";
  return isQuiet(row) ? "risk" : "noisy";
}

function calibratedRow(row: TimedRow, factor: number, min: number): SlackRow {
  const quietMs = row.durationMs / factor;
  const slacks = {
    factor: toHundredths(factor),
    slack: toHundredths(row.limitMs / Math.max(quietMs, 1)),
    rawSlack: toHundredths(row.limitMs / Math.max(row.durationMs, 1)),
  };

  return {
    ...row,
    durationMs: Math.round(row.durationMs),
    quietMs: toHundredths(quietMs),
    ...slacks,
    class: classOf(slacks, min),
  };
}

function isHookTiming(value: unknown): value is HookTiming {
  if (!hasNumbers(value, ["index", "startMs", "durationMs"])) return false;
  return typeof Reflect.get(value, "name") === "string";
}

function hookTimingsOf(meta: object) {
  const timings: unknown = Reflect.get(meta, "slackHooks");
  return Array.isArray(timings) ? timings.filter(isHookTiming) : [];
}

function hookTitle(owner: string, timing: HookTiming) {
  const own = `${timing.name} #${timing.index + 1}`;
  const named = timing.test === undefined ? own : `${own} of "${timing.test}"`;
  return owner === "" ? named : `${owner} > ${named}`;
}

function hookRows(testModule: ModuleLike): TimedRow[] {
  const owners = [
    { fullName: "", meta: testModule.meta() },
    ...Array.from(testModule.children.allSuites(), (suite) => ({
      fullName: suite.fullName,
      meta: suite.meta(),
    })),
  ];
  return owners.flatMap((owner) =>
    hookTimingsOf(owner.meta).map((timing) => ({
      kind: "hook" as const,
      file: testModule.relativeModuleId,
      title: hookTitle(owner.fullName, timing),
      project: testModule.project.name,
      startMs: timing.startMs,
      durationMs: timing.durationMs,
      limitMs: timing.timeoutMs ?? testModule.project.config.hookTimeout,
    })),
  );
}

function testRow(testCase: CaseLike): TimedRow | undefined {
  const timing = testCase.diagnostic();
  const state = testCase.result().state;
  if (timing === undefined || (state !== "passed" && state !== "failed")) return undefined;
  return {
    kind: "test",
    file: testCase.module.relativeModuleId,
    title: testCase.fullName,
    project: testCase.project.name,
    startMs: timing.startTime,
    durationMs: timing.duration,
    limitMs: testCase.options.timeout ?? testCase.project.config.testTimeout,
  };
}

function decidingSlack(row: SlackRow) {
  return isQuiet(row) ? row.rawSlack : row.slack;
}

function rowsOfClass(rows: SlackRow[], kind: SlackClass) {
  const ofClass = rows.filter((row) => row.class === kind);
  if (kind === "noisy") return ofClass.toSorted((a, b) => a.rawSlack - b.rawSlack);
  return ofClass.toSorted((a, b) => decidingSlack(a) - decidingSlack(b));
}

function rowLine(row: SlackRow) {
  const slack = `${row.slack.toFixed(2)}x (raw ${row.rawSlack.toFixed(2)}x, f ${row.factor})`;
  const limit = `${row.durationMs} ms of ${row.limitMs} ms`;
  return `  ${slack}  ${limit}  ${row.kind}  ${row.file}  ${row.title} [${row.project}]`;
}

function readMinSlack() {
  const fromEnv = Number(process.env.SLACK_MIN);
  return Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : defaultMinSlack;
}

export default class SlackReporter implements Reporter {
  private readonly testRows: TimedRow[] = [];
  private readonly out: string | undefined;
  private readonly min: number;
  private readonly calibration: Calibration;
  private readonly print: (line: string) => void;

  constructor(settings: SlackSettings = {}) {
    this.out = settings.out ?? process.env.SLACK_OUT;
    this.min = settings.min ?? readMinSlack();
    this.calibration = settings.calibration ?? startCalibration();
    this.print = settings.print ?? ((line) => console.log(line));
  }

  onTestCaseResult(testCase: CaseLike) {
    const row = testRow(testCase);
    if (row) this.testRows.push(row);
  }

  onTestRunEnd(testModules: readonly ModuleLike[]) {
    const samples = [...this.calibration.samples()];
    const failure = this.calibration.failure();
    this.calibration.stop();

    const baselineMs = Math.min(...samples.map((sample) => sample.ms));
    const calibrated = samples.length >= minCalibrationSamples;
    const timed = [...this.testRows, ...testModules.flatMap(hookRows)];
    const rows = timed.map((row) =>
      calibratedRow(row, factorIn(samples, baselineMs, row), this.min),
    );

    this.write({ baselineMs, calibrated, failure, samples, rows });
    this.printCalibration(samples.length, failure);
    this.printClasses(rows, samples.length);
  }

  private write(result: object) {
    if (!this.out) return;
    mkdirSync(dirname(this.out), { recursive: true });
    writeFileSync(this.out, JSON.stringify(result, undefined, 2));
  }

  private printCalibration(sampleCount: number, failure: string | undefined) {
    if (failure !== undefined) {
      this.print(
        `slack: warning: the calibration worker failed after ${sampleCount} samples: ${failure}`,
      );
    }
    if (sampleCount >= minCalibrationSamples) return;
    this.print(
      `slack: uncalibrated: ${sampleCount} samples, fewer than ${minCalibrationSamples}; a factor is not sure`,
    );
  }

  private printClasses(rows: SlackRow[], sampleCount: number) {
    const tests = rows.filter((row) => row.kind === "test").length;
    const factors = rows.map((row) => row.factor);
    const range = `factor ${Math.min(...factors, 1)} to ${Math.max(...factors, 1)}`;
    const counts = `${tests} tests, ${rows.length - tests} hooks, ${sampleCount} samples, ${range}`;
    const risk = rowsOfClass(rows, "risk");
    const noisy = rowsOfClass(rows, "noisy");
    const ok = rows.length - risk.length - noisy.length;

    this.print(
      `slack: ${counts}; ${risk.length} risk, ${noisy.length} noisy, ${ok} ok at ${this.min}x`,
    );
    this.print(
      "slack: a test time includes its beforeEach and afterEach hooks; each hook has its own row too",
    );
    this.print(
      `slack: risk: under ${this.min}x calibrated, or under ${this.min}x raw at factor ${quietFactor} or less; worst first`,
    );
    for (const row of risk) this.print(rowLine(row));
    this.print(
      `slack: noisy: under ${this.min}x raw only, at factor above ${quietFactor}; confirm under a CPU quota; worst first`,
    );
    for (const row of noisy) this.print(rowLine(row));
  }
}
