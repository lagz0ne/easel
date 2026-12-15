# Spec delta: `site`, the design site of a Tinker app

Status: draft of 2026-12-08. Mission: [tasks/site.md](tasks/site.md) (accepted 2026-12-08, the option
checks too). The base: [docs/base.md](docs/base.md). Proofs: T0
`~/work/tmp/2026-12-08-easel-option-spike/NOTES.md`, T0b and T0c
`~/work/tmp/2026-12-08-easel-option-create/NOTES.md` (create `96bb148e`). The model code of T0c is in
`~/work/tmp/2026-12-08-easel-option-create/create/apps/app/design/`.

## Objective

The person on 2026-12-08: "we aim it to be primitive so agent can build supportive tooling for
project, in this case, more of canvas oriented tooling". And: "Focus much more on exploration because
that'll cause the complexity. You said rendering off src, and that's where the breakpoint is. Some
changes are not simply just styling changed".

After this delta:

- an agent writes TSX pages in `design/pages/`, and easel serves them as a site with a menu;
- a frame shows one item or one route of `src` with a case, and easel never copies `src`;
- an option holds only the changed files, and a frame shows `src` with one option;
- a reader gives the changes of an option by class, and the server work that it owes;
- a behavior record, the layers and the frames of a page have checks in `tinker check`;
- a person sets a verdict on a state, and the verdict asks to read again after a change of the code.

## Words of this spec

- **design part:** the folder `<app>/design/` of the app repo, as in SPEC-embed. easel writes only here.
- **page:** a TSX file in `design/pages/`. Its path is its route under `/easel/`.
- **page tree:** the pages and folders of `design/pages/`, with a title and an order for each.
- **site shell:** the part of the page that easel draws: the menu, the title, and the findings of a page.
- **item:** one exported component of `src/ui/<layer>/` of the app.
- **layer:** one level of the design system: `tokens` (the look values), `atoms`, `molecules`,
  `organisms`, `templates`. A screen is above each layer.
- **frame:** one item, view or route of the app, with one case, at one width, in an iframe.
- **case:** one named input of an item or a route: the args of an item, or the answers, presets,
  clock and clicks of a route (SPEC-embed rule 12).
- **behavior record:** a typed file beside an item. It gives the states, the moves, the hidden
  behavior and the rules of the item.
- **option:** a named set of changed files in `design/options/<name>/`, at their paths from the
  repo root, with `option.json`.
- **start version:** the git blob id of the file in `src` that a file of an option started from.
- **behind:** the state of a file of an option when its file in `src` is not at the start version.
- **merged tree:** a folder with the files of the repo and the files of one option in their place.
- **owed file:** a file outside the option that the types of the merged tree refuse. Delivery must
  change it when the person picks the option.
- **element id:** the value of `data-easel-id`. The plugin makes it at its transform (rule 9).
- **verdict:** an annotation of a person on one state of a counter-check: `ok` or `wrong`.

## Prior art

- fumadocs and Nextra: the files of a folder give the page tree and the menu (`meta.json`). easel
  takes the page tree from `design/pages/` and an optional `meta` export.
- Storybook CSF 3: a story is a component and its args, and `satisfies Meta<typeof C>` types the
  args. A frame of an item takes its args the same way, so `tsc` refuses a wrong arg.
- Gatsby theme shadowing and Docusaurus swizzling: a file at the same path wins over the file of
  the base. OverlayFS does the same for a folder. An option is this overlay (T0, T0b, T0c).
- `git merge-file` and copier: a 3-way merge from a start version. A file that is behind gets it.
- Lovable `lovable-tagger` and LocatorJS: an id on each host JSX element at the transform.
- Chromatic review: one verdict for each snapshot, and a new review after a change.
- Atomic Design (Brad Frost), and `apps/app/src/ui/layers.md` of create: the layers and their rule.

## The decisions

### The design part

