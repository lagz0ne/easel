export const title = "stage: a pin on a stage frame while agents write the stage";

const saved = (v) => v.pinKey !== "-";

export const state = (v) => {
  if (!saved(v)) {
    const same = v.seen.length === v.keys.length && v.seen.every((k) => v.keys.includes(k));
    return same ? "No request" : "No request, the layer shows an old stage";
  }

  if (!v.pinThere) {
    return "A request saved on a gone stage key";
  }

  const claimed = v.agentKey !== "-" ? ", the agent has it" : "";
  if (v.shown === "gone") {
    return "Pin shows frame gone" + claimed;
  }

  return v.keys.includes(v.pinKey)
    ? "Pin on its stage frame" + claimed
    : "Pin on its stage frame, a write dropped the key" + claimed;
};

export const group = (v) => {
  if (!saved(v)) {
    return "setup";
  }

  if (!v.pinThere) {
    return "broken";
  }

  return v.shown === "gone" ? "gone" : "live";
};

export const colors = {
  setup: "tan",
  live: "blue",
  gone: "yellow",
  broken: "pink",
};

const steps = {
  StageWrite: "an agent writes the stage",
  Sync: "the layer reads the stage again",
  Add: "the person sends a request on a stage frame",
  Claim: "an agent claims the request and gets its stage key",
  Close: "the person closes the request",
  Done: null,
};

export const step = (action) => steps[action.replace(/\(.*$/, "")];
