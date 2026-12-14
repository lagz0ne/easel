# Mission: site (easel serves the pages of a design part)

Lead: easel-10 (the session of the person, 2026-12-08), then the lead `easel/site` (2026-12-08). Accepted: 2026-12-08, the person: "The top of
the mission: accept", with "Discovery (options of a screen): in" and "Where the behavior of an item
lives: typed". The option checks: accepted 2026-12-08, the person: "The option checks of the mission:
accept". Done: -.

The base: [docs/base.md](../docs/base.md). The person on 2026-12-08: "Focus much more on exploration
because that'll cause the complexity. You said rendering off src, and that's where the breakpoint is.
Some changes are not simply just styling changed".

## Mission

An agent in a Tinker app writes pages in `design/pages/`, and easel serves them as a site where each
frame shows the code of `src`, or `src` with one option. A person compares options of a screen that
change more than the look. The first site is the design system of create by layer, from the look
values up to the screen Admin, with the behavior of each item, a counter-check and 2 options.

## Success

- Option: `design/options/<name>/` holds only changed files. One page shows one state of the screen
  Admin in 3 columns at the same time: `src`, an option that changes the composition, and an option
  that changes a contract and a cell. `git status` shows no change in `src`.
- Follows `src`: an edit of a `src` file that no option changes shows in each column in less than 3 s.
  An edit of a `src` file that an option changes gives one finding "behind" for that option, with its fix.
- Changes by class: `easel option show <name>` lists the changes as look, composition, client state,
  data and place, and the server files that a changed contract breaks.
- Pick and drop: `easel option patch <name>` gives a patch that `git apply -3` accepts on `src`. A
  drop removes the folder, and no page fails.
- Page tree: a new file `design/pages/a/b.tsx` shows at `/easel/a/b` and in the menu, with no change
  of a config. A page with an error gives one finding, and the other pages open.
- Frame of an item: a page places a frame of one item of `src/ui` with args, and a frame of one route
  with a case. Both show `src`, with no copy. An edit in `src` shows in less than 3 s.
- Fails at once: a frame that names no case, or args that do not match the props of the item, gives
  one line with its fix in `tinker check`.
- Behavior: the page of an item shows each state in a frame, the moves, the hidden behavior and the
  rules. A state with no case fails the check. A case with no state fails the check.
- Layers: the check fails when an item uses an item of a higher layer.
- Counter-check: the page `screens/admin/check` shows, for each state, the frame from `src` beside
  what was given. A person sets ok or wrong on a state. The verdict shows "read again" after a change
  of the code of that state.
- The first site: create has the pages of 1 look page, 3 atoms, 2 molecules, 2 organisms, the template
  `ListPage` and the screen Admin. No page uses `tests/specimens` or `scripts/canvas` of create.
- The embed works as before: `scripts/embed-check.sh` passes, and its canvas is the default page.
- Canvas (the person, 2026-12-09: "Go with A · one canvas, sections"): the site is one canvas, with a section for
  each folder of `design/pages`. A tap on the menu moves the camera, and no page loads again. Behavior and compare show
  as frames, arrows and pins, not as text.
- Review on a phone (the person, 2026-12-09: "fix the speed before I confirm: build the review site"): `easel review
build` makes the site, each frame as hashed bundles, and `easel review serve` serves it. Through
  `preview.vibea.dev`, with 100 ms more latency, the median page switch is less than 1 s (the dev site: 2.7 s).
  A verdict set there goes to `design/verdicts.json`.

## Nono

- Not in: a run of the server for an option. Back when answers are not sufficient to judge an option.
- Not in: an option that changes the schema of a database. Back when an option must keep data.
- Not in: MDX pages. Back when a person writes pages by hand.
- Not in: a change of the hosted main easel. Back when the snapshot share must show a page.
- Not in: all items of create. Back when the person accepts the first site.
- Not in: an app that does not use Tinker. Back when the person names such an app.
- Must not: write to `src` of an app.
- Must not: change a file of create outside `apps/app/design/` without the yes of its lead.
- Must not: use Doop as a source. Doop frames are only "what was given" in a counter-check.

