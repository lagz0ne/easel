# easel in your app: the integration guide

This guide puts easel in the design part of a Tinker app repo. Follow it from the top. An agent can
follow it with no other help. Each step has a check: do not go to the next step before the check passes.

easel gives you:

- a copy of the frontend in `design/copy/`, so a design edit never touches `src`;
- a canvas at `/easel` in a Vite dev server: one frame for each case and each width;
- answers for each frame from the contracts of the app, in layers, with no server and no fake server;
- a name on each element (an element id and its view), and annotations that stay on their element;
- a patch back to `src` (`design/out.patch`), that a person applies with `git apply -3`;
- snapshots of the frames on a canvas of the main easel, and requests that come back by element id.

## 1. Check that your app can use easel

Your app must have all of these. Check each one before you start.

| Need                                                          | How to check                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `@tinkered/core` 0.36.12 or later, before 0.38                | `jq -r .version node_modules/@tinkered/core/package.json`                 |
| The client talks to the server through `@tinkered/bun/client` | `grep -rn "@tinkered/bun/client" src tinker cmds` gives a line            |
| One client entry that makes the scope with `capsules: [`      | for example `cmds/browser.tsx`: `grep -n "capsules: \[" cmds/browser.tsx` |
| An `index.html` for that entry                                | for example `cmds/index.html`                                             |
| A current `tinker.graph` in the app folder                    | `bun x tinker check --no-tests` gives no finding (see below)              |
| React, Vite with `@vitejs/plugin-react`, and Bun              | `bun --version`; the app builds its client with Vite                      |

Run the app's own steps before `tinker check` first. For `create`, that is `bun scripts/embed-client.ts`
(its `check:plain` script shows them). `--no-tests` skips the tests of the app, which can need a database.

easel was proven on the app `create` with `vite-plus` (`vp`). A plain `vite` is not tested. If a
need is not there, stop and tell the person. Do not change `src` to make easel fit.

In this guide, **the app folder** is the folder of the app's `package.json`, for example `apps/app`
in a monorepo. Run each `easel` command in the app folder.

## 2. Install the package

easel is not on a package registry. Make the package from the easel repo, put the `.tgz` in the repo
of the app, then add it as a dev package by a relative path. An absolute path works only on your
machine: `offload` and CI fail with `failed to download easel@/home/...: ENOENT`.

1. Make the package. The script prints the path of the `.tgz`:

   ```sh
   ~/dev/easel/scripts/embed-pack.sh ~/work/tmp/easel-pack
   ```

2. In the app folder, copy it to `vendor/` and add it:

   ```sh
   mkdir -p vendor
   cp ~/work/tmp/easel-pack/easel-0.0.0-<sha>.tgz vendor/
   bun add -d ./vendor/easel-0.0.0-<sha>.tgz
   ```

   `package.json` must show `"easel": "./vendor/easel-0.0.0-<sha>.tgz"`. Commit the `.tgz`,
   `package.json` and the lockfile together. Remove the old `.tgz` when you add a new one.

3. Add these lines to the `.gitignore` of the app folder. All other files of `design/` go in git.

   ```text
   design/.easel/
   design/out.patch
   ```

Check: `./node_modules/.bin/easel --help` lists `easel copy`, and `node_modules/easel/README.md` is this guide.

In the design part, use `easel fixture` (singular). `easel fixtures` and `easel cases` in the help are
commands of the main easel.

To get a newer easel later, do steps 1 and 2 again, then start the dev server again (step 6).

## 3. Make the copy

1. Copy the frontend. Name the folders and files of the client: the source, the Tinker folder, the
   client entry and its `index.html`. For `create` it was:

   ```sh
   ./node_modules/.bin/easel copy src tinker cmds/browser.tsx cmds/index.html
   ```

   easel writes `design/copy/` and `design/base.json` (the commit of the copy and its paths).

2. Give each element its id:

   ```sh
   ./node_modules/.bin/easel ids
   ```

   easel writes `data-easel-id="<8 hex>"` on each host JSX element of the copy. A second run adds none.

Check: `grep -rc "data-easel-id" design/copy/src | grep -v ":0" | head` shows files, and `git status src`
shows no change.

3. Keep `design/` out of the checks of the app. The copy is a second copy of `src`, and the rules of
   the app do not apply to it. Without this step, `tinker check` lints `design/copy/` and fails.
   - Lint: in the app's `vite.config.ts`, add `ignorePatterns: ["design/**"]` to `lint`.
   - Types: the `include` of the app's `tsconfig.json` must not hold `design`.
   - Graph: `tinker.graph` gets a line `outside design files{n} lines{n}`. Run `bun x tinker graph --write`
     after each change in `design/`, and commit `tinker.graph` with it.

