# Spec delta: `embed`, easel in the design part of a Tinker app

Status: draft of 2026-12-04. Mission: [tasks/embed.md](tasks/embed.md) (accepted 2026-12-04).
Proof of the way: `~/work/tmp/2026-12-04-embed-poc/NOTES.md` (P1 to P6 pass). Research:
`~/work/tmp/2026-12-04-embed-tinker-research/REPORT.md`.

## Objective

The person on 2026-12-04: "instead of an embedded design tool, we became a design tool for tinkered
system". "easel will LIVE along the code, on to the design part, sharing the same repo, not the other
way around". The copy of the frontend: "it just be setup to NOT making mess to production code". The
tooling: "we own the whole process and tooling ... adding a plugin to make sure our life is much
easier". The answers: "B but that will be compounded. And we'll need a tooling to create and manage
fixture surely". The remote way: "A now (snapshot push), B later". The picture: snapdom, "we don't
really care about actual screenshot, we care about our current".

After this delta:

- a developer of a Tinker app runs easel in `<app>/design/`, on a copy of the frontend;
- each element of a frame has a name: its view and its element id;
- the answers of a frame come from the contracts of the app, in layers;
- an accepted design goes back to `src` as a patch, and easel never writes to `src`;
- the frames of the copy go to the main easel as snapshots, and requests come back by element id.

## Words of this spec

- **design part:** the folder `<app>/design/` of the app repo. easel owns it.
- **copy:** `design/copy/`, a copy of the frontend of the app at a base commit.
- **base:** the commit of `src` that the copy started from, in `design/base.json`.
- **element id:** the value of `data-easel-id` on a host JSX element of the copy. It is written into
  the copy one time, and it stays when the element moves.
- **view id:** `<file>#<declaration>`, as in the `view` lines of `tinker.graph`.
- **answer:** the value that the capsule gives for one contract member (a run or a watch).
- **layer:** a base, a variant or a case. A variant changes a base or another variant. A case picks a
  variant for each member of one screen.
- **runner:** the easel process in the design part. It talks to the main easel as a member.
- **snapshot:** the HTML of a frame with its CSS and fonts inline and its element ids, made by snapdom.

## Prior art

- Onlook and Builder Fusion design on a git copy and send the change back as a pull request. easel
  keeps the copy in the repo and sends a patch with a 3-way apply, as copier and cruft update a copy.
- Lovable (`lovable-tagger`) writes a stable id on each JSX element. LocatorJS and
  react-dev-inspector write `file:line`, which moves with each edit. easel writes the id into the copy.
- FactoryBot traits and fishery give a base value and named changes that compound. graphql-tools
  mocks a value from the schema, then overrides by field. easel makes the base from the contract.
