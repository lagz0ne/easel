import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type Argument,
  type CallExpression,
  type Expression,
  type ParamPattern,
  Visitor,
  parseSync,
} from "oxc-parser";
import { beforeAll, expect, test } from "vite-plus/test";

type Rule = "fixed-sleep" | "short-poll" | "boot-on-default";
type Finding = { file: string; line: number; rule: Rule; what: string };
type Span = { start: number; end: number };
type Param = { name: string; fallback: number | undefined };
type Fn = Span & { name: string; params: Param[] };
type Call = Span & { name: string; node: CallExpression };
type Loop = Span & { test: Expression | null };
type Sleeper = { param: number | undefined; ms: number | undefined };
type Facts = { sleepers: Map<string, Sleeper>; booters: Map<string, string[]> };
type Fair = { names: Set<string>; reason: string };
type FactsByFile = Map<string, Facts>;
type Origin = { from: string; name: string };

type Parsed = {
  file: string;
  browser: boolean;
  lineStarts: number[];
  fns: Fn[];
  calls: Call[];
  loops: Loop[];
  promises: Span[];
  races: Span[];
  inits: Map<string, Expression>;
  imports: Map<string, Origin>;
  reexports: Map<string, Origin>;
};

type Sleep = { call: Call; ms: number | undefined };
type Limit = { ms: number; explicit: boolean };
type Wait = { at: Span; ms: number; what: string; poll: boolean };
type Bound = { count: number } | { ms: number };
type Scan = { parsed: Parsed[]; facts: FactsByFile };
type Counts = Map<string, number>;

const testsDir = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(testsDir, "fixtures", "waits");
const scanOfAllTestsMs = 30_000;
const vitestTestTimeoutMs = { server: 5_000, browser: 15_000 };
const vitestHookTimeoutMs = { server: 10_000, browser: 30_000 };
const browserPollShare = 0.25;
const deepestConstChain = 4;
const deepestCallerChain = 3;

const fairHelpers = new Map<string, Fair>([
  [
    join(testsDir, "support", "wait.ts"),
    {
      names: new Set(["provesNothingIn", "until", "endOfTheWait"]),
      reason:
        "until waits for a signal to the end of the test, provesNothingIn fails when the thing happens in its window, and endOfTheWait gives their limit",
    },
  ],
]);

const bunSleeps = new Set(["Bun.sleep", "Bun.sleepSync"]);
const promiseTimers = new Set(["setTimeout", "setInterval"]);
const sleepMethods = [".waitForTimeout"];
const promisedTimerModules = new Set(["node:timers/promises", "timers/promises"]);

const processCalls = new Set([
  "spawn",
  "spawnSync",
  "exec",
  "execSync",
  "execFile",
  "execFileSync",
  "fork",
]);

const bootPrimitives = new Set(["Bun.spawn", "Bun.spawnSync", "Bun.serve"]);

const bootImports = new Map([
  ["node:child_process", processCalls],
  ["child_process", processCalls],
  ["@tinkered/bun", new Set(["serve"])],
]);

const hookNames = new Set(["beforeAll", "beforeEach", "afterAll", "afterEach"]);

const testName =
  /^(test|it)(\.(only|concurrent|sequential|fails|each\(\)|for\(\)|skipIf\(\)|runIf\(\)))*$/;

const describeName =
  /^describe(\.(only|concurrent|sequential|each\(\)|for\(\)|skipIf\(\)|runIf\(\)))*$/;

const marker = /\/\/ finds: (\S+)/;

const baselinePath = join(fixturesDir, "baseline.txt");

function memberName(callee: Expression) {
  if (callee.type !== "MemberExpression" || callee.computed) return "";
  return callee.property.type === "Identifier"
    ? calleeName(callee.object) + "." + callee.property.name
    : "";
}

function calleeName(callee: Expression): string {
  if (callee.type === "Identifier") return callee.name;
  if (callee.type === "CallExpression") return calleeName(callee.callee) + "()";
  return memberName(callee);
}

function within(inner: Span, outer: Span) {
  return outer.start <= inner.start && inner.end <= outer.end && outer !== inner;
}

function paramOf(pattern: ParamPattern, parsed: Parsed): Param {
  if (pattern.type === "Identifier") return { name: pattern.name, fallback: undefined };
  if (pattern.type === "AssignmentPattern" && pattern.left.type === "Identifier") {
    return { name: pattern.left.name, fallback: numberOf(pattern.right, parsed, 0) };
  }
  return { name: "", fallback: undefined };
}

function numberOf(
  expression: Argument | undefined,
  parsed: Parsed,
  depth: number,
): number | undefined {
  if (expression === undefined || depth > deepestConstChain) return undefined;

  if (expression.type === "Literal") {
    return typeof expression.value === "number" ? expression.value : undefined;
  }
  if (expression.type === "Identifier") {
    return numberOf(parsed.inits.get(expression.name), parsed, depth + 1);
  }
  if (expression.type !== "BinaryExpression") return undefined;
  if (expression.left.type === "PrivateIdentifier") return undefined;
  return arithmetic(
    expression.operator,
    numberOf(expression.left, parsed, depth),
    numberOf(expression.right, parsed, depth),
  );
}