1. The files of easel in the app are in `design/`: `pages/`, `options/`, `cases/`, `fixtures/`,
   `annotations.json`, `vite.config.ts`, `preview.tsx`, `easel-env.d.ts` and `.easel/` (local data, not in
   git).
2. The easel Vite plugin takes `{ app, design, root, entry }`. `root` is the repo root (T0c F4).
   `copy` stays optional for the embed of SPEC-embed. With no `copy`, a frame shows `src`.
3. easel never writes to `src` or to a file outside `design/`. A pick gives a patch (rule 21).

### Pages and the page tree

4. A page is a TSX file in `design/pages/`. Its default export is a React component with no props.
   It can export `meta = { title?, order? } satisfies PageMeta`. A folder can have `index.tsx`.
5. The route of `design/pages/a/b.tsx` is `/easel/a/b`. easel reads the folder at each request
   of the page tree, so a new file shows with no change of a config and no restart.
6. The site shell shows the menu from the folders, in `order`, then by name. A page that throws, or
   that does not load, shows one finding in its place:
   `design/pages/<path> easel/page <message>`. The other pages open.
7. A page uses the lint and the types of the app, through `tinker check` of the design part. The
   lint of the app keeps `design/` out (the embed guide, step 3). The check of pages is the outside
   stage `easel check` in `tinker.json`.
8. With no `design/pages/index.tsx`, `/easel` shows the canvas of SPEC-embed rule 14. So the embed
   works as before, and its canvas is the default page.

### The element id

9. The plugin gives each host JSX element of a `.tsx` file in `src` an id at its transform:
   `sha1(view | tag | static class | n).slice(0, 8)`. The view is `<file>#<declaration>`, as in
   `tinker.graph`. `n` counts the equal elements before it in the same view. The element also gets
   `data-easel-view`. The file in an option gets the id of its path in `src`, so an id is equal in
   each column (T0c: 60 ids of the screen Admin, equal in `src` and in 4 options).
10. Known limit: the id of the second of two equal elements changes when one more equal element comes
    before it. An annotation on it gives `easel/annotation-moved` (SPEC-embed rule 17).

### Frames and cases

11. `<Frame>` is a component that a page places. It is an iframe of the Vite server of the design
    part, so the frame and the page have one origin.
12. A frame of a route: `<Frame route="/_admin" case="admin" width={1440} option?="place" />`. The
    `case` prop is a key of the cases of the design part. Its type comes from `design/cases/`, so a
    frame with no case or a case that does not exist fails `tsc`. easel writes `design/easel-env.d.ts`
    from `design/cases/` and `design/options/`: it registers the names for `easel/frame`, as the
    `Register` interface of TanStack Router does.
13. A frame of an item: `<Frame item={Button} args={{ tone: "danger" }} width={320} />`. The type of
    `args` is `ComponentProps<typeof Button>`, so a wrong arg fails `tsc` with one line. easel
    mounts the item alone at the route `/_easel/item`, with the look of the app and its i18n. The
    plugin gives each exported component of a file of `src` its source at the transform. The frame
    sends the source and the args to `/_easel/item`. Args are JSON values only, as the URL args of
    Storybook. `design/preview.tsx` wraps the item, as `preview.tsx` of Storybook: it gives the look
    and the i18n of the app.
14. An item case is a state of the behavior record of the item (rule 16). A frame names it:
    `<Frame of={record} state="pressed" />`. Then the args come from the record. `tsc` refuses a state
    that the record does not have.
15. A frame starts only near the view, 4 at a time (SPEC-embed canvas rules). An edit of `src` shows
    in each frame in less than 3 s, with no reload (T0b: 1.1 s).

### The behavior record

