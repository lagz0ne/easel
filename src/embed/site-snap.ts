import { operation } from "@tinkered/core";
import { z } from "zod";

import { paintedEvent } from "./site-canvas";
import { hotChannel, pageShownEvent } from "./verdict";

export const snapSave = "easel:snap-save";

export const snapsEvent = "easel:snaps";

export const snapQuietMs = 600;

export const snapLongestMs = 3000;

export const snapShape = z.object({ src: z.string(), url: z.string(), urls: z.array(z.string()) });

export const snapList = z.array(snapShape);

export type Snap = z.infer<typeof snapShape>;

const element = z.custom<HTMLElement>(
  (value) => typeof HTMLElement === "function" && value instanceof HTMLElement,
);

const frameShape = z.custom<HTMLIFrameElement>(
  (value) => typeof HTMLIFrameElement === "function" && value instanceof HTMLIFrameElement,
);

const documentShape = z.custom<Document>(
  (value) => typeof value === "object" && value !== null && "documentElement" in value,
);

const coverStyle =
  "position: absolute; inset: 0; border: 0; opacity: 0; pointer-events: none; background: white";

export const frameHtml = operation({
  label: "embed.frameHtml",
  input: documentShape,
  run: (_, { input: doc }) => {
    const root = document.importNode(doc.documentElement, true);
    const own = [...doc.querySelectorAll<HTMLStyleElement>("style")];
    [...root.querySelectorAll<HTMLStyleElement>("style")].forEach((style, at) => {
      const rules = own[at]?.sheet?.cssRules;
      if (style.textContent === "" && rules !== undefined) {
        style.textContent = [...rules].map((rule) => rule.cssText).join("\n");
      }
    });
    for (const node of root.querySelectorAll(
      "script, noscript, link[rel=modulepreload], link[rel=preload]",
    )) {
      node.remove();
    }

    const base = document.createElement("base");
    base.href = doc.URL;
    root.querySelector("head")?.prepend(base);

    const html = `<!doctype html>\n${root.outerHTML}`;
    const { origin } = new URL(doc.URL);
    return origin === "null" ? html : html.replaceAll(`${origin}/`, "/");
  },
});

export const snapTake = operation({
  label: "embed.snapTake",
  input: frameShape,
  depends: { frameHtml },
  run: async ({ frameHtml }, { input: frame }) => {
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    if (doc === null || view === null) return { kind: "closed" as const };

    const quiet = Promise.withResolvers<void>();
    const state = {
      timer: setTimeout(quiet.resolve, snapQuietMs),
      cap: setTimeout(quiet.resolve, snapLongestMs),
    };
    const watch = new MutationObserver(() => {
      clearTimeout(state.timer);
      state.timer = setTimeout(quiet.resolve, snapQuietMs);
    });
    watch.observe(doc, { subtree: true, childList: true, attributes: true, characterData: true });
    await quiet.promise;
    watch.disconnect();
    clearTimeout(state.timer);
    clearTimeout(state.cap);
    if (frame.dataset.easelLive === undefined || frame.contentDocument !== doc) {
      return { kind: "closed" as const };
    }

    const urls = [
      view.location.href,
      ...view.performance.getEntriesByType("resource").map((entry) => entry.name),
    ];
    return { kind: "taken" as const, html: frameHtml.run({ input: doc }), urls };
  },
});

export const snapShow = operation({
  label: "embed.snapShow",
  input: z.object({ canvas: element, snaps: snapList }),
  run: (_, { input: { canvas, snaps } }) => {
    const frames = [...canvas.querySelectorAll<HTMLIFrameElement>("iframe[data-easel-src]")];
    const shown = frames.flatMap((frame) => {
      const snap = snaps.find((one) => one.src === frame.dataset.easelSrc);
      const shell = frame.parentElement;
      if (snap === undefined || shell === null) return [];

      const held = shell.querySelector<HTMLIFrameElement>("iframe[data-easel-snap]");
      const cover = held ?? canvas.ownerDocument.createElement("iframe");
      frame.dataset.easelSnapped = "";
      cover.dataset.easelUrls = JSON.stringify(snap.urls);
      if (cover.dataset.easelSnap === snap.url) return [snap.src];

      cover.dataset.easelSnap = snap.url;
      cover.title = `${frame.title} (snapshot)`;
      cover.tabIndex = -1;
      cover.loading = "lazy";
      cover.ariaHidden = "true";
      cover.setAttribute("sandbox", "allow-same-origin");
      cover.style.cssText = coverStyle;
      cover.width = frame.width;
      cover.height = frame.height;
      cover.addEventListener(
        "load",
        () => {
          cover.dataset.easelPainted = "";
          cover.style.opacity = "1";
        },
        { once: true },
      );
      cover.src = snap.url;
      if (held === null) shell.prepend(cover);
      return [snap.src];
    });
    return { kind: "shown" as const, count: shown.length };
  },
});

export const snapStart = operation({
  label: "embed.snapStart",
  input: element,
  depends: { hotChannel, snapShow, snapTake },
  run: (deps, { input: canvas }) => {
    const held = canvas.ownerDocument.querySelector("script[data-easel-snaps]");
    const channel = deps.hotChannel.run();
    if (held === null || channel.kind === "off") return { kind: "off" as const };

    const listening = new AbortController();
    const { signal } = listening;
    const read = snapList.safeParse(JSON.parse(held.textContent || "[]"));
    const kept = new Map((read.success ? read.data : []).map((snap) => [snap.src, snap]));
    deps.snapShow.run({ input: { canvas, snaps: [...kept.values()] } });

    Reflect.apply(channel.on, channel.hot, [
      snapsEvent,
      (body: unknown) => {
        const told = snapList.safeParse(
          typeof body === "object" && body !== null ? Reflect.get(body, "snaps") : null,
        );
        for (const snap of told.success ? told.data : []) kept.set(snap.src, snap);
        deps.snapShow.run({ input: { canvas, snaps: [...kept.values()] } });
      },
    ]);
    canvas.addEventListener(
      pageShownEvent,
      () => deps.snapShow.run({ input: { canvas, snaps: [...kept.values()] } }),
      { capture: true, signal },
    );
    canvas.addEventListener(
      paintedEvent,
      (event) => {
        const frame = event.target;
        if (!(frame instanceof HTMLIFrameElement) || frame.dataset.easelSnapped !== undefined) {
          return;
        }
        if (frame.dataset.easelPainted === undefined) return;

        void deps.snapTake.run({ input: frame }).then((taken) => {
          if (taken.kind === "closed") return;

          const src = frame.dataset.easelSrc ?? "";
          Reflect.apply(channel.send, channel.hot, [
            snapSave,
            { src, html: taken.html, urls: taken.urls },
          ]);
        });
      },
      { signal },
    );
    return { kind: "on" as const, listening, kept: kept.size };
  },
});
