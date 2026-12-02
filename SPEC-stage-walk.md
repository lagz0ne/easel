# SPEC delta: the walk and the compare view on the stage

Status: draft for the person (create-design L5b and L5c4, 2026-12-02). Base: `SPEC-stage.md`,
`SPEC-stage-requests.md`.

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
2. Each screen of a StageApp gets its `path` (a route pattern, such as `/projects/$id/assets`). The stage
   page finds the frame of the target by the pattern, as `bun run ia` does.
3. A pick already exists (`waits`, `state`). After a pick, the page shows the frame of the new state.
4. A stage can hold more than one data set: `stage put --data base,long,many` puts one world for each
   set. A frame key gets the data set as a part: `lead.assets.shown@long`.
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
The compare toggle answers the second need in the same place.

## Not in

- A link to another site or a download. The frame ignores it.
- A form submit that calls a real operation. It stays the pick of answers (`waits`).

## Checks

- A click on the link "Tài nguyên" in the frame `lead.studio.shown` shows `lead.assets.shown` in the player.
- A pick of `failed` in a waiting frame shows the frame of that state.
- `bun run smoke:walk` in create-design goes from entry to projects to assets by clicks only.
- The compare of `lead.assets.shown` shows 6 frames: 3 data sets x 2 viewports.