Check: the check of step 1 gives no finding again.

## 4. Write the Vite config of the design part

Write `design/vite.config.ts`. Start from this file of `create`, and change the four marked parts:

```ts
import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { easel } from "easel/vite";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: at("copy/cmds"),
  plugins: [easel({ app: at(".."), copy: at("copy"), entry: at("copy/cmds/browser.tsx") }), react()],
  resolve: { alias: { "~": at("copy/tinker"), "@": at("copy/src") } },
  server: {
    host: "127.0.0.1",
    port: 5288,
    strictPort: true,
    fs: { allow: [at(".."), at("../../../node_modules")] },
  },
});
```

1. `root`: the folder of the `index.html` in the copy.
2. `entry`: the client entry in the copy, the file with `capsules: [`.
3. `resolve.alias`: the aliases of the app's own Vite config, each one pointed into `copy/`.
4. `server.fs.allow`: the app folder, and the `node_modules` folder of the repo root in a monorepo.

Keep `host: "127.0.0.1"`. The dev server must not listen on a public address. Leave out the other
plugins of the app (for example a page guard) and its `/rpc` proxy: easel gives the answers.

Then write `design/tsconfig.json`, so the editor and `tsc` know the aliases in the design files:

```json
{
  "extends": "../tsconfig.json",
  "compilerOptions": { "paths": { "~/*": ["../tinker/*"], "@/*": ["../src/*"] } },
  "include": ["pieces", "fixtures", "cases"]
}
```

## 5. Write the answers: fixtures and cases

A frame gets each answer from layers. These are the words:

- **base:** easel makes one valid value from the output schema of a contract member. It is the same at
  each run. easel makes a base only for the members of an api that has a fixture file. A member with
  no fixture file gets the fault `missing`. So make a fixture file for each api that a screen uses,
  also when it has no variants.
- **variant:** a named change of the base, or of another variant (`from`). Variants compound.
- **fault:** a variant that fails the call, for example `{ fault: { kind: "refused" } }`.
- **case:** one screen at one route, with a variant for each member that the screen runs or watches.

### Fixtures

A fixture file is `design/fixtures/<area>.ts`. Make one for each rpc api of the contracts:

```sh
./node_modules/.bin/easel fixture new account --api @/accounts/contract#accountApi
```

Then add the variants:

```ts
import type { Fixture } from "easel/embed";

import { accountApi } from "@/accounts/contract";

export default {
  api: accountApi,
  answers: {
    "account.me": {
      lan: { set: () => ({ id: "p-lan", name: "Lan", email: "lan@example.com", mustChange: false, workspaces: [] }) },
      linh: { from: "lan", set: (me) => ({ ...me, id: "p-me", name: "Linh" }) },
      signedOut: { fault: { kind: "refused", payload: { signIn: true } } },
    },
  },
} satisfies Fixture<typeof accountApi>;
```

`easel fixture new` is for an rpc api only. For the cells of a `remoteData` board (a keyed watch), write
the file by hand: import the data cells that the app gives to `remoteData({ ... })`, put them in
`cells`, and use `BoardFixture`. The address of a board is `<cell>.ask`.

```ts
import type { BoardFixture } from "easel/embed";

import { lines, runs } from "@/runs/contract";

const cells = { runs, lines };

export default {
  cells,
  answers: {
    "runs.ask": {
      none: { set: () => [] },
      firstRun: { set: () => [{ id: "r1", n: 1, status: "idle" }] },
      twoRuns: { from: "firstRun", set: (list) => [...list, { id: "r2", n: 2, status: "running" }] },
    },
  },
} satisfies BoardFixture<typeof cells>;
```

Put data that more fixtures use (people, dates) in `design/pieces/<name>.ts`, and import it.

### Which members a case needs

`easel fixture check` does not know which members a route runs. Find them in 3 steps:

1. Read the loader of the route in the app (its page file) and name each member that it runs.
2. Make the case `strict: true`, and open the canvas (step 6).
3. The frame shows a bar with each member that the screen used and the case does not name (for
   example the members of the nav bar). Add each one to the case, with a fixture file if it has none.

For a signed-in member, give a token preset, or an `in` answer for the status member of the app. For
the sign-in page, give an `out` answer, and a `refused` fault for the member of the current person.

### Cases

A case file is `design/cases/<screen>.ts`. Its name is the name of the frame.