const operations: Record<string, (left: number, right: number) => number> = {
  "*": (left, right) => left * right,
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "/": (left, right) => left / right,
};

function arithmetic(operator: string, left: number | undefined, right: number | undefined) {
  const operation = operations[operator];
  if (operation === undefined || left === undefined || right === undefined) return undefined;
  return operation(left, right);
}

function resolveImport(file: string, source: string) {
  if (!source.startsWith(".")) return source;
  const base = resolve(dirname(file), source);
  const candidates = [base, base + ".ts", base + ".tsx", join(base, "index.ts")];
  return candidates.find((path) => existsSync(path) && !path.endsWith("/")) ?? base;
}

function emptyParsed(file: string, source: string, browser: boolean): Parsed {
  return {
    file,
    browser,
    lineStarts: lineStartsOf(source),
    fns: [],
    calls: [],
    loops: [],
    promises: [],
    races: [],
    inits: new Map(),
    imports: new Map(),
    reexports: new Map(),
  };
}

function addFn(parsed: Parsed, name: string, span: Span, params: ParamPattern[]) {
  parsed.fns.push({
    name,
    start: span.start,
    end: span.end,
    params: params.map((param) => paramOf(param, parsed)),
  });
}

function addLoop(parsed: Parsed, node: Span & { test: Expression | null }) {
  parsed.loops.push({ start: node.start, end: node.end, test: node.test });
}

function importedName(imported: { type: string; name?: string; value?: unknown }) {
  return imported.type === "Identifier" ? String(imported.name) : String(imported.value);
}

function parse(file: string, source: string, browser: boolean): Parsed {
  const parsed = emptyParsed(file, source, browser);
  const { program } = parseSync(file, source, { lang: file.endsWith(".tsx") ? "tsx" : "ts" });
  new Visitor({
    CallExpression(node) {
      const name = calleeName(node.callee);
      parsed.calls.push({ name, node, start: node.start, end: node.end });
      if (name === "Promise.race") parsed.races.push(node);
    },
    NewExpression(node) {
      if (node.callee.type === "Identifier" && node.callee.name === "Promise") {
        parsed.promises.push(node);
      }
    },
    VariableDeclarator(node) {
      if (node.id.type !== "Identifier" || node.init === null) return;
      parsed.inits.set(node.id.name, node.init);
      if (node.init.type === "ArrowFunctionExpression" || node.init.type === "FunctionExpression") {
        addFn(parsed, node.id.name, node.init, node.init.params);
      }
    },
    FunctionDeclaration(node) {
      if (node.id) addFn(parsed, node.id.name, node, node.params);
    },
    ForStatement(node) {
      addLoop(parsed, node);
    },
    WhileStatement(node) {
      addLoop(parsed, node);
    },
    DoWhileStatement(node) {
      addLoop(parsed, node);
    },
    ExportNamedDeclaration(node) {
      if (node.source === null) return;
      const from = resolveImport(file, node.source.value);
      for (const specifier of node.specifiers) {
        parsed.reexports.set(importedName(specifier.exported), {
          from,
          name: importedName(specifier.local),
        });
      }
    },
    ImportDeclaration(node) {
      const from = resolveImport(file, node.source.value);
      for (const specifier of node.specifiers) {
        if (specifier.type === "ImportSpecifier") {
          parsed.imports.set(specifier.local.name, {
            from,
            name: importedName(specifier.imported),
          });
        }
      }
    },
  }).visit(program);
  return parsed;
}

function lineStartsOf(source: string) {
  const starts = [0];
  for (let index = source.indexOf("\n"); index !== -1; index = source.indexOf("\n", index + 1)) {
    starts.push(index + 1);
  }
  return starts;
}

function lineOf(parsed: Parsed, offset: number) {
  return parsed.lineStarts.findLastIndex((start) => start <= offset) + 1;
}

function sleeperOf(name: string, parsed: Parsed, local: Map<string, Sleeper>, facts: FactsByFile) {
  const origin = parsed.imports.get(name);
  return origin ? facts.get(origin.from)?.sleepers.get(origin.name) : local.get(name);
}

function sleepFor(call: Call, duration: Argument | undefined, parsed: Parsed): Sleep {
  return { call, ms: numberOf(duration, parsed, 0) };
}

function isPromiseTimer(call: Call, parsed: Parsed) {
  const timerOfAPromise = parsed.promises.some((promise) => within(call, promise));
  return promiseTimers.has(call.name) && !parsed.imports.has(call.name) && timerOfAPromise;
}

function isPromisedTimer(call: Call, parsed: Parsed) {
  const origin = parsed.imports.get(call.name);
  return (
    origin !== undefined && promisedTimerModules.has(origin.from) && origin.name === "setTimeout"
  );
}

