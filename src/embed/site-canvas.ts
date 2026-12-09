import { operation, resource, tag } from "@tinkered/core";
import { z } from "zod";

import { pageShownEvent } from "./verdict";

export const readZoom = 0.3;

export const smallestZoom = 0.05;

export const largestZoom = 2;

export const zoomStepFactor = 1.25;

export const restMs = 150;

export const loadsTogether = 1;

export const longestLoadMs = 10_000;

export const boardMargin = 24;

export const restEvent = "easel:rest";

export const paintedEvent = "easel:painted";

const sitePath = "/easel";

const element = z.custom<HTMLElement>(
  (value) => typeof HTMLElement === "function" && value instanceof HTMLElement,
);

export const siteHistory = tag<() => Pick<History, "pushState" | "replaceState"> | null>({
  label: "embed.siteHistory",
  default: () => (typeof history === "object" ? history : null),
});

export const siteCamera = resource({
  label: "embed.siteCamera",
  factory: () => ({
    x: 0,
    y: 0,
    zoom: 1,
    moving: false,
    jumped: false,
    shown: "",
    address: "",
    timer: 0,
    pointers: new Map<number, { x: number; y: number }>(),
  }),
});

export const cameraMove = operation({
  label: "embed.cameraMove",
  input: z.object({
    canvas: element,
    x: z.number(),
    y: z.number(),
    zoom: z.number(),
    jumped: z.boolean(),
  }),
  depends: { camera: siteCamera },
  run: ({ camera }, { input: { canvas, x, y, zoom, jumped } }) => {
    camera.zoom = Math.min(largestZoom, Math.max(smallestZoom, zoom));
    camera.x = x;
    camera.y = y;
    camera.moving = true;
    camera.jumped = jumped;

    const world = canvas.firstElementChild;
    if (world instanceof HTMLElement) {
      world.style.transform = `translate(${String(x)}px, ${String(y)}px) scale(${String(camera.zoom)})`;
    }
    canvas.dataset.easelZoom = String(camera.zoom);
    canvas.dataset.easelMoving = "";
    const label = canvas.ownerDocument.querySelector("[data-easel-zoom-label]");
    if (label !== null) label.textContent = `${String(Math.round(camera.zoom * 100))}%`;

    clearTimeout(camera.timer);
    camera.timer = window.setTimeout(() => canvas.dispatchEvent(new Event(restEvent)), restMs);

    return { kind: "moved" as const, zoom: camera.zoom };
  },
});

export const menuMark = operation({
  label: "embed.menuMark",
  input: z.object({ canvas: element, path: z.string() }),
  run: (_, { input: { canvas, path } }) => {
    const doc = canvas.ownerDocument;
    const href = path === "" ? sitePath : `${sitePath}/${path}`;
    const links = [...doc.querySelectorAll<HTMLElement>('nav[aria-label="pages"] a')];
    for (const link of links) {
      const on = link.getAttribute("href") === href;
      link.dataset.active = String(on);
      link.ariaCurrent = on ? "page" : null;
    }

    const board = canvas.querySelector<HTMLElement>(`[data-easel-board="${CSS.escape(path)}"]`);
    const crumb = doc.querySelector('[data-slot="breadcrumb-page"]');
    if (crumb !== null) {
      crumb.textContent = board?.dataset.easelTitle ?? path;
    }

    return { kind: "marked" as const, href };
  },
});

export const pageShow = operation({
  label: "embed.pageShow",
  input: z.object({ canvas: element, path: z.string(), how: z.enum(["push", "replace", "none"]) }),
  depends: { camera: siteCamera, history: siteHistory, menuMark },
  run: ({ camera, history, menuMark }, { input: { canvas, path, how } }) => {
    camera.shown = path;
    const { href } = menuMark.run({ input: { canvas, path } });
    if (how === "none" || camera.address === path) {
      return { kind: "shown" as const, path, moved: false };
    }

    camera.address = path;
    const state = { path };
    if (how === "push") {
      history()?.pushState(state, "", href);
    } else {
      history()?.replaceState(state, "", href);
    }

    return { kind: "shown" as const, path, moved: true };
  },
});

