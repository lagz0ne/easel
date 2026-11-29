export const title =
  "cases: the spread view and the stack view of a case group in two tabs, and a new request";

const values = (v, t) =>
  v.shows[t] === "own" ? "values that are no case" : `the case ${v.shows[t]}`;

const textbox = (v) => {
  if (v.draft.frame === "none") return "no textbox";
  const text = v.draft.text === "not a case" ? ", with the text: not a case" : "";

  return `a textbox on the frame ${v.draft.frame}${text}`;
};

export const state = (v) => ({
  "Tab a": `${v.view.a}, ${values(v, "a")}; ${textbox(v)}`,
  "Tab b": `${v.view.b}, ${values(v, "b")}`,
});

const steps = {
  AStack: () => "Stack: the values of the first case",
  ASpread: () => "Spread",
  APickOfACase: () => "a click on a row of Cases",
  AChangeOfAValue: () => "a change in Data or a switch",
  AnOpenOfTheAddress: () => "an open of the address of the other tab",
  AnOpenOfAStackAddress: () =>
    "an open of a stack address with board values and no values of the source frame",
  AClick: () => "a click on a frame in the request mode",
  AMoveOfThePin: () => "a click on a frame with the textbox open: the pin moves",
  TheTextboxEnds: () => "send or cancel",
};

export const step = (action, from, to) => {
  const run = steps[action.replace(/\(.*$/, "")];
  if (!run) throw new Error(`no words for the step ${action}`);

  return run(from, to);
};