- Percy and Chromatic send DOM snapshots to a server for review. easel sends snapdom snapshots.
- ESLint and Babel: one host walks the code, and plugins give visitors. easel adds to `tinker`
  through the outside stages of `tinker.json` (ADR 0179), and asks Tinker for `tinker graph --json`
  and `renders{}` edges (lagz0ne/tinkered#91).

## The decisions

### The design part

1. All files of easel in the app repo are in `design/`: `copy/`, `base.json`, `fixtures/`,
   `annotations.json`, `vite.config.ts`, and `.easel/` (the local data, not in git).
2. `easel copy` copies the frontend paths of `easel.config.ts` (default: `src`, `tinker`, the entry
   and `index.html` of the client) and writes the base. It refuses when the copy has changes that no
   patch holds.
3. `easel patch` makes a temporary worktree at the base, puts the copy in it, takes out each
   `data-easel-id`, and writes `design/out.patch` from `git diff`. `git apply -3` applies it to a
   later `src`. A conflict shows as a conflict. easel never writes to `src` (POC P1).

### Names

4. `easel ids` writes `data-easel-id="<8 hex>"` on each host JSX element of the copy that has none.
   A second run adds none (POC: 1,209 elements in 73 files).
5. The Vite plugin adds `data-easel-view="<view id>"` to each element with an id, at build time only.
6. `easel next` gives the element id, its view id from the code of the copy, and the cells and ops of that
   view from its `tinker.graph` line. A view with no line reads and runs nothing, so it has none (the person,
   2026-12-05: "Pick D"; Tinker writes no line for such a view, lagz0ne/tinkered#91 A6).

### The plugin and the capsule

7. `design/vite.config.ts` uses the app's own Vite plugins, then the easel plugin. The plugin installs
   the capsule as the first capsule of the client entry, drops the early `/rpc` socket of
   `index.html`, and closes each `/rpc` upgrade. A socket that waits blocks the HMR socket of Vite.
8. The answers come through the wire of Tinker, not through a hook. The plugin gives each import of
   `@tinkered/bun/client` in the copy the easel wire: a `ws.client` capsule with the same exports
   (`call`, `watch`). The wire answers each address from the case of the frame. The rpc capsules of
   the app stay as they are, so their check of each value against the contract runs too. An address
   with no answer gets the reply `{ ok: false, kind: "missing", payload: { easel: "no-answer",
address } }`. Prior art: MSW and Apollo `MockedProvider` answer at the network link, not in the
   code of the app. (Changed on 2026-12-04 by the lead: the POC run hook did not see watches.)
9. Watches (`remoteData`) get their answers from the same wire: `watch` pushes the answer one time
   and holds until the signal stops. The governance capsule `easel.stage` only records each run.

### Answers in layers

10. The base of a member comes from `api.contracts[address].output`: one valid value, the same for
    each run (a seed from the address).
11. A fixture file `design/fixtures/<area>.ts` exports `fixtures(api, { "<address>": { <variant>:
{ from?: "<variant>", set: (value) => value } } })`. A variant starts from the base, or from
    another variant (`from`), so layers compound.
12. A case file `design/cases/<screen>.ts` names a route, and a variant for each member that the
    screen runs or watches. For a member that the screen asks with more than one input, the case
    gives a list of rules `[{ when: { id: "c2" }, use: "<variant>" }, { use: "<variant>" }]`. The
    first rule whose `when` is a part of the input wins. A rule with no `when` matches each input.
    No match gives the base. Prior art: MSW and WireMock match a request on a part of its body.
    (Gap 5 of create-design, 2026-12-04.)
13. Each layer is checked against the contract at load and by `easel fixture check`. A bad value gives
    one line: `<file>:<line> easel/answer <address> <path> <message>`, then its fix.

### The canvas

14. The Vite plugin serves the canvas page at `/easel`, and the Vite server of the app compiles it. Its
    data is in `design/.easel/`. The canvas and the frames have one origin. Prior art: the manager of
    Storybook, Ladle and Histoire, beside a preview that the builder of the app compiles. A local easel
    server behind `/easel` is not used: the live easel has no base path, and it keeps a frame as a
    document, not as a route of an app.
15. A frame is an iframe of the copy at its route with `?easel-case=<case>`. The capsule reads the
    case from the URL and keeps it in `window.name`. A full page load in the frame (a sign-in redirect) keeps the
    case, so the frame never takes the answers of another case. An edit in the copy shows in less than 3 s, with
    no reload (POC: HMR).
16. The look check of a frame uses the design tokens of the app, not the look of easel.

### Annotations

17. An annotation keeps `{ id, view, base, text }`. `easel check`, an outside stage in `tinker.json`,
    gives `easel/annotation-moved` when the view of the id changed, and `easel/annotation-gone` when
    no element has the id (POC P4).

### Remote

18. Each frame of a case makes its own snapshot when its page is quiet (800 ms with no change), and
    again after each change: a copy of the DOM with no scripts, the rules of its own style sheets
    inline, and its easel ids. It also records the box of each easel id. It sends both to the
    plugin over the HMR channel of Vite (`easel:snapshot`), with no `fetch` in the page (rule
    `tinker/one-wire`). The plugin puts each asset of the dev server inline as a data URL, adds
    `<meta name="easel-base">`, and writes `design/.easel/snapshots/<case>@<W>x<H>.html` and `.json`.
    The way of POC P5 won over snapdom (P6): the same pixels, and no new dependency.
19. `easel push <canvas>` puts each snapshot that changed since `design/.easel/pushed.json` as a
    frame of its size, and keeps its frame id, version and hash there. A frame that a person
    deleted comes back as a new frame; a frame that a person changed gives `stale`.
20. `easel next` finds the box under the point of a request on a pushed frame (the smallest box
    that holds the point), and prints `the element: <id> in <view> (<case>@<size>, base <commit>)`.
    The view comes from the easel ids of `design/copy` now, so a moved element names its new view.
21. The runner only calls out, as `easel mcp` does. A request of a viewer waits for `easel agree`
    of an owner, as each request of a viewer does. A live relay from the main easel to the local
    Vite server (way B) is not in this delta.

### The package

22. easel installs in `node_modules` as a dev package. `easel` finds the design part from
    `easel.config.ts`. The start from `node_modules` is under 5 s (the spike binary starts in 6 s;
    the spike package took 33 s).

## Current behavior

- The stage app is userland code in the product repo (`cmds/stage.ts`, `design/*`). `easel stage put`
  bundles each screen with `Bun.build` and sends the modules in one socket message. A put of the
  i18n edit of create sends 14.5 MB, and 25 MB fails.
- The answers of a frame are hand-written call lists and fake servers (about 1,800 of 2,553 lines of
  the design folder of create).
- A request on a frame keeps an x,y point and no element id.

## New behavior, in 9 ships

1. T1 `easel copy` and `easel patch`, with the tests of P1.
2. T2 `easel ids` and the Vite plugin: the view stamp, the capsule in the entry, `/rpc` closed.
3. T3 answers from contracts: the base, variants, cases, runs and watches, the check at load.
4. T4 `easel fixture new <address>`, `easel fixture list <screen>`, `easel fixture check`.
5. T5 the canvas at `/easel` in the Vite server: the local server, frames for each screen and case,
   the look of the app.
6. T6 annotations and `easel check` as a stage in `tinker.json`.
7. T7 the package: `easel.config.ts`, the start under 5 s.
8. T8 `scripts/embed-check.sh`: each success check on a copy of create under `~/work/tmp`.
9. T9 `easel push` and the requests back by element id.

## Success criteria

The "Success" part of [tasks/embed.md](tasks/embed.md).

## Boundaries

- Always: easel writes only in `design/`. A patch goes to `src` only when a person applies it.
- Always: a fixture fails at load when it does not match its contract.
- Never: a call from the main easel into a dev machine (way B is out of this delta).
- Never: a change in the repo create before the create leads agree.

## Open questions

1. The base value: a small walker over `z.toJSONSchema` of easel, or `json-schema-faker`.
   Pick: the walker. A base must be the same at each run, and the walker has no dependency.
2. `easel push` from an agent with no open canvas: a headless browser (Playwright, which create
   has), or a push only from the canvas page. Decided: the frames make their snapshots when the
   canvas page is open (`agent-browser` for an agent), and `easel push` reads the files.
3. The `renders{}` edges and `tinker graph --json` (lagz0ne/tinkered#91). Pick: ask for them, and
   keep the walk up the DOM until they ship.

## Out of scope (deferred)

- A live relay from the main easel to the local Vite server (way B).
- Answers recorded from a real run.
- An app that does not use Tinker.
- A publish to a package registry.