## Verify

- `offload --timeout 5min -- bun run check:plain` prints `tinker check: OK`.
- `offload -- scripts/embed-check.sh` passes on the design part of create, and opens each page of the site.
- A test adds a page file, and reads it in the page tree. A test gives a wrong arg, and gets the finding.
- `bun ~/work/tmp/2026-12-08-site-land/review-speed.ts https://preview.vibea.dev/ easel-review <out.json>` exits 0.
- The person opens the site of create, sets one verdict, and confirms the first site.
- Live: the hosted easel does not change. `bun run smoke` passes.

## Touching

- `docs/base.md`, `tasks/site.md`, `docs/handoff/site.md`, `SPEC-site.md`, `docs/glossary.md`
- `src/embed/option.server.ts`, `src/embed/vite.server.ts`, `src/embed/walk.server.ts`, `src/embed/site*`,
  `src/embed/layers.ts`, `scripts/embed-pack.sh`, `src/cli/option*.ts`,
  `src/cli/design.ts`, `cmds/easel.ts`, `tests/embed-option.test.ts`, `tests/embed-site.test.ts`,
  `tests/browser/embed-site.test.tsx`, `tests/cli-option*.test.ts`, `src/embed/verdict*.ts`, `src/embed/review*`,
  `src/cli/review.ts`, `tests/embed-review.test.ts`, `docs/embed-guide.md`, `src/embed/frame.tsx`,
  `cmds/site-css.ts`, `docs/statecharts/models/site/`, `docs/statecharts/site-canvas.md`, `docs/statecharts/charts.tsv`,
  `docs/statecharts/README.md`, `docs/statecharts/site-snapshot.md`, `tests/embed-verdict.test.ts`,
  `tests/browser/embed-verdict*`

## Plan

- [x] T0 proof of the option (2026-12-08, `~/work/tmp/2026-12-08-easel-option-spike/NOTES.md`): each of
      the 5 criteria passed on a plain React app with a zod contract, with the Vite of easel. One server
      shows `src` and 2 options side by side. An option that adds a field to a contract shows the base
      answer with that field. An edit of `src` shows in each frame in less than 1 s with no reload. A
      file that is behind gives one finding with its merge result. The types on the merged tree name
      the server file that the changed contract breaks. Not proven: a Tinker app, the size of create,
      a route that only an option has, the id of an element.
- [x] T0b the same proof on create (2026-12-08, `~/work/tmp/2026-12-08-easel-option-create/NOTES.md`,
      create 96bb148e): each of the 4 criteria passed. The screen Admin shows from `src` with no copy,
      with the answers of the embed. The option `place` (4 files: the contract, the view, the organism
      `PeopleTable`, its fixture) shows beside it in one server, and `src` has no change. An edit of
      `src` shows in both frames in 1.1 s. The types of the merged tree give 10 errors in 6 files, none
      in a file of the option: `cmds/server.ts` and 5 test files, the work that delivery owes.
      Findings for T1 and T1b: a frame from `src` has no element id and no view mark (F2); the graph
      does not show a change of a contract field (F3); a new text key is in `packages/i18n`, so the
      root of an option is the repo, not the app folder (F4); the plugin needs `design` apart from
      `copy`, and one answers module for each option (F5). Not proven: N options at the size of create.
