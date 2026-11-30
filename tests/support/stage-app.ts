import { createHash, randomBytes } from "node:crypto";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import { makeTestClock, memory } from "@tinkered/core/testing";
import { z } from "zod";

import { access } from "@/access";
import { user } from "@/access/guards.server";
import { loginOps } from "@/access/login.server";
import { accessServer } from "@/access/store.server";
import { userOps } from "@/access/users.server";
import { frames } from "@/frames";
import { framesOps } from "@/frames/ops.server";
import { framesServer } from "@/frames/store.server";
import { maps } from "@/live/screens";
import { stageMain } from "@/stage/run";
import type { StageApp } from "@/stage/run";

const peerHeader = { "x-easel-peer": "198.51.100.1" };

async function easelWorld() {
  const out: string[] = [];
  const stdout = { write: (chunk: string) => out.push(chunk) };
  const server = await createScope({
    clock: makeTestClock({ now: 1_800_000_000_000 }),
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file: ":memory:" }),
      accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
      framesServer({ stdout }),
      access.login({ implement: loginOps }),
      access.user({ implement: userOps, onStart: [user] }),
      frames.api({ implement: framesOps, onStart: [user] }),
      memory.server({ services: [access.login, access.user, frames.api] }),
    ],
  }).ready;

  const text = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(text).digest("hex");
  const setup = /setup code: (\S+)/.exec(out.join(""))?.[1] ?? "";
  const bearer = { ...peerHeader, authorization: `Bearer ${text}` };
  const client = await createScope({
    capsules: [
      memory.client({ peer: server, headers: peerHeader }),
      access.login({ remote: memory.client }),
      frames.api({ remote: memory.client }),
    ],
  }).ready;
  await client.run(access.login["login.setup"], { input: { name: "ann", code: setup, digest } });
  await client.close();

  const meta = operation({
    label: "test.stageWorldMeta",
    run: async (): Promise<Record<string, string>> => bearer,
  });
  const owner = await createScope({
    capsules: [
      memory.client({ peer: server, headers: peerHeader, meta }),
      frames.api({ remote: memory.client }),
    ],
  }).ready;
  await owner.run(frames.api["canvas.create"], { input: { name: "ia" } });
  await owner.close();
  return { server, bearer };
}

export const world = operation({
  label: "test.stageWorld",
  run: async () => {
    const { server, bearer } = await easelWorld();
    return {
      peer: server,
      headersOf: async (name: string | null) => (name === "ann" ? bearer : peerHeader),
    };
  },
});

export const brokenWorld = operation({
  label: "test.stageBrokenWorld",
  run: async (): Promise<never> => {
    throw new Error("users.add refused: name taken");
  },
});

const given = z.object({
  screens: z.array(z.object({ name: z.string(), states: z.array(z.string()) })),
  roles: z.array(z.string()),
});

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export const layout = operation({
  label: "test.stageLayout",
  input: given,
  run: (_, { input }) => ({
    pages: [
      {
        name: "First visit",
        sections: input.screens.map((screen) => ({
          name: screen.name,
          frames: input.roles.flatMap((role) =>
            screen.states.map((state) => ({
              key: `${role}.${screen.name}.${slug(state)}`,
              screen: screen.name,
              state,
              role,
            })),
          ),
        })),
      },
    ],
  }),
});

export const noLayout = operation({
  label: "test.stageNoLayout",
  input: given,
  run: () => ({ pages: "none" }),
});

const [entry] = maps;

export const signIn = {
  name: entry.name,
  cell: entry.cell,
  view: entry.view,
  calls: [{ call: "canvas.list", input: null }],
};

export const app = (extra: Partial<StageApp> = {}): StageApp => ({
  world,
  screens: [signIn],
  roles: { owner: "ann", nobody: null },
  skip: [],
  layout,
  ...extra,
});

if (import.meta.main) {
  const ran = await createScope().run(stageMain, {
    input: {
      root: process.cwd(),
      app: app(Bun.env.STAGE_APP_ROLES === "owner" ? { roles: { owner: "ann" } } : {}),
      argv: Bun.argv.slice(2),
    },
  });
  console.log(ran.text);
  process.exit(ran.exit);
}
