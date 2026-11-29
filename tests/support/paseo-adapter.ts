import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

import { AckPolicy, jetstream, jetstreamManager } from "@nats-io/jetstream";
import { connect, nkeyAuthenticator, nkeys } from "@nats-io/transport-node";
import type { NatsConnection } from "@nats-io/transport-node";
import { onTestFailed, onTestFinished } from "vite-plus/test";
import { z } from "zod";

import { outputOf, portsFileWaitEnded } from "./nats";
import type { NatsChild } from "./nats";
import { endOfTheWait, endOfTheWaitOfTheTestThatRuns } from "./wait";

export const stream = "EASEL_REQUESTS";
export const consumer = "paseo";
const inbox = "_INBOX_easel_paseo";
const root = join(import.meta.dirname, "..", "..");

function natsBinary() {
  const found =
    process.env.NATS_SERVER ??
    Bun.which("nats-server") ??
    join(homedir(), ".local/bin/nats-server");
  if (!existsSync(found)) {
    throw new Error("the adapter tests need nats-server 2.10 or later on the PATH, or NATS_SERVER");
  }
  return found;
}

const jsonOrNull = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

async function portOf(dir: string, server: NatsChild, printed: { text: string }) {
  const end = endOfTheWaitOfTheTestThatRuns();
  while (server.exitCode === null && Date.now() < end()) {
    const file = readdirSync(dir).find((name) => name.endsWith(`_${server.pid}.ports`));
    if (file) {
      const read = z
        .object({ nats: z.array(z.string()).min(1) })
        .safeParse(jsonOrNull(readFileSync(join(dir, file), "utf8")));
      if (read.success) return Number(new URL(read.data.nats[0] ?? "").port);
    }
    await Bun.sleep(25);
  }
  throw portsFileWaitEnded(server, printed);
}

const serverConfig = (dir: string, admin: string, paseo: string) => `
listen: 127.0.0.1:-1
ports_file_dir: "${dir}"
jetstream { store_dir: "${join(dir, "js")}" }
authorization {
  users: [
    { nkey: ${admin} }
    {
      nkey: ${paseo}
      permissions: {
        publish: { allow: [
          "$JS.API.INFO"
          "$JS.API.STREAM.INFO.${stream}"
          "$JS.API.CONSUMER.INFO.${stream}.${consumer}"
          "$JS.API.CONSUMER.MSG.NEXT.${stream}.${consumer}"
          "$JS.ACK.${stream}.${consumer}.>"
        ] }
        subscribe: { allow: ["${inbox}.>"] }
      }
    }
  ]
}`;

async function hubLikeStream(nc: NatsConnection) {
  const jsm = await jetstreamManager(nc);
  await jsm.streams.add({
    name: stream,
    subjects: ["easel.requests.>"],
    retention: "workqueue",
    max_age: 86_400_000_000_000,
    duplicate_window: 3_600_000_000_000,
  });
  await jsm.consumers.add(stream, {
    durable_name: consumer,
    ack_policy: AckPolicy.Explicit,
    ack_wait: 120_000_000_000,
    max_ack_pending: 2,
    max_deliver: -1,
  });
  return jsm;
}

export async function hubNats() {
  const dir = mkdtempSync(join(tmpdir(), "easel-paseo-nats-"));
  const admin = nkeys.createUser();
  const paseo = nkeys.createUser();
  writeFileSync(
    join(dir, "server.conf"),
    serverConfig(dir, admin.getPublicKey(), paseo.getPublicKey()),
  );
  const child = Bun.spawn([natsBinary(), "-c", join(dir, "server.conf")], {
    stdout: "ignore",
    stderr: "pipe",
  });
  const url = `nats://127.0.0.1:${await portOf(dir, child, outputOf(child.stderr))}`;

  const nc = await connect({ servers: url, authenticator: nkeyAuthenticator(admin.getSeed()) });
  const jsm = await hubLikeStream(nc);
  const js = jetstream(nc);
  const seedFile = join(dir, "easel-paseo.nk");
  writeFileSync(seedFile, `${new TextDecoder().decode(paseo.getSeed())}\n`, { mode: 0o600 });

  const publish = async (canvas: string, body: unknown, id: string) =>
    js.publish(`easel.requests.${canvas}`, typeof body === "string" ? body : JSON.stringify(body), {
      msgID: id,
    });
  const state = async () => {
    const info = await jsm.consumers.info(stream, consumer);
    return { waiting: info.num_pending, unacked: info.num_ack_pending };
  };
  const close = async () => {
    await nc.close().catch(() => undefined);
    child.kill();
    await child.exited;
    rmSync(dir, { recursive: true, force: true });
  };

  return { url, seedFile, seed: new TextDecoder().decode(paseo.getSeed()), publish, state, close };
}