16. The record of an item is `<Item>.behavior.ts` beside the item in `src/ui/`. The app owns it, as
    it owns the `.md` file today. Its default export is an object with a type from `easel/frame`:
    `{ item, states, moves, hidden, rules } satisfies BehaviorRecord<typeof Item, "<state>" | ...>`.
    The import is `import type`, so `src` has no runtime import of easel. A helper `behavior()` is
    not possible: the Tinker rule `tinker/plain` makes each named function an operation.
    - `states`: `{ <name>: { args, note? } }`. The args are typed by the props of the item.
    - `moves`: `[{ from, to, by }]`, where `from` and `to` are state names.
    - `hidden`: a list of texts: a behavior that no frame shows, such as a focus trap.
    - `rules`: `[{ must | may | mustNot: <text>, test?: "<test file>#<title>", on?: <state> }]`. `on` names
      the state that shows the rule (rule 55).
17. `tsc` refuses a record with a move to a state that does not exist, a state that the type does not
    name, a name of the type with no state, or args that do not fit. `easel check` gives each as
    `easel/behavior`. It also refuses a rule that names a test that does not exist
    (`easel/behavior-test`). A state is its own case, so each state has one frame.
18. A page of an item places `<Behavior of={record} />`. It shows the drawing of the behavior (rules 53
    to 55), the hidden behavior and the rules.

### Layers

19. A reader gives the layer of each item from its folder, and the items that it imports (the
    imports of the code, until the `renders` edges of lagz0ne/tinkered#91 ship).
20. The layers are the folders of `src/ui/`, from low to high: `tokens`, `atoms`, `molecules`,
    `organisms`, `templates`. `easel check` gives
    `<file>:<line> easel/layer <item> (<layer>) uses <other> (<higher layer>)` for a use of a higher
    layer, with the fix: move the item up, or move the use out. A use of the same layer or a lower
    layer passes. A file outside these folders (a screen) may use each layer.

### The option

21. An option is `design/options/<name>/`. It holds:
    - the changed files, at their paths from the repo root;
    - `option.json`: `{ from?, files: { <path>: <start version> }, removed?: [<path>] }`.
22. A frame with `?option=<name>` shows `src` with the files of the option in their place. The plugin
    resolves each import in the module graph of the option: `<file>?option=<name>`. A file of the
    option wins; a file of the `from` option comes next; then the file of the repo. A new file behind
    an alias resolves in the option (T0c).
23. An import of a removed file stops the build of the frame with one line:
    `easel/option-removed: the option <name> removes <path>, and <importer> imports it.`
24. Each option has its own answers module, with the cases and the fixtures that only the option has.
    A changed contract checks the fixtures with the contract of the option (T0b "fails at once").
25. A watcher on `design/options/` invalidates the modules of an option and of each option `from`
    it, at each add, change and unlink of a file.
26. Behind: when the blob of a file in `src` is not its start version, `easel option check` gives
    `easel/behind <option> <path>` and the result of `git merge-file` (clean, or N conflicts), with the
    fix `easel option merge <name>`. A file of an option `from` another also checks against the
    file of the parent option.
27. The merged tree of an option is `design/.easel/merged/<name>/`: the files that git tracks and the
    new files of the working tree, then the option. `easel option check` runs on it: the types, the
    fixture check, and `tinker check --no-tests`. A file of the option with a finding fails the check.
    A file outside the option with a type error is an owed file, not a failure.
28. A frame of an option that the check refused shows the finding, not the frame. In a review build,
    an option that does not build keeps its finding, the other parts build, and each frame of that option shows
    `easel/option-refused <name>`.

### The changes by class

29. `easel option show <name>` lists each file with its class, its state (`changed`, `new`,
    `removed`) and its line count, then the total of each class and the owed files:
    - look: a `.css` file, or a file of the layer `tokens`;
    - composition: a view with the same cells, or a removed view;
    - client state: a view with another count of cells;
    - data: a contract. The line lists each field that changed, from the JSON schema of each member:
      `+ admin.list output<list>.people[].place:string`;
    - place: a file of routes. The line lists each new route;
    - words: a file of texts, with each new text key;
    - answers: a fixture or a case of the option.
      A file of `src/ui/` also gives its layer and the files that use it.

### The life of an option

30. `easel option new <name> [--from <other>]` makes the folder and `option.json`.
31. `easel option take <name> <path>...` copies each file from `src` (or from the `from` option)
    into the option, and records its start version. `--remove` records a removed file.
32. `easel option merge <name>` does the 3-way merge of each file that is behind, and moves its start
    version. A conflict stays in the file with the marks of git, and the check refuses it.
33. `easel option patch <name>` prints a patch from the start versions to the files of the option,
    with the removed files. `git apply -3` on `src` accepts it.
34. `easel option drop <name>` removes the folder. A page that names the option shows the finding
    `easel/option-gone <name>` in that frame, and the page opens.

### The compare grid and the verdict

35. `<Compare rows={rows} columns={["src", "place", { given: "live" }]} />` is a recipe component of
    `easel/frame`: one row for each state, one column for `src`, for each option, and for what was
    given. The rows are a list `[{ name, route, case }]` of a screen, or the behavior record of an
    item. An empty cell shows that a column has no such state.
36. "What was given" is a file `design/given/<name>/<state>.<png|jpg|jpeg|webp|svg|html>`: the live
    screen, an old design, or a Doop frame. The plugin serves it at `/_easel/given?name=&state=`.
    Doop is never a source of a frame.
37. A verdict keeps `{ page, state, value, code }`, with the value `ok` or `wrong`. `code` is a hash
    of the files of the app that the `src` frame of that state loaded (its resource entries, with no
    `node_modules`). When the hash changes, the verdict shows "read again". easel raises the resource
    buffer of each frame to 10000, as a frame of create loads more than the 250 of the browser.
38. A person sets a verdict on the page. It goes to `design/verdicts.json` through the HMR channel
    (`easel:verdict`), with no `fetch` in the page. It does not go to `design/annotations.json`:
    the stage `easel-annotations` reads each entry there as a note on an element.

### The canvas of the site

The person, 2026-12-09: "The goal here is canvas as primitives ... no reason we should present those as
texts", then "Go with A · one canvas, sections". Prior art: Figma sections, FigJam and tldraw (one
canvas, sections, a list that moves the camera), and the rules of the hosted viewer canvas
([viewer-canvas](docs/statecharts/viewer-canvas.md)). Chart: [site-canvas](docs/statecharts/site-canvas.md).

