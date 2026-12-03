# Spec delta: `stage`, the IA of a product as Tinker code

Status: draft of 2026-11-30, for the person to read. Mission: [tasks/stage.md](tasks/stage.md)
(accepted 2026-11-30). Proof of the way: POC 2, `~/work/tmp/2026-11-30-stage-e2e` (5 of 5 checks).

## Objective

The person on 2026-11-30: "instead of having a library has its own, fixed into the tooling, we
build a stage, where the code written to the userland can direct what's going to be visible on the
canvas". And: "the first proof should be an IA … A more advanced fixture with role and the world
will be a very good example of how flexible is the tool". And: "the generated code is going to be
tinker … so we can fully control the quality using tinker".

The boundary, from the person: "Người dùng nếu muốn dùng thì phải dùng stage chứ. Chuyện mình
verify code thế nào thì là chuyện của easel." The data: "dữ liệu khi bắn lên lại càng cần dạng
stateful structure, khi easel kéo về thì kéo delta".

After this delta:

- an agent writes the IA of a product as a Tinker app in the product repo: the world, the roles,
  and the pages, sections and frames (W1, W2);
- easel checks that app: `tinker check`, then the rules of the stage, each finding with its fix (W3);
- easel shows the result on the stage layer of a canvas, each frame as the real view of its screen (W4, W5);
- a second write sends only what changed, and an open page draws only the changed frames (W6, W7);
- a stage can grow far: each level loads only what the level above it shows (W9);
- easel keeps the stage data across a deploy (W8).

## Requirement: W, the IA of a product as code

- **Actor:** an agent that works in the repo of a product.
- **Need:** show the IA of the product on a canvas, from the code of the product, so that the IA
  changes when the code changes, and no person draws it.
- **Trigger:** the agent changes the product code or its stage app.
- **Success end:** the stage layer of the canvas shows each page, section and frame that the stage
  app gives. Each frame is the real screen in its state, for its role.
- **Failure end:** the check prints each finding with its fix, and the canvas keeps the last good
  stage.

| ID  | Requirement                                                                                           | Fit criterion                                                                                                                                              |
| --- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W1  | The agent says in code which pages, sections and frames the IA has.                                   | A change of one line of the stage app changes the page that a person sees, after one command.                                                              |
| W2  | The agent makes the data of each role with the operations of the product, not with copied values.     | A frame of the role "newcomer" shows no canvas. A frame of the role "owner" shows the canvases of the world.                                               |
| W3  | The agent learns what is wrong with the IA before a person sees it.                                   | A state of a screen with no frame, a frame twice, and a frame that the screen cannot show each print one line with its fix. Nothing changes on the canvas. |
| W4  | A person sees each frame as the real screen of the product.                                           | The frame looks the same as the live page of the product in the same state.                                                                                |
| W5  | A person can use a frame.                                                                             | A click on a button of a frame changes the frame as the product does.                                                                                      |
| W6  | The agent waits only for what changed.                                                                | After one change, the command says "1 frame" and a size in kilobytes, not the full size.                                                                   |
| W7  | A person with the page open sees the change with no reload.                                           | Only the changed frame draws again. The other frames do not blink.                                                                                         |
| W8  | The stage stays after a deploy of easel.                                                              | After a deploy, the page shows the same frames, and the next command sends nothing.                                                                        |
| W9  | The IA can grow to many screens, roles and pages, and a person still opens and walks it with no wait. | A canvas with 1000 stage frames on 20 pages opens its first page as fast as a canvas with 20 frames. A page shows only its own frames.                     |

Decided:

- The stage, the map and each check of userland code stay in easel. A product gets them only
  through the stage (the person, 2026-11-30).
- The stage app is checked in to the product repo. The stage data stays in the store of easel,
  never in git (the person, 2026-11-26 and 2026-11-30).
- Stage frames are on a layer of their own on the canvas (the person: "layer").
- Deferred: the controller as stage code. Add it when this mission is live.
- Deferred: a frame that talks to a live server (SPEC-prototype J10). Add it when a person asks for it.
- Deferred: requests, pins, the share link and pictures on a stage frame. Add them when a person
  must comment on a stage frame.

## Words of this spec

