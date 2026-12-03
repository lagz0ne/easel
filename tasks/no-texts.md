# Mission: texts as an extension

Lead: none (paseo 8a5320a, closed). Accepted: no. Done: closed 2026-12-03 by the person ("settlte th eno texts, whatever left, clean those up"). The pick D2 (2026-12-02) put this work into one mission: `tasks/create-design.md` holds the SDK base and the extension. This file stays as the record of the plan.

## Mission

An agent adds a feature to easel as an extension: one Tinker app in `extensions/<name>/` on
`@easel/sdk`, that easel installs on the server, in each frame, in the CLI and in MCP. The texts of
today become the extension `i18n`, and the built-in texts go out of easel. (The person,
2026-12-01: "transform the current texts into the extnsion so we can test the value of that right
off". SPEC-extension X1 to X9.)

## Success

- `extensions/i18n/` imports only `@tinkered/core`, `zod`, `@easel/sdk` and its own files. A test
  fails on a planted import of `src/` (X1).
- On the live easel, `easel i18n set trial.start "<text>" --locale vi` changes an open `vi` frame
  in less than 1 s, with no reload (X3). The text stays after a deploy (X4).
- The 3 team texts of the live easel (`trial.start`, `ui.close`, `ui.empty`, with `vi`) are rows
  of `i18n.texts`, with the same words.
- Each frame that uses a team text shows the same words in `en` and `vi` as before, on a copy
  canvas, with the switch `i18n.locale` (X2, X5).
- The frame check is the gate of the frame (X6, X10 to X12). `easel ready` gives
  `ext/i18n/<rule>` findings with exit 1. A put on a ready frame with a new free text is refused
  `unsettled`. The label row shows the count of free texts. `translate="no"` gives no finding. A
  change of the texts never makes a ready frame unsettled.
- The stress run of the check on each live frame (S0) gives its counts, its agreement with the
  check of today, its false positives and its time, before T1 starts.
- A frame that sends `i18n.set` on its board link gets a refusal (X8).
- After the removal: `/texts`, `easel texts`, `list_texts`, `set_texts`, the built-in locale
  switch, the capsule `copy` and `say.server.ts` are gone, and each frame on `product` shows
  as before.

## Nono

- Not in: a host process or sandbox for the server side of an extension. Back when code from
  outside this repo runs as an extension.
- Not in: the canvas side of an extension (a panel). Back when an extension needs one.
- Not in: a change to `@tinkered/core`. The 4 asks of SPEC-extension go to the lib author;
  easel works around them.
- Must not: delete the stored texts. The column `kit_versions.texts` stays, and no code reads it.
- Must not: change a frame of `product` or `design-system` until `i18n` shows the same words on
  a copy canvas.
- Must not: remove a built-in feature before its `i18n` form passes on the live easel.

## Verify

- `offload -- bun --bun vp test tests/extension*.test.ts extensions/` passes: each exit of the
  guard, the rows, the board link and the CLI mapping, and the import rule.
- A browser test: a set changes an open frame with no load event, and a frame call to `i18n.set`
  is refused.
- On the live easel, as `vibea-claude`: `easel i18n set` on a copy canvas, with `agent-browser`
  screenshots before and after, and after the next deploy.
- `bun run check:plain` prints `tinker check: OK`; `ship.sh --full` and `bun run smoke` are green.
- A new reviewer subagent that did not do the work gives a verdict for each success check.
- Live: `/api/version` shows the last ship. Confirms: the person opens a `vi` frame on a copy canvas.

## Run model (the person, 2026-12-01)

- The primitives are canvas, frame and extension. An extension is one Tinker app with one
  contract and three sides: server, frame and canvas. The SDK is the only thing it imports.
- Phase 1: the server side runs in the easel server scope, from `extensions/<name>/`. A rule
  refuses each import that is not the SDK. A sandboxed host comes later, with the same SDK.
- Spike 1 (helpers): 4 of 4 checks. Spike 2 (the SDK as capsules, the person: "shouldn't it be
  capsules?"): a live `easel i18n set` through the board in 522 ms with no reload, and the text
  stays after a server restart. Both in `~/work/tmp/2026-12-01-extension-spike`.
- The design: [SPEC-extension.md](../SPEC-extension.md).

## Touching

- none (closed; `tasks/create-design.md` touches `SPEC-extension.md` and `extensions/`)

## Plan

- [ ] T0 · SPEC-extension.md (draft written), the glossary words, the 4 asks to Tinker. Check:
      `check:style`; the person reads the spec.
- [ ] T1 · S1 of the spec: `@easel/sdk`, the list, the guard, `extension_rows`, the CLI and MCP
      calls, the name check, the import test. Check: a test extension reaches each exit.
- [ ] T2 · S2: the board link, the frame install, the switches. Check: the browser test of X3, X8.
- [ ] T3 · S3: `i18n` and its check; the live texts copied into rows. Check: parity on a copy
      canvas, screenshots.
- [ ] T4 · S4: the built-in texts out, in three ships. Check: `ship.sh --full`, smoke.
- [ ] T5 · S5: live proof, a new reviewer, the report.
