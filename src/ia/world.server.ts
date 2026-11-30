import { createHash, randomBytes } from "node:crypto";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { createScope, operation } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { makeTestClock, makeTestRandom, memory, preset } from "@tinkered/core/testing";
import { z } from "zod";

import { access } from "@/access";
import { browserOps } from "@/access/browser.server";
import { owner, user } from "@/access/guards.server";
import { loginOps } from "@/access/login.server";
import { accessServer, secretBytes } from "@/access/store.server";
import { ownerOps, userOps } from "@/access/users.server";
import { frames } from "@/frames";
import { framesLoads, framesOps, mayRead } from "@/frames/ops.server";
import { framesServer } from "@/frames/store.server";
import { home } from "@/home";
import { homeServer } from "@/home/feed.server";
import { queue } from "@/queue";
import { dispatchServer } from "@/queue/dispatch.server";
import { mayAct } from "@/queue/guards.server";
import { requestOps } from "@/queue/ops.server";
import { queueServer } from "@/queue/store.server";

export const people = { owner: "ann", member: "bo", revoked: "dee", waiting: "eve" } as const;

const peerHeaders = { "x-easel-peer": "192.0.2.10" };

const worldNow = 1_800_000_000_000;

const worldSeed = 20_261_130;

const services = [
  access.login,
  access.user,
  access.owner,
  access.browser,
  frames.api,
  frames.board,
  queue.viewer,
  home.board,
  home.codes,
];

export const iaToken = operation({
  label: "ia.token",
  run: () => {
    const text = randomBytes(32).toString("base64url");
    return { text, digest: createHash("sha256").update(text).digest("hex") };
  },
});

export const iaServer = operation({
  label: "ia.server",
  run: async () => {
    const out: string[] = [];
    const stdout = { write: out.push.bind(out) };
    const server = await createScope({
      clock: makeTestClock({ now: worldNow }),
      random: makeTestRandom({ seed: worldSeed }),
      presets: [
        preset(secretBytes, (_, { input, random }) =>
          Uint8Array.from({ length: input }, () => Math.floor(random.next() * 256)),
        ),
      ],
      capsules: [
        bunSqlite({ file: ":memory:" }),
        accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
        framesServer({ stdout }),
        queueServer({ stdout }),
        homeServer(),
        access.login({ implement: loginOps }),
        access.user({ implement: userOps, onStart: [user] }),
        access.owner({ implement: ownerOps, onStart: [user, owner] }),
        access.browser({ implement: browserOps }),
        frames.api({ implement: framesOps, onStart: [user] }),
        frames.board({ serve: true, load: framesLoads, onStart: [mayRead] }),
        queue.viewer({ implement: requestOps, onStart: [mayAct] }),
        dispatchServer({ agreement: true }),
        home.board({ serve: true, onStart: [user] }),
        home.codes({ serve: true, onStart: [user, owner] }),
        memory.server({ services }),
      ],
    }).ready;
    const setup = /setup code: (\S+)/.exec(out.join(""))?.[1] ?? "";
    return { server, setup };
  },
});

const replyKind = z.object({ kind: z.string() });

export const iaCall = operation({
  label: "ia.call",
  input: z.object({
    server: z.custom<Scope.Handle>(),
    headers: z.record(z.string(), z.string()),
    call: z.string(),
    value: z.unknown(),
    want: z.string(),
  }),
  run: async (_, { input: { server, headers, call, value, want } }) => {
    const client = await createScope({ capsules: [memory.client({ peer: server, headers })] })
      .ready;
    const reply = await client.run(memory.client.call, {
      input: { address: call, value, meta: headers },
    });
    await client.close();

    const kind = replyKind.safeParse(reply.ok ? reply.value : null).data?.kind;
    if (kind !== want) {
      throw new Error(`${call} gave ${kind ?? JSON.stringify(reply)}, not ${want}`);
    }
  },
});

export const iaWorld = operation({
  label: "ia.world",
  depends: { iaServer, iaToken, iaCall },
  run: async ({ iaServer, iaToken, iaCall }) => {
    const { server, setup } = await iaServer.run();
    const tokens = new Map<string, { text: string; digest: string }>(
      Object.values(people).map((name) => [name, iaToken.run()]),
    );
    const headers = new Map<string | null, Record<string, string>>([[null, peerHeaders]]);
    for (const [name, token] of tokens) {
      headers.set(name, { ...peerHeaders, authorization: `Bearer ${token.text}` });
    }
    const asOwner = headers.get(people.owner) ?? peerHeaders;

    const steps = [
      {
        headers: peerHeaders,
        call: "login.setup",
        value: { name: people.owner, code: setup, digest: tokens.get(people.owner)?.digest },
        want: "granted",
      },
      ...[people.member, people.revoked].map((name) => ({
        headers: asOwner,
        call: "users.add",
        value: { name, digest: tokens.get(name)?.digest },
        want: "added",
      })),
      ...["Shop", "Docs", "Notes"].map((name) => ({
        headers: asOwner,
        call: "canvas.create",
        value: { name },
        want: "created",
      })),
      {
        headers: asOwner,
        call: "request.add",
        value: {
          canvas: "shop",
          frameId: null,
          version: null,
          x: 40,
          y: 40,
          text: "Make the price bigger.",
          key: "ia-request-0000001",
        },
        want: "added",
      },
      {
        headers: asOwner,
        call: "users.revoke",
        value: { name: people.revoked },
        want: "revoked",
      },
      {
        headers: peerHeaders,
        call: "login.start",
        value: { name: people.waiting, digest: tokens.get(people.waiting)?.digest },
        want: "pending",
      },
    ];
    for (const step of steps) await iaCall.run({ input: { server, ...step } });

    return { peer: server, headersOf: headers.get.bind(headers) };
  },
});
