import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, expect, test } from "vite-plus/test";
import { z } from "zod";

import { provesNothingIn } from "./support/wait";

const fake = join(import.meta.dirname, "support", "fake-easel-cli.ts");
const folder = mkdtempSync(join(tmpdir(), "fake-easel-cli-"));
const callsAtOnce = 20;
const spawnsLimitMs = 20_000;
const heldLockWindowMs = 1_000;
const shortLockDeadlineMs = 300;

afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

const fakeState = z.object({
  n: z.number(),
  calls: z.array(z.array(z.string())),
  pages: z.array(z.object({ key: z.string(), name: z.string() })),
});

const emptyDir = (name: string) => {
  const dir = join(folder, name);
  const empty = { n: 0, calls: [], pages: [], frames: [], sections: [] };
  mkdirSync(dir);
  writeFileSync(join(dir, "state.json"), JSON.stringify(empty));
  return dir;
};

const call = (dir: string, args: string[], more: Record<string, string> = {}) =>
  Bun.spawn([process.execPath, fake, ...args, "--json"], {
    env: { ...process.env, ...more, FAKE_EASEL_DIR: dir },
    stdout: "pipe",
    stderr: "pipe",
  });

const answerOf = async (running: ReturnType<typeof call>) => {
  const [code, out, err] = await Promise.all([
    running.exited,
    new Response(running.stdout).text(),
    new Response(running.stderr).text(),
  ]);
  return { code, out: out.trim(), err };
};

const stateOf = (dir: string) =>
  fakeState.parse(JSON.parse(readFileSync(join(dir, "state.json"), "utf8")));

test(
  "20 calls at once lose no write: each page, each call and each key is in the state",
  async () => {
    const dir = emptyDir("at-once");
    const names = Array.from({ length: callsAtOnce }, (_, at) => `page ${String(at)}`);
    const answers = await Promise.all(
      names.map((name) => answerOf(call(dir, ["page", "new", "c", name]))),
    );

    expect(answers.filter((each) => each.code !== 0)).toEqual([]);
    const state = stateOf(dir);
    expect(state.n).toBe(callsAtOnce);
    expect(state.calls).toHaveLength(callsAtOnce);
    expect(state.pages.map((page) => page.name).toSorted()).toEqual(names.toSorted());
    expect(new Set(state.pages.map((page) => page.key)).size).toBe(callsAtOnce);
    expect(existsSync(join(dir, "state.lock"))).toBe(false);
  },
  spawnsLimitMs,
);

test(
  "a call waits while another holds the lock, and answers when the lock is free",
  async () => {
    const dir = emptyDir("held");
    const lock = join(dir, "state.lock");
    writeFileSync(lock, String(process.pid));

    const waiting = call(dir, ["page", "new", "c", "late"]);
    const ended = { yes: false };
    const answer = answerOf(waiting).then((said) => {
      ended.yes = true;
      return said;
    });
    await provesNothingIn(
      "the end of a call that waits for the lock",
      () => ended.yes,
      heldLockWindowMs,
    );

    unlinkSync(lock);
    expect(await answer).toMatchObject({ code: 0 });
    expect(stateOf(dir).pages.map((page) => page.name)).toEqual(["late"]);
  },
  spawnsLimitMs,
);

test(
  "a call that fails gives back the lock and writes nothing, so the next call answers",
  async () => {
    const dir = emptyDir("fails");
    const failed = await answerOf(call(dir, ["get", "c", "none", "-o", join(dir, "out")]));
    expect(failed.code).not.toBe(0);
    expect(existsSync(join(dir, "state.lock"))).toBe(false);
    expect(stateOf(dir).calls).toEqual([]);

    const next = await answerOf(call(dir, ["pages", "c"]));
    expect(next).toMatchObject({ code: 0, out: '{"pages":[]}' });
  },
  spawnsLimitMs,
);

test(
  "a lock of a process that is gone is taken, so the call answers and gives the lock back",
  async () => {
    const dir = emptyDir("gone");
    const gone = Bun.spawnSync([process.execPath, "-e", "0"]).pid;
    writeFileSync(join(dir, "state.lock"), String(gone));

    const answered = await answerOf(call(dir, ["pages", "c"]));
    expect(answered).toMatchObject({ code: 0, out: '{"pages":[]}' });
    expect(existsSync(join(dir, "state.lock"))).toBe(false);
  },
  spawnsLimitMs,
);

test(
  "a lock held past the deadline fails the call with the pid of its holder, and stays",
  async () => {
    const dir = emptyDir("past");
    const lock = join(dir, "state.lock");
    writeFileSync(lock, String(process.pid));

    const failed = await answerOf(
      call(dir, ["pages", "c"], { FAKE_EASEL_LOCK_MS: String(shortLockDeadlineMs) }),
    );
    expect(failed.code).not.toBe(0);
    expect(failed.err).toContain(
      `is held by pid ${String(process.pid)} after ${String(shortLockDeadlineMs)} ms`,
    );
    expect(readFileSync(lock, "utf8")).toBe(String(process.pid));
    unlinkSync(lock);
  },
  spawnsLimitMs,
);