- [x] T0c each finding of T0b has a proven fix, and each "not proven" item of T0 and T0b is proven
      (2026-12-08, the same folder, create 96bb148e, 4 options: `place`, `place-sorted`, `audit`,
      `no-refused`). The proof code is the model for T1b: `create/apps/app/design/overlay.ts`,
      `ids.ts`, `option-show.ts`, `vite.config.ts`; results in `NOTES.md`.
  - Element id (F2): the plugin makes it at its transform, from the view id, the tag, the static
    class and the count of equal elements before it. 60 ids in the Admin frame; each one is equal in
    `src` and in each option; the id of an `h1` stays after a wrap in a `div`.
  - Root (F4): the paths of an option are from the repo root. `place` adds a text key in
    `packages/i18n`, and its frame shows the text.
  - Reader (F3): the changes by class come from the files and from the JSON schema of each contract
    member: `+ admin.list output<list>.people[].place:string`. For views and operations, the graph
    stage of `tinker check` on the merged tree gives the change: `view src/admin/refused.tsx#Refused:
in tinker.graph, not in the code`.
  - Fixture (the error that was not exact): `easel fixture check` on the merged tree gives
    `design/fixtures/admin.ts:12 easel/answer admin.list three people.0.place Invalid input`.
  - Plugin (F5): `design` apart from `copy`; one answers module for each option, with the cases and
    fixtures that only the option has; a watcher on `design/options` that invalidates the modules of
    the option on add and unlink; a new file behind an alias resolves in the option.
  - `from`: `place-sorted` has 1 file on top of `place`. A removed file: `no-refused`; an import of
    it gives `easel/option-removed` with the option, the file and the importer.
  - A route that only an option has: `audit` shows `/_admin/audit`; `src` shows "no such page".
  - Size: 5 frames of the Admin screen (`src` and 4 options) load in 2.5 s, 250 requests each; the
    Vite server holds 659 MB.
  - Checks on the merged trees (offload): types give 6 owed files for `place` and `place-sorted`,
    0 for the others, none in an option file; the lint of the app gives 0 findings on the option
    files; `tinker check --no-tests` on `audit` is clean (tsc, lint, rules of 611 files, graph, budget).
  - Behind on create: a change of `src/admin/contract.ts` gives one `easel/behind` line, and the
    3-way merge is clean.
  - Still open: an id for two equal elements changes when one more comes before them; the size with
    10 or more options; a file of an option `from` another is not checked for "behind" its parent.
- [x] T1 `SPEC-site.md` (2026-12-08): the option (as T0c proved it), the page tree, the frame of an item, the case
      of an item, the behavior record, the verdict, the id of an element. The glossary changes in the
      same ship.
- [x] T1b the option in easel: the overlay and the id in the Vite plugin (`design` apart from `copy`),
      the merged tree, `easel option new|take|show|check|merge|patch` (2026-12-08: febfe62 to 1af9af6; on create
      each of the 4 options checks OK, and `scripts/embed-check.sh` passes).
