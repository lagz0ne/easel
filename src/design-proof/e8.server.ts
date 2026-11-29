import { operation } from "@tinkered/core";
import { z } from "zod";

import { contrast } from "@/kit/compose";

import { htmlOf } from "./easel.server";
import { epicsFile } from "./settings";
import { E8_KIT, E8_PAGE, EPICS, KIT_PAIRS, PRODUCT, canvasIn, loginIn } from "./tables";
import type { CanvasFrame, Finding } from "./tables";

export const epicsText = operation({
  label: "designProof.epicsText",
  depends: { file: epicsFile },
  run: async ({ file }) => {
    const epics = Bun.file(file);
    if (!(await epics.exists())) {
      return { kind: "failed", said: `design proof: no file ${file}` } as const;
    }

    return { kind: "read", text: await epics.text() } as const;
  },
});

export const e8Ids = operation({
  label: "designProof.e8Ids",
  input: z.string(),
  run: (_, { input: text }) => {
    const start = text.indexOf("## E8:");
    const end = text.indexOf("\n## E", start + 1);
    const part = text.slice(start, end === -1 ? undefined : end);
    return new Set([...part.matchAll(/^\| (K\d+)\s+\|/gm)].flatMap((m) => (m[1] ? [m[1]] : [])));
  },
});

export const epicIds = operation({
  label: "designProof.epicIds",
  input: z.string(),
  run: (_, { input: text }) => {
    const out = new Map<string, string>();
    for (const { epic } of EPICS) {
      const start = text.indexOf(`## ${epic}:`);
      const end = text.indexOf("\n## E", start + 1);
      const part = text.slice(start, end === -1 ? undefined : end);
      for (const m of part.matchAll(/^\| ([A-Z]\d+)\s+\|/gm)) {
        if (m[1] !== undefined) out.set(m[1], epic);
      }
    }
    return out;
  },
});

export const checkE8Name = operation({
  label: "designProof.checkE8Name",
  input: z.object({ frame: z.custom<CanvasFrame>(), ids: z.custom<Set<string>>() }),
  run: (_, { input: { frame: f, ids } }): Array<Finding> => {
    const claimed = /\(([^()]*)\)\s*$/.exec(f.name)?.[1] ?? "";
    return [...claimed.matchAll(/\b([A-Z]\d{1,2})\b/g)].flatMap((m) => {
      const id = m[1] ?? "";
      const what = `"${f.name}" names ${id}, not an E8 ID`;
      return ids.has(id) ? [] : [{ frame: f.id, rule: "R2", what }];
    });
  },
});

export const checkE8Pairs = operation({
  label: "designProof.checkE8Pairs",
  input: z.object({ id: z.string(), html: z.string() }),
  depends: { contrast },
  run: ({ contrast }, { input: { id, html } }): Array<Finding> => {
    const look = /<style id="easel-look">([\s\S]*?)<\/style>/.exec(html)?.[1];
    const kit = /<style id="easel-kit">([\s\S]*?)<\/style>/.exec(html)?.[1];
    if (look === undefined || kit === undefined) {
      const what = "no easel-look or easel-kit block: the frame is not composed with the kit";
      return [{ frame: id, rule: "K8", what }];
    }

    const values = Object.fromEntries(
      [...look.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [
        m[1] ?? "",
        (m[2] ?? "").trim(),
      ]),
    );
    const pairs = contrast.run({ input: { look: values, css: kit } });
    const few = `only ${pairs.length} pairs found in the kit`;
    const low = pairs
      .filter((q) => q.ratio < q.min)
      .map((p) => {
        const named = p.theme ? `${p.theme}: ` : "";
        const what = `${named}${p.text} on ${p.on} is ${p.ratio}:1, needs ${p.min}:1 (${p.where})`;
        return { frame: id, rule: "K8", what };
      });
    return [...(pairs.length < KIT_PAIRS ? [{ frame: id, rule: "K8", what: few }] : []), ...low];
  },
});

export const checkE8 = operation({
  label: "designProof.checkE8",
  input: z.object({ canvas: canvasIn, login: loginIn, ids: z.custom<Set<string>>() }),
  depends: { htmlOf, checkE8Name, checkE8Pairs },
  run: async (deps, { input: { canvas, login, ids } }) => {
    const kit = canvas.filter((f) => f.page === E8_PAGE && E8_KIT.test(f.name));
    const found: Array<Finding> = [];
    for (const f of kit) {
      const read = await deps.htmlOf.run({ input: { login, canvas: PRODUCT, id: f.id } });
      if (read.kind === "failed") return read;

      const html = read.html;
      if (html === undefined) {
        found.push({ frame: f.id, rule: "IO", what: "an E8 frame has no document" });
        continue;
      }
      found.push(...deps.checkE8Name.run({ input: { frame: f, ids } }));
      found.push(...deps.checkE8Pairs.run({ input: { id: f.id, html } }));
    }
    return { kind: "checked", count: kit.length, found } as const;
  },
});
