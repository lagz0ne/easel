import { operation } from "@tinkered/core";
import { z } from "zod";

import { liveName } from "@/live/plan";
import { livePage, notScreens, screens, statusName, takeKeys } from "@/live/screens";
import { liveStatusRead } from "@/live/status";
import type { LiveStatus } from "@/live/status";
import { liveFindings, liveLook } from "@/live/values";

import { htmlOf, servedBuild, toolAnswer } from "./easel.server";
import { proofOutput } from "./settings";
import { PRODUCT, canvasIn, loginIn, tokensIn } from "./tables";
import type { CanvasFrame, Finding } from "./tables";

const noStatusFrame = { kind: "read", html: undefined } as const;

const text = z.string().catch("");

const number = z.number().catch(0);

const accepted = z
  .object({
    requests: z
      .array(z.object({ frameId: text, n: number }).catch({ frameId: "", n: 0 }))
      .catch([]),
  })
  .catch({ requests: [] });

const partList = z
  .object({
    parts: z
      .array(
        z
          .object({
            name: text,
            copies: z
              .array(
                z
                  .object({ canvas: text, id: text, edited: number })
                  .catch({ canvas: "", id: "", edited: 0 }),
              )
              .catch([]),
          })
          .catch({ name: "", copies: [] }),
      )
      .catch([]),
  })
  .catch({ parts: [] });

const status = z.custom<LiveStatus>();

export const checkLiveNames = operation({
  label: "designProof.checkLiveNames",
  input: z.object({ onProduct: canvasIn, onLive: z.custom<Map<string, CanvasFrame>>() }),
  depends: { liveName },
  run: ({ liveName }, { input: { onProduct, onLive } }): Array<Finding> =>
    screens.flatMap((s) => {
      const designed = onProduct.find((f) => f.id === s.design.id);
      const what = `the screen ${s.key} names "${s.design.name}", not a frame of product`;
      const named =
        designed?.name === s.design.name ? [] : [{ frame: s.design.id, rule: "V1", what }];
      const takes = takeKeys.flatMap((take) => {
        const name = liveName.run({ input: { role: "live", design: s.design.name, take } });
        const missing = `no live screen "${name}" on the page Live`;
        return onLive.has(name) ? [] : [{ frame: PRODUCT, rule: "V1", what: missing }];
      });
      return [...named, ...takes];
    }),
});

export const checkAccepted = operation({
  label: "designProof.checkAccepted",
  input: loginIn,
  depends: { toolAnswer },
  run: async ({ toolAnswer }, { input: login }) => {
    const listed = new Set<string>(screens.map((s) => s.design.id));
    const args = { canvas: PRODUCT, state: "accepted" };
    const got = await toolAnswer.run({ input: { login, name: "list_requests", args } });
    if (got.kind === "failed") return got;

    const found = accepted
      .parse(got.value)
      .requests.filter(
        (r) => r.frameId !== "" && !listed.has(r.frameId) && notScreens[r.frameId] === undefined,
      )
      .map((r) => ({
        frame: r.frameId,
        rule: "V1",
        what: `#${r.n} accepted a design of this frame, and no live screen has it`,
      }));
    return { kind: "checked", found } as const;
  },
});

export const checkTakes = operation({
  label: "designProof.checkTakes",
  input: z.object({ status, build: z.number() }),
  depends: { output: proofOutput },
  run: ({ output }, { input: { status, build } }): Array<Finding> => {
    const said = `the page Live has build ${status.build}, the site serves build ${build}`;
    output.write(`live: ${said}\n`);
    const behind = status.build === build ? [] : [{ frame: PRODUCT, rule: "V1", what: said }];

    const bad = status.takes.filter((one) => one.word === "differs" || one.word === "failed");
    return [
      ...behind,
      ...bad.map((t) => ({
        frame: PRODUCT,
        rule: t.word === "differs" ? "V2" : "V1",
        what: `${t.screen} ${t.take}: ${t.word}${t.why ? `: ${t.why}` : ""}`,
      })),
    ];
  },
});

export const checkValues = operation({
  label: "designProof.checkValues",
  input: z.object({ status, library: tokensIn }),
  depends: { liveLook, liveFindings },
  run: (deps, { input: { status, library } }): Array<Finding> => {
    const css = [...library]
      .map(([name, themed]) => {
        const light = themed.light ?? themed.dark ?? "";
        const dark = themed.dark ?? themed.light ?? "";
        return `${name}:${light};${name}:${dark};`;
      })
      .join("");
    const look = deps.liveLook.run({ input: css });

    return deps.liveFindings.run({ input: { look, values: status.values } }).map((f) => ({
      frame: PRODUCT,
      rule: "V6",
      what: `${f.screen} ${f.take}: the ${f.kind} ${f.value} is not in the design system${f.where ? ` (${f.where})` : ""}`,
    }));
  },
});

export const checkLive = operation({
  label: "designProof.checkLive",
  input: z.object({ canvas: canvasIn, library: tokensIn, login: loginIn }),
  depends: {
    checkLiveNames,
    checkAccepted,
    htmlOf,
    liveStatusRead,
    servedBuild,
    checkTakes,
    checkValues,
  },
  run: async (deps, { input: { canvas, library, login } }) => {
    const onProduct = canvas.filter((f) => f.canvas === PRODUCT);
    const onLive = new Map(
      onProduct.filter((f) => f.page === livePage.key).map((f) => [f.name, f]),
    );
    const names = deps.checkLiveNames.run({ input: { onProduct, onLive } });
    const asked = await deps.checkAccepted.run({ input: login });
    if (asked.kind === "failed") return asked;

    const statusFrame = onLive.get(statusName);
    const read =
      statusFrame === undefined
        ? noStatusFrame
        : await deps.htmlOf.run({ input: { login, canvas: PRODUCT, id: statusFrame.id } });
    if (read.kind === "failed") return read;

    const got = deps.liveStatusRead.run({ input: read.html ?? "" });
    const before = [...names, ...asked.found];
    if (got.kind !== "read") {
      const what = `no data in "${statusName}" on the page Live`;
      return { kind: "checked", found: [...before, { frame: PRODUCT, rule: "V1", what }] } as const;
    }

    const served = await deps.servedBuild.run({ input: login });
    if (served.kind === "failed") return served;

    const takes = deps.checkTakes.run({ input: { status: got.status, build: served.build } });
    const values = deps.checkValues.run({ input: { status: got.status, library } });
    return { kind: "checked", found: [...before, ...takes, ...values] } as const;
  },
});

export const checkEdited = operation({
  label: "designProof.checkEdited",
  input: z.object({ login: loginIn, checked: z.custom<ReadonlySet<string>>() }),
  depends: { toolAnswer },
  run: async ({ toolAnswer }, { input: { login, checked } }) => {
    const got = await toolAnswer.run({ input: { login, name: "list_parts", args: {} } });
    if (got.kind === "failed") return got;

    const found = partList.parse(got.value).parts.flatMap((part) =>
      part.copies
        .filter((copy) => copy.canvas === PRODUCT && copy.edited !== 0 && checked.has(copy.id))
        .map((copy) => ({
          frame: copy.id,
          rule: "S5",
          what: `${part.name}: ${copy.edited} edited copies do not follow the part; put them again as copies, with props and overrides`,
        })),
    );
    return { kind: "checked", found } as const;
  },
});