```ts
import { preset } from "@tinkered/core/testing";
import type { Case } from "easel/embed";

import { accountToken } from "@/accounts/session";

export default {
  route: "/projects/p1",
  strict: true,
  at: "2026-11-28T10:00:00Z",
  widths: ["1440x900", "390x844"],
  presets: [preset(accountToken, "stage")],
  act: [{ click: ".cards li:first-child button", on: "wide" }],
  answers: {
    "account.me": "linh",
    "project.read": [{ when: { id: "p2" }, use: "archived" }, { use: "taxi" }],
  },
} satisfies Case;
```

| Field     | What it does                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `route`   | the route of the app that the frame opens                                                                                                               |
| `answers` | for each address, a variant name, or a list of rules `{ when?, use }`: the first rule whose `when` is a part of the input wins; no match gives the base |
| `strict`  | the frame shows a bar with each member that the screen used and the case does not name                                                                  |
| `at`      | the clock of the frame (ISO time)                                                                                                                       |
| `widths`  | one frame for each size; the default is `1440x900` and `390x844`                                                                                        |
| `presets` | values of client cells, for example a session token                                                                                                     |
| `act`     | clicks after the start; `on: "phone"` is a width under 768 px                                                                                           |

Check:

```sh
./node_modules/.bin/easel fixture list
./node_modules/.bin/easel fixture check
```

`fixture check` exits 0. A bad answer gives one line `<file>:<line> easel/answer <address> <path> <message>`
and exit 1. Fix the variant, not the contract. After a contract change in `src`, the check names each
fixture that broke.

## 6. Open the canvas

1. In the app folder, start the dev server:

   ```sh
   bun --bun vp dev --config design/vite.config.ts
   ```

2. Open `http://127.0.0.1:5288/easel` (your port).

You see one frame for each case and width. The canvas starts 4 frames at a time, and only the frames
near the view. An edit in `design/copy/` shows in about 1 s, with no reload. A change in
`design/fixtures/`, `design/cases/` or `design/annotations.json` reloads the canvas.

Check, for each frame:

- The frame shows the screen, not the error page of the app.
- A strict case shows no bar of members that it does not name. If it does, add those addresses to the case.
- The browser console has no line with `fault: "missing"`. The app writes it as `rpc fault` or
  `remoteData fault`, with the address that has no answer.

## 7. Change the design, then send it back to `src`

1. Edit the files in `design/copy/`. Look at the result on the canvas.
2. Make the patch:

   ```sh
   ./node_modules/.bin/easel patch
   ```

   easel writes `design/out.patch`: the changes of the copy on its base commit, with no `data-easel-id`.

3. A person reads the patch. To accept it, run this in the repo root:

   ```sh
   git apply -3 <app folder>/design/out.patch
   ```

   A 3-way apply works on a later `src` too. A conflict shows as a conflict in the file.

4. Start the copy again from the new `src`: run `easel copy` with the same paths, then `easel ids`.
   `easel copy` refuses when the copy has changes that no patch holds. Make the patch first, or use
   `--force` to drop those changes.

easel never writes to `src`. Only a person, with `git apply`, does.

## 8. Annotations

Write a note on an element in `design/annotations.json`:

```json
[{ "id": "3f9a0c21", "view": "src/home/home.tsx#HomePage", "base": "<commit of base.json>", "text": "the title is too small on a phone" }]
```

The canvas draws an outline on each annotated element, with its note. To check the notes in
`tinker check`, add the stage to `tinker.json` of the app:

```json
{ "stages": ["easel-annotations"] }
```

The stage gives `easel/annotation-moved` when the view of an id changed, and `easel/annotation-gone`
when no element has the id. Each finding has one line and its fix. You can also run
`./node_modules/.bin/easel annotations check`.

To find the view of an element id, write its file and any name, then run `easel annotations check`. It
prints the right view, for example `is now src/home/home.tsx#CardBody`.

## 9. Check the look against the tokens of the app

Each frame saves a snapshot in `design/.easel/snapshots/<case>@<W>x<H>.html` while the canvas is open.
Judge the snapshots against the design tokens of the app:

```sh
./node_modules/.bin/easel tokens check design/.easel/snapshots/*.html --baseline
./node_modules/.bin/easel tokens check design/.easel/snapshots/*.html
```

The first run keeps the findings of today in `design/.easel/look-baseline.json`: the look of the app as
it is. Read them one time; they do not fail the check. After that, the check shows only new findings,
and exits 1 when there is one.

## 10. Review on the main easel (optional)

The main easel gets snapshots only. It never opens a path into your machine.

1. Sign in one time: `./node_modules/.bin/easel login https://easel.vibea.dev --name <your name>`. An owner
   approves the code.
