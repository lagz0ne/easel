# Mission: site (easel serves the pages of a design part)

Lead: easel-10 (the session of the person, 2026-12-08). Accepted: 2026-12-08, the person: "The top of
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
- The person opens the site of create, sets one verdict, and confirms the first site.
- Live: the hosted easel does not change. `bun run smoke` passes.

## Touching

- `docs/base.md`, `tasks/site.md`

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
- [ ] T1 `SPEC-site.md`: the option, the page tree, the frame of an item, the case of an item, the
      behavior record, the verdict, the id of an element. The glossary changes in the same ship.
- [ ] T1b the option: the overlay in the Vite plugin, the merged tree, `easel option new|take|show|patch`.
- [ ] T2 page tree and site shell.
- [ ] T3 frame and case of an item, from `src`.
- [ ] T4 behavior record and its check.
- [ ] T5 layer reader and its check (reads the code; tinkered#91 has no `renders` edges yet).
- [ ] T6 the compare grid (counter-check and options) and the verdict.
- [ ] T7 the first site in create, with the lead of `design-from-app`.
