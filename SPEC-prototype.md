# Spec delta: `prototype`, the prototype is the product

Status: approved by the user on 2026-11-24 ("All yes"), for E12 J1 to J11. The user granted
autonomy for this round, so the agent decided the open points below. It replaces the drawn links of
[SPEC-flows](SPEC-flows.md) (rules 1 to 18, 27 to 30, the contract and the model `flows-links`).
The walk of SPEC-flows (rules 19 to 26) stays, with the change in "Ship 4" below.

It is the design of E12 in [docs/epics.md](docs/epics.md#e12-screens-and-flows). The exploration
is in `~/work/tmp/2026-11-24-prototype/EXPLORE.md`.

## Objective

The user rejected a prototype of pictures with links drawn by hand: "We don't want our prototyping
is just suck as all curent protoyping tool. Given with tinker, we actually build more like the app
already, we should be able to do much better than that. I meant, we need - screens as in some
methodlogical arrangement. Switchable state with data and backend even - composible to real
operstion that then can self documented via the static analysis - self wireable prototype thanks to
tags and operation dependency".

In a Tinker app, each state of a screen is a cell (frame-apps decision 10), each operation lists
its answers, and the backend is the config of a capsule. So easel can find the prototype in the
code. After this delta:

- easel finds each state of a screen and each move between them by a run of the code, with each
  answer of each call forced (J6);
- easel places the states by one fixed method (J7);
- each state shows as a frame of the real view, and each screen has a card from the code (J11);
- the person walks the real screens with the real operations (J1 to J5), on example answers or a
  live server (J10);
- a new answer with no designed screen is a finding (J8), and the maps are in one list (J9).

The first target is the screens of easel itself: the sign-in, the home page, and the requests on a
canvas.

## Words of this spec

The terms are in the [glossary](docs/glossary.md#prototype): **screen**, **state** (of a screen),
**action**, **answer**, **move**, **map**, **backend**. In this spec:

- A **press** is an action that a button of the screen runs (`useRun`). An **open** is an action
  that runs when the screen shows (`useData` of a resource).
- A **call** is a call of the server that an action makes: a member of an rpc capsule, such as
  `browser.start`.
- The **main answer** of a call is the first answer that its contract lists.
- A **trial** is one run of one action from one state, with one script of answers.
- A **stay** is a trial that ends in the state where it started.

## Prior art

| Tool                                                        | What we take                                                                                                         | What we leave                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Figma and ProtoPie prototypes (and SPEC-flows)              | A walk from a named start, one screen at a time, with Back and Restart.                                              | Pictures, and links that a person draws: they break when the product changes.                                 |
| Storybook with MSW                                          | The real components. One state of a screen is one picture. A fake network answers in the browser.                    | A story and a mock written by hand for each state: they drift from the server. No story knows the next story. |
| XState, `@xstate/graph`, model-based tests (GraphWalker)    | Find each state and the shortest path to it by a search of the code. The column of a state is its count of steps.    | A model beside the app. Here the app is the model: its cells and operations.                                  |
| Prism (Stoplight), MSW from OpenAPI                         | A fake server made from the contract: each answer of the schema, with an example made from the schema.               | No screens.                                                                                                   |
| Wireflows (NN/g), story maps (Patton), use cases (Cockburn) | One method to place screens: the steps from left to right, the main success scenario first, the extensions below it. | The places drawn by hand.                                                                                     |
| Swagger UI, tRPC panel                                      | The doc of each call comes from the contract.                                                                        | No screens and no flow.                                                                                       |

Each tool is strong where it reads a fact from the code, and weak where a person copies a fact by
hand. This delta copies no fact by hand.

## The decisions

1. **The prototype is the product.** A screen is a view of the code of the project, not a frame
   that an agent writes. The other options: keep drawn links (the user rejected them), or a frame
   with its own logic (a second copy of the app, as a Stately model is; deferred for a screen that
   the code does not have yet).
2. **The derivation runs in the project, not in the easel server.** It imports and runs the code of
   the project with the `@tinkered/core` of the project. A second copy of Tinker in the easel
   binary does not know the units of the project, and the easel server never runs the code of a
   team outside a sandbox. Storybook, `@xstate/graph` and Playwright run in the project for the
   same reasons. So the map is made by `bun cmds/map.ts` in the repository, and in the E11 job
   that makes the live screens after each deploy. The job sends the map to easel with the CLI, as
   it sends the takes now (ship 2).
3. **The states are the kinds of one cell.** A screen shows one cell of the code (here
   `home.signInStep`). A state is the `kind` of its value. Each value of a state that the run sees
   first is the sample of that state: ship 2 shows the state with it.
4. **The actions of a state come from the view, read with oxc.** Since Tinker 0.34.10,
   `tinker.graph` has a `view` line for each view, with the cells that it reads and the
   operations that it runs ([lagz0ne/tinkered#58](https://github.com/lagz0ne/tinkered/issues/58)).
   The line does not tell which case of a `switch` runs which operation. So easel parses the view
   with oxc, which it already uses for the texts and the places. The view is
   the `.tsx` file that reads the cell with `useData` and has a `switch` on its `kind`. For each
   case, easel follows the components that the case draws in the same file, and keeps each
   operation of a `useRun` (a press) and each resource of a `useData` (an open). An imported name
   is the export of its module. Other ways:
   - Try each operation that writes the cell from each state. It finds moves that no screen
     offers, such as `askAgain` from `code`. It stays only as the fallback when no view has the
     switch, and the map says so.
   - A list of the actions of each state, written by hand. It drifts.
5. **The calls come from the `depends` of each action.** The run walks `depends` at run time. A
   call is an operation whose capsule lists its label in `addresses`. Since Tinker 0.34.9,
   `tinker.graph` names a contract member that a capsule exports, such as
   `access.user/users.me` ([lagz0ne/tinkered#59](https://github.com/lagz0ne/tinkered/issues/59)).
   It still shows `?` for a call of a bare `rpc(...)` const, such as `browserApi`, so the run
   does not read the graph for the calls.
6. **The answers of a call come from the output schema of its contract, in the order of the
   contract.** Before Tinker 0.34.9, `rpc()` did not keep its contracts at run time
   ([lagz0ne/tinkered#54](https://github.com/lagz0ne/tinkered/issues/54)). The workaround of that
   issue: the contract file exports its literal (`browserContracts`), as `ownerContracts` and
   `queueContracts` do now. The run finds the literal in the exports of the modules that the
   actions import. Each answer gets a sample made from the JSON Schema of its variant. A sample
   must parse as the input of a later call, so an output field that a later input checks uses the
   same schema (`browser.start` gives a `request` of the `request` schema). This is the one fact
   that a person adds by hand: the export of the literal. Since 0.34.9, `api.contracts` holds the
   contracts at run time, so the run can read them there and the export can go. That change is
   open.
7. **The run forces one fault of each call, `link`.** A lost connection is a fault, not an answer.
   The state `lost` of the sign-in comes only from it. Tinker has 7 faults; a screen of easel
   treats them the same, so the run forces one. Since Tinker 0.34.10, each op line of
   `tinker.graph` lists its faults in `faults{}`
   ([lagz0ne/tinkered#60](https://github.com/lagz0ne/tinkered/issues/60)). A call of a bare
   `rpc(...)` const gives `faults{?}`, so the run still forces `link` only.
8. **A trial runs the real code in its own scope.** The scope has the test clock of Tinker, which
   never moves: a wait ends the trial, with no host time. The rpc capsules of the action get a
   backend that answers by a script. Each tag in the `depends` of the action gets a recorder that
   returns nothing; a call of it is an effect of the move (such as `home.postForm`). The cell starts
   at the sample of the state.
9. **The search is depth-first on the answers.** Each call takes the next answer of the script.
   A call with no answer in the script takes the main answer, and the search adds a trial for each
   other answer. A trial has 4 calls at most; a call after the fourth never answers. A trial ends
   when its run ends, or when nothing moves for 1000 microtask turns. The search starts at the
   start state, and runs the actions of each new state that a trial reaches.
10. **A move is each change of the cell to another state.** Its label is the action and the
    answer of the last call before the change, or no answer when no call came before it. A trial
    that ends in its first state is a stay. The card (ship 3) and the check (ship 6) use the stays.
11. **The placement method is fixed.** No person and no agent places a state of a map.
    - The column of a state is its count of moves from the start, by the shortest path (breadth
      first, as `@xstate/graph`).
    - The rank of a move is the place of its answer in the contract (the fault is last), then the
      place of its action in the view.
    - The main path starts at the start, and takes the move with the lowest rank to a state in the
      next column, until no such move is left. It is row 0 (the main success scenario).
    - Each other state, in the order of the ranks on its shortest path from the start, starts a
      new row, and its own main path continues on that row (an extension). So two runs on one code
      give the same places.

## Current behavior

- SPEC-flows (approved before) holds links that an agent draws between frames. Its server code was
  not shipped, and is not in the tree.
- The E11 job (`cmds/live-screens.ts`) takes the live screens of easel with Playwright steps
  for each screen, and puts each take on the page Live of `product`.
- No tool shows the states of a screen of the code, or the moves between them.

## New behavior, in 6 ships

Each ship ends green and live.

### Ship 1: the map of a cell (J6, J7)

1. `bun cmds/map.ts <cell label> [--json]` finds the cell in `src/`, its view, its actions, their
   calls and the answers of each call. It runs the search and prints the map: the places as a
   table (the steps as columns, the rows), then each move and each stay.
2. `--json` prints the map as JSON (the contract below).
3. Exit 0 with a map. Exit 1 when no module of `src/` exports a cell with that label, with the
   text `map: no cell <label> in src/`. Exit 64 with the usage text on a wrong argument.
4. The proof: the map of `home.signInStep` has its 7 states, `lost` included, and the places of
   EXPLORE.md §4.

Built on 2026-11-24 (00f36ec): `src/map/` and `scripts/map.ts`, proven by `tests/map.test.ts`.
`bun cmds/map.ts home.signInStep` prints:

```
map home.signInStep, start name, view src/home/home.tsx

         step 0   step 1   step 2
row 0    name     code     in
row 1                      denied
row 2                      expired
row 3             slow
row 4             lost
```

Then 15 moves, 4 stays and the 2 calls. The facts that a person added by hand, and the Tinker
issue that removes each:

| Fact added by hand                                                                | Removed by |
| --------------------------------------------------------------------------------- | ---------- |
| `src/access/contract.ts` exports `browserContracts`, the literal of the contract. | #54        |
| The view is read with oxc; it must `switch` on the `kind` of the cell.            | #58        |
| The run forces one fault, `link`, for each call.                                  | #60        |

### Ship 2: the map on the canvas (J7, J9)

5. The E11 job takes one frame for each state of each map: the real view with the sample of the
   state as a preset of the cell, not with Playwright steps. It puts the frames on a page of the
   map, at the places of rule 11. `src/live/screens.ts` names the cells, not the steps.
6. The maps of a canvas are in one list, with the first state and the count of states (J9).

Built on 2026-11-24 (decisions 12 to 18 below). `bun cmds/map-screens.ts` puts each map of
`src/live/screens.ts` on `product`; the job `screens` of `deploy.yml` runs it after the live
screens. The map of `home.signInStep` now has 10 states:

```
                                step 0                          step 1                          step 2
row 0                           name                            code                            in
row 1                                                                                           denied
row 2                                                                                           expired
row 3                                                                                           code · copyApproveCommand done
row 4                                                           slow
row 5                                                           lost
row 6                                                           name · askForCode pending
row 7                                                           name · askForCode failed
```

The ship 1 stay "name, askForCode, browser.start fault link" is now the move to
`name · askForCode failed`, and the stay "code, copyApproveCommand" is the move to
`code · copyApproveCommand done`. Two stays are left: `browser.start name` from `name`, by
`codeAtOnce` and by `askForCode`.

#### The decisions of ship 2

12. **A state of a run is a state of the screen.** The status of a press (`useRun`) is React
    state, not a cell. But the person sees it: the sign-in shows `No answer. Try again.` when
    `askForCode` fails. So the map has a **run state** `<state> · <action> <status>` when the view
    reads that status:
    - `.isPending` gives `pending`, `.error` or `.isError` gives `failed`, `.isSuccess` or `.data`
      gives `done`. easel reads them with oxc, on the handle of the `useRun` (also a destructured
      one), in the component of the hook, as it reads the `switch` (decision 4).
    - A press that makes a call gives `pending`. A trial that changes no state gives `failed` when
      the run throws, and `done` when it ends. Its move has the answer of the last call.
    - A run state is a leaf: its moves are the moves of its first state, and the search runs no
      action from it. Its moves rank after each answer of the contract, so it is never on the
      main path.

    Prior art: XState makes the error of an `invoke` a transition to a state, and
    `@xstate/graph` counts it; Storybook has one story for each loading and error state; the
    status of a React Query mutation is the model of `useRun`. Other ways: make the error a value
    of the cell (it changes the product for the map), or leave it out (the map then hides a
    screen that the person sees).

13. **The pictures come from a page of their own, not from the server.** `cmds/map-show.html` is
    built with `Bun.build` only by `cmds/map-screens.ts`, as Storybook builds
    `storybook-static` apart from the app. It is never a route of the production server: the
    server never runs the code of a team outside a sandbox (decision 2), the production bundle
    and its checks stay the same, and the presets of `@tinkered/core/testing` stay out of it.
    The job writes the module `map:units` for each map (the view, the cell, the actions, the plan
    of each state), as Storybook writes the index of its stories. The page makes one scope:
    - `preset(cell, sample)` of the state;
    - each rpc capsule of the actions on the example backend of decision 8. The plan gives each
      call its reply. A call with no reply waits, so a state stays as it is;
    - each tag of the actions is a recorder that does nothing.

    For a run state, the build marks each element that runs a press with `data-map-press` (oxc,
    in this build only, as a test-id plugin of Babel does). The page fills each field of the form
    with a sample of the input schema of the action and submits it, or clicks the element. Its
    calls get the answer of the move (a fault for `failed`), or no answer (`pending`).
    Each picture is 1024 × 768, light, with reduced motion, `en-US`, UTC, the clock of the page
    fixed at 2026-11-24 10:00 UTC, and the caret hidden. The times on these screens come from the
    samples.

14. **A sample takes the example of the contract first.** A field with `examples` in its JSON
    Schema (zod `.meta({ examples })`) gets the first example, as Prism and OpenAPI mocks do.
    `browser.start` gives an example code, `expiresAt` and `retryIn`, so `code` shows
    `KDWB-RTQM` and `slow` shows 30 s. An example is a part of the contract, not a fact beside it.
15. **The map on the canvas: a section, one column for each step.** Each map has the page
    `Map · <name>` and the section `<name>: the map of <cell>`. Each state is the image frame
    `<name> · <state>`. The arrange tools of SPEC-arrange place them: the first state with
    `--section`, the first state of each column `--after` the first state of the column before,
    each other state `--below` the state above it. A column holds its states in the order of
    their rows. A section column has no empty place (SPEC-arrange rule 6), so the canvas is the
    form of a story map (Patton: the steps as the backbone, the details of each step under it, in
    order). The fit criterion of J7 holds: the steps go from left to right, the main path is on
    the top row, each other outcome is below it, and two runs give the same places. The text of
    `bun cmds/map.ts` keeps the exact rows. A section with empty places (as `grid-row` of CSS
    grid) is deferred: see "Out of scope".
16. **A second run changes only what changed.** The same pixels put nothing. A pixel is the same
    when each channel differs by 8 of 255 at most: two takes of one screen differ by 1 on the
    anti-aliased edges of a field (raster noise), and pixelmatch, under the `toHaveScreenshot` of
    Playwright, allows a threshold for the same reason. The page takes the picture with the
    animations at their end (`animations: "disabled"`). After the press it waits for the run
    status in the page: a call at the backend for `pending`, the end of the press with its status
    for `failed` and `done` (the `observe` export of the scope). Other pixels put a
    new version of the same frame (`--id --base`). A frame of a state that the map does not have
    now goes to the section `<name>: states that the map does not have now`; the job never
    deletes a frame. When `easel layout` shows other columns, `easel move` puts each frame back by
    its relation. Proven on a new local server: the second run put nothing and kept each id and
    version; a frame moved by hand came back.
17. **The moves are text under each picture, not arrows.** The viewer and SPEC-arrange have no
    arrow. A strip under each picture has the state, then one line for each move out of it:
    `askForCode · pending → code`, `askForCode · link fault → name · askForCode failed`,
    `askForCode · approved → in (postForm)`. A run state says `the moves of <first state>`; a
    state with no move says `no move: the end of the map`. In the walk (ship 4), the bar lists the
    moves of the shown state (decision 27). Arrows on the map are deferred: see "Out of scope".
18. **The list of maps (J9) is the frame `Maps` on the page `Live`.** It is an HTML frame with a
    row for each map: its page, its cell, its first state and its count of states. Each map has
    its own page, so the pages of the canvas list the maps too. The frame `Live · status` stays
    the frame of the E11 job, so two writers never write one frame. Ship 4 adds a Walk button to
    each row (decision 29).

The writer is `vibea-claude` (the `EASEL_TOKEN` of the E11 job). Ship 2 has no model: the job is a
bounded run, and no person changes a state in it.

The facts that a person adds by hand in ship 2, and what removes each:

| Fact added by hand                                                                        | Removed by                                                   |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `src/live/screens.ts` `maps`: the name of the map, its cell, the exported view and props. | #58 names the view; the props become a fixture (SPEC-pieces) |

### Ship 3: the card (J11)

7. Beside each row, a card from the code: the state, its actions, each answer of each action and
   the state that it leads to, the effects, and from `tinker.graph` what each action reads,
   writes and calls. A line with `?` (#59) says "not known".

Built on 2026-11-24 (decisions 19 to 22 below). `bun cmds/map-screens.ts` puts a card beside
each picture of each map: `src/map/card.ts` makes it from the map and `tinker.graph`, and
`tests/map-card.test.ts` proves it. The card of `code`:

```
sign-in · code
The state code of the cell home.signInStep, in the view src/home/home.tsx.
Shows
  kind: code
  code: KDWB-RTQM
  expiresAt: 1795514700000
Action home.copyApproveCommand
  reads: nothing
  writes: nothing
  calls: nothing
  no call → code · copyApproveCommand done, effects: home.writeClipboard
Action home.codeAtOnce, from an earlier state
  browser.wait approved → in, effects: home.postForm
  browser.wait denied → denied
  browser.wait expired → expired
Action home.askForCode, from an earlier state
  (the same three answers)
```

#### The decisions of ship 3

19. **A card is a frame of its own, beside the picture of its state.** Each state has the HTML
    frame `<name> · <state> · card`. The cards of a step are a column of the section, after the
    column of the pictures of that step, in the same order. A card is as tall as the picture
    beside it, or taller when its lines need it, so each card is level with its picture. "Beside
    each row" of rule 7 is so "beside each state": the section has no rows (decision 15), and a
    row of rule 11 holds the states of several steps.

    Prior art: Swagger UI and the tRPC panel show the doc of each operation beside it, made from
    its contract; Storybook Docs (autodocs) puts a table made from the types of a component beside
    its story. Other ways: the card text in the strip of the picture (a picture: the text cannot
    be selected or found, and each change of the code makes new pixels), one card for each row
    of rule 11 (it does not sit beside one screen), or a card written by hand (it drifts).

20. **The card is a use case of the state, from the code.** In this order:
    - the title `<name> · <state>`, and the cell and the view of the state;
    - `Shows`: each field of the sample of the state (decision 3);
    - one section `Action <label>` for each action of the state, in the order of the view. It has
      the graph lines (decision 21), then each answer and the state that it leads to, with the
      effects: `browser.start slow → slow`, `browser.start name → stays on name`,
      `no answer yet → name · askForCode pending`, `no call → name`. The answers are in the order
      of the contract, the fault last, and an answer with no call after them, as the ranks of
      decision 11;
    - one section `Action <label>, from an earlier state` for each move out of the state by an
      action that it does not offer: the run of `askForCode` goes on in `code` and waits for the
      approval;
    - `Moves: no move: the end of the map` when the state has no action and no move;
    - for a run state (decision 12): the press and its status, the graph lines of its action, the
      answer that led to it, and `the moves of <first state>: see the card of <first state>`.

    Prior art: a use case of Cockburn (the main success scenario, then each extension with its
    condition and where it goes), which the rows of the map already follow (decision 11); the
    status codes of an operation in Swagger UI, each with its schema. Other ways: one line for
    each trial (it repeats each answer for each path), or only the moves of the caption (it does
    not say what the state shows, or what an action reads and writes).

21. **The graph lines come from `tinker.graph` of the commit.** The job reads `tinker.graph` of
    the repository (the file that `tinker check` keeps). An action gets `reads`, `writes` and
    `calls` from its line, and an empty list is `nothing`. A `?` in a list is `not known`, and
    the card then has the section `Not known` that names #59. An action with no line (an open,
    such as `home.codeAtOnce`, is a resource and the graph lists operations) gets one line:
    `reads, writes, calls: not known: tinker.graph has no line for <label>`. The run of decision 5
    finds the calls that the graph does not know; the card shows them as answers.

22. **A second run puts nothing, and the map has room for the frame names.**
    - A card with the same text and the same size puts nothing. Other text puts a new version
      (`--id --base`); another size is `easel move --size`. A card of a state that the map does
      not have now goes to the section of decision 16 with its picture.
    - The viewer keeps a frame name at one size on the screen (SPEC-arrange rule 13), about 24 px
      high with its buttons. At 10% zoom the gap of 80 px of a section is 8 px on the screen, so
      the name of a frame covered the strip of the frame above it. The section of a map has the
      gap 320 (`easel section --gap`): (24 + 8) / 0.1, so at 10% zoom the name and 8 px of space
      fit between two frames. Figma keeps a frame name at one size on the screen too, and hides
      it when the frame is too small; that is a change of the viewer for each canvas, so it waits
      for a case that the gap does not fix.
    - The strip draws the arrow `→` apart from the text, with its middle on the middle of an `x`
      of the same font (from `measureText`), so the arrow does not sit low.

    Proven on a new local server: the first run put 10 pictures and 10 cards and set the gap 320;
    a run with no change put nothing. At 10% zoom the frame names are 24 px high and cover no
    strip. The card uses the classes of the kit (`bg-card`, `text-sm/5`, `font-semibold`), so it
    has the look of the kit, as each frame has. Two runs under load put a new picture of
    `name · askForCode pending` and `name · askForCode failed`: the press of decision 13 waits a
    fixed 200 ms, so the picture can come before or after the run settles. Fixed in ship 4: the
    page waits for the run status, and the compare allows raster noise (decision 16).

### Ship 4: the walk (J1 to J5)

8. A press on a screen runs the real operation in the board worker (frame-apps build-order item
   7). The next screen shows because the cell changed. The viewer never goes where a frame says.
9. The model `viewer-walk` stays. Ship 4 changes its rule "the walk shows only a screen that a link
   of the shown screen reaches" to "the walk shows only a state that a move of the map from the
   shown state reaches"; the twin `viewer-walk-any-post` keeps its meaning.

The model is changed (decisions 23 to 31 below): [viewer-walk](docs/statecharts/viewer-walk.md)
holds `EachStepIsAMove` on its 19 states, and
[viewer-walk-any-post](docs/statecharts/viewer-walk-any-post.md) breaks it in 2 steps.

Built on 2026-11-24: the model in e7b4431, the wait for the run status in 93a6e46, the walk frame
in 69d9a86, and the walk of the viewer in 12bae23. `bun cmds/map-screens.ts` puts the frame
`<name> · walk` on the page of each map. The proofs are `tests/map-walk.test.ts`,
`tests/browser/map-walk.test.tsx` (the real press, the wait and the pick), `tests/viewer-walk.test.ts`
and `tests/browser/viewer-walk.test.tsx` (J1 to J5 on the viewer).

#### The decisions of ship 4

Prior art for the walk: the presentation view of Figma prototypes (one screen at a time, with Back
and Restart, and comments on the shown frame), Storybook interactions (the real component runs in
its own document, and a play function presses it), the XState inspector and Stately (the shown
state, the events that it takes, and the path to it), and the breakpoints of a proxy such as
Charles or the overrides of Chrome DevTools (a request waits until a person gives its answer).

23. **The walk runs the real code in the document of the walk frame, not in the board worker.**
    The board worker (frame-apps build order item 7) is not built: no code, no test, and SPEC-kit
    gives only its place. frame-apps decision 11 puts `logic` in the worker only when its state
    must stay after the frame closes, or when frames share it. A walk is one frame that runs the
    whole map: the job builds the view, the cell and the actions of the map into one HTML frame
    `<name> · walk` on the page of the map (as it builds the pictures, decision 13), and the viewer
    keeps the value of each step. So no state is shared between frames, and the worker adds
    nothing now. Storybook runs a story in the document of its own iframe for the same reason.
    Deferred: the board worker, when a walk crosses two maps that share a cell (such as the
    sign-in, then the home page), or when a frame of the canvas must show the state of a walk.
24. **A step of the walk is a state of the cell.** The next screen shows because the cell
    changed: the real view draws again in the same document. The frame posts the kind and the
    value of the cell at each change of its kind. A run state (decision 12) is React state of a
    press: the screen shows it, but it is not a step, because no value of the cell gives it back.
25. **The viewer checks each posted state against the map (rule 9).** The map is in the stored
    document of the walk frame, as JSON that the job writes from the code. The run of the frame
    cannot change it. The viewer shows a posted state only when a move of the map from the shown
    state reaches it. So the walk never shows a state that the map, its cards and its check do not
    show. This is SPEC-flows decision 5 with the moves of the code in place of the drawn links.
26. **A state off the map keeps the shown state (J8 failure end).** The bar says
    `The map has no move from <shown> to <state>.` with the button `Ask for it`, which opens a
    request on the screen. The viewer gives the cell the value of the shown step again.
27. **A call waits for its answer; the bar lists the answers to pick.** The walk frame has the
    example backend of decision 13, but no call answers by itself. The bar shows each call that
    waits, with each answer of its contract in the order of the contract, the fault last, and the
    state that the map gives for it: `browser.wait: approved → in`. A pick gives the call the
    sample of that answer (decision 14). So the person reaches `denied` as the owner would deny
    the code. This is the first half of J10; ship 5 adds the switch to a live server. Prior art:
    a proxy breakpoint holds a request until a person edits its answer; the XState inspector
    lists the events that the shown state takes.
28. **Back and Restart give the cell the value of that step, in a new scope.** The frame closes
    its scope, which stops each run and each call that waits, and starts a new one with that value
    as a preset of the cell (as decision 13 shows a state). So an open of that state runs again,
    as it runs when the screen shows. Prior art: the jump of the Redux DevTools and the remount
    of a Storybook story.
29. **One press starts a walk, from the map or from the list.** The walk frame has a mark beside
    its name, `Walk`, as Figma marks the start of a flow. Each row of the frame `Maps` has a
    button with `data-easel-walk="<name>"`; a press on it on the canvas starts the walk of that
    map (as SPEC-flows decision 1 names an action, and as a test id names an element in
    Playwright). The viewer finds the page `Map · <name>` and its frame `<name> · walk`.
30. **The walk is a layer of the viewer over the canvas.** It shows the screen at the size that
    fits the view, at most 100%, on a dark ground. The bar at the top has the name of the map,
    the name of the state, the steps (`name → code → denied`), Back, Restart, Comment and Leave
    (J3). Escape closes the request, then the request mode, then leaves. The iframe gets the
    color scheme of the board theme pick, as a frame of the canvas does (J5).
31. **A request in the walk is on the frame of the shown state (J4).** Comment turns on the
    request mode. A press on the screen opens a request on the frame `<name> · <state>` of the map,
    at the same place: the picture and the screen have the same size. So the request is on that
    screen on the map, and its picture is the picture of that state. Figma puts a comment of the
    presentation view on the frame that shows.
32. **The screen of the walk may send a form; a frame of the canvas may not.** The iframe of the
    walk has `sandbox="allow-scripts allow-forms"`. Without `allow-forms`, the browser never fires
    the submit of a form in the frame (the sandboxed forms flag of the HTML standard), and the
    sign-in sends its name with a form. It has no `allow-same-origin`, so the screen stays in an
    opaque origin and cannot read the viewer. A frame of the canvas keeps `allow-scripts` only.
    CodeSandbox and the Storybook preview give their iframe `allow-forms` for the same reason.

### Ship 5: the backend switch (J10)

10. One switch of the board: example answers, or a live server. With example answers, the person
    picks the answer of each call (the backend of rule 8 in the browser). The live server is a
    server of the build on a new database, as the E11 job starts one. This ship has state that a
    person changes, so it gets a model and its chart first.

The model is [viewer-walk-backend](docs/statecharts/viewer-walk-backend.md): it holds
`EachCallWaitsOnTheSwitch`, `LiveRunsOnAReadyServer` and `HeldOnlyForTheServer` on its 38 states.
The twin [viewer-walk-backend-keep-scope](docs/statecharts/viewer-walk-backend-keep-scope.md)
breaks `EachCallWaitsOnTheSwitch` in 3 steps: a pick that keeps the scope sends the next call to
the examples while the bar says `live`.

#### The decisions of ship 5

Prior art for the switch: the toolbar globals of Storybook with `msw-storybook-addon` (one value
for each story on the page; a change remounts the story), the two modes of Prism (`prism mock`
makes the answers from the contract, `prism proxy` sends each request to a real server), the
`passthrough` of Mock Service Worker (the worker sends on a request that it does not mock), the
preview deployments of Vercel and Netlify (one server for each commit, on a database branch such
as a Neon branch), and the test mode of Stripe (a sandbox of the real product, where a person
plays the other side with "simulate" buttons).

33. **The switch is the tag `backend`, a board value.** It is
    `tag({ label: "backend", parse: z.enum(["examples", "live"]), default: "examples" })`, as
    SPEC-pieces rule 10 says. Its value is a board value in the address (`?backend=live`, rule
    13), so a reload keeps it. The switch shows in the bar of the walk, with the name `Answers`
    and the values `examples` and `live server`. It is not in the menu `States` of the dock:
    rule 11 shows a switch that a frame of the canvas takes, and only the walk takes this one.
    Other ways: a value for each walk frame (rule 12), deferred until two maps of one board need
    two backends; a second control system, which rule 10 forbids.
34. **A pick of the switch starts the walk again at its first state, in a new scope.** The scope
    of the screen has the backend of the switch when it starts. A pick closes it, which ends the
    call that waits, and the walk starts again at the first state of the map. A value of a step
    on one backend is not a value of the other: the code `KDWB-RTQM` of the examples is on no
    live server. So a step that stays (as Back gives the value of a step) gets `expired` from the
    live server. The twin `viewer-walk-backend-keep-scope` shows the other bug: a pick that keeps
    the scope sends the next call to the examples while the bar says `live`. Storybook remounts a
    story when a global changes, for the same reason.
35. **The live server is one server for each deploy, on a new database, for each walk.** A deploy
    starts it with the image of the build; the next deploy replaces it, with a new database. So
    it lives from one deploy to the next, and a deploy is its reset. The seed is one owner, made
    with the setup code as the E11 job makes one, and nothing else: the sign-in needs only an
    owner. This is the preview deployment of Vercel and Netlify. Other ways:
    - a server for each walk (Heroku review apps, one for each pull request): no two walks share
      data, but each walk waits seconds for a start and holds one container. Deferred until two
      walks at one time get in the way of each other;
    - a reset button: deferred until a walk needs a clean database between two deploys.

    The trade-off: two persons who walk at the same time share one database. The screens of easel
    that have a map now (the sign-in) make a new request for each walk, so they do not collide.

36. **The live server needs the hub: open question 1.** easel cannot start it alone (see "Open
    questions"). Until the hub sets it up, the server is `none`, and the bar says so
    (decision 38).
37. **The walk frame reaches the live server only through the viewer and the easel server.** The
    frame gets no credential, and no stranger reaches the live server.
    - The frame posts each call to the viewer (`call`, with its id, address and input), as it
      posts the calls that wait now. The viewer sends it to `POST /api/walk/call` of easel, with
      the session of the member. The easel server checks the member, checks that the address is
      a call of a map, and sends the call to the live server on the network of the machine. The
      answer goes back the same way.
    - A call that this relay refuses, or a live server that does not answer, is the fault `link`
      of the call, as a lost connection is.

    Prior art: the `passthrough` of MSW, a backend for the frontend, and the proxy of `/api` in
    the middleware of Storybook. Other ways: the frame calls the live server itself (the frame
    has the opaque origin `null`, so it needs CORS for `null` and a token in the frame: a frame
    with a credential); a public host of the live server with its own sign-in (a stranger can
    reach it). Each is a security trade-off, so the relay is the pick. Its cost: one more hop for
    each call, and the easel server knows the addresses of the maps.

38. **With `live` and a server that is not ready, the walk is held, and the bar says why.** No
    screen runs, so no call goes to a server that is not there. The bar shows one line for each
    state of the server, and the button `Use example answers`:
    - `none`: `No live server is set up for this easel.`
    - `starting`: `The live server of this build starts.`
    - `failed`: `The live server did not start.`
    - `gone`: `The live server stopped. The walk starts again when it is ready.`

    When the server is ready, the walk starts at its first state. When it goes, a walk on it is
    held again. The screen does not show the state `lost`: `lost` is a state of the product for a
    lost connection, and a server that is not there is a fact of the walk. Vercel shows
    `Building` for a preview that is not ready, not a broken page, for the same reason.

39. **With a live server, the person plays the owner in the bar.** A call that waits on an owner
    (`browser.wait` gives `pending` until an owner approves the code) shows `Approve` and `Deny`
    in the bar. The easel server does the act on the live server with the owner of the seed. So
    the person reaches `in` and `denied` on the live server, as with the examples. Prior art: the
    "simulate" buttons of the test mode of Stripe. Other way: the person approves with the
    command line of an owner of the live server, which needs a login of that server.

Ship 5 lands in two parts. Ship 5a: the model, decisions 33 to 39, and the switch with the example
answers and the state `none` of decision 38. Ship 5b, after the hub answers open question 1: the
relay of decision 37, the states `starting`, `ready`, `failed` and `gone`, and decision 39.

Ship 5a is built on 2026-11-24: the model in 7788a84, then the switch. The tag `backend` is in
`src/map/walk.ts`; `src/viewer/walk-backend.ts` has the hold of decision 38 and the pick of
decision 34; the bar of the walk has the group `Answers`. The proofs are
`tests/viewer-walk-backend.test.ts` and `tests/browser/viewer-walk.test.tsx`. The cell
`viewer.liveServer` stays `none` until ship 5b.

### Ship 6: the check (J8)

11. The check fails when an answer of an action has no state on the map, or when a state has no
    designed frame. A new answer in the code is a finding, as a new exit with no test is a finding
    of `tinker check`. It replaces the model `flows-links`: no drawn link is left to break.

Built on 2026-11-24 (decisions 40 to 45 below). `src/map/check.ts` makes the lines of the file and
the findings; `bun cmds/map-check.ts` prints them, and `--write` writes `maps.designed`.
`bun cmds/map-screens.ts` marks the frame `Maps` and the cards. The proofs are
`tests/map-check.test.ts`: one more answer of a fixture is one finding, and with the answer removed
the check is OK (J8); the maps of easel are OK. Proven on a new local server: with one answer less
in the file, the frame `Maps` showed `1 finding` and the card of `denied` the section `Check`; with
`maps.designed`, `OK` and no section.

#### The decisions of ship 6

Prior art for the check: the graph stage of `tinker check` (the graph of the code must be the
committed `tinker.graph`; `tinker graph --write` writes it), the exits stage of `tinker check` (a
new exit with no test is a finding), the baselines of Playwright `toHaveScreenshot` (a picture with
no baseline fails; `--update-snapshots` writes it, and the baseline is in the repository), Jest
snapshots (`-u`, and an obsolete snapshot is reported), Chromatic (a new story is a change that a
person accepts), `@xstate/graph` and model-based tests (each state and each event must be
covered), and Pact (a provider fails when a consumer expects an interaction that it does not
have).

40. **A state or an answer is designed when the file `maps.designed` names it.** The file is in
    the repository, beside `tinker.graph`. `bun cmds/map-check.ts --write` writes it from the
    maps of the code, and the commit that changes it is the sign-off: its diff shows each new state
    and answer. The check compares the maps of the code with the file. This is the baseline of
    Playwright and Chromatic, and the `tinker.graph` of Tinker. Other ways:
    - the picture frame of ship 2 on the page `Map · <name>`. The job puts a picture of each state
      after each deploy, so each state has a frame and a new answer is never a finding. The gates
      also have no token of the canvas;
    - a mark `designed` that a person sets on a frame in the viewer, as "Ready for dev" of Figma or
      the accept of Chromatic. It is a new state of the server with its own model. Deferred until
      the person must accept a state on the canvas, not in a commit.

    The trade-off: the agent that adds an answer can also write the file. As with a snapshot, the
    diff in the commit shows it to the reviewer. The file is not a fact of the map: it is the
    decision that the screens of the map are designed, so the Boundaries hold.

41. **The file holds each state and each answer of each map, one line each.** The lines are
    sorted:
    - `<map>: state <state>`, for each state, a run state too;
    - `<map>: answer <call> <kind>`, for each answer of the contract of each call, and
      `<map>: answer <call> fault link` for the fault (decision 7). An answer that changes no
      state (`browser.wait pending` waits again) is a line too, so a new answer of a contract is a
      finding also when the screen does not change;
    - `<map>: answer <action> no answer`, for an action that changes the state before an answer
      (`home.askAgain`, or the run state `name · askForCode pending`).

    The places, the samples, the effects and the moves are not in the file. They change with no
    new outcome, and the map and the card show them from the code. So an old answer that now leads
    to another designed state is not a finding: a designed screen shows it. `@xstate/graph`
    covers the states and the events in the same way, not the paths.

42. **A finding is one line, then its fix, as in `tinker check`.** The line is
    `<file>:<line> <rule id> <what is there>`. The rules:
    - `map/answer`: an answer that the file does not have. The line is the answer in its contract
      (or the call, for the fault), or the label of the action. The text names each state that the
      answer leads to. A state that the file does not have is said in the same finding
      (`The state denied has no designed frame.`), so one new answer gives one finding.
    - `map/state`: a state that the file does not have, which no new answer reaches: a new first
      state, or an old answer that now leads to a new state. The line is the kind in the cell, or
      the press in the view for a run state.
    - `map/gone`: a line of the file that the code does not have now. The line is in
      `maps.designed`, as `tinker/graph` says `in tinker.graph, not in the code`.

    A fix shows once. A later finding with the same fix says `fix: as above`, as in
    `tinker check`. The last two lines say the result and what to do next:
    `map check: failed, <n> findings.` and the line `Next:` with the command to run again. With no
    finding it prints `map check: OK (<n> maps, <n> states, <n> answers)`. Exit 0 when OK, 1 with a
    finding, 64 on a wrong argument. The card of a state gets the finding as short lines: the
    answer, each move to the state, and the state with no designed frame.

43. **The check runs in the tests, and the job marks the map.**
    - `tests/map-check.test.ts` runs `bun cmds/map-check.ts` on the maps of
      `src/live/screens.ts`. So `bun run check`, `bun run check:plain` (`tinker check` runs the
      tests), `ship.sh --full` and the CI `gates` fail on a finding, with no change of
      `package.json` or of `gates.yml`. The fast gate of `ship.sh` (style and types) does not run
      it, as it does not run the exits of `tinker check`.
    - The job `screens` runs the same check after each deploy. The frame `Maps` on the page `Live`
      gets the column `Check`: the badge `OK`, or the badge `<n> findings` and each finding under
      the table. The card of each state that a finding names gets the section `Check` with the
      finding. The badges are the classes `badge badge-success` and `badge badge-warning` of the
      kit, so no look value changes. The job puts the walk and the marks in one run, so the person
      sees the mark beside the Walk button before a walk meets the state (J8).
    - A finding on `main` turns the CI `gates` red. The red commit stays live, and the line stops
      until the answer is designed or removed. No job puts an earlier commit live: only
      `scripts/ship.sh --fix` or `scripts/ship.sh -r <sha>` changes the live commit.

44. **The agent is told by the check, not by a new tool of MCP.** The agent gets the findings
    from `bun run check`, `tinker check`, the log of the CI `gates` and its `trunk-red` issue, and
    the log of the job. Through MCP, `get_frame` gives the text of the frame `Maps` and of each
    card, with the findings. The easel server never runs the code of a project (Boundaries), so it
    cannot run the check, and a tool of MCP could only repeat the frame `Maps`. `tinker check` and
    Chromatic tell through the status of the commit for the same reason.

45. **The check has no model.** It is a pure function of the code and `maps.designed`: no person
    changes a state of a running app in it, and the job is a bounded run, as in ship 2. The models
    `flows-links` and `flows-links-unchecked` were removed with their charts in 9e5c520, when this
    delta replaced the drawn links. `scripts/statecharts.sh --check` stays at exit 0.

## Contract (ship 1 to ship 3)

```ts
type Answer = { call: string; kind: string; fault: boolean }
type MapJson = {
  cell: string
  start: string
  view: string | null
  calls: { call: string; answers: string[] }[]
  states: {
    state: string; column: number; row: number; sample: unknown; actions: string[]
    run: { from: string; action: string; press: string; status: "pending" | "failed" | "done" } | null
  }[]
  moves: { from: string; to: string; action: string; answer: Answer | null; effects: string[] }[]
  stays: { state: string; action: string; answer: Answer | null; effects: string[] }[]
}
```

- `view` is the path of the view, or null when the search used the fallback of decision 4.
- `answers` lists the answers in the order of the contract, then `link`.
- `actions` of a state are in the order of the view.
- `run` is null for a state of the cell. For a run state (decision 12) it names the first state,
  the action, the import name of the press in the view, and the status.

The card (ship 3) is made from this contract and `tinker.graph`, and adds nothing to it:

```ts
type MapCard = { title: string; about: string; sections: { head: string; lines: string[] }[] }
```

## Models

- Ship 1 has no model. The search is a bounded computation, and no person changes a state in it.
  Its proof is a test that reaches the 7 states of the sign-in.
- `viewer-walk` and its twin stay. Ship 4 changed their rule to the moves of the map
  (`EachStepIsAMove`, decisions 23 to 31).
- `flows-links` and `flows-links-unchecked` go with this delta: the links that they model are not
  in the design now. They were removed in 9e5c520. Ship 6 has the check that replaces them, and
  no model (decision 45).
- Ship 5 has the model `viewer-walk-backend` and its twin `viewer-walk-backend-keep-scope`
  (decisions 33 to 39).

## Success criteria

1. **J6, J7.** `bun cmds/map.ts home.signInStep` prints the 7 states of the sign-in: `name` in
   step 0; `code`, `slow` and `lost` in step 1; `in`, `denied` and `expired` in step 2. Row 0 is
   `name`, `code`, `in`. A test proves it on the code of `src/home/signin.ts` and
   `src/home/home.tsx`.
2. **J6.** A test proves that a change of the code changes the map, with no other change: a cell
   with one more answer gets one more state.
3. `tinker check` is OK: a test reaches each exit of each new operation.

## Boundaries

- Always: each fact of a map comes from the code. A fact that a person adds is named here with the
  Tinker issue that removes it.
- Always: the derivation runs the code of the project in the project.
- Never: the easel server imports or runs the code of a project.

## Open questions

1. **Where does the live server of decision 35 run?** easel cannot start it without a change of
   the machine, so the agent stopped here, as the user asked. The options, from the smallest:
   - **A. A second Dokploy app of the same image, with no host name (the pick).** One more
     container of easel (the memory of one more easel), one deploy hook, and two settings. It has
     no volume, so each deploy gives it a new database (decision 35). It has no domain, so only
     the easel server reaches it, on the network of the machine (decision 37). It has no secret
     of production: no S3, no token, no telemetry.
   - **B. A child process of the easel server, in the same container.** It needs no change of
     the machine. But it shares the CPU, the memory and the slow disk of the live app, it gets
     the settings of production (and their secrets) unless the code removes them, and it works
     only because the project is easel itself: for the project of a team, the easel server never
     runs the code of a project (Boundaries).
   - **C. A server for each walk.** easel starts a container for each walk. easel then needs the
     Docker socket of the machine, which is root on the machine. Not recommended.

   The recommendation is A, because it is the preview deployment of decision 35 with the
   isolation of a container, and it keeps the live app apart. The hub must do these 5 steps:
   1. Make the Dokploy app `easel-walk` in the project `easel`, from the image
      `ghcr.io/lagz0ne/easel:latest`, with the command of the image (`/app/server serve`), no
      domain, no volume, a limit of 512 MiB, and stop-first deploys (one process for each
      database, as `easel`).
   2. Give `easel-walk` the settings `PORT=3000` and `EASEL_DB=/tmp/easel-walk.db`, and no
      other setting of `easel`.
   3. Give the agent the swarm service name of `easel-walk`. Both apps are on
      `dokploy-network`, so `http://<that name>:3000` answers from the container of `easel`.
   4. Make one random secret. Give it to `easel-walk` as `EASEL_WALK_SETUP`, and to `easel` as
      `EASEL_WALK_SETUP` with `EASEL_WALK_SERVER=http://<that name>:3000`. Ship 5b makes the
      walk server take it as its setup code, and the easel server log in as the owner of the
      seed (decision 39).
   5. Put the deploy hook of `easel-walk` in the GitHub environment `production` of
      `lagz0ne/easel` as `DOKPLOY_WALK_HOOK`. Ship 5b makes `deploy.yml` call it after the hook
      of `easel`.

## Out of scope (deferred)

- **Arrows between the pictures of a map.** The strip under each picture (decision 17) and the
  bar of the walk (decision 27) give the moves as text, and the arrange tools have no arrow. Add
  arrows when a map has a move that goes back or skips a column (such as `denied → name`), and a
  review reads the way wrong from the order of the columns.
- **A section with empty places.** SPEC-arrange rule 6 packs a column with no gap, so the row of
  a state shows only in `bun cmds/map.ts`. Add `grid-row` places to SPEC-arrange when a review
  reads two states as one outcome because they are on the same row of two columns.
- **Back to a state in the middle of a press.** Back gives the cell the value of that step, but
  not the rest of the press. So Back from `in` to `code` shows `code` with no call that waits,
  and the way to `denied` is Restart, then the press again (seen live on 2026-11-24). Add a
  replay of the presses of the path when a review must branch from a step in the middle of a
  press.
- **The address of a walk.** A reload or a link starts the walk again at the first state. Add a
  step in the address when a person must send a step of a walk to an other person.

- **A screen that the code does not have yet.** An app frame with its own logic. Add it when a
  journey must be reviewed before its code is written.
- **A tag that gives a value.** The recorder returns nothing, so an action that reads a value of a
  tag (such as `home.readSite`) gets none. Add a sample of the tag when a screen needs it.
- **Actions with an input that `{}` does not satisfy.** The run gives `{}` as the input. Add an
  input from the input schema when a press needs one.
- **The other 6 faults of Tinker.** Add them with #60.
