# The base of easel

Status: the person set this base on 2026-12-08. It is the top document of easel. The
[north star](northstar.md) stays: it is the recipe for delivery. The words come from
[glossary.md](glossary.md). "Words that change" lists the terms that get a new meaning.

## What easel is

easel is a small set of checked primitives. An agent composes them into the design site of one
Tinker app. Each frame of that site shows the real code of the app.

The person on 2026-12-08: "we aim it to be primitive so agent can build supportive tooling for
project, in this case, more of canvas oriented tooling". The form can be general. The start is
specific: the discovery and delivery flow of product design. A person talks to easel in these terms:
design system, composition rule, Atomic Design, exploration.

## Why

1. Agents write the code. The person reads, comments, accepts and decides.
2. So the person needs a place that shows the work in design terms, and lets the person point at
   one part of it.
3. That place must show the real code. A second world drifts from the code. The person: "Figma is
   too svg and doop is too html".
4. Each project and each phase needs a different place. Discovery compares options. Delivery shows
   each state of a screen. A design system needs a reference. One fixed product cannot be all of these.
5. So easel gives primitives, and an agent builds the place. An agent writes a page in minutes.
6. An agent builds well only what a check refuses fast. So each primitive is checked code.

### The evidence: create made its own tools

The mission `design-from-app` of create draws the app on a Doop canvas from the code. Measured on
2026-12-08 at create `407e639d`:

| What create made                                             | Size        | The easel primitive that replaces it |
| ------------------------------------------------------------ | ----------- | ------------------------------------ |
| `apps/app/tests/specimens/`: a fake world, states, a capture | 8,531 lines | case, frame                          |
| `scripts/canvas/`: the programs that draw on Doop            | 414 files   | page, canvas                         |
| `tests/specimens/notes.ts`: notes that stay on their element | 370 lines   | annotation                           |
| `src/ui/**/*.md`: the specs of the items and of the layers   | 46 files    | behavior record                      |

After each change of the code, an agent runs the specimens and sets the HTML of each Doop frame
again. That loop is the cost of two worlds. easel removes the loop: the page shows the code.

## The test for a primitive

easel offers a thing as a primitive only when both of these are true:

1. A page cannot do it alone. It needs a power below the page: mount app code apart from the app,
   read `tinker.graph`, keep what a person wrote, or show many frames at speed.
2. It is first-class (the person, 2026-11-28): the cost to write it is small, a wrong use fails at
   once, a query gives its content, and it ties to the other primitives.

All other things are recipes. A recipe is a set of pages that an agent writes from the primitives.
easel can give a recipe as a start template, as fumadocs gives its layouts.

## The primitives

