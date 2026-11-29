import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { configHome } from "./settings";
import { jsonText, loginIn } from "./tables";
import type { CanvasFrame, Login } from "./tables";

const hostsFile = z.object({
  default: z.string(),
  hosts: z.record(
    z.string(),
    z.object({ user: z.object({ name: z.string(), token: z.string() }) }),
  ),
});

const text = z.string().catch("");

const number = z.number().catch(0);

const textPart = z
  .object({ text: z.string() })
  .transform((part) => part.text)
  .catch("");

const toolBody = z
  .object({ result: z.object({ content: z.array(textPart).catch([]) }).catch({ content: [] }) })
  .catch({ result: { content: [] } });

const versionBody = z.object({ build: number }).catch({ build: 0 });

const noFrame = { id: "", name: "", page: "", status: "", w: 0, h: 0, version: 0 };

const frameList = z
  .object({
    frames: z
      .array(
        z
          .object({
            id: text,
            name: text,
            page: text,
            status: text,
            w: number,
            h: number,
            version: number,
          })
          .catch(noFrame),
      )
      .catch([]),
  })
  .catch({ frames: [] });

const htmlBody = z.object({ html: text }).catch({ html: "" });

const toolCall = z.object({
  login: loginIn,
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
});

export const proofLogin = operation({
  label: "designProof.login",
  depends: { home: configHome },
  run: ({ home }) => {
    const path = join(home, "easel/hosts.json");
    if (!existsSync(path)) {
      return { kind: "signedOut", said: `design proof: no hosts file in ${home}` } as const;
    }

    const read = hostsFile.safeParse(jsonText.safeParse(readFileSync(path, "utf8")).data);
    if (!read.success) {
      return {
        kind: "signedOut",
        said: `design proof: the hosts file in ${home} is not valid`,
      } as const;
    }

    const hosts = read.data;
    const user = hosts.hosts[hosts.default]?.user;
    if (!user) {
      return {
        kind: "signedOut",
        said: `design proof: no login for ${hosts.default} in ${home}`,
      } as const;
    }

    const login: Login = {
      server: hosts.default,
      token: user.token,
      name: user.name,
      calls: { n: 0 },
    };
    return { kind: "signedIn", login } as const;
  },
});

export const proofFetch = operation({
  label: "designProof.fetch",
  input: z.object({ url: z.string(), init: z.custom<RequestInit>().optional() }),
  run: async (_, { input: { url, init } }) => {
    const got = await fetch(url, init).then(
      async (res) => ({ status: res.status, ok: res.ok, text: await res.text() }),
      (error: unknown) => ({ status: 0, ok: false, text: `${error}` }),
    );
    const body = jsonText.safeParse(got.text);
    if (got.status === 0 || !body.success) {
      return { kind: "failed", status: got.status, ok: false, body: undefined } as const;
    }

    return { kind: "answered", status: got.status, ok: got.ok, body: body.data } as const;
  },
});

export const toolAnswer = operation({
  label: "designProof.toolAnswer",
  input: toolCall,
  depends: { proofFetch },
  run: async ({ proofFetch }, { input: { login, name, args } }) => {
    login.calls.n += 1;
    const init = {
      method: "POST",
      headers: {
        authorization: `Bearer ${login.token}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: login.calls.n,
        method: "tools/call",
        params: { name, arguments: args },
      }),
    };
    const got = await proofFetch.run({ input: { url: `${login.server}/mcp`, init } });
    const said = toolBody.parse(got.body).result.content.join("");
    const value = jsonText.safeParse(said);
    if (!got.ok || !value.success) {
      return { kind: "failed", said: `design proof: ${name} failed (HTTP ${got.status})` } as const;
    }

    return { kind: "answered", value: value.data } as const;
  },
});

export const servedBuild = operation({
  label: "designProof.servedBuild",
  input: loginIn,
  depends: { proofFetch },
  run: async ({ proofFetch }, { input: login }) => {
    const got = await proofFetch.run({ input: { url: `${login.server}/api/version` } });
    if (got.kind === "failed") {
      return {
        kind: "failed",
        said: `design proof: /api/version failed (HTTP ${got.status})`,
      } as const;
    }

    return { kind: "served", build: versionBody.parse(got.body).build } as const;
  },
});

export const framesOf = operation({
  label: "designProof.framesOf",
  input: z.object({ login: loginIn, canvas: z.string() }),
  depends: { toolAnswer },
  run: async ({ toolAnswer }, { input: { login, canvas } }) => {
    const got = await toolAnswer.run({ input: { login, name: "list_frames", args: { canvas } } });
    if (got.kind === "failed") return got;

    const frames: Array<CanvasFrame> = frameList
      .parse(got.value)
      .frames.map((f) => ({ canvas, ...f }));
    return { kind: "listed", frames } as const;
  },
});

export const htmlOf = operation({
  label: "designProof.htmlOf",
  input: z.object({ login: loginIn, canvas: z.string(), id: z.string() }),
  depends: { toolAnswer },
  run: async ({ toolAnswer }, { input: { login, canvas, id } }) => {
    const args = { canvas, id };
    const got = await toolAnswer.run({ input: { login, name: "show_frame_parts", args } });
    if (got.kind === "failed") return got;

    const html = htmlBody.parse(got.value).html;
    return { kind: "read", html: html === "" ? undefined : html } as const;
  },
});