export const framesLine = operation({
  label: "embed.framesLine",
  input: element,
  depends: { camera: siteCamera },
  run: ({ camera }, { input: canvas }) => {
    if (camera.moving) return { kind: "moving" as const, started: 0, stopped: 0 };

    const view = canvas.getBoundingClientRect();
    const middle = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
    const frames = [...canvas.querySelectorAll<HTMLIFrameElement>("iframe[data-easel-src]")].map(
      (frame) => {
        const box = frame.getBoundingClientRect();
        const across = Math.max(view.left - box.right, 0, box.left - view.right);
        const down = Math.max(view.top - box.bottom, 0, box.top - view.bottom);
        const wanted = frame.dataset.easelWanted !== undefined;
        return {
          frame,
          wanted,
          seen: across === 0 && down === 0 && box.width > 0,
          far: across > view.width || down > view.height,
          away: wanted
            ? -1
            : Math.hypot(box.left + box.width / 2 - middle.x, box.top + box.height / 2 - middle.y),
        };
      },
    );

    const stopped = frames.filter((one) => one.far && one.frame.dataset.easelLive !== undefined);
    for (const { frame } of stopped) {
      delete frame.dataset.easelLive;
      delete frame.dataset.easelPainted;
      delete frame.dataset.easelLate;
      delete frame.dataset.easelWanted;
      frame.src = "about:blank";
    }

    const loading = frames.filter(
      ({ frame: { dataset } }) =>
        dataset.easelLive !== undefined &&
        dataset.easelPainted === undefined &&
        dataset.easelLate === undefined,
    ).length;
    const waiting =
      camera.zoom < readZoom
        ? []
        : frames
            .filter(
              (one) =>
                one.seen &&
                one.frame.dataset.easelLive === undefined &&
                (one.wanted || one.frame.dataset.easelSnapped === undefined),
            )
            .sort((one, other) => one.away - other.away);
    const started = waiting.slice(0, Math.max(0, loadsTogether - loading));
    for (const { frame } of started) {
      frame.dataset.easelLive = "";
      frame.addEventListener(
        "load",
        () => {
          if (frame.dataset.easelLive === undefined) return;

          frame.dataset.easelPainted = "";
          frame.dispatchEvent(new Event(paintedEvent, { bubbles: true }));
        },
        { once: true },
      );
      setTimeout(() => {
        if (frame.dataset.easelLive === undefined || frame.dataset.easelPainted !== undefined) {
          return;
        }

        frame.dataset.easelLate = "";
        frame.dispatchEvent(new Event(paintedEvent, { bubbles: true }));
      }, longestLoadMs);
      frame.src = frame.dataset.easelSrc ?? "";
    }

    return { kind: "lined" as const, started: started.length, stopped: stopped.length };
  },
});

export const frameTap = operation({
  label: "embed.frameTap",
  input: z.object({
    canvas: element,
    target: z.custom<Element | null>(
      (value) => value === null || (typeof Element === "function" && value instanceof Element),
    ),
  }),
  depends: { camera: siteCamera, framesLine },
  run: ({ camera, framesLine }, { input: { canvas, target } }) => {
    const shell = target === null ? null : target.closest('[data-slot="frame-shell"]');
    const frame =
      shell === null ? null : shell.querySelector<HTMLIFrameElement>("iframe[data-easel-src]");
    if (frame?.dataset.easelSnapped === undefined) return { kind: "not a snapshot" as const };
    if (camera.moving) return { kind: "moving" as const };

    for (const other of canvas.querySelectorAll<HTMLElement>("[data-easel-wanted]")) {
      delete other.dataset.easelWanted;
    }
    frame.dataset.easelWanted = "";
    framesLine.run({ input: canvas });
    return { kind: "tapped" as const };
  },
});