export type HubNats = Awaited<ReturnType<typeof hubNats>>;

const completeLines = (file: string) => readFileSync(file, "utf8").split("\n").slice(0, -1);

const writeWhole = (file: string, text: string) => {
  const part = `${file}.${process.pid}.part`;
  writeFileSync(part, text);
  renameSync(part, file);
};

const fakeAgent = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string(),
  cwd: z.string(),
  labels: z.record(z.string(), z.string()),
  background: z.boolean().optional(),
});

const fakeWorkspace = z.object({
  workspaceId: z.string(),
  name: z.string(),
  cwd: z.string(),
  isolation: z.string(),
  background: z.boolean(),
});

export function fakePaseo() {
  const dir = mkdtempSync(join(tmpdir(), "easel-fake-paseo-"));
  const bin = join(dir, "paseo");
  const workspaceDir = join(dir, "easel");
  mkdirSync(workspaceDir);
  writeFileSync(
    bin,
    `#!/bin/sh\nexec "${process.execPath}" "${join(root, "tests/support/fake-paseo.ts")}" "$@"\n`,
    { mode: 0o755 },
  );
  const easelBin = join(dir, "fake-easel");
  writeFileSync(
    easelBin,
    `#!/bin/sh\nexec "${process.execPath}" "${join(root, "tests/support/fake-easel.ts")}" "$@"\n`,
    { mode: 0o755 },
  );

  const calls = (): string[][] => {
    const file = join(dir, "calls.jsonl");
    if (!existsSync(file)) return [];
    return completeLines(file).map((line) => z.array(z.string()).parse(JSON.parse(line)));
  };
  const agents = () => {
    const file = join(dir, "agents.json");
    return existsSync(file) ? z.array(fakeAgent).parse(JSON.parse(readFileSync(file, "utf8"))) : [];
  };
  const setAgents = (list: z.infer<typeof fakeAgent>[]) =>
    writeWhole(join(dir, "agents.json"), JSON.stringify(list));
  const setPermits = (
    list: Array<{ id: string; agentId: string; name: string; description: string }>,
  ) => writeWhole(join(dir, "permits.json"), JSON.stringify(list));
  const permits = () => {
    const file = join(dir, "permits.json");
    return existsSync(file)
      ? z.array(z.looseObject({ id: z.string() })).parse(JSON.parse(readFileSync(file, "utf8")))
      : [];
  };
  const workspaces = () => {
    const file = join(dir, "workspaces.json");
    return existsSync(file)
      ? z.array(fakeWorkspace).parse(JSON.parse(readFileSync(file, "utf8")))
      : [];
  };
  const setWorkspaces = (list: z.infer<typeof fakeWorkspace>[]) =>
    writeWhole(join(dir, "workspaces.json"), JSON.stringify(list));
  const failWorkspaces = (on: boolean) =>
    on
      ? writeFileSync(join(dir, "fail-workspace"), "")
      : rmSync(join(dir, "fail-workspace"), { force: true });
  const failRuns = (on: boolean) =>
    on ? writeFileSync(join(dir, "fail"), "") : rmSync(join(dir, "fail"), { force: true });
  const easelCall = z.object({ args: z.array(z.string()), configHome: z.string().nullable() });
  const easelCalls = () => {
    const file = join(dir, "easel-calls.jsonl");
    if (!existsSync(file)) return [];
    return completeLines(file).map((line) => easelCall.parse(JSON.parse(line)));
  };
  const setLimits = (limits: { running: number; perDay: number }) =>
    writeWhole(join(dir, "easel-limits.json"), JSON.stringify(limits));
  const failEasel = (on: boolean) =>
    on
      ? writeFileSync(join(dir, "easel-fail"), "")
      : rmSync(join(dir, "easel-fail"), { force: true });

  return {
    dir,
    bin,
    workspaceDir,
    calls,
    runs: () => calls().filter((args) => args[0] === "run"),
    workspaceCreates: () =>
      calls().filter((args) => args[0] === "workspace" && args[1] === "create"),
    workspaces,
    setWorkspaces,
    failWorkspaces,
    agents,
    setAgents,
    setPermits,
    permits,
    denies: () => calls().filter((args) => args[0] === "permit" && args[1] === "deny"),
    lists: () => calls().filter((args) => args[0] === "ls"),
    permitLists: () => calls().filter((args) => args[0] === "permit" && args[1] === "ls"),
    failRuns,
    easelBin,
    easelCalls,
    setLimits,
    failEasel,
    close: () => rmSync(dir, { recursive: true, force: true }),
  };
}

