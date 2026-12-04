import { operation } from "@tinkered/core";
import { z } from "zod";

import { check } from "@/kit/check.server";

const styleBlock = /<style[^>]*>([\s\S]*?)<\/style>/g;

const tokenLine = /(--[a-z][a-z0-9-]*)\s*:\s*([^;}]+)/g;

export const appKit = operation({
  label: "embed.appKit",
  input: z.string(),
  run: (_, { input: html }) => {
    const css = [...html.matchAll(styleBlock)].map((found) => found[1] ?? "").join("\n");
    const look: Record<string, string> = {};
    for (const [, name = "", value = ""] of css.matchAll(tokenLine)) {
      if (!Object.hasOwn(look, name) && value.trim().length > 0) {
        look[name] = value.trim();
      }
    }

    let hash = 2166136261;
    for (let at = 0; at < css.length; at++) {
      hash = Math.imul(hash ^ css.charCodeAt(at), 16777619) >>> 0;
    }
    return { version: (hash % 2147483646) + 1, look, css, pieces: [] };
  },
});

export const lookFindings = operation({
  label: "embed.lookFindings",
  input: z.object({ html: z.string(), baseline: z.array(z.string()) }),
  depends: { appKit, check },
  run: async ({ appKit, check }, { input: { html, baseline } }) => {
    const kit = appKit.run({ input: html });
    const judged = await check.run({ input: { html, kit } });
    if (judged.kind === "off") {
      return { kind: "off" as const };
    }

    const all = judged.findings.map((finding) => ({
      ...finding,
      key: `${finding.rule} ${finding.what}`,
    }));
    const kept = new Set(baseline);
    return {
      kind: "judged" as const,
      keys: [...new Set(all.map((finding) => finding.key))].sort(),
      findings: all.filter((finding) => !kept.has(finding.key)),
    };
  },
});
