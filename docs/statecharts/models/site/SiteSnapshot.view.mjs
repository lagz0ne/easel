// The reader's words for SiteSnapshot.tla: the camera, and the box of the frame.
export const title = "Site: the snapshot of a frame";

const camera = (v) => {
  if (v.gesture === "moving") {
    return "Moving";
  }

  if (v.zone === "far") {
    return "At rest, the frame far";
  }

  return v.zone === "in" && v.zoom === "read"
    ? "At rest, the frame in view at 30% or more"
    : "At rest, the frame near or under 30%";
};

const frame = (v) => {
  if (v.top === "document") {
    const kept = v.snapped ? ", snapshot kept" : "";
    return v.tapped ? `Live document, takes taps${kept}` : `Live document${kept}`;
  }

  const cover = v.top === "snapshot" ? "Snapshot" : "Shell";
  if (v.live) {
    return `${cover} on top, document loading`;
  }

  return v.tapped ? `${cover} on top, tapped` : `${cover} only`;
};

export const state = (v) => ({ Camera: camera(v), Frame: frame(v) });

const steps = {
  YouPanOrZoom: () => "you pan or zoom",
  TheCanvasRests: () => "the canvas rests",
  YouTapTheFrame: () => "you tap the snapshot",
  TheFrameGoesLive: () => "the frame goes live",
  ItPaints: () => "the document paints",
  TheSnapshotIsKept: () => "the review build keeps the snapshot",
  TheFrameStops: () => "a far frame stops",
};

export const step = (action) => steps[action]();
