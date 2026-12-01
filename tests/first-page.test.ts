import { exits } from "@tinkered/cli/test";
import { createScope, data, operation, remoteData, rpc, transport } from "@tinkered/core";
import type { Scope } from "@tinkered/core";
import { memory } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";

import { firstScriptId, pageTextOf } from "@/viewer/first-link";
import { firstHomeRoute, firstPageRoute, firstServer } from "@/viewer/first.server";

const page = z.object({ canvas: z.string(), key: z.string(), order: z.number() });

const frame = z.object({ canvas: z.string(), page: z.string(), id: z.string(), text: z.string() });

const pages = data({
  label: "firstPageTest.pages",
  mode: "keyed",
  parse: page,
  key: (p) => ({ canvas: p.canvas, key: p.key }),
});

const frames = data({
  label: "firstPageTest.frames",
  mode: "keyed",
  parse: frame,
  key: (f) => ({ canvas: f.canvas, page: f.page, id: f.id }),
});

const board = remoteData({ pages, frames });

const row = z.object({ canvas: z.string(), name: z.string() });

const code = z.object({ code: z.string() });

const rows = data({
  label: "firstPageTest.rows",
  mode: "keyed",
  parse: row,
  key: (r) => ({ canvas: r.canvas }),
});

const codes = data({
  label: "firstPageTest.codes",
  mode: "keyed",
  parse: code,
  key: (c) => ({ code: c.code }),
});

const homeBoard = remoteData({ rows, codes });

const api = rpc({ "users.me": { input: z.null(), output: z.object({ name: z.string() }) } });

const html = "<html><head><title>easel</title></head><body></body></html>";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const signedIn = operation({
  label: "firstPageTest.signedIn",
  input: transport.hook.start,
  depends: { req: transport.request.optional },
  run: ({ req }, { input }) => {
    const cookie = req.present ? req.value.headers.get("cookie") : null;

    return cookie === "who=ann" ? undefined : input.refuse({ signIn: true });
  },
});

const me = operation({
  label: "firstPageTest.me",
  input: z.null(),
  run: () => ({ name: "ann" }),
});

const put = operation({
  label: "firstPageTest.put",
  depends: {
    allPages: pages.controller,
    allFrames: frames.controller,
    allRows: rows.controller,
    allCodes: codes.controller,
  },
  run: ({ allPages, allFrames, allRows, allCodes }) => {
    allRows.set({ canvas: "c1", name: "One" });
    allCodes.set({ code: "k1" });

    allPages.set({ canvas: "c1", key: "p2", order: 2 });
    allPages.set({ canvas: "c1", key: "p1", order: 1 });
    allFrames.set({ canvas: "c1", page: "p1", id: "a", text: "</script><b>one</b>" });
    allFrames.set({ canvas: "c1", page: "p2", id: "b", text: "two" });
  },
});

async function boot() {
  const server = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      board({ serve: true, onStart: [signedIn] }),
      homeBoard({ serve: true, onStart: [signedIn] }),
      api({ implement: { "users.me": me }, onStart: [signedIn] }),
      memory.server({ services: [board, homeBoard, api] }),
      firstServer({ services: [board, homeBoard, api], html }),
    ],
  }).ready;
  closers.push(() => server.close());

  await server.run(put);
  return server;
}

const open = async (
  server: Scope.Handle,
  input: { canvas: string; page?: string },
  cookie?: string,
) => {
  const req = new Request("https://easel.test/c/c1", cookie ? { headers: { cookie } } : {});
  const session = server.createSession({ tags: [transport.request(req)] });
  const answer = await session.run(firstPageRoute, { input });
  await session.close();
  return answer;
};

const givenIn = async (answer: Response) => {
  const text = await answer.text();
  const script = new RegExp(`<script type="application/json" id="${firstScriptId}">(.*?)</script>`);
  return { text, given: pageTextOf.parse(script.exec(text)?.[1] ?? null) };
};

test("a signed-in open gets users.me and the parts of its canvas and of each page in the HTML, its first page first", async () => {
  const server = await boot();

  const answer = await open(server, { canvas: "c1" }, "who=ann");
  const { given } = await givenIn(answer);

  expect(answer.headers.get("cache-control")).toBe("no-store");
  expect(given.map((one) => one.address)).toEqual([
    "pages.ask",
    "users.me",
    "rows.ask",
    "frames.ask",
    "frames.ask",
  ]);
  expect(given.filter((one) => one.address === "frames.ask").map((one) => one.value)).toEqual([
    { read: "where", part: { canvas: "c1", page: "p1" } },
    { read: "where", part: { canvas: "c1", page: "p2" } },
  ]);
  expect(given.find((one) => one.address === "users.me")?.reply.value).toEqual({ name: "ann" });
  expect(given.find((one) => one.address === "frames.ask")?.value).toEqual({
    read: "where",
    part: { canvas: "c1", page: "p1" },
  });
});

test("the page in the address wins when the canvas has it", async () => {
  const server = await boot();

  const { given } = await givenIn(await open(server, { canvas: "c1", page: "p2" }, "who=ann"));

  expect(given.find((one) => one.address === "frames.ask")?.reply.value).toEqual([
    { canvas: "c1", page: "p2", id: "b", text: "two" },
  ]);
});

test("an open with no session gets the page with no data: each read was refused", async () => {
  const server = await boot();

  const answer = await open(server, { canvas: "c1" });
  const { text, given } = await givenIn(answer);

  expect(answer.status).toBe(200);
  expect(given).toEqual([]);
  expect(text).toContain("<title>easel</title>");
});

test("a < in the data cannot end the script of the page data", async () => {
  const server = await boot();

  const { text, given } = await givenIn(await open(server, { canvas: "c1" }, "who=ann"));

  expect(text).not.toContain("</script><b>");
  expect(given.find((one) => one.address === "frames.ask")?.reply.value).toEqual([
    { canvas: "c1", page: "p1", id: "a", text: "</script><b>one</b>" },
  ]);
});

const openHome = async (server: Scope.Handle, cookie?: string) => {
  const req = new Request("https://easel.test/", cookie ? { headers: { cookie } } : {});
  const session = server.createSession({ tags: [transport.request(req)] });
  const answer = await session.run(firstHomeRoute, { input: {} });
  await session.close();
  return answer;
};

test("a signed-in open of the home page gets users.me, its rows and its codes in the HTML", async () => {
  const server = await boot();

  const answer = await openHome(server, "who=ann");
  const { given } = await givenIn(answer);

  expect(answer.headers.get("cache-control")).toBe("no-store");
  expect(given.map((one) => one.address)).toEqual(["users.me", "rows.ask", "codes.ask"]);
  expect(given.find((one) => one.address === "rows.ask")?.reply.value).toEqual([
    { canvas: "c1", name: "One" },
  ]);
  expect(given.find((one) => one.address === "codes.ask")?.reply.value).toEqual([{ code: "k1" }]);
});

test("an open of the home page with no session gets the page with no data", async () => {
  const server = await boot();

  const { text, given } = await givenIn(await openHome(server));

  expect(given).toEqual([]);
  expect(text).toContain("<title>easel</title>");
});
