const framesOf = (v) => Object.values(v.trail);

export const title = "stage: the person walks the stage frames in the walk player";

const tolds = {
  none: null,
  noFrame: "the bar says no frame has the path",
  offStage: "the screen shows a state off the stage",
};

export const group = (v) => {
  if (v.mode === "canvas") return "canvas";
  if (v.ask === "open") return v.told === "offStage" ? "broken" : "request";
  return v.mode === "compare" ? "compare" : "walk";
};

export const colors = {
  canvas: "tan",
  walk: "teal",
  compare: "yellow",
  request: "blue",
  broken: "pink",
};

export const state = (v) => {
  if (v.mode === "canvas") return "The stage";
  const trail = framesOf(v);
  const steps = trail.length > 1 ? ` (steps: ${trail.join(", ")})` : " (the first step)";
  return [
    `${v.mode === "compare" ? "Compare" : "Walk"}: frame ${trail[trail.length - 1]}${steps}`,
    tolds[v.told],
    v.ask === "open" ? "a request pin open" : null,
  ]
    .filter(Boolean)
    .join(", ");
};

const steps = {
  StartWalk: (from, to) => `Walk on the frame ${framesOf(to)[0]}`,
  Go: (from, to) =>
    framesOf(to).length > framesOf(from).length
      ? `a link click in the frame: ${framesOf(to).at(-1)}`
      : "a link click to a path with no frame",
  Pick: (from, to) =>
    framesOf(to).length > framesOf(from).length
      ? `a pick: state ${framesOf(to).at(-1)}`
      : "a pick of a state with no frame",
  Back: () => "Back",
  Compare: () => "Compare",
  Pin: () => "a press on the frame in the request mode",
  Send: () => "Send",
  Close: () => "Close",
  Escape: (from) =>
    from.ask === "open"
      ? "Escape: the pin closes"
      : from.mode === "compare"
        ? "Escape: Compare ends"
        : "Escape: the walk ends",
};

export const step = (action, from, to) => {
  const run = steps[action.replace(/\(.*$/, "")];
  if (!run) throw new Error(`no words for the step ${action}`);
  return run(from, to);
};
