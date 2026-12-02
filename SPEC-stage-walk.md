# SPEC delta: the walk and the compare view on the stage

Status: accepted. The person picked B on 2026-12-02: "Go with B · Walk player" (create-design L5b and
L5c4). Base: `SPEC-stage.md`, `SPEC-stage-requests.md`. Charts: [stage-walk](docs/statecharts/stage-walk.md),
[stage-walk-pin-off-stage](docs/statecharts/stage-walk-pin-off-stage.md).

## Need

The person, 2026-12-02: "need IA and prototyping", and "review each on most of those states, with
slightly different set of data". The stage shows each state of each screen as a frame. Two things are
missing:

1. **The walk (GD9).** A person clicks a link in a frame, and the stage shows the frame of the next
   screen. A pick in a frame shows the frame of the next state. Each move comes from the code.
2. **The compare (GD10).** A person sees one state in each data set (base, long, many) and each
   viewport (1280x800, 390x844) side by side.

## What is the same in each design

1. The frame runner tells the stage page about a link: a click on `a[href]` with a path posts
   `{ easel: stageMark, kind: "go", href }`. The frame does not follow the link.
2. Each screen of a StageApp can have a `path` (a route pattern, such as `/projects/$id/assets`). A stage
   member keeps it. A `$name` part of a pattern matches one part of the href. The query and the hash
   do not count. When two patterns match, the one with fewer `$` parts wins. Of the frames of that
   screen, the player shows the first one in the layout, for the role of the step.
3. A pick already exists (`waits`, `state`). After a pick, the page shows the frame of the new state.
4. A stage can hold more than one variant (a data set and a viewport):
   `easel stage put <canvas> --variants base,long,many-390x844` runs the stage app one time for each
   variant, with the env `EASEL_STAGE_VARIANT=<name>`. The product maps the name to its data and its
   viewport. The first variant keeps the plain key, and the canvas shows only it. Each other variant
   adds `@<name>` to the key: `lead.assets.shown@long`. A member keeps its variant.
5. A request on a frame keeps its frame key. A walk or a compare adds no new kind of request.

## Designs

- **A · Jump on the canvas.** A link moves the canvas to the target frame and outlines it. A chip
  "Back to <screen>" returns. The compare is a row of frames, one for each data set and viewport, under
  the frame of the base data. Cost: small. Risk: the canvas becomes wide, and the person loses the place.
- **B · Walk player (pick).** A "Walk" button opens one frame at its real viewport size, in front of the
  canvas. A link or a pick changes the frame in the player. A trail at the top lists the steps, and
  Back goes one step back. A toggle "Compare" shows the same state in each data set and viewport, in a
  grid. A pin in the player is a request on that frame. Cost: medium. It keeps the canvas as the map.
- **C · Compare grid only.** A stage page "Compare" with a row for each state and a column for each data
  set and viewport. A link scrolls the grid to the target screen. Cost: medium. Risk: no real size; a
  walk of many steps is hard to follow.

Pick: B. The person reviews a flow at real size, one screen at a time, and the canvas stays the map.
The compare toggle answers the second need in the same place. The person picked B on 2026-12-02.

## Decisions of design B

1. A link with no frame keeps the step. The bar says "No frame has <path>".
2. A pick of a state with no frame keeps the step, and the screen shows the new state. The bar says
   that the state is off the stage, and Request is off. Back shows the frame of the step again. Else a
   pin goes on the key of a frame that does not show (chart `stage-walk-pin-off-stage`).
3. While a pin is open, no link or pick changes the step. While Compare shows, no step changes.
4. Escape closes the pin first, then Compare, then the player.
5. The player scales a frame down to fit the window. It never scales a frame up.

## Not in

- A link to another site or a download. The frame ignores it.
- A form submit that calls a real operation. It stays the pick of answers (`waits`).

## Checks

- A click on the link "Tài nguyên" in the frame `lead.studio.shown` shows `lead.assets.shown` in the player.
- A pick of `failed` in a waiting frame shows the frame of that state.
- `bun run smoke:walk` in create-design goes from home to a project to assets by clicks only. The sign-in
  is a form, not a link, so the walk starts at home.
- The compare of `lead.assets.shown` shows 6 frames: 3 data sets x 2 viewports, one variant each.
