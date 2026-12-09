// The reader's words for SiteCanvas.tla: the camera with the menu and the address, and the frame of page B.
// The model has a frame on page A too; the chart hides it, so the frame of B shows each rule.
export const title = "Site: one canvas, the menu moves the camera";

const where = { in: "in view", near: "near", far: "far" };

const camera = (v) => {
  if (v.gesture === "moving") {
    return v.jumped
      ? `Moving to the board of page ${v.view}, the menu shows ${v.shown}`
      : `Moving (pan or zoom), the menu shows ${v.shown}`;
  }

  const zoom = v.zoom === "read" ? "" : ", zoom under 30%";
  const b = v.view === "B" ? "" : `, frame B ${where[v.zone.B]}`;

  return `At rest on page ${v.view}${zoom}${b}`;
};

const frame = (v) => {
  if (v.top.B === "document") {
    return "Live document";
  }

  return v.live.B ? "Shell on top, document loading" : "Shell only";
};

export const state = (v) => ({ Camera: camera(v), "Frame of B": frame(v) });

const steps = {
  YouPanOrZoom: () => "you pan or zoom",
  YouGoToAPage: (from, to) => `you tap page ${to.shown} in the menu (or Back)`,
  TheCanvasRests: () => "the canvas rests",
  TheFrameGoesLive: () => "a frame in view goes live (the centre first, one at a time)",
  ItPaints: () => "a document paints",
  TheFrameStops: () => "a far frame stops",
};

export const step = (action, from, to) => steps[action](from, to);