export type FakePaseo = ReturnType<typeof fakePaseo>;

const logLine = z.looseObject({ at: z.string(), event: z.string() });

export type LogLine = z.infer<typeof logLine>;

export function startAdapter(nats: HubNats, paseo: FakePaseo, more: Record<string, string> = {}) {
  const stateDir = join(paseo.dir, "state");
  const lines: LogLine[] = [];
  const raw: string[] = [];
  const child = Bun.spawn([process.execPath, join(root, "cmds/paseo-adapter.ts")], {
    env: {
      PATH: process.env.PATH,
      HOME: paseo.dir,
      FAKE_PASEO_DIR: paseo.dir,
      FAKE_PASEO_WORKSPACE_DIR: paseo.workspaceDir,
      EASEL_PASEO_NATS_URL: nats.url,
      EASEL_PASEO_SEED_FILE: nats.seedFile,
      EASEL_PASEO_BIN: paseo.bin,
      EASEL_PASEO_WORKSPACE_DIR: paseo.workspaceDir,
      EASEL_PASEO_STATE_DIR: stateDir,
      EASEL_PASEO_POLL_MS: "100",
      EASEL_PASEO_PERMIT_MS: "100",
      EASEL_PASEO_EASEL: paseo.easelBin,
      ...more,
    },
    stdout: "pipe",
    stderr: "pipe",
  });

  const read = async () => {
    let rest = "";
    for await (const chunk of child.stdout.pipeThrough(new TextDecoderStream())) {
      rest += chunk;
      const parts = rest.split("\n");
      rest = parts.pop() ?? "";
      raw.push(...parts);
      lines.push(...parts.map((line) => logLine.parse(JSON.parse(line))));
    }
  };
  const reading = read();

  const test = { ended: false };
  onTestFinished(() => {
    test.ended = true;
  });
  onTestFailed(() => {
    console.error(`the adapter log:\n${raw.join("\n")}`);
  });
  const until = async <T>(look: () => T | Promise<T>, what: string) => {
    const end = endOfTheWait();
    for (;;) {
      const seen = await look();
      if (seen) return seen;
      if (test.ended || Date.now() >= end) {
        throw new Error(
          `the wait for ${what} ended at the time limit of the test; last seen: ${String(seen)}; the log:\n${raw.join("\n")}`,
        );
      }
      await Bun.sleep(25);
    }
  };
  const event = (name: string) => until(() => lines.find((line) => line.event === name), name);
  const stop = async () => {
    child.kill();
    await child.exited;
    await reading;
  };

  return { lines, raw, stateDir, event, until, stop };
}