export const cameraRest = operation({
  label: "embed.cameraRest",
  input: element,
  depends: { camera: siteCamera, pageShow, framesLine },
  run: ({ camera, pageShow, framesLine }, { input: canvas }) => {
    camera.moving = false;
    delete canvas.dataset.easelMoving;

    const view = canvas.getBoundingClientRect();
    const middle = { x: view.left + view.width / 2, y: view.top + view.height / 2 };
    const nearest = [...canvas.querySelectorAll<HTMLElement>("[data-easel-board]")]
      .map((board) => {
        const box = board.getBoundingClientRect();
        const across = Math.max(box.left - middle.x, 0, middle.x - box.right);
        const down = Math.max(box.top - middle.y, 0, middle.y - box.bottom);
        return { path: board.dataset.easelBoard ?? "", away: Math.hypot(across, down) };
      })
      .sort((one, other) => one.away - other.away)[0];
    if (nearest !== undefined && !camera.jumped) {
      pageShow.run({ input: { canvas, path: nearest.path, how: "replace" } });
    }

    const line = framesLine.run({ input: canvas });
    return { kind: "rested" as const, shown: camera.shown, started: line.started };
  },
});

export const cameraJump = operation({
  label: "embed.cameraJump",
  input: z.object({ canvas: element, path: z.string(), how: z.enum(["push", "replace", "none"]) }),
  depends: { camera: siteCamera, cameraMove, pageShow },
  run: ({ camera, cameraMove, pageShow }, { input: { canvas, path, how } }) => {
    const board = canvas.querySelector<HTMLElement>(`[data-easel-board="${CSS.escape(path)}"]`);
    const world = canvas.firstElementChild;
    if (board === null || !(world instanceof HTMLElement)) return { kind: "no board" as const };

    const view = canvas.getBoundingClientRect();
    const place = world.getBoundingClientRect();
    const box = board.getBoundingClientRect();
    const left = (box.left - place.left) / camera.zoom;
    const top = (box.top - place.top) / camera.zoom;
    const width = box.width / camera.zoom;
    const fit = (view.width - 2 * boardMargin) / width;
    const zoom = Math.max(readZoom, Math.min(1, fit));
    const x = boardMargin - left * zoom;
    const y = boardMargin - top * zoom;
    cameraMove.run({ input: { canvas, x, y, zoom, jumped: true } });
    pageShow.run({ input: { canvas, path, how } });

    return { kind: "jumped" as const, zoom };
  },
});

export const cameraZoomAt = operation({
  label: "embed.cameraZoomAt",
  input: z.object({ canvas: element, zoom: z.number(), x: z.number(), y: z.number() }),
  depends: { camera: siteCamera, cameraMove },
  run: ({ camera, cameraMove }, { input: { canvas, zoom, x, y } }) => {
    const next = Math.min(largestZoom, Math.max(smallestZoom, zoom));
    const worldX = (x - camera.x) / camera.zoom;
    const worldY = (y - camera.y) / camera.zoom;
    const input = { canvas, x: x - worldX * next, y: y - worldY * next, zoom: next, jumped: false };
    return cameraMove.run({ input });
  },
});

export const cameraWheel = operation({
  label: "embed.cameraWheel",
  input: z.object({
    canvas: element,
    across: z.number(),
    down: z.number(),
    zoom: z.boolean(),
    x: z.number(),
    y: z.number(),
  }),
  depends: { camera: siteCamera, cameraMove, cameraZoomAt },
  run: ({ camera, cameraMove, cameraZoomAt }, { input: { canvas, across, down, zoom, x, y } }) => {
    if (zoom) {
      const next = camera.zoom * Math.exp(-down * 0.01);
      cameraZoomAt.run({ input: { canvas, zoom: next, x, y } });
      return { kind: "zoomed" as const, zoom: camera.zoom };
    }

    const moved = { canvas, x: camera.x - across, y: camera.y - down, zoom: camera.zoom };
    cameraMove.run({ input: { ...moved, jumped: false } });
    return { kind: "panned" as const, zoom: camera.zoom };
  },
});

