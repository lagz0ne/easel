# Spec delta: `extension`, features as code on the easel SDK

Status: draft of 2026-12-01, for the person to read. Mission: [tasks/no-texts.md](tasks/no-texts.md)
(the top is not accepted yet). Proof of the way: spike 1 and spike 2 in
`~/work/tmp/2026-12-01-extension-spike` (4 of 4 checks, then 2 of 2 checks).

## Objective

The person on 2026-12-01: "remove the i18n features (texts), further on, those will be built using
easel extension as code rather than built in. That reduce the surface of what primitives offered by
easel." And: "the primitives are canvas, frame and extension … the extension will carry a lot of the
primitive that help with glueing … very similar to how the remoteLink, link does the work". And, on
the SDK: "shouldn't it be capsules?"

After this delta:

- easel has three primitives: canvas, frame and extension;
- an agent writes an extension as a plain Tinker app in one folder, `extensions/<name>/`;
- easel installs each side of the extension: the server, each frame, the viewer, the CLI and MCP;
- the texts of today (team texts, the locale switch, the text check) are the extension `i18n`, and
  the built-in texts go out of easel.

## Requirement: X, a feature as an extension

- **Actor:** an agent that works in the easel repo.
- **Need:** add a feature that frames use (texts, data, a switch, a check) without a change to the
  code of canvas and frames.
- **Trigger:** a person asks for a feature that the primitives do not give.
- **Success end:** the feature works on frames, in the CLI and in MCP. Its folder is the only new code.
- **Failure end:** the import test or `tinker check` prints each finding with its fix. easel does
  not start the extension.

| ID  | Requirement                                                               | Fit criterion                                                                                                                                |
| --- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | The agent writes an extension with Tinker, zod and `@easel/sdk` only.     | The import test fails on a planted import of `src/`, and passes when it is gone.                                                             |
| X2  | A frame uses an export of an extension.                                   | An app frame with `useData(i18n.say)` shows the text of `trial.start`.                                                                       |
| X3  | A command of an extension changes each open frame with no reload.         | `easel i18n set` changes an open frame in less than 1 s. The frame does not load again. The board sends one member.                          |
| X4  | The data of an extension stays across a restart and a deploy.             | After a restart, the frame shows the last text, and the row is in `extension_rows`.                                                          |
| X5  | An extension adds a switch to frames.                                     | The frame menu shows `i18n.locale`, and the URL keeps the pick.                                                                              |
| X6  | An extension checks each frame, and its rules join the gate of the frame. | A put on a ready frame with a new free text is refused `unsettled`. `easel ready` prints `ext/i18n/literal` with its fix, and the exit is 1. |
| X7  | The agent reaches each call of an extension from the CLI and from MCP.    | `easel i18n set` and the tool `i18n_set` run the call. A refusal exits 1.                                                                    |
| X8  | A frame cannot change the data of an extension.                           | A frame that sends `i18n.set` on its board link gets a refusal. The row does not change.                                                     |
| X9  | Two extensions, or an extension and easel, cannot take the same name.     | A cell, call or switch without the prefix `<name>.` fails the check before the start.                                                        |
| X10 | A person sees the free text of each frame before it is ready.             | The label row of the frame shows the count of free texts, and the live document highlights each one.                                         |
| X11 | A text that must not be translated is not free text.                      | A text in an element with `translate="no"` gives no finding.                                                                                 |
| X12 | A change of the texts never makes a ready frame unsettled.                | After `easel i18n set` removes a `vi` text, the ready frame stays ready and shows one `note` finding.                                        |

Decided:

- The primitives are canvas, frame and extension. An extension has one contract and three sides:
  server, frame and canvas (the person, 2026-12-01).
- The SDK is capsules. An extension is plain Tinker code, and `@easel/sdk` adds only what a host
  must bind (the person, 2026-12-01).
- Phase 1: the server side runs in the scope of the easel server. The import rule is the only wall.
- Deferred: a host process or sandbox for the server side (as the VS Code extension host). Add it when
  code from outside this repo runs as an extension.