function isDirectSleep(call: Call, parsed: Parsed) {
  const isSleepMethod = sleepMethods.some((method) => call.name.endsWith(method));
  return bunSleeps.has(call.name) || isSleepMethod || isPromisedTimer(call, parsed);
}

function primitiveSleepOf(call: Call, parsed: Parsed): Sleep | undefined {
  const args = call.node.arguments;
  if (isDirectSleep(call, parsed)) {
    return sleepFor(call, args[0], parsed);
  }
  return isPromiseTimer(call, parsed) ? sleepFor(call, args[1], parsed) : undefined;
}

function helperSleepOf(call: Call, sleeper: Sleeper, parsed: Parsed): Sleep {
  if (sleeper.param === undefined) return { call, ms: sleeper.ms };
  const given = call.node.arguments[sleeper.param];
  const ms = given === undefined ? sleeper.ms : numberOf(given, parsed, 0);
  return { call, ms };
}

function sleepOf(
  call: Call,
  parsed: Parsed,
  local: Map<string, Sleeper>,
  facts: FactsByFile,
): Sleep | undefined {
  const primitive = primitiveSleepOf(call, parsed);
  if (primitive) return primitive;
  const sleeper = sleeperOf(call.name, parsed, local, facts);
  return sleeper ? helperSleepOf(call, sleeper, parsed) : undefined;
}

function inLoop(span: Span, parsed: Parsed) {
  return parsed.loops.some((loop) => within(span, loop));
}

function firstSleepIn(fn: Fn, parsed: Parsed, local: Map<string, Sleeper>, facts: FactsByFile) {
  return parsed.calls
    .filter((call) => within(call, fn))
    .map((call) => sleepOf(call, parsed, local, facts))
    .find((found) => found !== undefined && found.ms !== 0 && !pauseOfAPoll(found, parsed));
}

function withoutExtension(path: string) {
  return path.replace(/\.tsx?$/, "");
}

function fairNamesOf(parsed: Parsed) {
  const fair = [...fairHelpers].find(
    ([file]) => withoutExtension(file) === withoutExtension(parsed.file),
  );
  return fair?.[1].names ?? new Set<string>();
}

function inAFairHelper(span: Span, parsed: Parsed) {
  const names = fairNamesOf(parsed);
  return parsed.fns.some((fn) => names.has(fn.name) && within(span, fn));
}

function addSleepers(parsed: Parsed, local: Map<string, Sleeper>, facts: FactsByFile) {
  const before = local.size;
  const fair = fairNamesOf(parsed);
  for (const fn of parsed.fns.filter((found) => !local.has(found.name) && !fair.has(found.name))) {
    const sleep = firstSleepIn(fn, parsed, local, facts);
    if (sleep) local.set(fn.name, sleeperFrom(fn, sleep));
  }
  return local.size > before;
}

function addReexportedSleepers(parsed: Parsed, local: Map<string, Sleeper>, facts: FactsByFile) {
  for (const [name, origin] of parsed.reexports) {
    const sleeper = facts.get(origin.from)?.sleepers.get(origin.name);
    if (sleeper) local.set(name, sleeper);
  }
}

function sleepersOf(parsed: Parsed, facts: FactsByFile) {
  const local = new Map<string, Sleeper>();

  while (addSleepers(parsed, local, facts));

  addReexportedSleepers(parsed, local, facts);
  return local;
}

function sleeperFrom(fn: Fn, sleep: Sleep): Sleeper {
  const args = sleep.call.node.arguments;
  const index = fn.params.findIndex((param) =>
    args.some((arg) => arg.type === "Identifier" && arg.name === param.name),
  );
  if (index === -1) return { param: undefined, ms: sleep.ms };
  return { param: index, ms: fn.params[index]?.fallback };
}

function isServe(call: Call, parsed: Parsed) {
  const origin = parsed.imports.get(call.name);
  return call.name === "Bun.serve" || (origin?.from === "@tinkered/bun" && origin.name === "serve");
}

function isFakeOnPortZero(call: Call, parsed: Parsed) {
  return isServe(call, parsed) && optionOf(call.node.arguments[0], "port", parsed) === 0;
}

function bootOf(call: Call, parsed: Parsed, facts: FactsByFile): string[] {
  if (isFakeOnPortZero(call, parsed)) return [];

  if (bootPrimitives.has(call.name)) return [call.name];

  const origin = parsed.imports.get(call.name);

  if (!origin) return [];

  if (bootImports.get(origin.from)?.has(origin.name)) return [call.name];

  return facts.get(origin.from)?.booters.get(origin.name) ?? [];
}

function bootsIn(span: Span, parsed: Parsed, facts: FactsByFile, seen: Set<string>): string[] {
  const boots = parsed.calls
    .filter((found) => within(found, span))
    .flatMap((call) => [
      ...bootOf(call, parsed, facts),
      ...bootsOfLocal(call.name, parsed, facts, seen),
    ]);
  return [...new Set(boots)];
}