export const cameraDrag = operation({
  label: "embed.cameraDrag",
  input: z.object({
    canvas: element,
    pointer: z.number(),
    x: z.number(),
    y: z.number(),
    phase: z.enum(["down", "move", "up"]),
  }),
  depends: { camera: siteCamera, cameraMove, cameraZoomAt },
  run: ({ camera, cameraMove, cameraZoomAt }, { input: { canvas, pointer, x, y, phase } }) => {
    const { pointers } = camera;
    const before = pointers.get(pointer);
    switch (phase) {
      case "down":
        pointers.set(pointer, { x, y });
        return { kind: "held" as const, pointers: pointers.size };
      case "up":
        pointers.delete(pointer);
        return { kind: "let go" as const, pointers: pointers.size };
      case "move":
        break;
    }
    if (before === undefined) return { kind: "free" as const, pointers: pointers.size };

    const other = [...pointers].find(([id]) => id !== pointer)?.[1];
    pointers.set(pointer, { x, y });
    if (other === undefined) {
      const moved = { canvas, x: camera.x + x - before.x, y: camera.y + y - before.y };
      cameraMove.run({ input: { ...moved, zoom: camera.zoom, jumped: false } });
      return { kind: "panned" as const, pointers: pointers.size };
    }

    const was = Math.hypot(before.x - other.x, before.y - other.y);
    const now = Math.hypot(x - other.x, y - other.y);
    const middle = { x: (x + other.x) / 2, y: (y + other.y) / 2 };
    const zoom = camera.zoom * (was === 0 ? 1 : now / was);
    cameraZoomAt.run({ input: { canvas, zoom, ...middle } });
    return { kind: "pinched" as const, pointers: pointers.size };
  },
});

export const cameraStep = operation({
  label: "embed.cameraStep",
  input: z.object({ canvas: element, step: z.enum(["in", "out", "fit"]) }),
  depends: { camera: siteCamera, cameraZoomAt, cameraJump },
  run: ({ camera, cameraZoomAt, cameraJump }, { input: { canvas, step } }) => {
    const view = canvas.getBoundingClientRect();
    const middle = { x: view.width / 2, y: view.height / 2 };
    switch (step) {
      case "in":
        cameraZoomAt.run({ input: { canvas, zoom: camera.zoom * zoomStepFactor, ...middle } });
        return { kind: "zoomed" as const, zoom: camera.zoom };
      case "out":
        cameraZoomAt.run({ input: { canvas, zoom: camera.zoom / zoomStepFactor, ...middle } });
        return { kind: "zoomed" as const, zoom: camera.zoom };
      case "fit":
        cameraJump.run({ input: { canvas, path: camera.shown, how: "none" } });
        return { kind: "fitted" as const, zoom: camera.zoom };
    }
  },
});

export const menuJump = operation({
  label: "embed.menuJump",
  input: z.object({ canvas: element, href: z.string().nullable(), plain: z.boolean() }),
  depends: { cameraJump },
  run: ({ cameraJump }, { input: { canvas, href, plain } }) => {
    if (href === null || !plain) {
      return { kind: "not a page" as const };
    }

    const path = decodeURIComponent(href.slice(sitePath.length).replace(/^\/+|\/+$/g, ""));
    const jumped = cameraJump.run({ input: { canvas, path, how: "push" } });
    const sheet = canvas.ownerDocument.querySelector("[popover]:popover-open");
    if (jumped.kind === "jumped" && sheet instanceof HTMLElement) {
      sheet.hidePopover();
    }

    return jumped;
  },
});

