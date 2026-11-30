import { operation } from "@tinkered/core";
import { z } from "zod";

import { contrast } from "@/kit/compose";

import { htmlOf } from "./easel.server";
import { E8_KIT, E8_PAGE, KIT_PAIRS, PRODUCT, canvasIn, loginIn } from "./tables";
import type { Finding } from "./tables";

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
  input: z.object({ canvas: canvasIn, login: loginIn }),
  depends: { htmlOf, checkE8Pairs },
  run: async (deps, { input: { canvas, login } }) => {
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
      found.push(...deps.checkE8Pairs.run({ input: { id: f.id, html } }));
    }
    return { kind: "checked", count: kit.length, found } as const;
  },
});