function bootsOfLocal(name: string, parsed: Parsed, facts: FactsByFile, seen: Set<string>) {
  const fn = parsed.fns.find((found) => found.name === name);
  if (!fn || seen.has(name)) return [];
  seen.add(name);
  return bootsIn(fn, parsed, facts, seen).map((boot) => name + " > " + boot);
}

function factsOf(parsed: Parsed, facts: FactsByFile): Facts {
  const booters = new Map<string, string[]>();
  for (const fn of parsed.fns) {
    const boots = bootsIn(fn, parsed, facts, new Set([fn.name]));
    if (boots.length > 0) {
      booters.set(
        fn.name,
        boots.map((boot) => fn.name + " > " + boot),
      );
    }
  }
  return { sleepers: sleepersOf(parsed, facts), booters };
}

function optionOf(argument: Argument | undefined, key: string, parsed: Parsed) {
  if (argument?.type !== "ObjectExpression") return undefined;
  const property = argument.properties.find(
    (found) =>
      found.type === "Property" && found.key.type === "Identifier" && found.key.name === key,
  );
  return property?.type === "Property" ? numberOf(property.value, parsed, 0) : undefined;
}

function constObjectOf(argument: Argument, parsed: Parsed) {
  const init = argument.type === "Identifier" ? parsed.inits.get(argument.name) : undefined;
  return init?.type === "ObjectExpression" ? init : undefined;
}

function timeoutOfArgument(argument: Argument, parsed: Parsed) {
  if (argument.type === "ObjectExpression") return optionOf(argument, "timeout", parsed);
  const constObject = constObjectOf(argument, parsed);
  if (constObject) return optionOf(constObject, "timeout", parsed);
  if (argument.type === "ArrowFunctionExpression" || argument.type === "FunctionExpression") {
    return undefined;
  }
  return numberOf(argument, parsed, 0);
}

function explicitTimeout(call: Call, parsed: Parsed) {
  return call.node.arguments
    .slice(1)
    .map((argument) => timeoutOfArgument(argument, parsed))
    .find((ms) => ms !== undefined);
}

function configured(parsed: Parsed, key: string) {
  const setConfig = parsed.calls.find((call) => call.name === "vi.setConfig");
  return setConfig ? optionOf(setConfig.node.arguments[0], key, parsed) : undefined;
}

function sideOf(parsed: Parsed) {
  return parsed.browser ? "browser" : "server";
}

function timeoutOfDescribe(run: Call, parsed: Parsed) {
  return parsed.calls
    .filter((call) => describeName.test(call.name) && within(run, call))
    .map((call) => explicitTimeout(call, parsed))
    .find((ms) => ms !== undefined);
}

function limitOfHook(hook: Call, parsed: Parsed): Limit {
  const ms = explicitTimeout(hook, parsed) ?? configured(parsed, "hookTimeout");
  return ms === undefined
    ? { ms: vitestHookTimeoutMs[sideOf(parsed)], explicit: false }
    : { ms, explicit: true };
}

function limitOfTest(run: Call, parsed: Parsed): Limit {
  const ms =
    explicitTimeout(run, parsed) ??
    timeoutOfDescribe(run, parsed) ??
    configured(parsed, "testTimeout");
  return ms === undefined
    ? { ms: vitestTestTimeoutMs[sideOf(parsed)], explicit: false }
    : { ms, explicit: true };
}

function limitOfRun(run: Call, parsed: Parsed): Limit {
  return hookNames.has(run.name) ? limitOfHook(run, parsed) : limitOfTest(run, parsed);
}

function runsOf(parsed: Parsed) {
  return parsed.calls.filter((call) => testName.test(call.name) || hookNames.has(call.name));
}

function shortest(limits: Limit[]) {
  return limits.reduce((least, limit) => (limit.ms < least.ms ? limit : least));
}

function limitAt(span: Span, parsed: Parsed, depth: number): Limit {
  const innermost = runsOf(parsed)
    .filter((run) => within(span, run))
    .at(-1);
  if (innermost) return limitOfRun(innermost, parsed);

  const fn = parsed.fns.filter((found) => within(span, found)).at(-1);
  const callers =
    fn && depth < deepestCallerChain ? parsed.calls.filter((call) => call.name === fn.name) : [];
  const limits = callers.map((call) => limitAt(call, parsed, depth + 1));
  if (limits.length > 0) return shortest(limits);
  return { ms: vitestTestTimeoutMs[sideOf(parsed)], explicit: false };
}

function findingsOf(parsed: Parsed, facts: FactsByFile) {
  const own = facts.get(parsed.file) ?? factsOf(parsed, facts);
  const sleeps = parsed.calls
    .map((call) => sleepOf(call, parsed, own.sleepers, facts))
    .filter((sleep) => sleep !== undefined);
  return [
    ...fixedSleeps(parsed, own, sleeps),
    ...shortPolls(parsed, sleeps),
    ...bootsOnTheDefault(parsed, facts),
  ].sort((a, b) => a.line - b.line);
}

