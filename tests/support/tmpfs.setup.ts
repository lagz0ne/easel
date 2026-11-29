import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll } from "vite-plus/test";

type ExecProbe = (folder: string) => boolean;
type Cleanup = () => void;

const ramDisk = "/dev/shm";

function runProbeFile(probe: string) {
  writeFileSync(probe, "#!/bin/sh\nexit 0\n");
  chmodSync(probe, 0o755);
  return spawnSync(probe).status === 0;
}

export function fileRunsIn(folder: string) {
  const probe = join(folder, "easel-exec-probe");
  try {
    return runProbeFile(probe);
  } catch {
    return false;
  } finally {
    rmSync(probe, { force: true });
  }
}

function runnableFolderIn(candidate: string, canRun: ExecProbe) {
  if (!existsSync(candidate)) return undefined;
  const folder = mkdtempSync(join(candidate, "easel-test-"));
  if (canRun(folder)) return folder;
  rmSync(folder, { recursive: true, force: true });
  return undefined;
}

export function filesInRam(
  candidate: string,
  canRun: ExecProbe,
  atEnd: (cleanup: Cleanup) => void,
) {
  const folder = runnableFolderIn(candidate, canRun);
  if (folder === undefined) return;
  const diskTmp = process.env.TMPDIR;
  process.env.TMPDIR = folder;

  atEnd(() => {
    if (diskTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = diskTmp;
    rmSync(folder, { recursive: true, force: true });
  });
}

filesInRam(ramDisk, fileRunsIn, afterAll);