39. The site is one canvas. Each page is a board on it, with its title. The pages of one top folder of
    `design/pages` are a section, in one row, in the order of the menu. The pages at the top are the
    first section. Each page mounts one time, when the site opens.
40. A tap on the menu, Back, Forward or a link moves the camera to the board of the page. No page loads
    again. The zoom fits the width of the board, but it is never less than 30%.
41. At rest, the menu and the address show the page at the centre of the view.
42. A drag or a scroll pans. Ctrl and scroll, or a pinch, zooms. Buttons zoom in, zoom out and fit the
    page.
43. A frame goes live only at rest, in view, at a zoom of 30% or more. The frame nearest the centre of
    the view goes first, and one frame loads at a time. A far frame (more than one view away) stops at
    rest.
44. Until a live frame paints, its shell is on top: its title and a grey box. A white box never shows.
45. A page that fails shows its finding on its board. The other boards show.
46. Each board has its own verdicts and "read again" marks.

### The snapshot of a frame

The person, 2026-12-09: "Go with A · HTML snapshot per frame". Prior art: Percy and Chromatic keep a DOM
snapshot of each page or story and show it with no code of the app; [canvas-speed](docs/canvas-speed.md)
measures why a static frame is fast. Chart: [site-snapshot](docs/statecharts/site-snapshot.md).