function finding(parsed: Parsed, at: Span, rule: Rule, what: string): Finding {
  return { file: parsed.file, line: lineOf(parsed, at.start), rule, what };
}

function pauseOfAPoll(sleep: Sleep, parsed: Parsed) {
  const polls = parsed.calls.filter(
    (call) => call.name === "until" || call.name.endsWith(".until"),
  );
  const inAPoll = [...polls, ...parsed.races].some((poll) => within(sleep.call, poll));
  return inAPoll || inLoop(sleep.call, parsed);
}

function inASleeper(span: Span, parsed: Parsed, own: Facts) {
  return parsed.fns.some((fn) => own.sleepers.has(fn.name) && within(span, fn));
}

function isFixedSleep(sleep: Sleep, parsed: Parsed, own: Facts) {
  if (sleep.ms === 0 || pauseOfAPoll(sleep, parsed)) return false;
  return !inAFairHelper(sleep.call, parsed) && !inASleeper(sleep.call, parsed, own);
}

function fixedSleeps(parsed: Parsed, own: Facts, sleeps: Sleep[]) {
  return sleeps
    .filter((sleep) => isFixedSleep(sleep, parsed, own))
    .map((sleep) => {
      const what = sleep.call.name + "(" + String(sleep.ms ?? "?") + " ms) waits a fixed time";
      return finding(parsed, sleep.call, "fixed-sleep", what);
    });
}

function isDateNow(expression: Expression) {
  return expression.type === "CallExpression" && calleeName(expression.callee) === "Date.now";
}

function deadlineOf(expression: Expression, parsed: Parsed): Bound | undefined {
  const init = expression.type === "Identifier" ? parsed.inits.get(expression.name) : expression;
  if (init?.type !== "BinaryExpression" || init.operator !== "+") return undefined;
  const ms = numberOf(init.right, parsed, 0);
  return ms === undefined ? undefined : { ms };
}

function elapsedBoundOf(right: Expression, parsed: Parsed): Bound | undefined {
  const ms = numberOf(right, parsed, 0);
  return ms === undefined ? undefined : { ms };
}

function countBoundOf(right: Expression, parsed: Parsed): Bound | undefined {
  const count = numberOf(right, parsed, 0);
  return count === undefined ? undefined : { count };
}

function comparisonBoundOf(left: Expression, right: Expression, parsed: Parsed) {
  if (isDateNow(left)) return deadlineOf(right, parsed);
  if (
    left.type === "BinaryExpression" &&
    left.left.type !== "PrivateIdentifier" &&
    isDateNow(left.left)
  ) {
    return elapsedBoundOf(right, parsed);
  }
  return countBoundOf(right, parsed);
}

function boundOf(test: Expression | null, parsed: Parsed): Bound | undefined {
  if (test === null) return undefined;
  if (test.type === "LogicalExpression") {
    return boundOf(test.left, parsed) ?? boundOf(test.right, parsed);
  }
  if (test.type !== "BinaryExpression" || (test.operator !== "<" && test.operator !== "<=")) {
    return undefined;
  }
  return comparisonBoundOf(test.left, test.right, parsed);
}

function msOfBound(bound: Bound | undefined, pauseMs: number | undefined) {
  if (bound === undefined) return undefined;

  if ("ms" in bound) return bound.ms;
  return pauseMs === undefined ? undefined : bound.count * pauseMs;
}

function loopWaits(parsed: Parsed, sleeps: Sleep[]): Wait[] {
  return parsed.loops.flatMap((loop) => {
    const pause = sleeps.find((sleep) => within(sleep.call, loop));
    if (pause === undefined || pause.ms === 0) return [];
    const ms = msOfBound(boundOf(loop.test, parsed), pause.ms);
    return ms === undefined ? [] : [{ at: loop, ms, what: "a poll loop", poll: false }];
  });
}

function isALimitRace(sleep: Sleep, parsed: Parsed) {
  const raced = parsed.races.some((race) => within(sleep.call, race));
  return raced && !inLoop(sleep.call, parsed);
}

function raceWaits(parsed: Parsed, sleeps: Sleep[]): Wait[] {
  return sleeps.flatMap((sleep) => {
    if (sleep.ms === undefined || !isALimitRace(sleep, parsed)) return [];
    return [
      { at: sleep.call, ms: sleep.ms, what: "a race against " + sleep.call.name, poll: false },
    ];
  });
}

function pollTimeoutOf(call: Call, parsed: Parsed) {
  const option = call.node.arguments[1];
  if (call.name === "expect.poll") return optionOf(option, "timeout", parsed);
  if (call.name !== "vi.waitFor") return undefined;
  return numberOf(option, parsed, 0) ?? optionOf(option, "timeout", parsed);
}

