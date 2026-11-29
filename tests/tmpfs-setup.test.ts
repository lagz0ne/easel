import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, expect, test } from "vite-plus/test";

import { fileRunsIn, filesInRam } from "./support/tmpfs.setup";

const madeFolders: string[] = [];

function candidateFolder() {
  const folder = mkdtempSync(join(tmpdir(), "easel-tmpfs-candidate-"));
  madeFolders.push(folder);
  return folder;
}

afterEach(() => {
  for (const folder of madeFolders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

const fileCannotRun = () => false;
const fileCanRun = () => true;

test("a candidate dir where a file cannot run keeps the old TMPDIR and leaves no folder there", () => {
  const candidate = candidateFolder();
  const oldTmp = process.env.TMPDIR;
  const cleanups: Array<() => void> = [];

  filesInRam(candidate, fileCannotRun, (cleanup) => cleanups.push(cleanup));

  expect(process.env.TMPDIR).toBe(oldTmp);
  expect(cleanups).toHaveLength(0);
  expect(readdirSync(candidate)).toEqual([]);
});

test("a candidate dir where a file can run gets TMPDIR, and the cleanup gives back the old TMPDIR", () => {
  const candidate = candidateFolder();
  const oldTmp = process.env.TMPDIR;
  const cleanups: Array<() => void> = [];

  filesInRam(candidate, fileCanRun, (cleanup) => cleanups.push(cleanup));
  const movedTmp = process.env.TMPDIR;
  for (const cleanup of cleanups) cleanup();

  expect(movedTmp?.startsWith(join(candidate, "easel-test-"))).toBe(true);
  expect(cleanups).toHaveLength(1);
  expect(process.env.TMPDIR).toBe(oldTmp);
  expect(movedTmp !== undefined && existsSync(movedTmp)).toBe(false);
});

test("a candidate dir that does not exist keeps the old TMPDIR", () => {
  const oldTmp = process.env.TMPDIR;
  const cleanups: Array<() => void> = [];

  filesInRam(join(candidateFolder(), "absent"), fileCanRun, (cleanup) => cleanups.push(cleanup));

  expect(process.env.TMPDIR).toBe(oldTmp);
  expect(cleanups).toHaveLength(0);
});

test("the exec probe runs a small file in a dir that allows it, and removes the file", () => {
  const folder = candidateFolder();

  expect(fileRunsIn(folder)).toBe(true);
  expect(readdirSync(folder)).toEqual([]);
});

test("the exec probe says no for a dir where it cannot write its file", () => {
  expect(fileRunsIn(join(candidateFolder(), "absent"))).toBe(false);
});