47. In a review build, a frame shows its snapshot when it has one. A snapshot is the HTML of the document of
    the frame after it painted, with no scripts. It runs no code of the app. The dev site keeps no snapshot.
    A snapshot names each file of its own server by path, so it keeps its look on each address of the
    review site, such as a share link.
48. A frame with a snapshot goes live only after the person taps it. Then it goes live by rule 43, and it
    takes taps, scrolls and keys. A frame with no snapshot goes live by rule 43.
49. After a frame with no snapshot paints and goes quiet, the site sends its snapshot to the review server.
    The server keeps it with the build. A new build removes it.
50. Until the document paints, the snapshot stays on top. A far frame stops at rest, and its snapshot shows
    again.
51. The verdict code of a frame comes from the files that its snapshot keeps. So "read again" shows with no
    live frame.
52. A snapshot runs no script, also when a person opens its address. The server sends it with a policy that
    blocks scripts.

### The drawing of behavior

The person, 2026-12-09: "no reason we should present those as texts", then 2026-12-14: "Go on". Prior art: the
Stately visualizer of XState (a box for each state, an arrow with its event for each move) and the connectors of
FigJam.

53. The drawing has a frame for each state. The first state is in the first column. A state is one column after
    the nearest state with a move to it. A state with no move to it comes after the other columns.
54. Each move is an arrow with its `by` text. A move to a later column goes from the right edge of the frame to
    the left edge of the next frame. A move to the same column or back goes under the frames. A move to the same
    state loops on the right edge of its frame.
55. Each rule has a pin with its number. The pin of a rule with `on` is on the frame of that state. The pins of
    the other rules are above the drawing. The list of rules gives each number.
56. In a compare grid, the `src` frame of each row has a verdict pin. It shows the verdict of the row: ok,
    wrong, read again, or not read, with a mark and a colour.

## Current behavior

- The embed shows frames of `design/copy/`, a whole copy of the frontend at a base commit.
- `/easel` is one fixed canvas. A page cannot place a frame.
- An element id is written into the copy by `easel ids`. A frame from `src` has none.
- There is no option, no behavior record, no layer check and no verdict.

## New behavior, in ships

1. T1 this spec and the glossary.
2. T1b the option: the plugin with `design` apart from `copy`, rules 9, 21 to 28; then the CLI,
   rules 29 to 34. Run the proof again: the 4 options of T0c show as in its `NOTES.md`.
3. T2 the page tree and the site shell, rules 4 to 8.
4. T3 frames and cases of an item, rules 11 to 15.
5. T4 the behavior record and its check, rules 16 to 18.
6. T5 the layer reader and its check, rules 19 and 20.
7. T6 the compare grid and the verdict, rules 35 to 38.
8. T7 the first site in create, after the lead of `create/design-from-app` agrees.
9. T10 the canvas of the site, rules 39 to 46; T10d the snapshot of a frame, rules 47 to 52; T10c the drawing
   of behavior, rules 53 to 56.

## Success criteria

The "Success" part of [tasks/site.md](tasks/site.md).

## Boundaries

- Always: easel writes only in `design/`. A patch goes to `src` only when a person applies it.
- Always: a frame shows `src`, or `src` with one option. No copy of `src` for a new frame.
- Never: a run of the server for an option. An option gives only answers.
- Never: a change of the hosted main easel.
- Never: a change in the repo create outside `apps/app/design/` before its lead agrees.

## Open questions

1. The size with 10 or more options. Pick: measure in T1b with 10 copies of `place`. If one server
   holds more than 1.5 GB, start the module graph of an option only when a frame asks for it.
2. The behavior record in `src/ui/` of create: the app owns it, so its lead writes it. Pick: easel
   gives the type and the check; T7 asks the lead of `create/design-from-app` to write the records.

## Out of scope (deferred)

- A run of the server for an option, and an option that changes the schema of a database.
- MDX pages.
- A page on the hosted main easel, and a snapshot share of a page.
- An app that does not use Tinker.