2. Make a canvas one time: `./node_modules/.bin/easel canvas new <name>`. It prints the canvas key.
3. Open the canvas page of step 6, so that each frame saves its snapshot.
4. Send the changed snapshots: `./node_modules/.bin/easel push <canvas key>`. easel keeps the frame ids
   in `design/.easel/pushed.json`.
5. A person writes a request on a frame. An owner lets it start: `easel agree <canvas> <n>`.
6. Take the request: `./node_modules/.bin/easel next --canvas <canvas key>`. It prints the element under
   the point: `the element: <id> in <view> (<case>@<size>, base <commit>)`, and the cells and ops of
   that view from `tinker.graph`.
7. Do the change in `design/copy/`, then `easel resolve <claim> --text "<what changed>"`.

## 11. Pages: a design site with frames

A page is a `.tsx` file in `design/pages/`. It shows at `/easel/<path>`, with no restart.

The site shows `src` itself, so it needs no copy. Write `design/vite.config.ts` as in section 4, with
these changes:

```ts
export default defineConfig({
  root: at("../cmds"),
  plugins: [
    easel({ app: at(".."), design: at("."), root: at("../../.."), entry: at("../cmds/browser.tsx") }),
    react(),
  ],
  resolve: { alias: { "~": at("../tinker"), "@": at("../src") } },
  server: { host: "127.0.0.1", port: 5392, strictPort: true, fs: { allow: [at("../../..")] } },
});
```

- `root` of `easel()`: the root of the git repo. An option keeps each file at its path from this root.
- `root` of the config, `entry` and `resolve.alias`: point them into the app, not into `copy/`.

1. Write a page. Its default export is a component. It can also export `meta`:

   ```tsx
   import type { PageMeta } from "easel/embed";
   import { Frame } from "easel/frame";
   import { Badge } from "@/ui/Badge";

   export const meta = { title: "Admin", order: 1 } satisfies PageMeta;

   export default function AdminPage() {
     return (
       <>
         <Frame route="/_admin" case="admin" width={1440} />
         <Frame route="/_admin" case="admin" option="place" width={1024} />
         <Frame item={Badge} args={{ tone: "danger" }} width={320} />
       </>
     );
   }
   ```

   `design/pages/index.tsx` is the page at `/easel`. With no `index.tsx`, `/easel` stays the canvas.
   A folder gives a level of the menu. The menu sorts by `order`, then by name.

2. Put a frame of a route on a page: `<Frame route case width? height? option? />`. The case is a
   file name of `design/cases/`. The option is a folder name of `design/options/`. To make an option,
   run `./node_modules/.bin/easel option new <name>`. Then run `easel option take <name> <path>...` to
   copy files of `src` into it, and change the copies. `easel option --help` lists the other commands.
3. Put a frame of an item on a page: `<Frame item args width? height? />`. The item is an exported
   component of `src`. The args must fit its props, and must be JSON.
4. To give an item the look of the app, write `design/preview.tsx`. Its default export wraps each item:

   ```tsx
   import type { ReactNode } from "react";

   export default function Preview({ children }: { children: ReactNode }) {
     return <div className="app">{children}</div>;
   }
   ```

5. To show the behavior of an item, write `<Item>.behavior.ts` beside the item in `src/ui/`:

   ```ts
   import type { BehaviorRecord } from "easel/frame";
   import { Badge } from "./Badge";

   export default {
     item: Badge,
     states: {
       open: { args: { tone: "plain", label: "Open" } },
       late: { args: { tone: "danger", label: "Late" }, note: "past the due date" },
     },
     moves: [{ from: "open", to: "late", by: "the due date passes" }],
     hidden: ["a screen reader reads the tone"],
     rules: [{ must: "show the label", test: "tests/ui/badge.test.tsx#shows the label" }],
   } satisfies BehaviorRecord<typeof Badge, "open" | "late">;
   ```

   A page places `<Behavior of={record} />`: a frame for each state, the moves, the hidden behavior
   and the rules. `<Frame of={record} state="late" />` places one state.

6. Let `tsc` read the pages. easel writes `design/easel-env.d.ts` with the names of the cases and the
   options. Write `design/tsconfig.json`:

   ```json
   {
     "extends": "../tsconfig.json",
     "include": ["pages", "cases", "preview.tsx", "easel-env.d.ts"]
   }
   ```

   Add the declaration files of the app that the pages need. For example, `preview.tsx` imports the
   CSS of the app: add the `.d.ts` that declares CSS imports (in create: `"../cmds/css.d.ts"`). Without
   it, `easel check` gives `TS2882` for the import.

