import { createHash, randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";

import { bunSqlite } from "@tinkered/bun/sqlite";
import { exits } from "@tinkered/cli/test";
import { createScope, transport } from "@tinkered/core";
import type { Tag } from "@tinkered/core";
import { makeTestClock, memory } from "@tinkered/core/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { access } from "@/access";
import { loginOps } from "@/access/login.server";
import { accessServer } from "@/access/store.server";
import { mcpHttp } from "@/mcp/http.server";
import { agentImage } from "@/mcp/server";
import { agentSide, jpegQuality, mcpDefaults } from "@/mcp/settings";

import { jpegOf } from "./support/images";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

const origin = "https://easel.test";

const callback = "https://claude.ai/api/mcp/auth_callback";

async function easel(install: { codeLife?: number }) {
  const clock = makeTestClock({ now: 1_800_000_000_000 });
  const out: string[] = [];
  const stdout = { write: (chunk: string) => out.push(chunk) };
  const inner = createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] });
  const server = await createScope({
    clock,
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      bunSqlite({ file: ":memory:" }),
      accessServer({ mode: "approve", origin: null, stdout, trusted: [], durable: false }),
      access.login({ implement: loginOps }),
      memory.server({ services: [access.login] }),
      mcpHttp({ origin, scope: inner.ready, ...install }),
    ],
  }).ready;
  closers.push(async () => {
    await server.close();
    await (await inner.ready).close();
  });

  const login = await createScope({
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      memory.client({ peer: server, headers: { "x-easel-peer": "198.51.100.1" } }),
      access.login({ remote: memory.client }),
    ],
  }).ready;
  closers.push(() => login.close());
  const token = randomBytes(32).toString("base64url");
  const digest = createHash("sha256").update(token).digest("hex");
  const code = /setup code: (\S+)/.exec(out.join(""))?.[1] ?? "";
  await login.run(access.login["login.setup"], { input: { name: "ann", code, digest } });

  const verifier = "v".repeat(43);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const ask = {
    response_type: "code",
    client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata",
    redirect_uri: callback,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
  };
  const post = (op: typeof mcpHttp.token, path: string, fields: Record<string, string>) => {
    const request = new Request(`${origin}${path}`, {
      method: "POST",
      body: new URLSearchParams(fields),
    });
    return server.run(op, { tags: [transport.request(request)] });
  };
  const grant = async () => {
    const back = await post(mcpHttp.authorize, "/oauth/authorize", { ...ask, token });
    return new URL(back.headers.get("location") ?? origin).searchParams.get("code") ?? "";
  };
  const exchange = async (code: string) => {
    const fields = { grant_type: "authorization_code", code, redirect_uri: callback };
    const answer = await post(mcpHttp.token, "/oauth/token", {
      ...fields,
      code_verifier: verifier,
    });
    return answer.status;
  };

  return { clock, grant, exchange };
}

async function scope(tags: Tag.Bindings) {
  const s = await createScope({ tags, capsules: [exits({ file: process.env.TINKER_EXITS })] })
    .ready;
  closers.push(() => s.close());
  return s;
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);

  const named = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(Bun.hash.crc32(named));

  return Buffer.concat([length, named, crc]);
}

async function busyJpeg(w: number, h: number) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);

  const line = w * 3 + 1;
  const rows = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w * 3; x++) rows[y * line + 1 + x] = (x * 7919 + y * 104729) % 256;
  }

  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const png = Buffer.concat([
    signature,
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);

  return new Bun.Image(png).jpeg({ quality: 95 }).bytes();
}

const sizeOf = async (data: string) => new Bun.Image(Buffer.from(data, "base64")).metadata();

test("the mcp tags keep their old defaults", () => {
  expect(mcpDefaults).toEqual({ codeLife: 60_000, agentSide: 1568, jpegQuality: 90 });
});

test("with the default of mcp.codeLife, an authorization code works for 60 s and not after", async () => {
  const e = await easel({});
  const early = await e.grant();
  e.clock.advance(mcpDefaults.codeLife - 1);
  expect(await e.exchange(early)).toBe(200);

  const late = await e.grant();
  e.clock.advance(mcpDefaults.codeLife);
  expect(await e.exchange(late)).toBe(400);
});

test("mcp.http installed with codeLife 120000 keeps an authorization code good after 90 s", async () => {
  const e = await easel({ codeLife: 120_000 });
  const code = await e.grant();
  e.clock.advance(90_000);

  expect(mcpDefaults.codeLife).toBeLessThan(90_000);
  expect(await e.exchange(code)).toBe(200);
});

test("the agent gets a large image fitted to 1568 px on its long side with the default of mcp.agentSide", async () => {
  const plain = await scope([]);
  const bytes = await jpegOf(2000, 1000);

  const got = await plain.run(agentImage, { input: { bytes } });
  expect(await sizeOf(got.data)).toMatchObject({ width: 1568, height: 784, format: "jpeg" });
});

test("the tag mcp.agentSide at 400 fits the image for the agent to 400 px on its long side", async () => {
  const small = await scope([agentSide(400)]);
  const bytes = await jpegOf(2000, 1000);

  const got = await small.run(agentImage, { input: { bytes } });
  expect(mcpDefaults.agentSide).not.toBe(400);
  expect(await sizeOf(got.data)).toMatchObject({ width: 400, height: 200, format: "jpeg" });
});

test("the tag mcp.jpegQuality at 10 gives the agent a smaller JPEG than the default quality", async () => {
  const bytes = await busyJpeg(400, 200);
  const plain = await scope([]);
  const low = await scope([jpegQuality(10)]);

  const kept = await plain.run(agentImage, { input: { bytes } });
  const cut = await low.run(agentImage, { input: { bytes } });
  expect(mcpDefaults.jpegQuality).not.toBe(10);
  expect([kept.mimeType, cut.mimeType]).toEqual(["image/jpeg", "image/jpeg"]);
  expect(cut.data.length).toBeLessThan(kept.data.length / 2);
});