function pollWaits(parsed: Parsed): Wait[] {
  return parsed.calls.flatMap((call) => {
    const ms = pollTimeoutOf(call, parsed);
    return ms === undefined
      ? []
      : [{ at: call, ms, what: call.name, poll: call.name === "expect.poll" }];
  });
}

function givesUpTooSoon(wait: Wait, limit: Limit, parsed: Parsed) {
  if (parsed.browser && wait.poll) return wait.ms < limit.ms * browserPollShare;
  return wait.ms < limit.ms || (wait.ms === limit.ms && !limit.explicit);
}

function shortPolls(parsed: Parsed, sleeps: Sleep[]) {
  const waits = [...loopWaits(parsed, sleeps), ...raceWaits(parsed, sleeps), ...pollWaits(parsed)];
  return waits.flatMap((wait) => {
    const limit = limitAt(wait.at, parsed, 0);
    if (!givesUpTooSoon(wait, limit, parsed)) return [];
    const what =
      wait.what +
      " gives up at " +
      String(wait.ms) +
      " ms in a test of " +
      String(limit.ms) +
      " ms";
    return [finding(parsed, wait.at, "short-poll", what)];
  });
}

function bootsOnTheDefault(parsed: Parsed, facts: FactsByFile) {
  return runsOf(parsed).flatMap((run) => {
    const limit = limitOfRun(run, parsed);
    const boots = limit.explicit ? [] : bootsIn(run, parsed, facts, new Set());
    if (boots.length === 0) return [];
    const what =
      run.name +
      " boots (" +
      boots.join(", ") +
      ") on the default limit of " +
      String(limit.ms) +
      " ms";
    return [finding(parsed, run, "boot-on-default", what)];
  });
}

function skipsDir(name: string) {
  return name === "fixtures" || name === "node_modules" || name.startsWith(".gen-");
}

function testFilesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return skipsDir(entry.name) ? [] : testFilesUnder(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function sizeOf(facts: FactsByFile) {
  return [...facts.values()].reduce(
    (size, one) => size + one.sleepers.size + one.booters.size,
    facts.size,
  );
}

function addFacts(parsed: Parsed[], facts: FactsByFile) {
  const before = sizeOf(facts);
  for (const one of parsed) facts.set(one.file, factsOf(one, facts));
  return sizeOf(facts) > before;
}

function scanOf(files: string[]): Scan {
  const parsed = files.map((file) =>
    parse(file, readFileSync(file, "utf8"), relative(testsDir, file).startsWith("browser/")),
  );
  const facts: FactsByFile = new Map();
  while (addFacts(parsed, facts));
  return { parsed, facts };
}

const scans: Scan[] = [];

function scanOfTests() {
  const scan = scans[0] ?? scanOf(testFilesUnder(testsDir));
  scans[0] = scan;
  return scan;
}

function markedLinesOf(source: string) {
  return source.split("\n").flatMap((line, index) => {
    const rule = marker.exec(line)?.[1];
    return rule === undefined ? [] : [String(index + 1) + " " + rule];
  });
}

function fixtureFileOf(name: string) {
  const support = /^(.+)\.support\.ts\.txt$/.exec(name)?.[1];
  return support === undefined
    ? join(testsDir, name.replace(/\.txt$/, ""))
    : join(testsDir, "support", support);
}

function parseFixture(name: string) {
  const source = readFileSync(join(fixturesDir, name), "utf8");
  return parse(fixtureFileOf(name), source, name.includes(".browser."));
}

function factsWithSupportFixtures() {
  const facts = new Map(scanOfTests().facts);
  const supports = fixtureNames.filter((found) => found.includes(".support.")).map(parseFixture);
  while (addFacts(supports, facts));
  return facts;
}

function fixtureFindings(name: string) {
  return findingsOf(parseFixture(name), factsWithSupportFixtures());
}

function countKeyOf(found: Finding) {
  return relative(testsDir, found.file) + " | " + found.rule;
}

function countsOf(findings: Finding[]): Counts {
  const counts: Counts = new Map();
  for (const found of findings) {
    counts.set(countKeyOf(found), (counts.get(countKeyOf(found)) ?? 0) + 1);
  }
  return counts;
}

function linesOfCounts(counts: Counts) {
  return [...counts]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => key + " | " + String(count));
}

function countsOfText(text: string): Counts {
  const counts: Counts = new Map();
  for (const line of text.split("\n").filter((found) => found !== "")) {
    const at = line.lastIndexOf(" | ");
    counts.set(line.slice(0, at), Number(line.slice(at + 3)));
  }
  return counts;
}

function ratchetOf(counts: Counts, baseline: Counts) {
  return {
    over: [...counts.keys()].filter((key) => (counts.get(key) ?? 0) > (baseline.get(key) ?? 0)),
    fewer: [...baseline.keys()].filter((key) => (counts.get(key) ?? 0) < (baseline.get(key) ?? 0)),
  };
}

const fixOfNewWait = "wait for a signal, or name the window (tests/support/wait.ts)";