7. Check the pages:

   ```sh
   ./node_modules/.bin/easel check
   ```

   A frame with a case or an option that does not exist, or args that do not fit the item, gives one
   finding: `design/pages/<file>:<line> easel/design-types <message>`, then its fix. A page that
   `tsc` does not read gives a finding too. A record with a move to a state that it has not, or with a
   rule that names a test that does not exist, gives `easel/behavior` or `easel/behavior-test`. An item
   of `src/ui/<layer>/` that imports an item of a higher layer gives `easel/layer`. The layers, from
   low to high, are `tokens`, `atoms`, `molecules`, `organisms` and `templates`. The last line is `easel check: OK` or
   `easel check: <N> findings`. To run it in `tinker check`, add the stage `easel-check` to
   `tinker.json` of the app, as in section 8.

To put states beside each other, place a compare grid:

```tsx
<Compare
  rows={[{ name: "list", route: "/_admin", case: "admin" }]}
  columns={["src", "no-refused", "place", { given: "live" }]}
/>
```

Each row is a state: a route with a case, or a state of a behavior record (`rows={record}`). Each
column is `src`, an option, or what was given: the file `design/given/<name>/<state>.png` (also
`.jpg`, `.webp`, `.svg` or `.html`). A cell with no such file shows "no state".

Each row has the buttons `ok` and `wrong`. A click writes the verdict to `design/verdicts.json`. When
the code that the `src` frame of the state loads changes, the verdict shows "read again".

A page that does not load, or that throws, shows one finding in its place. The other pages open.

### Review on a phone

The dev site loads each frame as many small modules. Through a remote link, such as a phone on a
mobile network, a page switch then takes some seconds. For a review from far away, build the site:

1. Build the site:

   ```sh
   ./node_modules/.bin/easel review build
   ```

   It builds the shell of the site, and the app once for `src` and once for each option of
   `design/options/`, into `design/.easel/review/`. Each frame then loads a few hashed files, and the
   browser keeps them. An item frame shows an item of `src/ui` only.

2. Serve the build:

   ```sh
   ./node_modules/.bin/easel review serve --port 5394
   ```

   It serves the pages at `http://127.0.0.1:5394/easel`, with the given files and the verdicts. A
   click on `ok` or `wrong` writes `design/verdicts.json`, as on the dev site.

A review build does not follow an edit. Build again after an edit. The code of a verdict comes from the
files of the chunks that the frame loaded. It can differ from the code on the dev site, and then the
verdict shows "read again" there.

## 12. When something goes wrong

| What you see                                       | Cause and fix                                                                                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `easel: no "capsules: [" in <file>`                | `entry` in `design/vite.config.ts` is not the file that makes the client scope. Point it at that file.                                                     |
| A frame shows the error page of the app            | Open the frame alone (the `data-easel-src` of its iframe) and read the console. Usually a member has no answer: name it in the case.                       |
| `{ easel: "no-answer", address }` in the console   | The case names no variant for that address and no fixture has the address. Add a fixture or a rule.                                                        |
| `Failed to resolve` an alias                       | `resolve.alias` and `design/tsconfig.json` must have the aliases of the app, pointed into `copy/`.                                                         |
| `Failed to resolve` a package under `node_modules` | Add the root `node_modules` of the monorepo to `server.fs.allow`.                                                                                          |
| The HMR socket does not connect                    | The app opens an early `/rpc` socket. easel drops `window.earlyRpc` from `index.html` and closes each `/rpc` upgrade; keep `index.html` in the copy paths. |
| A new easel package changes nothing                | Stop the dev server and start it again. Open the canvas in a new browser session: the browser keeps old modules.                                           |
| `failed to download easel@/home/...: ENOENT`       | The `.tgz` was added by an absolute path. Do step 2 again with `vendor/` and a relative path.                                                              |
| `tinker check` fails on a file in `design/copy/`   | Keep `design/` out of the checks of the app (step 3, item 3).                                                                                              |
| `tinker/graph outside design`                      | Run `bun x tinker graph --write` and commit `tinker.graph`.                                                                                                |
| `easel copy` refuses                               | The copy has changes that no patch holds. Run `easel patch` first, or `easel copy ... --force`.                                                            |
| `@tinkered/core` 0.38 or later                     | easel accepts `>=0.36.12 <0.38`. Ask the easel lead for a new package.                                                                                     |

## 13. A start prompt for an agent in your repo

Give an agent this text, with the paths of your app:

```text
Put easel in the design part of the app in <app folder>. Follow node_modules/easel/README.md
(or ~/dev/easel/docs/embed-guide.md before the install) from step 1. Do each check before the next
step. Write cases for these screens: <list of routes and states>. Do not change src. Stop and tell me
when a need of step 1 is not there. At the end, show me the canvas at /easel and the output of
easel fixture check.
```