- The status of a frame (exploring, ready) is part of the frame primitive. Each extension adds rules to
  its gate (the person, 2026-12-01: "just like normal editoral flow").
- Deferred: the canvas side (a panel of the extension on the canvas). Add it when an extension needs one.
  The marks of the findings are drawn by easel, not by the extension.
- Deferred: extensions from outside the repo, and a store of extensions.

## Words of this spec

T0 adds these words to [glossary.md](docs/glossary.md):

- An **extension** is one Tinker app in `extensions/<name>/` that gives a feature to frames.
- The **SDK** is the module `@easel/sdk`. It is the only easel module that an extension imports.
- The **manifest** is the default export of `extensions/<name>/index.server.ts`. It names the parts
  of the extension for easel.
- The **board link** is the part of the viewer that sends the board reads of a frame to the server.
- An **extension row** is one member of a cell of an extension, as the table `extension_rows` keeps it.

## Prior art

| Tool                                       | What we take                                                                          | What we leave                                    |
| ------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Backstage (new backend)                    | An explicit list in the app (`backend.add`). A plugin gets services as typed refs.    | Its own DI system: Tinker tags do this.          |
| VS Code                                    | Contribution points: the manifest names commands and switches. Webview message ports. | The extension host process (deferred).           |
| Figma plugins                              | Userland UI in an iframe that talks only by messages.                                 | One plugin at a time.                            |
| Grafana, Directus                          | One plugin with a frontend side and a backend side.                                   | A runtime install from a marketplace.            |
| Tinker `rpc` and `remoteData`              | One contract, `implement` on the server, `read` and `remote` on the client.           | Nothing: the SDK is this.                        |
| GitHub required status checks              | The frame owns the gate; each check gives its result on one version.                  | Checks that a person picks for each repo.        |
| W3C ITS, HTML `translate`                  | `translate="no"` marks a text that is not for translation.                            | The rest of ITS.                                 |
| ESLint `i18next/no-literal-string`, Lingui | The rules for a free text in JSX: which props are visible.                            | A lint pass on the repo: easel checks the frame. |
| Crowdin, Lokalise                          | A missing translation is a state of the text, not an error of the frame (`note`).     | Review states of each text (deferred).           |

## The model

```
extensions/i18n/
  contract.ts        the cells, the board, the rpc api, the switch tags
  ops.server.ts      the operations of the api, and the check
  frame.ts           the capsule that frames install: say, format
  index.server.ts    the manifest
  i18n.test.ts       a scope with the memory transport
extensions/index.server.ts   the list of extensions (one import for each)
```

The SDK, `@easel/sdk`, exports these values. All other things are types for the host.

| Export       | What it is                                                                      |
| ------------ | ------------------------------------------------------------------------------- |
| `extension`  | A typed identity on the manifest. tsc refuses ops that do not fit the contract. |
| `canvas`     | A tag. easel binds the canvas of each call, read and frame.                     |
| `canvasId`   | The zod shape of a canvas key.                                                  |
| `checkInput` | The zod shape of the facts of the code of a frame: calls, JSX texts, source.    |
| `finding`    | The zod shape of one finding: place, rule, what, fix.                           |

The manifest names: `name`, `contract` (`board`, `api`, `cells`), `server` (`ops`, `check`),
`frame` (the capsule), `switches` (tags with a `z.enum` parse), and `refusals` (the answer kinds
of the api that are refusals).

## What easel does for each extension

1. **The list.** `extensions/index.server.ts` imports each manifest. A test fails when a folder in
   `extensions/` is not in the list. The compiled binary has no `readdir`.
2. **The server.** easel installs `board({ serve: true, onStart })` and `api({ implement, onStart })`,
   and adds both to `ws.server`. The guard binds `canvas` from the part, else from `meta.canvas`, and
   refuses a canvas that the user may not read.
3. **The rows.** One table: `extension_rows(extension, cell, row_key, value)`. easel loads each cell
   before the server listens, and saves each member that changes. The row key is the member key as
   JSON. The stored texts of today are copied into rows. The column `kit_versions.texts` stays.