const hintOfARename = "a file was renamed? rename its lines in tests/fixtures/waits/baseline.txt";

const commandToLowerTheBaseline =
  "offload --pull tests/fixtures/waits/baseline.txt -- env WAITS_BASELINE=write bunx --bun vitest run tests/waits-static.test.ts";

function ruleOfKey(key: string) {
  return key.slice(key.lastIndexOf(" | ") + 3);
}

function lineOfNewWait(found: Finding) {
  const at = relative(testsDir, found.file) + ":" + String(found.line);
  return at + " " + found.rule + ": " + found.what + ": " + fixOfNewWait;
}

function extraFindingsOf(findings: Finding[], key: string, allowed: number) {
  return findings.filter((found) => countKeyOf(found) === key).slice(allowed);
}

function renameHintOf(counts: Counts, baseline: Counts) {
  const gone = [...baseline.keys()].filter((key) => !counts.has(key));
  const added = [...counts.keys()].filter((key) => !baseline.has(key));
  const renamed = added.some((key) => gone.some((old) => ruleOfKey(old) === ruleOfKey(key)));
  return renamed ? [hintOfARename] : [];
}

function newWaitsOf(findings: Finding[], baseline: Counts) {
  const counts = countsOf(findings);
  const extra = ratchetOf(counts, baseline).over.flatMap((key) =>
    extraFindingsOf(findings, key, baseline.get(key) ?? 0),
  );
  return [...extra.map(lineOfNewWait), ...renameHintOf(counts, baseline)];
}

function fewerWaitsOf(counts: Counts, baseline: Counts) {
  const files = ratchetOf(counts, baseline).fewer.map((key) => key.slice(0, key.indexOf(" | ")));
  return [...new Set(files)].map(
    (file) =>
      "fewer waits in " + file + ": run " + commandToLowerTheBaseline + " to lower the count",
  );
}

function writeBaseline(path: string, counts: Counts) {
  const baseline = countsOfText(readFileSync(path, "utf8"));
  const lowered: Counts = new Map();

  for (const [key, allowed] of baseline) {
    const count = Math.min(allowed, counts.get(key) ?? 0);
    if (count > 0) lowered.set(key, count);
  }

  const lines = linesOfCounts(lowered);
  writeFileSync(path, lines.map((line) => line + "\n").join(""));
  return { lines, refused: ratchetOf(counts, baseline).over };
}

function writesTheBaseline() {
  return process.env.WAITS_BASELINE === "write";
}

function findingsOfTests() {
  const { parsed, facts } = scanOfTests();
  return parsed.flatMap((one) => findingsOf(one, facts));
}

function baselineOfTests() {
  return countsOfText(readFileSync(baselinePath, "utf8"));
}

const fixtureNames = readdirSync(fixturesDir).filter((name) => name.endsWith(".ts.txt"));

beforeAll(() => {
  scanOfTests();
}, scanOfAllTestsMs);

test("tests/fixtures/waits has a fixture for each rule, for each wait that is fair and for each probe", () => {
  expect(fixtureNames.toSorted()).toEqual([
    "absence.bad.ts.txt",
    "boot-fakes.good.ts.txt",
    "boot-on-default.bad.ts.txt",
    "const-timeout.good.ts.txt",
    "fair.good.ts.txt",
    "fixed-sleep.bad.ts.txt",
    "probe-helper-sleeps.bad.ts.txt",
    "probe-interval.bad.ts.txt",
    "probe-reexport.bad.ts.txt",
    "probe-reexport.support.ts.txt",
    "probe-sleep-of-a-variable.bad.ts.txt",
    "probe-sleep-sync.bad.ts.txt",
    "probe-support-helper.bad.ts.txt",
    "probe-support-helper.support.ts.txt",
    "probe-timer-as-delay.bad.ts.txt",
    "probe-timer-callback.bad.ts.txt",
    "probe-wait-for-timeout.bad.ts.txt",
    "race-pause.good.ts.txt",
    "short-poll.bad.ts.txt",
    "short-poll.browser.bad.ts.txt",
    "wait.support.ts.txt",
  ]);
});

test.each([...fairHelpers].map(([file, fair]) => [file, fair.reason]))(
  "%s has each fair helper by its name: %s",
  (file) => {
    const names = new Set(parse(file, readFileSync(file, "utf8"), false).fns.map((fn) => fn.name));
    const fair = fairHelpers.get(file)?.names ?? new Set<string>();
    expect([...fair].filter((name) => !names.has(name))).toEqual([]);
  },
);

test("a new helper of tests/support/wait.ts that sleeps is no fair helper, so its callers are found", () => {
  const facts = factsOf(parseFixture("wait.support.ts.txt"), new Map());
  expect([...facts.sleepers.keys()]).toEqual(["settle"]);
});