- [x] T2 page tree and site shell (2ecfabd): a `.tsx` file in `design/pages` is a page at `/easel/<path>`; the menu sorts by `meta.order`, then by name; a page that fails gives one finding, and the other pages open.
- [x] T3 frame and case of an item, from `src` (6b4d345, c2ce777): `<Frame route case option width>` and `<Frame item args width>` from `easel/frame`; `design/easel-env.d.ts` gives `tsc` the names of the cases and options; `design/preview.tsx` wraps an item; `easel check` (stage bin `easel-check`) gives one finding for a wrong case, option or args. Proof on the create copy: `~/work/tmp/site-t3-easel-check-create.log`.
- [x] T4 behavior record and its check: `<Item>.behavior.ts` is an object that `satisfies BehaviorRecord<typeof Item, states>` (no helper function: `tinker/plain`); `<Frame of state>` and `<Behavior of>` from `easel/frame`; `easel check` gives `easel/behavior` (tsc) and `easel/behavior-test`.
- [x] T5 layer reader and its check (reads the imports; tinkered#91 has no `renders` edges yet): the layer of an item is its folder in `src/ui/`; `easel check` gives `easel/layer` for a use of a higher layer. On the create copy: 74 imports in the layers, 0 findings; an atom that imports an organism gives one line (`~/work/tmp/site-t5-layer-proof.log`).
- [x] T6 the compare grid (counter-check and options) and the verdict: `<Compare rows columns>` puts states in rows and `src`, options and `design/given/` in columns; `ok` or `wrong` goes to `design/verdicts.json` over the HMR channel; a change of a file that the `src` frame loaded shows "read again". Proof on the create copy: `~/work/tmp/site-t6a-compare.png`, `~/work/tmp/site-t6b-verdict-proof.log`.
- [x] T7 the first site in create (create bba3e200, task T1317; on a clean clone: `easel check: OK`, 12 pages, 37 frames, 0 findings). Done in the copy `~/work/tmp/2026-12-08-easel-option-create/create/apps/app/design/pages/` (12 pages: Look, 3 atoms, 2 molecules, 2 organisms, ListPage, Admin with check and options; `easel check: OK`; `~/work/tmp/site-t7-pages.json`). Landing in `~/dev/create` waits on the person (road leg ask-create): the lead of create/design-from-app is closed. Before it, agree with the lead of `create/design-from-app`
      (`mission send`): the folder `apps/app/design/`, and typed behavior files in place of the `.md`
      files of `src/ui`.
- [x] T8 the review site (211cc05; the CSS of the item frames 60888c4): `easel review build` builds the site shell and, for `src` and each option, the app with its route and
      item frames (hashed files under `design/.easel/review/`); `easel review serve` serves them, the given files, and the
      verdict and code over HTTP (the code from the build manifest); `verdict.ts` uses HTTP when no HMR channel is there.
      Check: `review-speed.ts` (Verify) exits 0 on the build of create.
- [x] T9 the look of shadcn/ui (719a71c) (the person 2026-12-09: "make use of shadcn and its styling", "as well as their composition
      rules"): the site shell and the parts of `easel/frame` are made of parts with the composition of shadcn/ui
      (`Sidebar`, `SidebarMenu`, `SidebarInset`, `Card`, `Table`, `Badge`, `Button`, `data-slot`) in
      `src/embed/site-ui.tsx`, with the dark neutral tokens of shadcn/ui. Their CSS is compiled one time with Tailwind into
      `src/embed/site-css.ts` (`bun cmds/site-css.ts`); a test fails when it is not current. On a phone the sidebar is a
      sheet. No new dependency of the app. Check: the screenshots of the review site of create at 390 px and 1280 px.
- [ ] T10 the canvas of the site (the person 2026-12-09: "the goal here is canvas as primitives", then "Go with A · one
      canvas, sections"; SPEC-site.md rules 39 to 46). The page switch was the slow part: with the CPU 4 times slower,
      the median switch was 1.5 s (warm) and 2.9 s (cold), because each page starts its frames again.
  - [x] T10a (916b5d5, graph 6f3d072) the chart `site-canvas` and its model `SiteCanvas.tla`. Check: `scripts/statecharts.sh --check site-canvas`.
  - [x] T10b (f054c34) the canvas: each page is a board, each top folder a section; pan, zoom and pinch; the menu and the address
        move the camera; frames go live at rest, in view, at 30% or more, the centre first, one at a time. Check: the
        browser tests of each rule of the chart; `review-speed-cpu.ts` gives a median from a tap to a painted frame
        under 1 s.
  - [x] T10c (9959f1f) the behavior as a drawing (the person 2026-12-14: "Go on"; SPEC-site.md rules 53 to 56): a frame for each state, an arrow for each move, a pin for each rule; the compare
        grid with a verdict pin on each row. Check: browser tests; screenshots at 390 px and 1280 px.
  - [x] T10d (83712ad, 29de8f7) the snapshot of a frame (the person 2026-12-09: "Go with A · HTML snapshot per frame"; SPEC-site.md rules
        47 to 52; chart `site-snapshot`). In a review build a frame shows its HTML snapshot, and its app starts only
        after a tap. After a frame with no snapshot paints, the site sends its snapshot, and the review server keeps
        it with the build. The verdict code comes from the files that the snapshot keeps. Check:
        `scripts/statecharts.sh --check site-snapshot`; the browser tests and the server tests of each rule; on the
        review build of create, with the CPU 4 times slower, the median from a menu tap to a shown frame is under
        300 ms.
  - [x] T10e (create 4697677b2 pack 4c3c819; e7c2872 review build goes on past a refused option, create 5960f1f2b pack e7c2872, task T1694) the land in create (the pack, with the yes of the lead of `create/design-from-app`), and the person
        confirms on the phone.
