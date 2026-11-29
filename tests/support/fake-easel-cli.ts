import {
  appendFileSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  watch,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const dir = process.env.FAKE_EASEL_DIR ?? "";
const stateFile = join(dir, "state.json");
const lockName = "state.lock";
const lockFile = join(dir, lockName);
const lockDir = dir === "" ? "." : dir;
const timesFile = join(dir, "times.jsonl");

type Page = { key: string; name: string };

type Frame = {
  id: string;
  name: string;
  page: string | null;
  version: number;
  w: number;
  h: number;
};

type Section = { key: string; name: string; page: string; gap: number; columns: string[][] };
type State = { n: number; calls: string[][]; pages: Page[]; frames: Frame[]; sections: Section[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === "string";

const isNumber = (value: unknown): value is number => typeof value === "number";

const isListOf = <T>(value: unknown, isItem: (item: unknown) => item is T): value is T[] =>
  Array.isArray(value) && value.every(isItem);

const isStrings = (value: unknown): value is string[] => isListOf(value, isString);

const isPage = (value: unknown): value is Page =>
  isRecord(value) && isString(value.key) && isString(value.name);

const isFrame = (value: unknown): value is Frame =>
  isRecord(value) &&
  isString(value.id) &&
  isString(value.name) &&
  (value.page === null || isString(value.page)) &&
  isNumber(value.version) &&
  isNumber(value.w) &&
  isNumber(value.h);

const isSection = (value: unknown): value is Section =>
  isRecord(value) &&
  isString(value.key) &&
  isString(value.name) &&
  isString(value.page) &&
  isNumber(value.gap) &&
  isListOf(value.columns, isStrings);

const isState = (value: unknown): value is State =>
  isRecord(value) &&
  isNumber(value.n) &&
  isListOf(value.calls, isStrings) &&
  isListOf(value.pages, isPage) &&
  isListOf(value.frames, isFrame) &&
  isListOf(value.sections, isSection);

const emptyState: State = { n: 0, calls: [], pages: [], frames: [], sections: [] };

const readState = (): State => {
  if (!existsSync(stateFile)) return emptyState;
  const read: unknown = JSON.parse(readFileSync(stateFile, "utf8"));
  if (!isState(read)) {
    throw new Error(`fake easel: ${stateFile} does not have the shape of a state`);
  }
  return read;
};

const codeOf = (error: unknown) =>
  error instanceof Error && "code" in error ? error.code : undefined;

const lockWaitMs = Number(process.env.FAKE_EASEL_LOCK_MS ?? "10000");
const wakeMs = 100;
const breakFile = join(dir, `${lockName}.break`);

const holderOfTheLock = () => {
  try {
    return Number(readFileSync(lockFile, "utf8"));
  } catch (error) {
    if (codeOf(error) === "ENOENT") return null;
    throw error;
  }
};

const holderIsGone = (pid: number | null) => {
  if (pid === null || !Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return codeOf(error) === "ESRCH";
  }
};

const openAlone = (path: string) => {
  try {
    return openSync(path, "wx");
  } catch (error) {
    if (codeOf(error) !== "EEXIST") throw error;
    return null;
  }
};

const breakTheLockOf = (gone: number | null) => {
  const breaking = openAlone(breakFile);
  if (breaking === null) return;
  try {
    if (holderOfTheLock() === gone) unlinkSync(lockFile);
  } finally {
    closeSync(breaking);
    unlinkSync(breakFile);
  }
};

const nextChangeOf = (watched: string, ready: () => boolean) =>
  new Promise<void>((woken) => {
    const wakeOnce = () => {
      clearTimeout(timer);
      watcher.close();
      woken();
    };
    const watcher = watch(lockDir, (_, name) => {
      if (name === watched) wakeOnce();
    });
    const timer = setTimeout(wakeOnce, wakeMs);
    if (ready()) wakeOnce();
  });

const nextWake = () => nextChangeOf(lockName, () => !existsSync(lockFile));

const takeTheLock = async () => {
  const deadline = Date.now() + lockWaitMs;
  for (;;) {
    const held = openAlone(lockFile);
    if (held !== null) {
      writeFileSync(held, String(process.pid));
      return held;
    }

    const holder = holderOfTheLock();
    if (holderIsGone(holder)) breakTheLockOf(holder);
    else if (Date.now() >= deadline) {
      throw new Error(
        `fake easel: ${lockFile} is held by pid ${String(holder)} after ${String(lockWaitMs)} ms`,
      );
    }
    await nextWake();
  }
};

const writeState = (next: State) => {
  const written = `${stateFile}.${process.pid}`;
  writeFileSync(written, JSON.stringify(next));
  renameSync(written, stateFile);
};

const { positionals, values } = parseArgs({
  args: process.argv.slice(2),
  allowPositionals: true,
  options: {
    json: { type: "boolean" },
    o: { type: "string", short: "o" },
    id: { type: "string" },
    base: { type: "string" },
    name: { type: "string" },
    size: { type: "string" },
    page: { type: "string" },
    section: { type: "string" },
    after: { type: "string" },
    below: { type: "string" },
    gap: { type: "string" },
    at: { type: "string" },
    scale: { type: "string" },
  },
});

if (process.env.FAKE_EASEL_REFUSE === positionals[0]) {
  process.stderr.write("fake easel: refused\n");
  process.exit(1);
}

const namesIn = (listed: string | undefined): string[] => {
  if (listed === undefined) return [];
  const read: unknown = JSON.parse(listed);
  if (!isStrings(read)) throw new Error(`fake easel: ${listed} is not a list of names`);
  return read;
};

const ownName = values.name ?? "";
const refusedNames = namesIn(process.env.FAKE_EASEL_REFUSE_NAMES);
const endOrder = namesIn(process.env.FAKE_EASEL_END_ORDER);
const mostWaitForTheEndOrderMs = Number(process.env.FAKE_EASEL_END_ORDER_MS ?? "5000");
const timesName = "times.jsonl";

appendFileSync(
  join(dir, "starts.jsonl"),
  `${JSON.stringify({ pid: process.pid, name: values.name ?? null })}\n`,
);

const writeTheTimes = (more: Record<string, unknown>) => {
  const times = { start: performance.timeOrigin, end: Date.now(), pid: process.pid };
  appendFileSync(
    timesFile,
    `${JSON.stringify({ ...times, name: values.name ?? null, ...more })}\n`,
  );
};

const namesThatEnded = () =>
  existsSync(timesFile)
    ? readFileSync(timesFile, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line): unknown => JSON.parse(line))
        .flatMap((times) => (isRecord(times) && isString(times.name) ? [times.name] : []))
    : [];

const namesToEndFirst = endOrder.slice(0, Math.max(0, endOrder.indexOf(ownName)));
const theyEnded = () => namesToEndFirst.every((name) => namesThatEnded().includes(name));
const endOrderDeadline = Date.now() + mostWaitForTheEndOrderMs;

while (!theyEnded() && Date.now() < endOrderDeadline) await nextChangeOf(timesName, theyEnded);

if (refusedNames.includes(ownName)) {
  process.stderr.write(`fake easel: refused ${ownName}\n`);
  writeTheTimes({ refused: true });
  process.exit(1);
}

const lock = { held: await takeTheLock(), open: true };

const giveBackTheLock = () => {
  if (!lock.open) return;
  lock.open = false;
  closeSync(lock.held);
  unlinkSync(lockFile);
};

process.on("exit", giveBackTheLock);

const state = readState();

state.calls.push(process.argv.slice(2));

const [command, , ...rest] = positionals;
const next = (prefix: string) => `${prefix}${++state.n}`;
const frameOf = (id: string) => state.frames.find((frame) => frame.id === id);
const stored = (id: string) => join(dir, "frames", id);

const unplace = (id: string) => {
  for (const section of state.sections) {
    section.columns = section.columns
      .map((column) => column.filter((each) => each !== id))
      .filter((column) => column.length > 0);
  }
};

const columnOf = (id: string) => {
  for (const section of state.sections) {
    const at = section.columns.findIndex((column) => column.includes(id));
    if (at >= 0) return { section, at };
  }
  return null;
};

const sectionNamed = (page: string, name: string) => {
  const found = state.sections.find((each) => each.page === page && each.name === name);
  if (found) return found;

  const made: Section = { key: next("s"), name, page, gap: 0, columns: [] };
  state.sections.push(made);
  return made;
};

const placeInSection = (frame: Frame, page: string, name: string) => {
  unplace(frame.id);
  sectionNamed(page, name).columns.push([frame.id]);
  frame.page = page;
};

const placeNear = (frame: Frame, near: string, after: boolean) => {
  unplace(frame.id);
  const found = columnOf(near);
  if (!found) throw new Error(`fake easel: ${near} is in no section`);

  const column = found.section.columns[found.at] ?? [];
  if (after) found.section.columns.splice(found.at + 1, 0, [frame.id]);
  else column.splice(column.indexOf(near) + 1, 0, frame.id);
  frame.page = found.section.page;
};

const sizeOf = (size: string) => {
  const [w = 0, h = 0] = size.split("x").map(Number);
  return { w, h };
};

const place = (id: string) => {
  const frame = frameOf(id);
  if (!frame) throw new Error(`fake easel: no frame ${id}`);

  if (values.size) Object.assign(frame, sizeOf(values.size));
  const near = values.after ?? values.below;
  if (near) return placeNear(frame, near, Boolean(values.after));
  if (values.page && values.section) return placeInSection(frame, values.page, values.section);
  if (values.page) frame.page = values.page;
};

const put = (file: string) => {
  mkdirSync(join(dir, "frames"), { recursive: true });
  if (values.id) {
    const frame = frameOf(values.id);
    if (!frame || String(frame.version) !== values.base) throw new Error("fake easel: stale base");
    frame.version += 1;
    copyFileSync(file, stored(frame.id));
    return { id: frame.id, version: frame.version };
  }

  const id = next("f");
  state.frames.push({ id, name: values.name ?? id, page: null, version: 1, w: 0, h: 0 });
  copyFileSync(file, stored(id));
  place(id);
  return { id, version: 1 };
};

const answers: Record<string, () => unknown> = {
  pages: () => ({ pages: state.pages }),
  page: () => {
    const key = next("p");
    state.pages.push({ key, name: positionals[3] ?? "" });
    return { key };
  },
  ls: () => ({ rev: state.n, frames: state.frames }),
  get: () => {
    copyFileSync(stored(rest[0] ?? ""), values.o ?? "");
    return {};
  },
  shot: () => {
    copyFileSync(stored(rest[0] ?? ""), values.o ?? "");
    return {};
  },
  put: () => put(rest[0] ?? ""),
  move: () => {
    place(rest[0] ?? "");
    return {};
  },
  layout: () => ({ sections: state.sections.filter((section) => section.page === values.page) }),
  section: () => {
    const found = state.sections.find((each) => each.name === rest[0] && each.page === values.page);
    if (found) found.gap = Number(values.gap);
    return {};
  },
};

const answer = answers[command ?? ""]?.();
writeState(state);
giveBackTheLock();

writeTheTimes({});

process.stdout.write(`${JSON.stringify(answer ?? null)}\n`);