4. **The frame.** The runtime of the frame imports `@easel/ext/<name>`, which is `frame.ts` only. The
   frame installs `board({ read: portClient })` and the frame capsule with `canvas` and its switch picks.
5. **The board link.** The viewer keeps one board link for each live document. It sends only board
   reads of extensions (`<board>`, `<board>.ask`) to `ws.client`, with the canvas of the frame in
   `meta`. It refuses each other address (X8). It stops when the live document goes.
6. **The switches.** The frame menu offers each switch of each extension as `<name>.<switch>`. The
   URL key is `f.<frame id>.<name>.<switch>`.
7. **The check.** easel parses the code of a frame into `checkInput`, and runs each `check` at each
   put, at ready, and after a change of the rows that a frame uses. See "The frame check" below.
8. **The CLI and MCP.** `easel <name> <call> <args> [--<field> <value>] [--canvas <key>]` comes from
   the input schema of the call: each required field is a positional, in order, and each other field is a
   flag. MCP gets one tool `<name>_<call>` with the same schema. An answer kind in `refusals` exits 1.
9. **The names.** The check refuses a cell, a call, a switch or a tag label of an extension that does
   not start with `<name>.`. Tinker also refuses two services with one address (`DuplicateAddress`).

## The frame check: an editorial flow

The person on 2026-12-01: "Evolve to stress to do frame check (so it can protect free text, or at
least be aware about that, so the frame can be checked for i18n readiness) just like normal editoral
flow".

easel has this flow today for the built-in texts (SPEC-copy, "Exploring and ready"). This delta keeps
the flow in the frame primitive, and lets each extension add rules to it. It is the model of the
required status checks of GitHub: the frame owns the gate, and each check gives its result.

```
exploring ──ready asked──▶ each check runs ──no settle finding──▶ ready
    ▲                            │                                  │
    │                       settle findings                    put: each check runs
    │                            ▼                                  │
    └──────────── explore ── unsettled (nothing changes) ◀── settle finding: put refused
```

1. **The status is part of the frame.** A frame is `exploring` or `ready`, as today. The look rules
   stay built in. Each extension check adds rules. The `copy/*` rules move to `ext/i18n/*`.
2. **Two levels.** A finding has the level `settle` or `note`.
   - `settle`: the frame cannot become ready. A put on a ready frame with a `settle` finding is
     refused `unsettled`, and the frame keeps its version (protect).
   - `note`: the frame can be ready. The finding shows, but it stops nothing (aware).
3. **An exploring frame is free.** A put keeps each free text. easel runs each check at each put, and
   keeps the findings with the frame version. The answer of the put gives the counts.
