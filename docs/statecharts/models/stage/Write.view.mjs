// The reader's words for Write.tla: two agents write the stage of one canvas.
export const title = "stage: two agents write the stage of one canvas";

const AGENTS = ["A", "B"];

const lost = (v) => v.rev > 0 && v.madeOn !== v.rev - 1;

export const state = (v) => {
  if (v.rev === 0) {
    return AGENTS.some((a) => v.base[a] === 0)
      ? "No stage yet, an agent read the heads"
      : "No stage yet";
  }

  if (lost(v)) {
    return "A write on an old rev changed the stage";
  }

  if (AGENTS.some((a) => v.base[a] === -1)) {
    return "Stage at a rev, an agent must read the heads again";
  }

  return AGENTS.some((a) => v.base[a] !== v.rev)
    ? "Stage at a rev, an agent holds an old rev"
    : "Stage at a rev, each agent holds it";
};

export const group = (v) => {
  if (v.rev === 0) {
    return "setup";
  }

  if (lost(v)) {
    return "broken";
  }

  return AGENTS.every((a) => v.base[a] === v.rev) ? "live" : "behind";
};

export const colors = { setup: "tan", live: "blue", behind: "yellow", broken: "pink" };

// A write that answers same or keyGone changes nothing, so it draws no arrow. Done is hidden.
const steps = {
  Read: "the agent reads the heads",
  Changed: "a write on an old rev answers changed, nothing written",
  Applied: "a write on the rev now changes the stage",
  Done: null,
};

export const step = (action, from, to) => {
  const name = action.replace(/\(.*$/, "");
  return name === "Applied" && lost(to) ? "a write on an old rev changes the stage" : steps[name];
};