| Primitive       | What it is                                                                                  | The power below the page                                                          | State on 2026-12-08                          |
| --------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------- |
| page            | A TSX file in `design/pages/`. Its path is its route. Its folder gives the menu.            | easel makes the page tree from the files.                                         | new                                          |
| frame           | One item, view or route of the app, with one case, at one width.                            | It mounts code of `src` apart from the app. easel gives each answer.              | exists for a route of a copy                 |
| case            | One named input: the args of an item, or the answers, presets, clock and clicks of a route. | The base answer comes from the contract. A wrong value fails the check.           | exists for a route; new for an item          |
| canvas          | A surface that places its children, with zoom and pan.                                      | Speed: it starts few frames at a time, and only the frames near the view.         | exists as one fixed page                     |
| reader          | A query of the facts of the code: props, states, moves, look values, uses of an item.       | It reads `tinker.graph` and the code, and runs the code with each exit forced.    | in parts; uses of an item wait (tinkered#91) |
| annotation      | What a person says on one element or one state: a comment, a request, a verdict.            | A stable element id, and a store.                                                 | exists; a verdict is new                     |
| behavior record | The states, the moves, the hidden behavior and the rules of one item, as typed data.        | The check ties each state to a case, and each rule to a test.                     | new; create has it as `.md` files            |
| option          | A named set of changed files of the app. A frame shows the app with them.                   | One server gives a module graph for each option. A check runs on the merged tree. | new; the embed has one whole copy            |

## How the primitives fit

The model is that of a docs tool such as fumadocs or Nextra: an agent writes components, pages, and
the content of the pages.

| Layer   | fumadocs                       | Storybook                         | easel                                                 |
| ------- | ------------------------------ | --------------------------------- | ----------------------------------------------------- |
| Content | MDX files and `meta.json`      | a story: a component and its args | a page, a case, a behavior record                     |
| Core    | `loader()` gives the page tree | the index of stories              | page tree, case answers, readers, annotations         |
| UI      | layouts and MDX components     | doc blocks: Canvas, Controls      | frame, canvas, the site shell, in the look of the app |
| Truth   | the text of the page           | the args that a person writes     | the code of the app                                   |

## Why Tinker

Other tools do not work on the code of the app, so each has two worlds. Tinker holds the frontend,
the backend and the wire between them, with tests and a lint in one CLI. These facts of Tinker
remove the common problems:

| The common problem of a design tool                         | The Tinker fact that removes it                                                       |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| A person writes a fake server for each story.               | A contract has an output schema. easel makes the base answer and checks each variant. |
| Nobody knows all states of a screen.                        | The answer kinds and the exits are named and finite. A test must reach each one.      |
| A component hides state or a fetch, and does not run alone. | The lint refuses `useState` and `fetch` in a page. A frame is a view and a scope.     |
| The docs of a component drift.                              | `tinker.graph` lists each view with its reads and runs. A reader gets the facts.      |
| The design files have no check.                             | A page is Tinker code. `tinker check` and its outside stages check it.                |

The cost: easel serves only Tinker apps, and follows the versions of Tinker. The person accepted
this on 2026-12-04 and on 2026-12-08: "we will only serve tinker project".

## The form of the outcome

The design part of an app is a folder tree, as the content of a docs site. The agent makes the pages
that the project needs. A page can be a canvas, or a document such as the reference of the design system.

```text
design/
  pages/
    index.tsx              the map of the site
    system/                the design system, by layer
      look/                the look values
      atoms/button.tsx     one item: each state in a frame, its behavior, its rules
      molecules/
      organisms/
      templates/
      rules.tsx            the composition rules: must, may, must not
    screens/admin/
      states.tsx           a canvas: one frame for each state of the screen
      check.tsx            the counter-check with what was given
      options.tsx          the compare grid: `src` and each option, state by state
  options/
    place/                 only the changed files, at their paths from the repo root
      option.json          the start version of each file, `from`, `removed`
      apps/app/src/admin/contract.ts
      apps/app/src/admin/admin.tsx
      packages/i18n/src/messages/app/admin.vi.ts
  cases/  fixtures/        the answers (exist today)
```

## The first recipe: the design system by layer

The person on 2026-12-08: the recipe "might follow whats the doop rebuild for create is doing, atomic
based and growing to feature to counter check what's given, behavior documented". The source is
`apps/app/src/ui/layers.md` of create (`8b4e77f5`).

| Step of create                                                                   | The same step on easel                                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Layers: look values, atoms, molecules, organisms, templates, pages               | The folders of `design/pages/system/`                                           |
| An item uses only the layers below it                                            | A reader gives the uses of an item. The check fails on a use of a higher layer. |
| Each layer has its own review: states, slots, data states, must / may / must not | The page of a layer shows only what that review needs                           |
| Each item has a spec: anatomy, states, moves, hidden behavior, rules             | The behavior record. Each state has a frame.                                    |
| A page is a template with real data, from a specimen                             | A frame of the route with a case                                                |
| A review file says ok or wrong for each frame, against the given screen          | The counter-check page: the new frame beside the given one, with a verdict      |
| A note shows "read again" after a change of its component                        | An annotation knows the commit that the person read                             |

The site grows from the look values up to a feature. At the feature, the counter-check compares the
result with what was given: the live screen, an old design, or a requirement. A difference is either
intended or a mistake. The person decides which.

## Exploration: the option

The person on 2026-12-08: "Focus much more on exploration because that'll cause the complexity. You
said rendering off src, and that's where the breakpoint is. Some changes are not simply just styling
changed".

### Where a frame from `src` stops

A frame from `src` shows only what is. An option is not in `src`, and easel must not write to `src`.
A person compares 2 or 3 options at one time, so one copy of the frontend is not sufficient. Most
options change more than the look:

| Class of change | Example                                          | How a frame shows it                                                |
| --------------- | ------------------------------------------------ | ------------------------------------------------------------------- |
| look            | a look value, a CSS rule                         | the changed file                                                    |
| composition     | other items, another order, another template     | the changed view                                                    |
| client state    | a new cell, a new state, a new move              | the changed cell and view, and a new case                           |
| data            | a new field, member or answer kind of a contract | the changed contract; easel makes the base answer from it           |
| place           | a new route, another way in or back              | the changed routes                                                  |
| server behavior | what an operation does, a rule over time         | not shown; an option gives only answers, and a model holds the rule |

### The option

An option is a named set of changed files in `design/options/<name>/`. Each file has the path that
it has from the root of the repo, because a change can be outside the app folder (a text of a shared
package). A frame with an option shows the app with these files in the place of the files of the
repo. All other files come from the repo.

1. An option holds only the changed files. So the option is the size of the change.
2. Each file of an option records the version of the `src` file that it started from. When `src`
   changes that file, the option is behind, and easel gives a 3-way merge.
3. Each page can show with each option. So a change of an atom shows on each screen that uses it.
4. easel makes the merged tree of an option and runs the types and `tinker check` on it. An option
   that the check refuses does not show.
5. A reader gives the changes of an option by class, from the graph of the merged tree and the
   graph of `src`. It also lists the server files that a changed contract breaks: the work that
   delivery owes when the person picks the option.
6. An option can start from another option (`from`), as a variant of a fixture does.
7. A pick gives a patch for `src`, which a person applies. A drop removes the folder.

The compare grid is a recipe: one row for each state, one column for `src`, for each option, and
for what was given. An empty cell shows that an option has no such state. The counter-check is the
same grid.

### Why an overlay

| Way                                  | Prior art                                               | Good                                     | Bad                                                                 |
| ------------------------------------ | ------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------- |
| A whole copy for each option         | git worktree, Onlook, the copy of the embed             | Any change. Simple.                      | N copies. Each copy is old soon. The change hides in a big tree.    |
| An overlay of changed files (picked) | Gatsby theme shadowing, Docusaurus swizzling, OverlayFS | Only the change. The rest follows `src`. | A changed file can be behind. One server must give N module graphs. |
| A tag in `src`                       | feature flags; `assets.libraryLook` of create           | One world.                               | Option code in production, and a cleanup (refused on 2026-12-04).   |
| A swap in the scope                  | dependency injection, a Tinker preset                   | No file copy.                            | A view that imports another view has no swap point.                 |

## Decisions of 2026-12-08

| Question              | The pick of the person                                                             |
| --------------------- | ---------------------------------------------------------------------------------- |
| Page format           | TSX. One rule set checks pages and app code.                                       |
| What a frame shows    | `src` itself, or `src` with one option. A picked option goes to `src` as a patch.  |
| Discovery             | Options of a screen are part of the first mission. Exploration gets the most care. |
| Behavior of an item   | A typed file beside the item, not a `.md` file.                                    |
| The hosted main easel | Only the snapshot share stays in the base, for a person with no checkout.          |
| The first recipe      | One screen, and the design system that it grows from, by layer.                    |

## What this base changes

| Earlier decision                                          | The change                                                                                            |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 2026-12-07: the easel repo is concluded.                  | The repo is open again for this base.                                                                 |
| 2026-11-26: no checked-in files as the store of a canvas. | Pages in files are the source. Options are pages side by side in one tree, so no branch is necessary. |
| 2026-12-04: a frame shows a copy of the frontend.         | A frame shows `src`, or `src` with an option. The whole copy goes away.                               |
| 2026-12-04: easel writes each element id into the copy.   | There is no copy to write to. The id of an element must come from the code at its transform.          |
| The embed: one fixed canvas at `/easel`.                  | The canvas and the frame are components that a page places. The fixed canvas is the default page.     |
| North star: a screen model, drift 0.                      | It stays as the delivery recipe. It is not the whole product.                                         |
| The hosted main easel: access, queue, store, MCP.         | It is not part of the base. It runs as it is.                                                         |

## Words that change

These terms of [glossary.md](glossary.md) get a new meaning in the design part. The glossary changes
in the same ship as the first code of this base.

| Term   | Meaning in the glossary now                             | Meaning in this base                               |
| ------ | ------------------------------------------------------- | -------------------------------------------------- |
| frame  | One HTML document on a canvas. Only an agent writes it. | One item, view or route of the app, with one case. |
| canvas | A plane with no edge that holds frames, in the store.   | A component of a page that places its children.    |
| case   | One named input of a screen.                            | One named input of an item or a route.             |
| page   | not a term                                              | A TSX file in `design/pages/`.                     |

"Look value" stays the term for a value of the look. Create calls it a token.

## Prior art

- fumadocs and Nextra: content files, a page tree made from folders, and UI components. easel uses this form.
- Storybook (CSF and doc blocks): a story is a component and its args, and a doc block reads the
  story. A person writes the args and the mock server. easel makes them from the contract.
- Atomic Design (Brad Frost): the layers. Create adds a border rule and a review focus to each layer.
- shadcn/ui registry: an item is code that the app owns. Create syncs its design system this way.
