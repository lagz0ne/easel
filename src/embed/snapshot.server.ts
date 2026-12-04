import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { snapshotBox, snapshotsPath } from "./snapshot";

export const maxSnapshotBytes = 8_000_000;

const posted = z.object({
  case: z.string().min(1).max(200),
  size: z.string().regex(/^\d+x\d+$/),
  html: z.string().max(maxSnapshotBytes),
  boxes: z.array(snapshotBox),
});

const baseFile = z.object({ commit: z.string().regex(/^[0-9a-f]{7,64}$/) });

const cssUrl = /url\((["']?)([^"')]+)\1\)/g;

export const snapshotBase = operation({
  label: "embed.snapshotBase",
  input: z.string(),
  run: async (_, { input: app }) => {
    const json = await readFile(join(app, "design", "base.json"), "utf8")
      .then((text): unknown => JSON.parse(text))
      .catch(() => null);
    const read = baseFile.safeParse(json);

    return read.success ? read.data.commit.slice(0, 12) : "unknown";
  },
});

export const assetData = operation({
  label: "embed.assetData",
  input: z.object({ url: z.string(), origin: z.string() }),
  run: async (_, { input: { url, origin } }) => {
    const at = new URL(url, origin);
    if (at.origin !== new URL(origin).origin) {
      return url;
    }

    const got = await fetch(at).catch(() => null);
    if (got === null || !got.ok) {
      return url;
    }

    const type = got.headers.get("content-type") ?? "application/octet-stream";
    const bytes = Buffer.from(await got.arrayBuffer());
    return `data:${type};base64,${bytes.toString("base64")}`;
  },
});

export const inlineAssets = operation({
  label: "embed.inlineAssets",
  input: z.object({ html: z.string(), origin: z.string() }),
  depends: { assetData },
  run: async ({ assetData }, { input: { html, origin } }) => {
    const urls = new Set(
      [...html.matchAll(cssUrl)]
        .map((found) => found[2] ?? "")
        .filter((url) => url !== "" && !url.startsWith("data:") && !url.startsWith("#")),
    );
    const inline = new Map<string, string>();
    for (const url of urls) {
      inline.set(url, await assetData.run({ input: { url, origin } }));
    }

    return html.replace(cssUrl, (found, _quote: string, url: string) => {
      const data = inline.get(url);
      return data === undefined || data === url ? found : `url("${data}")`;
    });
  },
});

export const saveSnapshot = operation({
  label: "embed.saveSnapshot",
  input: z.object({ app: z.string(), origin: z.string(), body: z.unknown() }),
  depends: { snapshotBase, inlineAssets },
  run: async ({ snapshotBase, inlineAssets }, { input: { app, origin, body } }) => {
    const read = posted.safeParse(body);
    if (!read.success) {
      return { kind: "bad" as const, why: read.error.issues[0]?.message ?? "not a snapshot" };
    }

    const { case: shown, size, boxes } = read.data;
    const key = `${shown.replace(/[^\w.-]+/g, "-")}@${size}`;
    const base = await snapshotBase.run({ input: app });
    const meta = `<meta name="easel-base" content="${base}">`;
    const inlined = await inlineAssets.run({ input: { html: read.data.html, origin } });
    const html = inlined.replace(/<head([^>]*)>/i, (head) => `${head}${meta}`);
    const folder = join(app, snapshotsPath);
    await mkdir(folder, { recursive: true });
    await writeFile(
      join(folder, `${key}.json`),
      `${JSON.stringify({ case: shown, size, base, boxes })}\n`,
    );
    const path = join(folder, `${key}.html`);
    const before = await readFile(path, "utf8").catch(() => null);
    if (before === html) {
      return { kind: "same" as const, key };
    }

    await writeFile(path, html);
    return { kind: "saved" as const, key };
  },
});
