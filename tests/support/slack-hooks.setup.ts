import { TestRunner } from "vite-plus/test";

import type { HookName, HookTiming } from "./slack-reporter";

type Hook = (...args: never[]) => unknown;

export type HookLists = Record<HookName, Hook[]>;

export type DeadlineTrap = { armed: boolean; first: unknown };

type HookClock = { wallMs: () => number; monoMs: () => number };

const systemClock: HookClock = { wallMs: () => Date.now(), monoMs: () => performance.now() };
const cleanupTimeoutKey = Symbol.for("VITEST_CLEANUP_TIMEOUT");
const trapKey = Symbol.for("easel.slack.deadlineTrap");
const suitePatchKey = Symbol.for("easel.slack.suitePatch");
const hookNames: HookName[] = ["beforeAll", "afterAll", "beforeEach", "afterEach"];
const timedSuites = new WeakSet<object>();

function isDeadlineTrap(value: unknown): value is DeadlineTrap {
  return typeof value === "object" && value !== null && "armed" in value && "first" in value;
}

export function trapDeadlines(prototype: object): DeadlineTrap {
  const installed: unknown = Reflect.get(prototype, trapKey);
  if (isDeadlineTrap(installed)) return installed;

  const trap: DeadlineTrap = { armed: false, first: undefined };
  const deadlines = new WeakMap<object, unknown>();
  Object.defineProperty(prototype, "_deadline", {
    configurable: true,
    get(this: object) {
      return deadlines.get(this);
    },
    set(this: object, value: unknown) {
      deadlines.set(this, value);
      if (!trap.armed) return;
      trap.first = value;
      trap.armed = false;
    },
  });
  Object.defineProperty(prototype, trapKey, { value: trap });
  return trap;
}

function timeoutOfDeadline(deadline: unknown) {
  if (typeof deadline !== "object" || deadline === null) return undefined;
  if (!("startTime" in deadline) || !("endTime" in deadline)) return undefined;
  const { startTime, endTime } = deadline;
  return typeof startTime === "number" && typeof endTime === "number"
    ? Math.round(endTime - startTime)
    : undefined;
}

function cleanupTimeoutOf(hook: Hook) {
  const timeout: unknown = Reflect.get(hook, cleanupTimeoutKey);
  return typeof timeout === "number" ? timeout : undefined;
}

function testNameOf(args: never[]) {
  const context: unknown = args[0];
  if (typeof context !== "object" || context === null || !("task" in context)) return undefined;
  const { task } = context;
  if (typeof task !== "object" || task === null || !("name" in task)) return undefined;
  return typeof task.name === "string" ? task.name : undefined;
}

function callArmed(trap: DeadlineTrap, call: () => unknown) {
  trap.first = undefined;
  trap.armed = true;
  try {
    return call();
  } finally {
    trap.armed = false;
  }
}

function timedHook(
  hook: Hook,
  place: { name: HookName; index: number },
  timings: HookTiming[],
  trap: DeadlineTrap,
  clock: HookClock,
): Hook {
  const timed = async (...args: never[]) => {
    const startMs = clock.wallMs();
    const start = clock.monoMs();
    const pending = callArmed(trap, () => hook(...args));
    const timeoutMs = timeoutOfDeadline(trap.first) ?? cleanupTimeoutOf(hook);

    try {
      return await pending;
    } finally {
      const durationMs = clock.monoMs() - start;
      timings.push({ ...place, test: testNameOf(args), startMs, durationMs, timeoutMs });
    }
  };
  return Object.assign(timed, hook);
}

export function timeSuiteHooks(
  suite: { meta: object },
  hooks: HookLists,
  trap: DeadlineTrap,
  clock: HookClock = systemClock,
) {
  if (timedSuites.has(suite)) return;
  timedSuites.add(suite);

  const timings: HookTiming[] = [];
  Reflect.set(suite.meta, "slackHooks", timings);
  for (const name of hookNames) {
    const list = hooks[name];
    for (const [index, hook] of list.entries()) {
      list[index] = timedHook(hook, { name, index }, timings, trap, clock);
    }
  }
}

function timeEachSuiteOfRunner() {
  const runnerPrototype = TestRunner.prototype;
  if (Reflect.get(runnerPrototype, suitePatchKey) === true) return;
  Object.defineProperty(runnerPrototype, suitePatchKey, { value: true });

  const trap = trapDeadlines(runnerPrototype);
  const runSuiteStart: unknown = Reflect.get(runnerPrototype, "onBeforeRunSuite");
  runnerPrototype.onBeforeRunSuite = async function (this: TestRunner, suite) {
    timeSuiteHooks(suite, TestRunner.getSuiteHooks(suite), trap);
    if (typeof runSuiteStart !== "function") return;
    const started: unknown = Reflect.apply(runSuiteStart, this, [suite]);
    await started;
  };
}

timeEachSuiteOfRunner();
