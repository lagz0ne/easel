import { exits } from "@tinkered/cli/test";
import { createScope, data, operation, remoteData, rpc, transport } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { askText, firstLink, pageTextOf } from "@/viewer/first-link";
import type { GivenReply } from "@/viewer/first-link";

const note = z.object({ canvas: z.string(), id: z.string(), text: z.string() });

type Note = z.infer<typeof note>;

const notes = data({
  label: "firstLinkTest.notes",
  mode: "keyed",
  parse: note,
  key: (n) => ({ canvas: n.canvas, id: n.id }),
});

const board = remoteData({ notes });

const api = rpc({ "users.me": { input: z.null(), output: z.object({ name: z.string() }) } });

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const until = async (ok: () => boolean) => {
  for (let tries = 0; !ok(); tries++) {
    if (tries > 300) throw new Error("timed out");
    await new Promise((done) => setTimeout(done, 10));
  }
};

const noteOf = (canvas: string, id: string, text = id): Note => ({ canvas, id, text });

const partOf = (canvas: string) => ({ read: "where", part: { canvas } });

async function boot(given: readonly GivenReply[]) {
  const seen: string[] = [];
  const held = Promise.withResolvers<void>();
  const guard = operation({
    label: "firstLinkTest.guard",
    input: transport.hook.start,
    run: async (_, { input }) => {
      seen.push(input.key);
      if (input.key === "notes.ask") await held.promise;
    },
  });
  const add = operation({
    label: "firstLinkTest.add",
    input: note,
    depends: { items: notes.controller },
    run: ({ items }, { input }) => items.set(input),
  });
  const me = operation({
    label: "firstLinkTest.me",
    input: z.null(),
    run: () => ({ name: "ann" }),
  });

  const server = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      board({ serve: true, onStart: [guard] }),
      api({ implement: { "users.me": me }, onStart: [guard] }),
      memory.server({ services: [board, api] }),
    ],
  }).ready;
  closers.push(() => server.close());
  await server.run(add, { input: noteOf("c1", "a", "from the server") });

  const client = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      memory.client({ peer: server }),
      firstLink({ replies: given, call: memory.client.call, watch: memory.client.watch }),
      board({ read: firstLink }),
      api({ remote: firstLink }),
    ],
  }).ready;
  closers.push(() => client.close());
  return { client, seen, release: () => held.resolve() };
}

const statusOf = (scope: Scope.Handle, canvas: string) =>
  scope.resolve(board.status(board.notes.where({ canvas }))).get()?.status;

test("a call in the page data gets its reply once with no server call; the next call goes to the server", async () => {
  const app = await boot([
    { address: "users.me", value: null, reply: { ok: true, value: { name: "from the page" } } },
  ]);

  const first = await app.client.run(api["users.me"], { input: null });
  const seenFirst = [...app.seen];
  const second = await app.client.run(api["users.me"], { input: null });

  expect(first).toEqual({ name: "from the page" });
  expect(seenFirst).not.toContain("users.me");
  expect(second).toEqual({ name: "ann" });
  expect(app.seen).toContain("users.me");
});

test("a part in the page data is ready with its members while the server's ask waits", async () => {
  const given = [noteOf("c1", "a", "from the page")];
  const app = await boot([
    { address: "notes.ask", value: partOf("c1"), reply: { ok: true, value: given } },
  ]);
  const reader = app.client.resolve(board.notes.where({ canvas: "c1" }));

  const stop = reader.watch(() => undefined);
  await until(() => statusOf(app.client, "c1") === "ready");

  expect(reader.get()).toEqual(given);
  app.release();
  await until(() => reader.get()[0]?.text === "from the server");
  stop();
});

test("a part that is not in the page data waits for the server's answer", async () => {
  const app = await boot([
    { address: "notes.ask", value: partOf("c2"), reply: { ok: true, value: [] } },
  ]);
  const reader = app.client.resolve(board.notes.where({ canvas: "c1" }));

  const stop = reader.watch(() => undefined);
  await until(() => app.seen.includes("notes.ask"));

  expect(statusOf(app.client, "c1")).toBe("pending");
  app.release();
  await until(() => statusOf(app.client, "c1") === "ready");
  expect(reader.get()).toEqual([noteOf("c1", "a", "from the server")]);
  stop();
});

const replyOf: Readonly<Record<string, transport.Reply>> = {
  value: { ok: true, value: "from the server" },
  refused: { ok: false, kind: "refused", payload: {} },
  failed: { ok: false, kind: "failed", payload: {} },
  invalid: { ok: false, kind: "invalid", payload: {} },
  encode: { ok: false, kind: "encode", payload: {} },
  decode: { ok: false, kind: "decode", payload: {} },
  missing: { ok: false, kind: "missing", payload: {} },
  link: { ok: false, kind: "link", payload: { sent: false } },
};

const innerCall: transport.Call = operation({
  label: "firstLinkTest.innerCall",
  input: transport.callInput,
  run: async (_, { input }): Promise<transport.Reply> =>
    replyOf[input.address] ?? { ok: true, value: null },
});

const innerWatch: transport.Watch = operation({
  label: "firstLinkTest.innerWatch",
  input: transport.watchInput,
  run: async () => undefined,
});

test("a call that is not in the page data gets the inner link's reply as it is, for each kind", async () => {
  const scope = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      firstLink({ replies: [], call: innerCall, watch: innerWatch }),
    ],
  }).ready;
  closers.push(() => scope.close());

  for (const [address, reply] of Object.entries(replyOf)) {
    const input = { address, value: null, meta: {} };
    expect(await scope.run(firstLink.call, { input })).toEqual(reply);
  }
});

test("a watch of a part in the page data pushes its ask first; a server push waits for the page ask", async () => {
  const pushes: transport.Reply[] = [];
  const pushesOnce: transport.Watch = operation({
    label: "firstLinkTest.pushesOnce",
    input: transport.watchInput,
    run: async (_, { input }) => input.push({ ok: true, value: "from the server" }),
  });
  const given = {
    address: "notes.ask",
    value: partOf("c1"),
    reply: { ok: true as const, value: [] },
  };
  const scope = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      firstLink({ replies: [given], call: innerCall, watch: pushesOnce }),
    ],
  }).ready;
  closers.push(() => scope.close());

  const push = (reply: transport.Reply) => void pushes.push(reply);
  await scope.run(firstLink.watch, {
    input: { address: "notes", value: partOf("c1"), meta: {}, push },
  });
  const beforeAsk = [...pushes];
  await scope.run(firstLink.call, {
    input: { address: "notes.ask", value: partOf("c1"), meta: {} },
  });
  await until(() => pushes.length === 2);

  expect(beforeAsk).toEqual([{ ok: true, value: partOf("c1") }]);
  expect(pushes[1]).toEqual({ ok: true, value: "from the server" });
});

test("page text that is not JSON, or not there, gives no replies", () => {
  expect(pageTextOf.parse("{")).toEqual([]);
  expect(pageTextOf.parse(null)).toEqual([]);
  expect(pageTextOf.parse('[{"address":"users.me"}]')).toEqual([]);
});

test("the ask text does not change with the order of the keys", () => {
  const one = { read: "where", part: { page: "p", canvas: "c" } };
  const other = { part: { canvas: "c", page: "p" }, read: "where" };

  expect(askText.parse({ address: "frames.ask", value: one })).toBe(
    askText.parse({ address: "frames.ask", value: other }),
  );
});
