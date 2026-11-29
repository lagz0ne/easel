import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";

import { afterAll } from "vite-plus/test";

const ramDisk = "/dev/shm";

function testFilesInRam() {
  const diskTmp = process.env.TMPDIR;
  const folder = mkdtempSync(join(ramDisk, "easel-test-"));
  process.env.TMPDIR = folder;

  afterAll(() => {
    if (diskTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = diskTmp;
    rmSync(folder, { recursive: true, force: true });
  });
}

if (existsSync(ramDisk)) testFilesInRam();