export const canvasStart = operation({
  label: "embed.canvasStart",
  input: z.object({ canvas: element, start: z.string() }),
  depends: {
    camera: siteCamera,
    cameraJump,
    cameraRest,
    cameraWheel,
    cameraDrag,
    cameraStep,
    framesLine,
    frameTap,
    menuJump,
  },
  run: (deps, { input: { canvas, start } }) => {
    const { camera } = deps;
    const listening = new AbortController();
    const { signal } = listening;
    const doc = canvas.ownerDocument;
    camera.address = start;

    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const view = canvas.getBoundingClientRect();
        const input = {
          canvas,
          across: event.deltaX,
          down: event.deltaY,
          zoom: event.ctrlKey || event.metaKey,
          x: event.clientX - view.left,
          y: event.clientY - view.top,
        };
        deps.cameraWheel.run({ input });
      },
      { passive: false, signal },
    );
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("button, a, input, textarea, select")) {
          return;
        }

        const input = { canvas, pointer: event.pointerId, x: event.clientX, y: event.clientY };
        deps.cameraDrag.run({ input: { ...input, phase: "down" } });
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        const input = { canvas, pointer: event.pointerId, x: event.clientX, y: event.clientY };
        deps.cameraDrag.run({ input: { ...input, phase: "move" } });
      },
      { signal },
    );
    for (const end of ["pointerup", "pointercancel", "pointerleave"] as const) {
      canvas.addEventListener(
        end,
        (event) => {
          const input = { canvas, pointer: event.pointerId, x: event.clientX, y: event.clientY };
          deps.cameraDrag.run({ input: { ...input, phase: "up" } });
        },
        { signal },
      );
    }
    canvas.addEventListener(
      "click",
      (event) => {
        const target = event.target instanceof Element ? event.target : null;
        deps.frameTap.run({ input: { canvas, target } });
      },
      { signal },
    );
    canvas.addEventListener(restEvent, () => deps.cameraRest.run({ input: canvas }), { signal });
    canvas.addEventListener(paintedEvent, () => deps.framesLine.run({ input: canvas }), { signal });
    canvas.addEventListener(
      pageShownEvent,
      () => {
        if (camera.jumped) {
          deps.cameraJump.run({ input: { canvas, path: camera.shown, how: "none" } });
          return;
        }

        deps.framesLine.run({ input: canvas });
      },
      { signal },
    );
    doc.addEventListener(
      "click",
      (event) => {
        const target = event.target instanceof Element ? event.target : null;
        const step = target?.closest<HTMLElement>("[data-easel-zoom-step]")?.dataset.easelZoomStep;
        if (step === "in" || step === "out" || step === "fit") {
          deps.cameraStep.run({ input: { canvas, step } });
        }
      },
      { signal },
    );
    doc.addEventListener(
      "click",
      (event) => {
        const link =
          event.target instanceof Element
            ? event.target.closest('nav[aria-label="pages"] a')
            : null;
        const plain = !(event.ctrlKey || event.metaKey || event.shiftKey);
        const href = link?.getAttribute("href") ?? null;
        const jumped = deps.menuJump.run({ input: { canvas, href, plain } });
        if (jumped.kind === "jumped") {
          event.preventDefault();
        }
      },
      { signal },
    );
    doc.defaultView?.addEventListener(
      "popstate",
      (event: PopStateEvent) => {
        const told: unknown = event.state;
        const asked =
          typeof told === "object" && told !== null ? Reflect.get(told, "path") : undefined;
        const path =
          typeof asked === "string"
            ? asked
            : decodeURIComponent(
                location.pathname.slice(sitePath.length).replace(/^\/+|\/+$/g, ""),
              );
        camera.address = path;
        deps.cameraJump.run({ input: { canvas, path, how: "none" } });
      },
      { signal },
    );

    const first = deps.cameraJump.run({ input: { canvas, path: start, how: "none" } });
    return { kind: "started" as const, first: first.kind, listening };
  },
});
