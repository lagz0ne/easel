import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { verdictList, verdictShape } from "./verdict";

export const verdictFile = "verdicts.json";

const codeAskShape = z.object({ page: z.string(), state: z.string(), urls: z.array(z.string()) });

export const verdictRead = operation({
  label: "embed.verdictRead",
  input: z.string(),
  run: async (_, { input: design }) => {
    const text = await readFile(join(design, verdictFile), "utf8").catch(() => "[]");
    const parsed = verdictList.safeParse(JSON.parse(text || "[]"));
    return parsed.success ? parsed.data : [];
  },
});

export const verdictSave = operation({
  label: "embed.verdictSave",
  input: z.object({ design: z.string(), body: z.unknown() }),
  depends: { verdictRead },
  run: async (deps, { input: { design, body } }) => {
    const verdict = verdictShape.safeParse(body);
    if (!verdict.success) {
      return { kind: "bad" as const, why: verdict.error.issues[0]?.message ?? "not a verdict" };
    }

    const { page, state } = verdict.data;
    const kept = (await deps.verdictRead.run({ input: design })).filter(
      (one) => one.page !== page || one.state !== state,
    );
    const verdicts = [...kept, verdict.data];
    await mkdir(design, { recursive: true });
    await writeFile(join(design, verdictFile), `${JSON.stringify(verdicts, null, 2)}\n`);
    return { kind: "saved" as const, verdicts };
  },
});

export const codeFiles = operation({
  label: "embed.codeFiles",
  input: z.object({ root: z.string(), app: z.string(), urls: z.array(z.string()) }),
  run: (_, { input: { root, app, urls } }) => {
    const paths = urls.flatMap((url) => {
      const path = decodeURIComponent(new URL(url, "http://easel.local").pathname);
      const fromRoot = path.startsWith("/@fs/") ? path.slice("/@fs".length) : join(root, path);
      const inApp = fromRoot.startsWith(`${app}/`) && !fromRoot.includes("/node_modules/");
      return path.startsWith("/@") && !path.startsWith("/@fs/") ? [] : inApp ? [fromRoot] : [];
    });
    return [...new Set(paths)].sort();
  },
});

export const codeAnswer = operation({
  label: "embed.codeAnswer",
  input: z.object({ root: z.string(), app: z.string(), body: z.unknown() }),
  depends: { codeFiles },
  run: async (deps, { input: { root, app, body } }) => {
    const asked = codeAskShape.safeParse(body);
    if (!asked.success) {
      return { kind: "bad" as const };
    }

    const files = deps.codeFiles.run({ input: { root, app, urls: asked.data.urls } });
    const texts = await Promise.all(
      files.map(async (file) => `${file}\n${await readFile(file, "utf8").catch(() => "")}`),
    );
    const code = createHash("sha256").update(texts.join("\n\0")).digest("hex").slice(0, 16);
    return { kind: "code" as const, state: asked.data.state, code, files: files.length };
  },
});
