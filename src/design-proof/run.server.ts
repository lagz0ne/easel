import { capsule, operation } from "@tinkered/core";
import { z } from "zod";

import { checkE8, e8Ids, epicIds, epicsText } from "./e8.server";
import { framesOf, proofLogin } from "./easel.server";
import { checkContrast, checkTokens, chooseFrames, libraryTokens } from "./frames";
import { checkFrame } from "./instances";
import { checkEdited, checkLive } from "./live.server";
import { loadFrame } from "./parse.server";
import { checkF1, checkRevs, checkTrace, partDrift, printReport, scopeLine } from "./report";
import { configHome, epicsFile, proofOutput } from "./settings";
import { LIBRARY, PRODUCT, blocksIn, canvasIn, loginIn, tokensIn } from "./tables";
import type { CanvasFrame, Finding, Frame, Parsed, Proof, Tokens } from "./tables";

type Loaded = { frame: Frame; parsed: Parsed };

export const canvasRead = operation({
  label: "designProof.canvasRead",
  input: loginIn,
  depends: { framesOf },
  run: async ({ framesOf }, { input: login }) => {
    const library = await framesOf.run({ input: { login, canvas: LIBRARY } });
    if (library.kind === "failed") return library;

    const product = await framesOf.run({ input: { login, canvas: PRODUCT } });
    if (product.kind === "failed") return product;

    const canvas: Array<CanvasFrame> = [...library.frames, ...product.frames];
    return { kind: "read", canvas } as const;
  },
});

export const framesRead = operation({
  label: "designProof.framesRead",
  input: z.object({ canvas: canvasIn, login: loginIn }),
  depends: { chooseFrames, loadFrame },
  run: async ({ chooseFrames, loadFrame }, { input: { canvas, login } }) => {
    const chosen = chooseFrames.run({ input: canvas });
    const loads = await Promise.all(
      chosen.frames.map((frame) => loadFrame.run({ input: { frame, login } })),
    );
    const failed = loads.find((one) => one.kind === "failed");
    if (failed?.kind === "failed") return failed;

    const tokens = new Map<string, Tokens>();
    const io: Array<Finding> = [];
    const loaded: Array<Loaded> = [];
    for (const one of loads) {
      if (one.kind === "empty") io.push(one.io);
      if (one.kind === "loaded") {
        tokens.set(one.frame.id, one.tokens);
        loaded.push({ frame: one.frame, parsed: one.parsed });
      }
    }

    return { kind: "read", chosen, tokens, io, loaded } as const;
  },
});

export const lookChecks = operation({
  label: "designProof.lookChecks",
  input: z.object({
    proof: z.custom<Proof>(),
    canvas: canvasIn,
    frames: z.custom<Array<Frame>>(),
    tokens: blocksIn,
    loaded: z.custom<Array<Loaded>>(),
  }),
  depends: { libraryTokens, checkTokens, checkContrast, checkFrame },
  run: (deps, { input: { proof, canvas, frames, tokens, loaded } }) => {
    const look = deps.libraryTokens.run({ input: { canvas, tokens } });
    const found: Array<Finding> = [
      ...deps.checkTokens.run({ input: { library: look, frames, tokens } }),
      ...deps.checkContrast.run({ input: look }),
      ...loaded.flatMap(({ frame, parsed }) =>
        deps.checkFrame.run({ input: { proof, frame, parsed } }),
      ),
    ];
    return { look, found };
  },
});

export const easelChecks = operation({
  label: "designProof.easelChecks",
  input: z.object({
    login: loginIn,
    canvas: canvasIn,
    look: tokensIn,
    checked: z.custom<ReadonlySet<string>>(),
  }),
  depends: { checkEdited, checkLive },
  run: async (deps, { input: { login, canvas, look, checked } }) => {
    const edited = await deps.checkEdited.run({ input: { login, checked } });
    if (edited.kind === "failed") return edited;

    const live = await deps.checkLive.run({ input: { canvas, library: look, login } });
    if (live.kind === "failed") return live;

    return { kind: "checked", found: [...edited.found, ...live.found] } as const;
  },
});

export const designProofRun = operation({
  label: "designProof.run",
  depends: {
    proofLogin,
    epicsText,
    epicIds,
    e8Ids,
    canvasRead,
    framesRead,
    lookChecks,
    checkE8,
    scopeLine,
    checkTrace,
    checkF1,
    checkRevs,
    easelChecks,
    partDrift,
    printReport,
    output: proofOutput,
  },
  run: async (deps) => {
    const signed = deps.proofLogin.run();
    if (signed.kind === "signedOut") return signed;

    const login = signed.login;
    deps.output.write(`easel: ${login.server} as ${login.name}\n\n`);
    const epics = await deps.epicsText.run();
    if (epics.kind === "failed") return epics;

    const proof: Proof = {
      epic: deps.epicIds.run({ input: epics.text }),
      shown: new Map(),
      badgeStates: new Set(),
      revs: new Map(),
      badgeCss: "",
    };

    const read = await deps.canvasRead.run({ input: login });
    if (read.kind === "failed") return read;

    const canvas = read.canvas;
    const loads = await deps.framesRead.run({ input: { canvas, login } });
    if (loads.kind === "failed") return loads;

    const { chosen, tokens, loaded } = loads;
    const frames = chosen.frames;
    const looked = deps.lookChecks.run({ input: { proof, canvas, frames, tokens, loaded } });
    const ids = deps.e8Ids.run({ input: epics.text });
    const e8 = await deps.checkE8.run({ input: { canvas, login, ids } });
    if (e8.kind === "failed") return e8;

    deps.scopeLine.run({ input: { chosen, e8: e8.count } });
    const checked = new Set(frames.map((f) => f.id));
    const easel = await deps.easelChecks.run({
      input: { login, canvas, look: looked.look, checked },
    });
    if (easel.kind === "failed") return easel;

    const found = [
      ...loads.io,
      ...looked.found,
      ...e8.found,
      ...deps.checkTrace.run({ input: proof }),
      ...deps.checkF1.run({ input: proof }),
      ...deps.checkRevs.run({ input: proof }),
      ...easel.found,
    ];
    deps.partDrift.run({ input: proof });
    const lines = deps.printReport.run({ input: { proof, found } });
    return lines === 0 ? ({ kind: "proven" } as const) : ({ kind: "findings", lines } as const);
  },
});

export const designProof = capsule({
  label: "designProof",
  config: { output: proofOutput, home: configHome, epics: epicsFile },
  exports: { designProofRun },
});