The new glossary terms are in [glossary.md](docs/glossary.md#stage): **stage**, **stage app**,
**stage layer**, **stage frame**, **world**, **role**. In this spec:

- A **stage key** is the name of one stage frame inside its canvas, such as `owner.home`. It has
  only `a-z`, `0-9`, `.` and `-`. Do not write "key" alone (glossary, "Words that must change").
- A **stage write** is the noun for one `easel stage put`. The **stage rev** is the number of
  stage writes that changed the stage of a canvas.
- A **stage module** is one JavaScript file that the stage frames load. Its name is the hash of
  its content.
- A **member** is one stage frame as the server keeps it: its stage key, its place and its
  answers. The **member hash** is the hash of that JSON.
- A **reply** is what one call of a screen gives back in a stage frame. It is recorded from the
  world, for one role.

## Prior art

| Tool                                                   | What we take                                                                                         | What we leave                                                        |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Paseo plugins (`contribute(client)`), pi-agent         | The product gives code; the host decides where it draws it.                                          | A plugin that runs in the host with no check.                        |
| Storybook with MSW; Chromatic and TurboSnap            | The real components. The build runs in the project; the upload sends only what changed.              | A story and a mock written by hand for each state. A hosted service. |
| Polly.js and HAR replay                                | Record the replies of a real server one time, then replay them in the page.                          | A record of the network of a live system.                            |
| Cucumber World, factory_bot, Playwright `storageState` | A world made by code before each scenario; a role is a signed-in user of that world.                 | Fixtures as literal rows that drift from the schema.                 |
| Git have/want, Bazel `FindMissingBlobs`, Docker layers | Ask which blobs the server has, then send only the missing ones, named by hash.                      | A full tree for each write.                                          |
| Replicache                                             | A version cookie: the client sends its base, the server refuses an old one.                          | A sync of each client.                                               |
| SPEC-prototype (the map)                               | The states of a screen come from a run of the code. The view, the cell and the calls of each screen. | Nothing: the stage uses the map as it is.                            |

Each tool is strong where it reads a fact from the code, and weak where a person copies a fact by
hand. This delta copies no fact by hand.

## The decisions

### The stage app

1. **The stage app is a Tinker app in the product repo, under `src/`.** `tinker check` judges
   only `src/` and `cmds/`, so a stage app outside them has no gate (seen in POC 2). The stage app
   of easel is `src/ia/`. Its entry is `cmds/stage.ts`: one module that exports `stage`, a value
   of the type `StageApp` (Contract).
2. **A screen names its view and, if it has one, its cell.** A screen with a cell that switches on
   its `kind` gets its states from the map (SPEC-prototype decision 3). A screen with no such cell
   has one state, `shown`. On easel, the sign-in has the cell `home.signInStep`; the home page
   `/` has none, so its frames differ by role only. (Added in T4.) A screen with no cell names
   the file of its view, and a frame scope: an operation of the stage app that gets the remote of
   the frame (`{ call, watch }`) and gives the capsules and the tag values of the view. For
   easel, `src/ia/frames.tsx` gives a view with a router in memory, because the views use
   `Link`, and binds `home.takeHash`, because a sandboxed frame cannot change its address.
3. **The world is an operation of the stage app.** It makes a new server scope in memory
   (SQLite `:memory:`) and runs the operations of the product on it. For easel: the setup code,
   then a user for each role, then canvases, frames and requests. It gives `{ peer, headersOf }`:
   the server scope, and the headers of a user (`null` is no user). A failed operation stops the
   run with `stage/world` and its error. The runner closes the server scope after the replies.

4. **A role is a name and a user of the world, or no user.** The stage app maps each role to a
   user name. `nobody` (no user) is a role too: it shows the screens of a person who is signed out.
5. **The replies of a frame are recorded from the world.** Each screen lists its calls, each
   with its input (`calls`), and its board reads (`watches`). (Added in T4.) A board read is a
   watch of the key of the board (`rows`), which answers at once, then a call `rows.ask` that
   gives the rows; the screen lists both. The runner keeps the replies of a watch for 10 ms after
   the first one. In the frame, a watch gets all its recorded replies, and a call gets the next one. For each role and screen, the runner opens a memory client with the
   headers of the user of the role. It runs each call one time, in the order of the list, and
   keeps each reply. In the frame, these replies answer the calls of the screen in the same order.
   A call with no recorded reply gets the example of the map; a call that the map does not know
   waits. The record does not run the actions of the screen, so it does not change the world, and
   the order of the frames does not change a reply. So a role changes what the frame shows. A
   click in a frame gets the recorded reply or the example, and the view moves as the product
   does (W5). (Changed in T2: the first text ran the actions of the screen. A click action can
   change the world, so a frame could change the replies of the next frame.)

6. **The state value of a frame is the sample of the map, or the value from the world.** For a
   screen with a cell, the frame starts the cell at the sample of its state. The stage app can give
   its own value for a frame; the check parses it with the schema of the cell.
7. **The layout is an operation of the stage app.** `ia.layout` gets the screens, their states
   and the roles, and gives the pages, the sections and the frames, each with a stage key and an
   order. It is plain code: a loop, a filter, a sort. easel gives no layout language.

### The check

8. **`easel stage check` runs `tinker check` first, then the stage rules.** A red `tinker check`
   stops it. Each stage finding is one line, then its fix, as in `tinker check`:
   `<stage key or screen> <rule id> <what is there>`. The last line says what to do next.
9. **The stage rules:**

   | Rule              | Finds                                                            | Fix                                                                          |
   | ----------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
   | `stage/shape`     | A stage key with a character that is not `a-z`, `0-9`, `.`, `-`. | Rename the frame in `ia.layout`.                                             |
   | `stage/key-twice` | Two frames with one stage key.                                   | Give each frame its own stage key.                                           |
   | `stage/no-screen` | A frame of a screen that the stage app does not list.            | Add the screen to `stage.screens`, or remove the frame.                      |
   | `stage/no-state`  | A frame of a state that the map does not find.                   | Use a state of the map: the line lists them.                                 |
   | `stage/answer`    | A value that the cell of the screen refuses.                     | Change the value, or the world operation that makes it.                      |
   | `stage/unplaced`  | A state of a screen with no frame.                               | Add a frame for it in `ia.layout`, or list it in `stage.skip` with a reason. |
   | `stage/key-gone`  | A stage key of the last stage write that is not in this one.     | Put it back, or run `easel stage put --allow-drop`.                          |
   | `stage/world`     | An operation of the world that failed.                           | The line gives the operation and its error.                                  |
   | `stage/no-cell`   | A screen whose cell label is not in `src/`.                      | Give the label of a cell in `src/`.                                          |
   | `stage/layout`    | A layout operation that gives no layout.                         | Return the pages, the sections and the frames.                               |
   | `stage/build`     | A view, a cell or an action that does not build.                 | The line gives the log of `Bun.build`.                                       |

   `stage/key-gone` needs the server. `easel stage put` gets `keyGone` from the server and
   prints the stage keys with the fix. `easel stage check <canvas>` reads the stage keys of the last
   stage write of the canvas and gives them to the stage app (`--last <keys.json>`). With no canvas,
   `easel stage check` skips this rule (b2ffcff).

### The stage write

10. **The CLI runs the stage app with Bun in the product repo.** The map and the stage app must
    use the `@tinkered/core` of the product (SPEC-prototype decision 2). So `easel stage` runs
    `bun cmds/stage.ts --out <dir>` in the repo. That run writes `stage.json` (the members) and one
    file for each stage module. The `easel` binary then sends them. The binary never imports the
    code of a product. In this mission the runner code is `src/stage/run.ts` of easel; a package
    for other products is deferred.
11. **One bundle for each screen.** `Bun.build` bundles the view, its cell and its actions with
    the walk runtime of SPEC-prototype (`cmds/map-walk.tsx`, `mapScreens.buildWalk`), and the CSS
    of the product. Its name is the hash of its content. A screen that did not change gives the
    same name, so it is not sent again.
12. **The delta has three calls.**
    1. `stage.heads({canvas})` gives the stage rev and the member hash of each stage key.
    2. The CLI compares the hashes. `stage.missing({names})` gives the stage modules that the
       server does not have.
    3. `stage.apply({canvas, base, set, drop, allowDrop, modules})` sends the changed members, the
       stage keys to drop, and the missing modules only.
13. **`stage.apply` is one SQLite transaction.** It checks in this order, and each refusal
    changes nothing:
    - `noCanvas {canvas}`: no canvas has that canvas key.
    - `changed {rev}`: `base` is not the stage rev now.
    - `badModule {names}`: the name of a sent module is not the SHA-256 of its code. A module
      is immutable at its name, so no user can put other code at a name.
    - `keyGone {keys}`: the write drops a stage key that the stage has, with no `allowDrop`.
    - `noModule {names}`: a member names a module that the server does not have, and the write
      does not send it.

    Then the server makes the member hash of each member in `set`. A member with the same hash
    as the stored one is not written. Its answers:
    - `same {rev}`: no member changed and no stage key was dropped; the rev stays (POC 2 bumped
      it: fixed here).
    - `applied {rev, set, dropped, modules}`: the stage changed; the rev is one more. The
      counts are the members written, the stage keys dropped and the modules sent.

14. **The CLI prints one line for each stage write:** the rev, the members set and dropped, the
    modules sent, and the bytes. Example: `stage easel-ia rev 4: 1 set, 0 dropped, 0 modules, 442 B`.
15. **A user can write the stage of a canvas that the user can change.** An owner and a member
    can. A viewer cannot. The rules of SPEC-access apply.

### The data

16. **The stage keeps its own tables.** `stage_members` (canvas, stage key, member hash, JSON),
    `stage_heads` (canvas, stage rev), `stage_modules` (name, bytes). It does not change
    `frames_*`, pages, sections, versions or requests (Nono).
17. **A keyed cell holds the members of a canvas.** `stageFrames` and `stagePages` hold the light rows of the
    stage (decisions 23 and 24). The board `stageBoard` sends each changed member to each open page. A start hook can not
    yet write a keyed cell ([lagz0ne/tinkered#100](https://github.com/lagz0ne/tinkered/issues/100)),
    so the operation `stage.restore` reads the tables at start, and the hook runs it.
18. **A stage module is served at `/api/stage/m/<name>`.** It is immutable: `Cache-Control:
public, max-age=31536000, immutable`. The frame is a sandboxed iframe with no same origin,
    so the answer has `Access-Control-Allow-Origin: *`. A name that is not 64 hex characters,
    or that the server does not have, gives 404.

### The stage layer

19. **The canvas page has two layers: Canvas and Stage.** A switch at the top of the page changes
    the layer. The Stage switch shows only when the canvas has a stage. The address keeps the layer
    (`?layer=stage`), so a link opens it. (Changed on 2026-12-03: one canvas, decisions 29 to 33.)
    (Changed in T5c: the Stage layer and its switch are gone. A stage page is a page of the canvas.
    `?layer=stage` opens the first stage page of the canvas, `?page=stage:<page>`. On a canvas with no
    stage, it opens the canvas page.)
20. **The stage layer has its own pages.** The page list shows the pages of the stage app, in its
    order. A section is a row with its name above it. The frames of a section go from left to
    right, in their order. No person and no agent moves a stage frame. (Changed in T5c: the page
    list of the canvas shows the stage pages after the canvas pages, with the mark "stage". The
    viewer places the frames, decision 30.)
21. **A stage frame is a live document.** It is a sandboxed iframe (`allow-scripts allow-forms`),
    with a `srcdoc` that holds the answer JSON and a module script of its stage module. The
    `srcdoc` has the policy `form-action 'none'`. (Changed in T4: with `allow-scripts` only, the
    browser does not fire the submit event, so a form of a view did nothing. The policy stops each
    form post to the server, and the submit code of the view still runs.) The layer keeps
    the 24 frames that were last in view as live documents (the list `stage.kept`), so a scroll back
    does not load a frame again. A frame that was not in view, or that 24 newer frames pushed out,
    is a plain card with its screen, state and role (no picture: deferred). (Changed in T4: before,
    a frame that left the view lost its document.) The stage layer is a page that scrolls. A row
    wraps its frames. A frame shows at the scale `--stage-scale`: 0.4, and 0.3 at a width of 480 px
    or less. It has no zoom and
    no pan. The open page is a choice of the tab, not a part of the address. (T3) (Changed in T5c:
    the frame is a live document on the canvas viewer, decision 32. The live rule of the viewer
    (`liveCap`, `showMargin`) replaces `stage.kept` and `--stage-scale`. Zoom, pan and fit work, and
    the address keeps the page. A live stage frame takes clicks, so the decision of decision 28
    works.)
22. **A changed member draws only its own frame again.** The page keys each iframe by the stage
    key and the member hash. A member that did not change keeps its iframe (W7).

### The lazy load rule (W9)

The person on 2026-11-30: "we'll need a lazy load rule so we can expand the application quite far
without burden useability". The prior art: the on-demand stories of Storybook 7 (a light index
of each story, and the story module only when it shows), the dynamic page load of Figma (a page
loads when a person opens it), and the cull of tldraw (a shape out of view does not draw). The
rule: **each level loads only what the level above it shows.**

23. **Level 1, the page list.** The cell `stagePages` holds one row for each page of a canvas:
    its name, its order and its count of frames. The stage layer reads it first. It holds no
    frame.
24. **Level 2, the frames of the open page.** The cell `stageFrames` is keyed by canvas, page
    and stage key. The stage layer reads `where({ canvas, page })` for the open page only. A
    row is light: the place, the size, the names and the hashes. It has no value and no replies.
25. **Level 3, the answer of a frame near the view.** `stage.answer({ canvas, key })` gives the
    value and the replies of one frame, with its member hash. The stage layer asks for it when the
    frame comes into view or within half a window of it, and keeps it by member hash. (Changed on
    2026-12-01, the person: "now it'll only show when I scroll over it, so we'll want to have
    prefetch like in the app as well". The margin is `viewer.showMargin` of the canvas, 0.5. The
    frames in that band always stay live, also past the 24 of `stage.kept`.) A changed hash asks again; a frame that
    did not change never asks again.
26. **Level 4, the code of a screen in a live frame.** A live document loads its stage module from
    `/api/stage/m/<name>`. All the frames of one screen share one module, and the browser keeps it
    (immutable). A frame out of view is a plain card from its light row (decision 21).
27. **A write sends each change to its level.** A frame that moves to another page leaves the
    old page and joins the new one. A page with no frame leaves the page list. A page that is not
    open gets no frame row.
28. **A click shows the decision of the code.** (The person, 2026-11-30: "a click, that'll show the
    decision instead of static like prototype in classic system like doop and figma".) A drawn
    link of Figma or Doop goes to one frame that a person picked. On the stage, the code decides:
    1. A click in a frame runs the real operation of its view.
    2. A call with no recorded reply stops the frame. The stage shows the decision under the
       frame: the call, and a button for each answer kind of its contract.
    3. The person picks an answer. The frame gets the reply of that kind (the map has one for
       each kind), and the cell goes on.
    4. Each state change of the cell shows under the frame as `→ <state>`. The stage marks the
       frame of that state (same screen and role) and scrolls it into view.
    5. "Back" loads the frame again in its own state.
       The model is the walk of the map (`src/map/walk-frame.tsx`): the same wait, pick and state
       messages. The variations were: (a) follow only the recorded reply to the next frame, (b) show
       each answer of the call and let the person pick (this one), (c) draw arrows to each next frame.
       (b) shows all branches of the decision, not only one, and it reuses a proven model of easel.
       A frame takes a message only from its parent, and the layer takes a message only from the
       window of its own iframe; each message is parsed with its schema. A frame with no cell (a
       plain screen) gets the answer kinds from the contracts that its screen names (`contracts` in
       `stage.screens`). A call of another contract keeps the replies of its world (b1b4295).

### One canvas (2026-12-03)

The person on 2026-12-03 opened the canvas `create-studio-parts` and saw an empty page: the stage
frames were on the Stage layer only. The person: "yeah, but frames should have the same, no?", then
"stage-canvas: go A, one canvas". The variations were: (A) the canvas viewer shows the stage frames
as locked frames (this one), (B) each stage write also puts a copy of each frame on the canvas, (C)
two layers, and the Stage layer opens when the canvas has no frame. (B) makes a second truth that
drifts from the code. (C) keeps the stage frames away from zoom, pan, find and the requests of the
canvas. The prior art: the locked layers of Figma and the locked shapes of tldraw (a person sees,
zooms and comments, but does not move them), and the pages of Figma (one list of pages for each file).

29. **A stage page is a page of the canvas.** The page list of the canvas shows the canvas pages
    first, then the stage pages in the order of the stage app. A stage page has the mark "stage".
    Its address is `?page=stage:<page>`. A canvas page key has no `:`, so the two kinds of key
    never meet. The Stage layer and its switch go when decision 33 ships.
30. **The viewer places the stage frames.** A section is a row with its name above it. The frames of
    a section go from left to right, in their order, with a gap of 80 px (`arrangeGap`). The next
    section starts 160 px below the tallest frame of the row before it. A frame keeps the size of
    its stage row. Zoom, pan, fit and find work as on a canvas page.
31. **A stage frame is locked.** No person and no agent moves, resizes, deletes or marks it. A drop of
    a picture on a stage page makes no frame. The label shows the name of the stage row.
32. **A stage frame is live as a canvas frame.** The live rule of the viewer (`liveCap`,
    `showMargin`) picks the stage frames that are live. A live stage frame asks for its answer
    (decision 25) and loads its stage module (decision 26) in a sandboxed iframe
    (`allow-scripts allow-forms`, decision 21). A stage frame that is not live is a plain card with
    its screen, state and role.
33. **The requests and the click decision work on a stage page.** The pin of a request on a stage
    frame (`SPEC-stage-requests.md`) and the decision of a click (decision 28) work on the stage page
    of the canvas, as on the Stage layer. Then `?layer=stage` opens the first stage page of the
    canvas. (T5b: Request in the dock opens the pin mode on each stage frame of the page. A live stage
    frame takes clicks, and the decision shows under it. Find lists the stage frames with the name
    of their stage page. While Find or the list of requests is open, the viewer reads the light rows
    of all stage frames of the canvas, as the story index of Storybook. A pick turns to the stage page
    and marks the frame. A stage page draws its frames after it reads its own rows, so a mark stays.)

## Current behavior

- The map (SPEC-prototype) finds the states of the sign-in, and the page Maps of the canvas
  `product` shows them as pictures and one walk frame.
- `src/live/screens.ts` holds a fixed list of screens and maps. A person or an agent changes it by
  hand.
- No tool shows a world, a role, or an IA that the code of the product gives.

## New behavior, in 4 ships

- **T1, the server:** decisions 12, 13, 15 to 18. The rpc calls, the tables, the keyed cell, the
  board, `/m/<name>`. A test reaches each answer of `stage.apply`.
- **T2, the CLI and the runner:** decisions 1 to 11, 14. `easel stage check`, `easel stage put`.
  `tests/cli-stage.test.ts` runs a small stage app on a test server.
- **T3, the stage layer:** decisions 19 to 22. A browser test counts the loads of each iframe
  after two stage writes.
- **T4b, a click shows the decision:** decision 28. A browser test clicks "Get a code" in the
  frame `nobody · name`, picks the answer `started`, and sees `→ code` and the mark on the frame
  `nobody · code`.
- **T5, one canvas:** decisions 29 to 33. T5a: the stage pages and their frames on the canvas viewer
  (29 to 32). T5b: the requests and the click decision on a stage page (33). T5c: the Stage layer
  goes, and `?layer=stage` opens the first stage page.
- **T4, the stage app of easel:** `src/ia/` and `cmds/stage.ts`. The page `First visit`: a
  section for `/open` and `/`, the states of the sign-in from the map, and the roles `owner`,
  `member`, `revoked` and `nobody`. The world: the setup code, the users, the canvases, one
  request and one code that waits, all made by operations of easel, with a test clock and a
  seeded random, so two runs give the same members. (Changed in T4: no `newcomer`. Each member
  of a team sees all canvases of the team, so a newcomer sees the home of a member.)

## Contract

```ts
type StageApp = {
  world: Operation<void, World>
  screens: ({
    name: string; cell: string
    view: { name: string; props: Record<string, unknown> }
  } | {
    name: string
    view: { name: string; props: Record<string, unknown>; file: string }
    scope: { name: string; file: string }
  } & {
    calls?: { call: string; input: unknown }[]
    watches?: { watch: string; input: unknown }[]
  })[]
  roles: Record<string, string | null>
  skip: { screen: string; state: string; reason: string }[]
  layout: Operation<{ screens: ScreenStates[]; roles: string[] }, Layout>
}
type World = {
  peer: Scope
  headersOf: (user: string | null) => Promise<Record<string, string>>
}
type ScreenStates = { name: string; states: string[] }
type Layout = {
  pages: { name: string; sections: { name: string; frames: StageFrame[] }[] }[]
}
type StageFrame = {
  key: string; screen: string; state: string; role: string
  note: string; width: number; height: number; value?: unknown
}
type Member = StageFrame & {
  page: string; pageOrder: number; section: string; sectionOrder: number
  order: number; module: string; replies: Record<string, unknown[]>
}
type BoardFrame = Omit<Member, "value" | "replies"> & { canvas: string; hash: string }
type BoardPage = { canvas: string; page: string; order: number; frames: number }
type Answer =
  | { kind: "found"; hash: string; value?: unknown; replies: Record<string, unknown[]> }
  | { kind: "gone" }
type Heads = { rev: number; hashes: Record<string, string> }
type ApplyInput = {
  canvas: string; base: number; set: Member[]; drop: string[]; allowDrop: boolean
  modules: { name: string; code: string }[]
}
type Apply =
  | { kind: "applied"; rev: number; set: number; dropped: number; modules: number }
  | { kind: "same"; rev: number }
  | { kind: "changed"; rev: number }
  | { kind: "keyGone"; keys: string[] }
  | { kind: "noModule"; names: string[] }
  | { kind: "badModule"; names: string[] }
  | { kind: "noCanvas"; canvas: string }
```

- `replies` holds, for each call, the replies in the order that the screen asks for them.
- `hash` is the SHA-256 of the member JSON with sorted fields (`stage.memberHashOf`). The
  server makes it; the CLI makes it with the same operation to compare.
- `set` has each stage key one time at most, and at most 2000 members; `modules` has at most 200.
- The contract is `src/stage/contract.ts`. The board has two keyed cells: `stagePages` (label
  `stage.pages`), keyed by canvas and page, and `stageFrames` (label `stage.frames`), keyed by
  canvas, page and stage key. The issues board has a cell `members`, so the
  stage cell has another name.

## Models

- `stage-write` and its twin `stage-write-no-base` (T1): two agents write one canvas. The rule
  `NoLostWrite`: a stage write on an old base never changes the stage. The twin skips the base
  check and breaks the rule.
- The layer switch (T3) has two states and no rule that a model can break, so it has no model.
- One canvas (T5) adds no state: a stage page uses the live rule and the pin model
  (`stage-pin`) that easel has.

## Success criteria

1. **W1, W3.** `easel stage check` on a stage app with a forced error of each rule prints one
   finding for each, with its fix, and exits 1. On the stage app of easel it prints `stage check: OK`.
2. **W2, W4, W5.** The page `First visit` shows the home page of `owner` with the canvases of
   the world and the code that waits, of `member` with the canvases only, and of `revoked` the
   sign-in. A click on "Get a code" in the sign-in frame moves it to `code`.
3. **W6.** After a change of one world operation, `easel stage put` prints `1 set`, `0 modules`,
   and less than 2 KB.
4. **W7.** A browser test: after the second stage write, the changed iframe loaded 2 times, each
   other iframe 1 time.
5. **W8.** After a deploy, `easel stage put easel-ia` prints `same`.
6. **W9.** A browser test with 1000 stage frames on 20 pages: the open page reads only its own frame
   rows, and asks for the answers of the frames in view or within half a window of it only. A
   frame within half a window below the view gets its live document before a scroll.
7. `tinker check` is OK: a test reaches each exit of each new operation.
8. **One canvas.** A browser test: a canvas with one canvas page and a stage page `Studio` of 2
   sections. The page list shows `Studio` with the mark "stage". The page shows the 2 section names
   and each frame in its row. A zoom changes the scale. A frame in view gets its live document. A
   drag on a frame does not move it.
9. **One canvas, live.** On easel-create, the canvas `create-studio-parts` shows its 8 Studio frames
   on the page `Studio` of the canvas viewer. The person confirms it.

## Boundaries

- Always: each fact of a stage frame comes from the code of the product or from its world.
- Always: the stage app and the map run in the product repo, with the Tinker of the product.
- Never: the easel server imports or runs the code of a product. Product code runs only in the
  sandboxed iframe of a stage frame.
- Never: the stage changes a frame, a page, a section, a version or a request of the canvas.

## Open questions

None. Each point above is the decision of the lead. The person reads the spec before T1 ships.

## Out of scope (deferred)

- **`easel stage watch`.** Add it when a stage write is too slow for the loop of an agent.
- **A package of the runner for other products.** Add it when a second product uses the stage.
- **Pictures of stage frames.** Add them when a canvas has more stage frames than a person can see
  live, and a review needs to see them all.
- **Arrows between stage frames.** Add them with the arrows of the map (SPEC-prototype).
