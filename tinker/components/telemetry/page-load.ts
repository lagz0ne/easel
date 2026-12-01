import { operation, resource } from "@tinkered/core";
import { z } from "zod";

import { queue } from "./queue";
import { quiet, spanBody } from "./records";
import type { Telemetry } from "./records";
import { firstSendMark, firstSendMaxMs, tabErrorSource } from "./settings";

const documentTiming = z.object({
  fetchStart: z.number(),
  domainLookupStart: z.number(),
  domainLookupEnd: z.number(),
  connectStart: z.number(),
  secureConnectionStart: z.number(),
  connectEnd: z.number(),
  requestStart: z.number(),
  responseStart: z.number(),
  responseEnd: z.number(),
  domContentLoadedEventEnd: z.number(),
  loadEventEnd: z.number(),
  nextHopProtocol: z.string(),
  transferSize: z.number(),
  type: z.string(),
});

const fileTiming = z.object({
  name: z.string(),
  initiatorType: z.string(),
  startTime: z.number(),
  responseStart: z.number(),
  responseEnd: z.number(),
  transferSize: z.number(),
  nextHopProtocol: z.string(),
});

export const pageTiming = z.object({
  origin: z.number(),
  route: z.string(),
  mark: z.string(),
  openAt: z.number().optional(),
  endAt: z.number(),
  page: documentTiming,
  files: z.array(fileTiming),
});

const documentPhases = [
  { name: "page.dns", from: "domainLookupStart", to: "domainLookupEnd" },
  { name: "page.connect", from: "connectStart", to: "tcpEnd" },
  { name: "page.tls", from: "secureConnectionStart", to: "connectEnd" },
  { name: "page.firstByte", from: "requestStart", to: "responseStart" },
  { name: "page.download", from: "responseStart", to: "responseEnd" },
] as const;

const fileKinds = ["script", "link", "css", "img", "fetch"];
const filesInOneLoad = 40;

export const pageLoadSpans = operation({
  label: "telemetry.pageLoadSpans",
  input: pageTiming,
  run: (_, { input }): Telemetry.SpanFields[] => {
    const { origin, page, mark, openAt } = input;
    const end = openAt ?? (page.loadEventEnd || input.endAt);
    const at = {
      domainLookupStart: page.domainLookupStart,
      domainLookupEnd: page.domainLookupEnd,
      connectStart: page.connectStart,
      tcpEnd: page.secureConnectionStart || page.connectEnd,
      secureConnectionStart: page.secureConnectionStart,
      connectEnd: page.connectEnd,
      requestStart: page.requestStart,
      responseStart: page.responseStart,
      responseEnd: page.responseEnd,
    };
    const rows = [
      {
        name: "page.load",
        parent: -1,
        from: 0,
        to: end,
        attributes: {
          route: input.route,
          protocol: page.nextHopProtocol,
          navigation: page.type,
          opened: openAt !== undefined,
        },
      },
      {
        name: "page.document",
        parent: 0,
        from: page.fetchStart,
        to: page.responseEnd,
        attributes: { bytes: page.transferSize },
      },
      ...documentPhases.map((phase) => ({
        name: phase.name,
        parent: 1,
        from: at[phase.from],
        to: at[phase.to],
        attributes: {},
      })),
      {
        name: "page.parse",
        parent: 0,
        from: page.responseEnd,
        to: page.domContentLoadedEventEnd,
        attributes: {},
      },
      ...input.files
        .filter((file) => fileKinds.includes(file.initiatorType) && file.startTime < end)
        .slice(0, filesInOneLoad)
        .map((file) => {
          const path = new URL(file.name, "http://page.invalid").pathname.replace(
            /-[\w-]{8}(\.\w+)$/,
            "$1",
          );
          return {
            name: "page.file",
            parent: 0,
            from: file.startTime,
            to: file.responseEnd,
            attributes: {
              file: path.startsWith("/assets/") ? path : path.split("/").slice(0, 3).join("/"),
              kind: file.initiatorType,
              bytes: file.transferSize,
              cached: file.transferSize === 0,
              firstByteMs: Math.max(0, Math.round(file.responseStart - file.startTime)),
              protocol: file.nextHopProtocol,
            },
          };
        }),
      {
        name: "page.app",
        parent: 0,
        from: page.domContentLoadedEventEnd,
        to: end,
        attributes: {},
      },
    ].map((row) => ({ ...row, spanId: crypto.randomUUID().replaceAll("-", "").slice(0, 16) }));
    const traceId = crypto.randomUUID().replaceAll("-", "");

    return rows
      .filter((row) => row.to > row.from && (row.from > 0 || row.parent < 0))
      .map((row) => ({
        traceId,
        spanId: row.spanId,
        parentSpanId: rows[row.parent]?.spanId,
        sampled: true,
        name: row.name,
        kind: "manual" as const,
        start: origin + row.from,
        end: origin + row.to,
        status: "ok" as const,
        error: undefined,
        attributes: row.attributes,
        events:
          row.parent < 0 && openAt !== undefined
            ? [{ name: mark, time: origin + openAt, attributes: {} }]
            : [],
      }));
  },
});

export const pageLoad = resource({
  label: "telemetry.pageLoad",
  depends: {
    queue,
    mark: firstSendMark,
    maxMs: firstSendMaxMs,
    source: tabErrorSource,
    pageLoadSpans,
    spanBody,
  },
  factory: ({ queue, mark, maxMs, source, pageLoadSpans, spanBody }, ctx) => {
    if (!("PerformanceNavigationTiming" in globalThis)) return;
    const timing = globalThis.performance;
    const page = timing
      .getEntriesByType("navigation")
      .find((entry) => entry instanceof PerformanceNavigationTiming);
    if (!page) return;

    const route = `/${globalThis.location.pathname.split("/")[1] ?? ""}`;
    const stop = new AbortController();
    const owned = {
      openAt() {
        return mark === "" ? undefined : timing.getEntriesByName(mark, "mark").at(0)?.startTime;
      },
      send() {
        if (stop.signal.aborted) return;
        stop.abort();
        const spans = pageLoadSpans.run({
          input: {
            origin: timing.timeOrigin,
            route,
            mark,
            openAt: owned.openAt(),
            endAt: timing.now(),
            page,
            files: timing
              .getEntriesByType("resource")
              .filter((entry) => entry instanceof PerformanceResourceTiming),
          },
          ns: quiet,
        });
        for (const span of spans) {
          queue.addSpan("browser", spanBody.run({ input: { span, encoded: false }, ns: quiet }));
        }
        queue.publishQueued();
      },
      leave(type: string) {
        const stillShown =
          type === "visibilitychange" && globalThis.document.visibilityState === "visible";
        if (stillShown) return;

        owned.send();
        void queue.flush();
      },
      later() {
        if (globalThis.requestIdleCallback) {
          globalThis.requestIdleCallback(() => owned.send(), { timeout: 1000 });
        } else void ctx.clock.sleep(0).then(() => owned.send());
      },
    };

    if (owned.openAt() === undefined) {
      const watch = new PerformanceObserver(() => {
        if (owned.openAt() !== undefined) owned.later();
      });
      watch.observe({ type: "mark" });
      stop.signal.addEventListener("abort", () => watch.disconnect());
      void ctx.clock.sleep(maxMs).then(() => owned.later());
    } else owned.later();
    for (const type of ["visibilitychange", "pagehide"] as const) {
      source?.addEventListener(type, () => owned.leave(type), { signal: stop.signal });
    }
    ctx.defer(() => stop.abort());

    return owned;
  },
});