test.each(fixtureNames)("the check finds each marked line of %s and no other line", (name) => {
  const marked = markedLinesOf(readFileSync(join(fixturesDir, name), "utf8"));
  expect(marked.length > 0).toBe(name.includes(".bad."));
  expect(fixtureFindings(name).map((found) => String(found.line) + " " + found.rule)).toEqual(
    marked,
  );
});

test("a baseline line names the file, the rule and the count, and no line or test", () => {
  expect(linesOfCounts(countsOf(fixtureFindings("absence.bad.ts.txt")))).toEqual([
    "absence.bad.ts | fixed-sleep | 2",
  ]);
});

test("the ratchet fails on a count that goes up or a new (file, rule), and a lower count passes", () => {
  const baseline: Counts = new Map([
    ["a.test.ts | fixed-sleep", 2],
    ["b.test.ts | short-poll", 2],
    ["c.test.ts | boot-on-default", 1],
  ]);
  const counts: Counts = new Map([
    ["a.test.ts | fixed-sleep", 3],
    ["b.test.ts | short-poll", 1],
    ["d.test.ts | fixed-sleep", 1],
  ]);
  expect(ratchetOf(counts, baseline)).toEqual({
    over: ["a.test.ts | fixed-sleep", "d.test.ts | fixed-sleep"],
    fewer: ["b.test.ts | short-poll", "c.test.ts | boot-on-default"],
  });
});

test("a rename of a test or a moved line keeps the count, so the ratchet passes", () => {
  const before = fixtureFindings("absence.bad.ts.txt");
  const moved = before.map((found) => ({ ...found, line: found.line + 10 }));
  expect(ratchetOf(countsOf(moved), countsOf(before))).toEqual({ over: [], fewer: [] });
});

test("a fail of the ratchet names only the findings over the count, with file:line and what to do", () => {
  const findings = fixtureFindings("absence.bad.ts.txt");
  const baseline: Counts = new Map([["absence.bad.ts | fixed-sleep", 1]]);

  expect(newWaitsOf(findings, baseline)).toEqual([
    "absence.bad.ts:16 fixed-sleep: Bun.sleep(50 ms) waits a fixed time: wait for a signal, or name the window (tests/support/wait.ts)",
  ]);
});

test("a new (file, rule) beside a gone (file, rule) of the same rule asks if a file was renamed", () => {
  const findings = fixtureFindings("absence.bad.ts.txt");
  const baseline: Counts = new Map([["absence.old.ts | fixed-sleep", 2]]);

  expect(newWaitsOf(findings, baseline)).toEqual([
    ...findings.map(lineOfNewWait),
    "a file was renamed? rename its lines in tests/fixtures/waits/baseline.txt",
  ]);
});

test("a lower count passes with one line for each file that says how to lower the count", () => {
  const baseline: Counts = new Map([
    ["a.test.ts | fixed-sleep", 2],
    ["a.test.ts | short-poll", 1],
  ]);

  expect(fewerWaitsOf(new Map([["a.test.ts | fixed-sleep", 1]]), baseline)).toEqual([
    "fewer waits in a.test.ts: run offload --pull tests/fixtures/waits/baseline.txt -- env WAITS_BASELINE=write bunx --bun vitest run tests/waits-static.test.ts to lower the count",
  ]);
});

test("WAITS_BASELINE=write only lowers counts, and refuses to raise a count or add a (file, rule)", () => {
  const path = join(mkdtempSync(join(tmpdir(), "waits-baseline-")), "baseline.txt");
  writeFileSync(
    path,
    "a.test.ts | fixed-sleep | 3\nb.test.ts | short-poll | 1\nc.test.ts | short-poll | 2\n",
  );
  const counts: Counts = new Map([
    ["a.test.ts | fixed-sleep", 1],
    ["c.test.ts | short-poll", 5],
    ["d.test.ts | boot-on-default", 1],
  ]);

  expect(writeBaseline(path, counts)).toEqual({
    lines: ["a.test.ts | fixed-sleep | 1", "c.test.ts | short-poll | 2"],
    refused: ["c.test.ts | short-poll", "d.test.ts | boot-on-default"],
  });

  expect(readFileSync(path, "utf8")).toBe(
    "a.test.ts | fixed-sleep | 1\nc.test.ts | short-poll | 2\n",
  );
});

test(
  "no count of a (file, rule) in tests/ is above tests/fixtures/waits/baseline.txt",
  () => {
    expect(newWaitsOf(findingsOfTests(), baselineOfTests())).toEqual([]);
  },
  scanOfAllTestsMs,
);

test(
  "a lower count of a (file, rule) in tests/ passes, says how to lower the count, and WAITS_BASELINE=write lowers it",
  () => {
    const counts = countsOf(findingsOfTests());

    if (writesTheBaseline()) writeBaseline(baselinePath, counts);

    const fewer = fewerWaitsOf(counts, baselineOfTests());
    for (const line of fewer) console.info(line);

    expect(writesTheBaseline() ? fewer : []).toEqual([]);
  },
  scanOfAllTestsMs,
);
