import { operation, resource } from "@tinkered/core";
import { z } from "zod";

export const framesThatLoadTogether = 4;

export const longestLoadOfAFrameMs = 10_000;

export const liveMargin = "100% 0px";

export const frameEnded = "easel-frame-ended";

const frameShape = z.custom<HTMLIFrameElement>(
  (value) => typeof HTMLIFrameElement === "function" && value instanceof HTMLIFrameElement,
);

const canvasShape = z.custom<HTMLElement>(
  (value) => typeof HTMLElement === "function" && value instanceof HTMLElement,
);

export const frameLine = resource({
  label: "embed.frameLine",
  factory: () => ({
    loading: new Set<HTMLIFrameElement>(),
    waiting: new Array<HTMLIFrameElement>(),
  }),
});

export const frameStart = operation({
  label: "embed.frameStart",
  depends: { frameLine },
  run: ({ frameLine }) => {
    const { loading, waiting } = frameLine;
    const started = waiting.splice(0, Math.max(0, framesThatLoadTogether - loading.size));

    for (const frame of started) {
      loading.add(frame);
      frame.dataset.easelLive = "";

      frame.addEventListener(
        "load",
        () =>
          loading.delete(frame) && frame.dispatchEvent(new Event(frameEnded, { bubbles: true })),
        { once: true },
      );
      setTimeout(
        () =>
          loading.delete(frame) && frame.dispatchEvent(new Event(frameEnded, { bubbles: true })),
        longestLoadOfAFrameMs,
      );

      frame.src = frame.dataset.easelSrc ?? "";
    }

    return { kind: "started" as const, count: started.length };
  },
});

export const frameSeen = operation({
  label: "embed.frameSeen",
  input: z.object({ frame: frameShape, near: z.boolean() }),
  depends: { frameLine },
  run: ({ frameLine }, { input: { frame, near } }) => {
    const { loading, waiting } = frameLine;
    const live = frame.dataset.easelLive !== undefined;
    const place = waiting.indexOf(frame);

    if (near) {
      if (!live && place < 0) waiting.push(frame);
      return { kind: "waits" as const };
    }

    if (place >= 0) waiting.splice(place, 1);
    if (!live) return { kind: "away" as const };

    loading.delete(frame);
    delete frame.dataset.easelLive;
    frame.src = "about:blank";
    return { kind: "stopped" as const };
  },
});

export const frameWatch = operation({
  label: "embed.frameWatch",
  input: canvasShape,
  depends: { frameSeen, frameStart },
  run: ({ frameSeen, frameStart }, { input: canvas }) => {
    const view = new IntersectionObserver(
      (seen) => {
        if (!canvas.isConnected) {
          view.disconnect();
          return;
        }

        for (const { target, isIntersecting } of seen) {
          if (target instanceof HTMLIFrameElement) {
            frameSeen.run({ input: { frame: target, near: isIntersecting } });
          }
        }

        frameStart.run();
      },
      { rootMargin: liveMargin },
    );

    canvas.addEventListener(frameEnded, () => frameStart.run());
    const frames = [...canvas.querySelectorAll("iframe[data-easel-src]")];
    for (const frame of frames) view.observe(frame);

    return { kind: "watched" as const, frames: frames.length };
  },
});
