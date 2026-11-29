import { operation } from "@tinkered/core";
import { z } from "zod";

import {
  COLOUR,
  COMPONENTS,
  COPY_RULES,
  DEPTH,
  EASE_OUT,
  ELEVATION,
  HOVER_MEDIA,
  LEADING_OK,
  MOTION_MS,
  RING,
  SHAPE_OK,
  SHAPE_PROPS,
  SIZE_PROP,
  SIZE_STEP,
  SPACE_OK,
  SPACE_PROP,
  parsedIn,
} from "./tables";
import type { Css, Decl, Finding } from "./tables";

type Block = { block: number; where: string; owner: string; css: string; open: string };

type View = Decl & {
  block: number;
  where: string;
  owner: string;
  v: string;
  spaced: Array<string>;
  listed: Array<string>;
  shadowOk: boolean;
};

type Cut = { sep: string; depth: number; cur: string; out: Array<string> };

const atFrame = z.object({ frame: z.string(), parsed: parsedIn });

export const cssViews = operation({
  label: "designProof.cssViews",
  input: atFrame,
  run: (_, { input: { frame, parsed } }) => {
    const cutTop = (at: Cut, ch: string): Cut => {
      at.depth += DEPTH[ch] ?? 0;
      const cut = ch === at.sep && at.depth === 0;
      if (cut) at.out.push(at.cur.trim());
      at.cur = cut ? "" : at.cur + ch;
      return at;
    };

    const hoverless = (c: Css): string => {
      let out = c.css;
      for (let at = out.search(HOVER_MEDIA); at >= 0; at = out.search(HOVER_MEDIA)) {
        let depth = 0;
        let end = out.length;
        for (let i = out.indexOf("{", at); i < out.length && end === out.length; i++) {
          depth += DEPTH[out.charAt(i)] ?? 0;
          if (depth === 0) end = i + 1;
        }
        out = out.slice(0, at) + out.slice(end);
      }
      return out;
    };

    const viewOf = (d: Decl & { block: number; where: string; owner: string }): View => {
      const v = d.value
        .replace(/\s+/g, " ")
        .replace(/\s*,\s*/g, ",")
        .trim();

      const spaced = [...v].reduce(cutTop, { sep: " ", depth: 0, cur: "", out: [] });
      const listed = [...v].reduce(cutTop, { sep: ",", depth: 0, cur: "", out: [] });
      const tops = [...listed.out, listed.cur.trim()].filter((p) => p !== "");

      const shadowOk = v.includes("--e-shadow")
        ? ELEVATION.has(v)
        : v === "none" || tops.every((l) => RING.test(l));
      const spacedTops = [...spaced.out, spaced.cur.trim()].filter((p) => p !== "");
      return { ...d, v, spaced: spacedTops, listed: tops, shadowOk };
    };

    const opens = parsed.css.map(hoverless);
    const blocks: Array<Block> = parsed.css.map((c, block) => {
      const comp = COMPONENTS[c.owner];
      const where = comp === undefined ? frame : "system";
      return { block, where, owner: comp ?? c.owner, css: c.css, open: opens[block] ?? c.css };
    });

    const decls = blocks.flatMap((b) =>
      [...b.css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap(
        (rule) => {
          const selector = (rule[1] ?? "").trim();
          return (rule[2] ?? "").split(";").flatMap((d) => {
            const at = d.indexOf(":");
            const prop = d.slice(0, at).trim().toLowerCase();
            const value = d.slice(at + 1).trim();
            const kept = at > 0 && value !== "" && !prop.startsWith("--");
            return kept
              ? [{ selector, prop, value, block: b.block, where: b.where, owner: b.owner }]
              : [];
          });
        },
      ),
    );
    return { blocks, decls: decls.map(viewOf) };
  },
});

export const blockRules = operation({
  label: "designProof.blockRules",
  input: z.custom<Array<Block>>(),
  run: (_, { input: blocks }) =>
    blocks.map((b): Array<Finding> => {
      const hover = /:hover\b/.test(b.open);
      const moves = /(transition|animation)\s*:\s*(?!none)/.test(b.css);
      const faults: ReadonlyArray<readonly [string, boolean]> = [
        [`${b.owner} has :hover outside (hover:hover) and (pointer:fine)`, hover],
        [
          `${b.owner} moves with no prefers-reduced-motion fallback`,
          moves && !b.css.includes("prefers-reduced-motion"),
        ],
      ];
      return faults.flatMap(([what, bad]) => (bad ? [{ frame: b.where, rule: "S10", what }] : []));
    }),
});

export const declRules = operation({
  label: "designProof.declRules",
  input: z.custom<Array<View>>(),
  run: (_, { input: decls }) =>
    decls.map((d): Array<Finding> => {
      const what = `${d.owner} ${d.selector} ${d.prop}: ${d.value}`;
      const shaped = d.value.split(/\s+(?![^(]*\))/).every((part) => SHAPE_OK.test(part));
      const sized = [...d.value.matchAll(/(-?\d*\.?\d+)px/g)].every(
        (m) => Number(m[1]) % SIZE_STEP === 0,
      );
      const faults: ReadonlyArray<readonly [string, boolean]> = [
        ["S1", COLOUR.test(d.value)],
        ["S2", SHAPE_PROPS.has(d.prop) && !shaped],
        ["S8", SPACE_PROP.test(d.prop) && !d.spaced.every((part) => SPACE_OK.test(part))],
        ["S9", d.prop === "line-height" && !LEADING_OK.test(d.value)],
        ["S11", d.prop === "box-shadow" && !d.shadowOk],
        ["S12", SIZE_PROP.test(d.prop) && !sized],
      ];
      return faults.flatMap(([rule, bad]) => (bad ? [{ frame: d.where, rule, what }] : []));
    }),
});

export const motionRules = operation({
  label: "designProof.motionRules",
  input: z.custom<Array<View>>(),
  run: (_, { input: decls }) =>
    decls.map((d): Array<Finding> => {
      if (!/^(transition|animation)/.test(d.prop)) return [];

      const what = `${d.owner} ${d.selector} ${d.prop}: ${d.value}`;
      const counts = [
        ...d.v.replace(/\([^)]*\)/g, "").matchAll(/(?<![\w.#-])(\d*\.?\d+)(?![\w.%-])/g),
      ];
      const loop =
        d.v.includes("infinite") ||
        (d.prop.startsWith("animation") && counts.some((m) => Number(m[1]) > 1));
      const durations = [...d.v.matchAll(/(?<![\w.-])(\d*\.?\d+)(ms|s)\b/g)].map(
        (m) => Number(m[1]) * (m[2] === "s" ? 1000 : 1),
      );
      const curves = [...d.v.matchAll(/cubic-bezier\([^)]*\)/g)].map((m) => m[0].replace(/ /g, ""));
      const faults: ReadonlyArray<readonly [string, boolean]> = [
        ["names all", /\ball\b/.test(d.v)],
        [
          "moves more than transform and opacity",
          d.prop === "transition" && d.listed.some((t) => !/^(transform|opacity|none)\b/.test(t)),
        ],
        [`is longer than ${MOTION_MS}ms`, !loop && durations.some((ms) => ms > MOTION_MS)],
        ["eases in", /\bease-in\b(?!-out)/.test(d.v)],
        ["has a curve that is not the ease-out", curves.some((curve) => curve !== EASE_OUT)],
        ["has a default curve", !loop && /\b(ease|linear|ease-in-out)\b(?!-)/.test(d.v)],
      ];
      return faults.flatMap(([why, bad]) =>
        bad ? [{ frame: d.where, rule: "S10", what: `${what} ${why}` }] : [],
      );
    }),
});

export const checkCss = operation({
  label: "designProof.checkCss",
  input: atFrame,
  depends: { cssViews, blockRules, declRules, motionRules },
  run: (deps, { input }): Array<Finding> => {
    const { blocks, decls } = deps.cssViews.run({ input });
    const byBlock = deps.blockRules.run({ input: blocks });
    const byDecl = deps.declRules.run({ input: decls });
    const byMotion = deps.motionRules.run({ input: decls });

    const inBlock = new Map<number, Array<Finding>>();
    decls.forEach((d, at) => {
      const own = inBlock.get(d.block) ?? [];
      own.push(...(byDecl[at] ?? []), ...(byMotion[at] ?? []));
      inBlock.set(d.block, own);
    });
    return blocks.flatMap((b) => [...(byBlock[b.block] ?? []), ...(inBlock.get(b.block) ?? [])]);
  },
});

export const checkCopy = operation({
  label: "designProof.checkCopy",
  input: atFrame,
  run: (_, { input: { frame, parsed } }): Array<Finding> =>
    parsed.copy
      .split("\n")
      .flatMap((line) =>
        COPY_RULES.flatMap((r) =>
          r.bad.test(line)
            ? [{ frame, rule: "T1", what: `${r.why}: ${line.trim().slice(0, 60)}` }]
            : [],
        ),
      ),
});

export const checkRestyle = operation({
  label: "designProof.checkRestyle",
  input: atFrame,
  run: (_, { input: { frame, parsed } }): Array<Finding> => {
    const owned = new Map<string, string>();
    for (const c of parsed.css) {
      const name = COMPONENTS[c.owner];
      if (name === undefined) continue;

      for (const m of c.css.matchAll(/\.([a-zA-Z][\w-]*)/g)) owned.set(m[1] ?? "", name);
    }

    const frameCss = parsed.css.filter((c) => c.owner === "frame").map((c) => c.css);
    const classes = [...frameCss.join("\n").matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1] ?? "");
    return [...new Set(classes)].flatMap((cls) => {
      const owner = owned.get(cls);
      return owner === undefined
        ? []
        : [{ frame, rule: "S4", what: `the frame styles .${cls} of ${owner}` }];
    });
  },
});
