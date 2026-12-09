import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { snapShape, snapsEvent } from "./site-snap";
import { reviewFile } from "./vite.server";

export const snapUrlPath = "/_easel/review/site/snap/";

export const maxSnapBytes = 8_000_000;

export const snapHeaders = {
  "cache-control": "public, max-age=31536000, immutable",
  "content-security-policy": "sandbox allow-same-origin; script-src 'none'",
};

const snapPosted = z.object({
  src: z.string().min(1).max(4000),
  html: z.string().min(1).max(maxSnapBytes),
  urls: z.array(z.string().max(4000)).max(5000),
});

export const snapDir = operation({
  label: "embed.snapDir",
  input: z.string(),
  run: (_, { input: site }) => join(site, snapUrlPath),
});

export const snapKeep = operation({
  label: "embed.snapKeep",
  input: z.object({ out: z.string(), body: z.unknown() }),
  depends: { snapDir },
  run: async ({ snapDir }, { input: { out, body } }) => {
    const read = snapPosted.safeParse(body);
    if (!read.success) return { kind: "bad" as const };

    const site = join(out, "site");
    if (!(await Bun.file(join(site, reviewFile)).exists())) return { kind: "no build" as const };

    const { src, html, urls } = read.data;
    const name = Bun.hash(html).toString(16);
    const dir = snapDir.run({ input: site });
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, `${name}.html`), html);
    const snap = { src, url: `${snapUrlPath}${name}.html`, urls };
    await writeFile(join(dir, `${Bun.hash(src).toString(16)}.json`), JSON.stringify(snap));
    return { kind: "kept" as const, snap };
  },
});

export const snapsRead = operation({
  label: "embed.snapsRead",
  input: z.string(),
  depends: { snapDir },
  run: async ({ snapDir }, { input: site }) => {
    const dir = snapDir.run({ input: site });
    const names = await readdir(dir).catch(() => []);
    const read = await Promise.all(
      names
        .filter((name) => name.endsWith(".json"))
        .map(async (name) => {
          const json: unknown = await Bun.file(join(dir, name))
            .json()
            .catch(() => null);
          return snapShape.safeParse(json);
        }),
    );
    return read.flatMap((one) => (one.success ? [one.data] : []));
  },
});

export const snapHot = operation({
  label: "embed.snapHot",
  input: z.object({ out: z.string(), body: z.unknown() }),
  depends: { snapKeep },
  run: async ({ snapKeep }, { input }) => {
    const kept = await snapKeep.run({ input });
    return kept.kind === "kept" ? [{ event: snapsEvent, body: { snaps: [kept.snap] } }] : [];
  },
});
