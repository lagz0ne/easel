import { operation } from "@tinkered/core";
import { z } from "zod";

import { proofOutput } from "./settings";
import { EPICS, F1_STATES, NOT_SHOWN, PRODUCT, foundIn, proofIn } from "./tables";
import type { Chosen, Finding } from "./tables";

export const scopeLine = operation({
  label: "designProof.scopeLine",
  input: z.object({ chosen: z.custom<Chosen>(), e8: z.number() }),
  depends: { output: proofOutput },
  run: ({ output }, { input: { chosen, e8 } }) => {
    const mains = chosen.frames.filter((f) => f.kind === "main").length;
    const epics = EPICS.map((e) => `${chosen.epics.get(e.epic) ?? 0} ${e.epic} frames`).join(", ");
    output.write(
      `scope: ${epics}, ${e8} E8 kit frames, ${mains} system frames, ${chosen.ready} frames that ask for sign-off; ${chosen.drafts} drafts not checked\n\n`,
    );
  },
});

export const checkTrace = operation({
  label: "designProof.checkTrace",
  input: proofIn,
  run: (_, { input: proof }): Array<Finding> =>
    [...proof.epic.keys()].flatMap((id) => {
      const shown = proof.shown.has(id);
      const elsewhere = NOT_SHOWN[id] !== undefined;
      const faults: ReadonlyArray<readonly [string, boolean]> = [
        [`${id} shows on no state`, !shown && !elsewhere],
        [`${id} is in NOT_SHOWN but a state shows it`, shown && elsewhere],
      ];
      return faults.flatMap(([what, bad]) => (bad ? [{ frame: PRODUCT, rule: "R1", what }] : []));
    }),
});

export const checkF1 = operation({
  label: "designProof.checkF1",
  input: proofIn,
  run: (_, { input: proof }): Array<Finding> => {
    const decls = [
      ...proof.badgeCss.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g),
    ].flatMap((rule) => {
      const selector = (rule[1] ?? "").trim();
      return (rule[2] ?? "").split(";").flatMap((d) => {
        const at = d.indexOf(":");
        const prop = d.slice(0, at).trim().toLowerCase();
        const value = d.slice(at + 1).trim();
        return at > 0 && value !== "" ? [{ selector, prop, value }] : [];
      });
    });

    const lookOf = (state: string): string =>
      decls
        .filter(
          (d) =>
            d.selector.includes(`data-state="${state}"`) ||
            d.selector.includes(`data-state=${state}]`),
        )
        .map((d) => `${d.selector.replace(/data-state=("?)\w+\1/, "")}{${d.prop}:${d.value}}`)
        .sort()
        .join(";");
    const looks = F1_STATES.map(lookOf);

    return F1_STATES.flatMap((s, at) => {
      const missing = proof.badgeStates.has(s)
        ? []
        : [{ frame: PRODUCT, rule: "R3", what: `F1 state ${s} shows on no frame` }];
      const same = looks.slice(0, at).indexOf(looks[at] ?? "");
      const what = `F1 states ${F1_STATES[same] ?? ""} and ${s} look the same`;
      return [...missing, ...(same === -1 ? [] : [{ frame: PRODUCT, rule: "R3", what }])];
    });
  },
});

export const checkRevs = operation({
  label: "designProof.checkRevs",
  input: proofIn,
  run: (_, { input: proof }): Array<Finding> =>
    [...proof.revs].flatMap(([name, byRev]) => {
      const what = `${name} is at revisions ${[...byRev.keys()].join(", ")}`;
      return byRev.size > 1 ? [{ frame: PRODUCT, rule: "S5", what }] : [];
    }),
});

export const partDrift = operation({
  label: "designProof.partDrift",
  input: proofIn,
  depends: { output: proofOutput },
  run: ({ output }, { input: proof }) => {
    const behind = [...proof.revs.entries()].filter(([, byRev]) => byRev.size > 1);
    const parts = behind.map(([name, byRev]) => `${name} (${byRev.size} copies)`).join(", ");
    const said =
      behind.length === 0
        ? "each copy of a part on product shows one revision"
        : `copies of a part differ: ${parts}`;
    output.write(
      `parts: ${said}. The frames are read as a tab shows them: each linked copy has the part of the current kit version (SPEC-pieces-base, V5).\n`,
    );
  },
});

export const printReport = operation({
  label: "designProof.printReport",
  input: z.object({ proof: proofIn, found: foundIn }),
  depends: { output: proofOutput },
  run: ({ output }, { input: { proof, found } }) => {
    const lines = [...new Set(found.map((f) => `${f.frame} ${f.rule} ${f.what}`))];
    const traced = [...proof.shown.entries()]
      .filter(([id]) => proof.epic.has(id))
      .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }));
    const elsewhere = Object.keys(NOT_SHOWN).length;
    const epics = EPICS.map((e) => e.epic).join(" and ");
    const end =
      lines.length === 0
        ? "design proof: OK"
        : `design proof: ${lines.length} findings. Fix each in easel or in the code, then run it again.`;

    const said = [
      ...lines,
      `\ntrace: ${traced.length} of ${proof.epic.size} ${epics} IDs show on a state; ${elsewhere} are proven elsewhere`,
      ...traced.map(([id, titles]) => `  ${id}: ${[...new Set(titles)].join(" | ")}`),
      ...Object.entries(NOT_SHOWN).map(([id, why]) => `  ${id}: (elsewhere) ${why}`),
      `\n${end}`,
    ];
    output.write(said.map((line) => `${line}\n`).join(""));
    return lines.length;
  },
});