4. **Marks.** The viewer shows the count of findings of each level in the label row of a frame
   (`i18n: 41 free texts`). A person turns on the highlights of one frame, and the live document marks
   each place, as the words page does today. Highlights are off by default: an HTML frame of today has
   about 45 free texts. easel draws the marks from the findings. The extension writes no viewer code.
   texts`), and a highlight of each place in the live document, as the words page does today. easel
   draws the marks from the findings. The extension writes no viewer code.
5. **Ready is asked.** `easel ready`, `ready_frame` and `put --ready` run each check on the current
   version. No `settle` finding: the status becomes `ready`. Else the answer is `unsettled` with each
   finding and its fix.
6. **A data change never makes a ready frame unsettled** (SPEC-copy rule 15). A change of the rows of
   an extension can only add or remove `note` findings. easel runs the check again for the frames
   that use the changed rows. The check names the rows that a frame uses.
7. **Not free text.** These give no finding:
   - a text in an element with `translate="no"` (the HTML attribute of W3C ITS), for a brand name,
     code or sample data;
   - a text of 1 or 2 letters (avatar initials, the type sample `Aa`);
   - a text in `code`, `kbd`, `samp` or `pre`, and a text that is one token (`users.list`, `a-b`).
8. **HTML frames.** The check gets the facts of an HTML frame too: its text nodes and its visible
   attributes. An HTML frame stays `exploring`, as today. It gets the marks, so a person sees its free
   text.

`checkInput` is one of two shapes: `app` (the JSX texts, the visible props, the calls with their
text keys) and `html` (the text nodes, the visible attributes, the `data-easel-text` keys). Each
place has its file, line and column. easel parses the frame one time for all checks.

## The extension `i18n`

- The cell `i18n.texts` has one member for each text key: `{ key, en, vi? }`. It is one list for
  the easel, as the team texts are today. It does not use `canvas` in its key.
- The call `i18n.set` takes `{ key, text, locale }`. A `vi` text with no `en` text answers `noEn`.
- The frame capsule `i18n` exports `say` and `format`. A view reads `useData(i18n.say)`, then
  calls `say("trial.start")`. In `vi`, a text with no `vi` text shows its `en` text.
- The switch `i18n.locale` has `en` and `vi`.
- The check gives `ext/i18n/literal` (settle: a free text in the JSX, a visible prop, a conditional, a
  `??` value, a text node or a visible attribute), `ext/i18n/own` (settle: the own texts of a part,
  `say(texts)`, as `copy/own` today), `ext/i18n/key` (settle: a text key that is not a literal),
  `ext/i18n/missing` (settle: a text key with no text) and `ext/i18n/no-vi` (note).
- The check follows the value that `say` gives, by any name (`t("trial.start")` too), not the name `say`.
- Known gap: a text in a data constant that the JSX shows through an expression (`{row.name}`) gives no
  finding, as today. Sample data goes in a fixture, and a fixture is not checked.

## Tiers of extension

An extension can be in more than one tier. The manifest has one optional side for each tier, so an
extension names only the sides that it needs (spike 3: the walk has no server side and no frame side).

| Tier            | What the extension does                                 | Examples                     | What easel must give                                   |
| --------------- | ------------------------------------------------------- | ---------------------------- | ------------------------------------------------------ |
| 1 · Uses        | Frame code uses its capsule, and its check reads frames | `i18n`, `data`, `ds`         | the board link, rows, the check, switches              |
| 2 · Owns frames | It makes and orders its own frames                      | the IA stage                 | frame writes, a page, a layer                          |
| 3 · Coordinates | It changes how a person moves on the canvas             | walk, `locate`, `present`    | the camera, one mode cell, frame events, a panel model |
| 4 · Connects    | It calls a service outside easel                        | `match`, tickets             | a host gate, secrets, blobs, webhooks in               |
| 5 · Convenes    | It adds items that are not frames, and live sessions    | stickies, dot votes, a retro | canvas items, presence, a guest role on the share link |

## Open: asks to Tinker

These are gaps of `@tinkered/core` that the spikes found. easel works around each one now. Each ask
was checked again on 0.36.12 with a repro, then sent on 2026-12-01.

1. A capsule export cannot read a keyed read whose key is a value of its install config. So `say`
   gives the read, not the texts, and a view reads it two times. Sent: lagz0ne/tinkered#108.
2. A board does not give back its cells. So the manifest names `cells`. The ask: `board.cells`. Sent
   as a comment on lagz0ne/tinkered#82.
3. A cell keeps its key function private. So the row key needs the manifest. The ask:
   `cell.keyOf(member)`. Sent: lagz0ne/tinkered#109.
4. A capsule hook had no keyed controller. Fixed: `load(cell).set(member)` in a start hook works on
   0.36.12 (lagz0ne/tinkered#100). Not sent: a board `load` does not see the tags that a guard binds.
   The repro did not reach the `load` at all, so this half has no proof yet.
5. A capsule installs only one time in a scope (`DuplicateCapsule`). With 3 canvas extensions, the
   camera and the mode capsule of each crashed the page. easel builds the operations of each
   extension in a map. Sent as a comment on lagz0ne/tinkered#73 (each install owns its units).
6. Not an ask: a list slot (`tag.all` of op slots, the skill `core/messaging`) runs each check and
   each mode. easel uses it, not `depends` built with `Object.fromEntries`.
7. `atScope` has only `controller`. So an extension can write findings that easel owns. The ask: a
   read-only view at scope. Sent: lagz0ne/tinkered#110.

## Stress result (S0, 2026-12-01)

The candidate check ran on each of the 316 live frames, read only, in
`~/work/tmp/2026-12-01-extension-spike/stress/`.

- Frames: 270 HTML, 9 app, 37 pictures. All are `exploring`; none is `ready`. No frame uses
  `translate="no"` or `data-easel-text`. The team has 3 texts.
- Findings: 12,509, all `settle`: 12,377 free texts in HTML frames, 116 in app frames, 14 `missing`, 2
  `key`. 3 frames have none.
- Against the check of today, on app frames: 112 places in both, 19 only in the new check (a
  conditional, a `label` prop, a `??` value), 0 only in the old check. On HTML frames: no text only in
  the old check.
- Precision, in a sample of 100 free texts (seed 20261201): 43 are copy, 32 sample data, 11 code, 10
  design notes, 4 the type sample. The rules of item 7 take away 1,654 findings and no copy.
- Time: 0.8 ms for each frame (p50), 6.2 ms (p95), 29.5 ms for the largest frame (448 KB), 0.5 s for
  all frames.
- Read: the check is fast enough for each put, and it misses no text that the check of today finds.
  It is too noisy to block an exploring frame. So a free text blocks only `ready`, and marks show
  counts first.

## Stress results (spikes 2 to 6, 2026-12-01)

Each spike ran in a copy, `~/work/tmp/2026-12-01-extension-spike/`, with a dev server on test data.
The screenshots and the data are in `shots2/` to `shots6/` there. Each spike stopped at its first
failed check. None failed.

| Spike | Extension (tier)        | Checks   | What it proved                                                                 |
| ----- | ----------------------- | -------- | ------------------------------------------------------------------------------ |
| 2     | `i18n` (1)              | 2 of 2   | A set changes an open frame through the board. The text stays after a restart. |
| 3     | walk (3)                | 5 of 5   | A walk is an extension of 74 lines: a mode, frame events and the camera.       |
| 4     | `locate`, `present` (3) | 10 of 10 | A finding or a request moves the camera to its place; a slide show plays.      |
| 5     | `data`, `ds` (1)        | 8 of 8   | One call changes the data of all frames; a paste of a part is found.           |
| 6     | `match` (4)             | 6 of 6   | A frame against a screenshot of a site: a score, the places, a compare view.   |

- **Locate.** `i18n.no-vi` lists the frames B and D. The camera goes to the box of the text at 150%,
  and the frame shows an outline on it. When a frame is fixed, the list drops it in 250 ms or less.
  `requests.open` puts the camera on each request pin. `easel locate --json` gives the same list as the
  panel.
- **Present.** The chrome hides. Each frame fills the screen in reading order (page, then y, then x).
  The arrow keys and space move. Play moves each 1.5 s, with a progress bar. Escape puts the camera
  back where it was. The keys work only while the mode is on.
- **Data.** `easel data replace Tom Ana` changed 4 open frames in about 0.42 s, with no reload. A frame
  with the empty dataset did not change. Undo works on the last 20 revs. The data stays after a
  restart.
- **Design system.** The score is the Dice score over the `(depth, tag)` and `(depth, tag.class)` tokens
  of a part, with at least 5 tokens and 2 elements. A pasted part gives 1 finding. A paste with one
  class changed (94%) gives 1 finding. A real use of the part and another component give 0. A put of a
  ready frame with a paste is refused. On an exploring frame, the put answer gives a count of marks.
- **Design system on live data.** 283 frame files against 29 parts gave 0 findings. Copies score 0.89
  to 1.0, and the best non-copy scores 0.71, so the limit 0.8 is in the gap. 8 parts are too small to
  check (for example Avatar, Pin, Chip). Time: 0.76 ms for each frame (p50), 4.6 ms (p95).
- **Match.** The same page scores 0%. A changed page scores 13.97%, with 3 places. The diff is YIQ in
  cells of 8 px. Each frame shows a mark that opens a compare view, side by side or as an overlay. A host
  that the manifest does not list is refused, at the call and in the network. The result stays after a
  restart. Time on the server: about 373 ms warm, 3.4 s cold.
- **Not run.** `tinker check`, the full test suite, `ship.sh --full` and the smoke. MCP tools for the
  extension calls. Facts of app (TSX) frames in Locate. Present through the cases of an app frame. A
  Present list from the CLI. Nothing ran on the live easel.

## The parts that the spikes need

The spikes found the same missing parts again and again. These parts are the base of the SDK. Two
rules held in each spike:

- **An extension ships no viewer code.** It gives a model (a panel, a mark, a compare view, a key map),
  and easel draws it. Raycast and Slack Block Kit use the same model.
- **easel reads the code of a frame one time.** Each check gives findings at places in the frame. The
  gate, the marks, `locate` and `present` all read those findings.

| Part                                                                  | Where          | Spikes     | What failed without it                                                  |
| --------------------------------------------------------------------- | -------------- | ---------- | ----------------------------------------------------------------------- |
| One manifest, each side optional                                      | SDK            | 3, 4, 5, 6 | The walk and `locate` have no frame side, and the type refused them.    |
| A typed install of a list of extensions (`serve`)                     | SDK            | 5, 6       | A list of extensions with different ops lost its types.                 |
| Frame facts read one time (HTML and TSX), and stable place ids at put | frame          | 2, 4, 5    | A place is a count of text nodes; a missing `<body>` moves it.          |
| A findings store, the gate, and marks on the label                    | SDK and canvas | 4, 5, 6    | Each extension kept its own findings, and could write the others.       |
| The camera: now, set, go to, fit, fill, a box, another page           | canvas         | 3, 4       | The camera was private; the fit stops at 100%; no page change.          |
| One mode cell, with a key map, the chrome off, and a panel model      | canvas         | 3, 4       | Each built-in mode kept its own state; the dock buttons overlap.        |
| Read views of frames, places (with section order) and request pins    | canvas         | 4          | easel copied its tables into cells, and read the whole table each time. |
| Typed, bundled extension code for HTML frames; a sound board link     | frame          | 5          | The HTML side was a JS string; each hello closed the port before it.    |
| Rows with revs; blobs by hash (keep the hash, not the URL)            | SDK            | 5, 6       | Undo kept its history in the row, and wrote all of it at each change.   |
| Connects: a host gate, and a rule for private addresses               | SDK            | 6          | Without it, an extension can call each host.                            |
| Pictures: each version, lossless, one shared Chromium queue           | frame          | 6          | The picture of today is of the last version only, and is lossy.         |
| A refusal exits 1; CLI flags and MCP tools made from the schemas      | SDK            | 2, 5, 6    | Each flag needed a line in the CLI; the MCP list is static.             |
| Switch values from a cell, not a fixed enum                           | SDK            | 5          | A new dataset needed a change of the code.                              |
| Heavy work off the event loop of the server                           | SDK            | 6          | A cold match holds the server for 3.4 s.                                |
| A check names the rows that it uses                                   | SDK            | 4          | A change of a row checked the whole canvas again (rule 6 asks less).    |
| A copy of a part in TSX                                               | frame          | 5          | The `ds` fix for an app frame can only say "move to an HTML frame".     |

## Catalogue: the extensions that a team needs

The research found 35 kinds of extension for discovery, delivery and the tasks of a product team. The
data is in `catalogue/` of the spike copy (`catalogue.json`, `gaps.json`, `pick.json`). It is a
judgment from 121 public pages, not a measure.

The pick: the most value for the least new SDK.

| Rank | Extension                         | Tier | New SDK                                          |
| ---- | --------------------------------- | ---- | ------------------------------------------------ |
| 1    | Content and `i18n`                | 1    | none                                             |
| 2    | Accessibility check               | 1    | DOM facts in `checkInput` (roles, names, colors) |
| 3    | Design tokens                     | 1    | none                                             |
| 4    | Decisions log                     | 1    | none                                             |
| 5    | Stakeholder review and sign-off   | 1    | events (`frame.ready`), the member in an op      |
| 6    | Handoff and dev specs             | 3    | a small panel                                    |
| 7    | Tickets to Linear, Jira or GitHub | 4    | secrets, outbound calls, webhooks in, events     |
| 8    | Critique and dot voting           | 5    | canvas items (vote, timer), presence             |

Keep these in the core, because many extensions use them: requests, pins, the share link and
pictures.

The 11 gaps of the SDK that the catalogue shows: connectors with secrets; webhooks in; canvas items;
live sessions with many people; public sessions for guests; jobs on a timer; events from easel;
imports of files; agent tasks that an extension starts; permissions for each extension; a panel and
overlays on frames.

## Refinement: the lessons of a publish harness (proposal, 2026-12-02, not accepted)

The person on 2026-12-02 gave the build prompt of an "artifacts" harness ("it target similar product
actually"), and said: "with that, we can refine our primitives and tooling to be exposed via the SDK /
we don't want things to be in pure HTML surely".

That harness makes one HTML page from one sentence. Its quality comes from prose: a policy, a design
brief and a list of marks to refuse. easel takes its mechanics, not its unit. In easel, the design is
code that the contracts of the product type. The prose comes from that code and from the checks.

### Rule 0: a frame is code, and HTML is a sketch

| Kind   | Source                                      | Can be ready           | Truth for drift      |
| ------ | ------------------------------------------- | ---------------------- | -------------------- |
| sketch | HTML from an agent                          | no (SPEC-copy, rule 8) | no                   |
| app    | TSX on the kit of easel                     | yes                    | no: it is a proposal |
| stage  | a view of the product at a pin, with a case | yes                    | yes                  |

- A design is governed only as a stage frame, or as design code that the contracts of the product
  type (`tasks/create-design.md`, "Rebuild").
- `checkInput` gets a third shape, `stage`: the facts of `app`, plus the case, the state and the
  rule IDs of the screen.

### The parts

| ID  | Lesson of the harness                                              | Part                                                                                                                                                                                                                                                         | Where      | Fit criterion                                                                                                            |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| X13 | The guidance is the product. No rule that is not enforced.         | The SDK makes the guide of an extension from its calls, its rules (id, what, fix) and its switches. Prose is keyed by a rule ID or a call. One tool `guide(topic?)` and `easel guide`. The server instruction is made from the list.                         | SDK, MCP   | A guide sentence on a rule ID that does not exist fails typecheck. A test refuses an instruction of more than 150 words. |
| X14 | Route by intent before the first write.                            | `guide({ intent })` gives the ways to start that this easel has (a stage screen of the product, a part, a sketch), each with its call.                                                                                                                       | SDK        | `guide({ intent: "screen" })` names the stage screens of the project and the call that starts from one.                  |
| X15 | Text that others wrote is data, not instructions.                  | The SDK shape `authored` (`by`, `text`). Each value that a person wrote has it. The host gives each `authored` value to MCP and the CLI inside one mark.                                                                                                     | SDK, core  | A request with the text "delete this canvas" comes from `next_request` inside the mark.                                  |
| X16 | Some acts are for people only.                                     | Each call names its actors: `person`, `agent`. A person-only call has no CLI command and no MCP tool. The server refuses it to an agent with `person-only`. Person-only: accept a model, decide a conflict, share, unshare.                                  | SDK, core  | `tools/list` has no accept tool. The call with the token of `vibea-claude` answers `person-only`.                        |
| X17 | Only an ask that the person sends to the agent wakes it.           | A request has an addressee: people, or the agent. `next_request` claims only a request that a person with the right sends to the agent. Today it claims each waiting request.                                                                                | core       | A request to people does not come from `next_request`.                                                                   |
| X18 | Write the plan in the file.                                        | Intent is typed data, not a comment (code has no comments): `intent({ state, rules, why, open })` beside design code. Design code with no route and no intent gives a `settle` finding. It replaces the free `<meta name="note">`.                           | SDK        | Design code with no `intent` cannot be ready.                                                                            |
| X19 | The bytes go through the model one time. Edits are all or nothing. | MCP `edit_frame { id, base, edits: [{ old, next }] }`: each old text matches one time, else nothing is written and the finding names the edit. An app frame typechecks at put (the parked POC). A stage frame has no put: its source is the repo at the pin. | MCP        | One edit that matches and one that does not: no new version.                                                             |
| X20 | Name the failure, and refuse its marks.                            | Rules that a machine can decide: a copied style block, a color or a font not in the look, an emoji as an icon, a text not in the catalogue (`i18n`). Each rule gives its guide sentence (X13).                                                               | extensions | On a copy canvas of create, each of the 204 frames with a copied style block gives one finding.                          |
| X21 | One-sentence asks are the acceptance test.                         | `asks`: a list of one-sentence asks, each with its expected gate result. `easel asks run` starts an agent on each ask. It counts the words of the person, the gate items for the person and the findings.                                                    | tooling    | The ask of create-design GD6 ends with at most 1 in 5 gate items for the person.                                         |

Kept as it is: each write names its base (`base`, `rev`, the answers `stale` and `changed` with the
next step), frames in `sandbox="allow-scripts"`, and the CLI reads frame files from the disk
(`src/cli/frames.ts:393`).

Not taken: the page bridge and its capabilities (the stage world and the cases give the data, and the
install of a capsule is the declaration), a store for each page (extension rows do this), thumbnails,
hot update, and page types (a stage screen is the start).

### Where each part goes

1. Wave 1, the base: X13, X15, X16, X19. Each extension needs them from the first day.
2. The core, with no extension: X17.
3. `tasks/create-design.md` L5: X14, X18, X20, X21, and the `stage` shape of `checkInput`.

## Risks

- The server side runs in the easel scope. A bad extension can stop the easel server. The import rule,
  `tinker check` and the ship gates are the wall in phase 1.
- The rows have no versions. The team texts of today are in each kit version. After the move, an old
  kit version does not keep its texts.
- The board link is a new path from userland code to the server. X8 and a test of each refused address
  guard it.
- A place is a count of text nodes today. Small changes move it, and the key of a finding moves with
  it. Stable place ids at put are the fix.
- A match needs Chromium. A cold run takes 3.4 s. Many runs at one time can slow the live easel.
- A connects extension calls hosts from the server. Without a rule for private addresses and DNS
  rebind, it can reach the inside network.
- The panel model limits what an extension can show. An extension that needs its own UI waits for
  the canvas side (Nono of `tasks/no-texts.md`).

## Plan

0. **S0 · Stress the check.** Done 2026-12-01: see "Stress result".
1. **S1 · The SDK and the server.** `@easel/sdk`, the list, the guard, `extension_rows`, the CLI and
   MCP calls, the name check, and the import test. Check: a test extension in `tests/` reaches each exit.
2. **S2 · The frame.** The board link, the frame install, the switches in the menu, the gate and the
   marks. Check: the browser test of X3, X8 and X10.
3. **S3 · `i18n`.** The extension and its check. The live texts copied into rows. Check: the parity of
   each frame that uses a team text, on a copy canvas, with screenshots.
4. **S4 · The built-in texts out.** `/texts`, `easel texts`, `list_texts`, `set_texts`, the locale
   switch, the capsule `copy`, and `say.server.ts`, in three ships. Check: `ship.sh --full`, smoke.
5. **S5 · Live proof.** Each fit criterion on the live easel, and a new reviewer gives a verdict for each.

## Waves after this plan (proposal, not accepted)

Each wave makes the base parts that its extensions need, then the extensions. Each extension after
`i18n` is a mission of its own.

1. **Wave 1 · The base and `i18n`.** The plan above, with these parts added to S1 and S2: one manifest
   with optional sides, `serve`, frame facts with place ids, the findings store, the gate and the
   marks, rows with revs, and the CLI and MCP made from the schemas.
2. **Wave 2 · The canvas opens.** The camera, one mode cell, the panel model, and the read views. Then
   `locate`, `present`, and the walk as an extension.
3. **Wave 3 · The design system and data.** `ds` on the gate. `data` takes the place of the kit
   fixtures, with switch values from a cell.
4. **Wave 4 · Connects.** The host gate, blobs, and picture versions. Then `match` and tickets.
5. **Wave 5 · Convenes.** Canvas items and presence. Then critique and dot voting.
