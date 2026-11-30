import { operation } from "@tinkered/core";
import { z } from "zod";

import { checkCopy, checkCss, checkRestyle } from "./css";
import { BADGE, CHECKS, COMPONENTS, COUNT, frameIn, parsedIn, proofIn } from "./tables";
import type { Finding, Instance } from "./tables";

type Named = { i: Instance; name: string | undefined; check: string | undefined };

const atFrame = z.object({ proof: proofIn, frame: frameIn, parsed: parsedIn });

export const checkInstances = operation({
  label: "designProof.checkInstances",
  input: atFrame,
  run: (_, { input: { proof, frame: f, parsed } }): Array<Finding> => {
    const named: Array<Named> = parsed.instances.map((i) => {
      const name = COMPONENTS[i.comp];
      return { i, name, check: name === undefined ? undefined : CHECKS[name] };
    });

    const noteRev = ({ i, name }: Named) => {
      if (name === undefined || i.main) return;

      const byRev = proof.revs.get(name) ?? new Map<string, string>();
      byRev.set(i.rev, f.id);
      proof.revs.set(name, byRev);
    };

    const noteBadge = ({ i, check }: Named) => {
      if (check === "badge") proof.badgeStates.add(i.props.state ?? "waiting");
    };

    const unknown = ({ i, name }: Named): Array<Finding> =>
      name === undefined
        ? [{ frame: f.id, rule: "S7", what: `instance of ${i.comp} is not in the system` }]
        : [];

    const noRef = ({ i, name, check }: Named): Array<Finding> => {
      if (check !== "ref" || (i.props.ref ?? "") !== "") return [];

      const what = `${name ?? i.comp} "${i.text.slice(0, 40)}" has no reference`;
      return [{ frame: f.id, rule: "R5", what }];
    };

    const composer = ({ i, check }: Named): Array<Finding> => {
      if (check !== "composer" || i.props.state !== "error") return [];

      const faults: ReadonlyArray<readonly [string, boolean]> = [
        ["error Composer says no reason", (i.props.hint ?? "") === ""],
        ["error Composer does not keep the text", i.props.filled !== "yes"],
      ];
      return faults.flatMap(([what, bad]) => (bad ? [{ frame: f.id, rule: "R6", what }] : []));
    };

    const primaries = ({ i, check }: Named): Array<Finding> => {
      if (check !== "primaries") return [];

      const inside = parsed.instances.filter((b) => {
        if ((COMPONENTS[b.comp] ?? b.comp) !== "Button" || b.props.tone !== "primary") return false;

        for (let p = b.parent; p !== undefined; p = p.parent) if (p === i) return true;
        return false;
      });
      const what = `Popover has ${inside.length} primary buttons`;
      return inside.length > 1 ? [{ frame: f.id, rule: "S6", what }] : [];
    };

    named.forEach(noteRev);
    named.forEach(noteBadge);
    const columns = [
      named.map(unknown),
      named.map(noRef),
      named.map(composer),
      named.map(primaries),
    ];
    return named.flatMap((_, at) => columns.flatMap((column) => column[at] ?? []));
  },
});

export const checkFrame = operation({
  label: "designProof.checkFrame",
  input: atFrame,
  depends: { checkCss, checkCopy, checkRestyle, checkInstances },
  run: (deps, { input: { proof, frame: f, parsed } }): Array<Finding> => {
    const at = { frame: f.id, parsed };
    const natives = parsed.natives.map((tag) => ({
      frame: f.id,
      rule: "S3",
      what: `a native <${tag}> outside a component`,
    }));
    const css = deps.checkCss.run({ input: at });
    const copy = deps.checkCopy.run({ input: at });
    const restyle = deps.checkRestyle.run({ input: at });

    const badge = parsed.css.find((b) => b.owner === BADGE);
    if (badge !== undefined) proof.badgeCss = badge.css;

    const instances = deps.checkInstances.run({ input: { proof, frame: f, parsed } });
    const counted = f.kind !== "screen" || parsed.instances.some((i) => i.comp === COUNT);
    const count = counted
      ? []
      : [{ frame: f.id, rule: "R4", what: "full screen shows no count (F2: always visible)" }];
    return [...css, ...copy, ...natives, ...restyle, ...instances, ...count];
  },
});
