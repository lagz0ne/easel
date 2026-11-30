import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";
import type { z } from "zod";

import { pageLoadSpans } from "~/components/telemetry/page-load";
import type { pageTiming } from "~/components/telemetry/page-load";

const origin = 1_800_000_000_000;

const newConnection = {
  fetchStart: 2,
  domainLookupStart: 2,
  domainLookupEnd: 10,
  connectStart: 10,
  secureConnectionStart: 30,
  connectEnd: 60,
  requestStart: 61,
  responseStart: 186,
  responseEnd: 188,
  domContentLoadedEventEnd: 380,
  loadEventEnd: 0,
  nextHopProtocol: "h2",
  transferSize: 991,
  type: "navigate",
};

const openedPage: z.input<typeof pageTiming> = {
  origin,
  route: "/s",
  mark: "easel:open",
  openAt: 1200,
  endAt: 1300,
  page: newConnection,
  files: [
    {
      name: "https://easel.vibea.dev/assets/index-D-MY1ICW.js",
      initiatorType: "script",
      startTime: 190,
      responseStart: 205,
      responseEnd: 400,
      transferSize: 81_000,
      nextHopProtocol: "h2",
    },
    {
      name: "https://easel.vibea.dev/api/pictures/product/f1/3?k=never-in-a-trace",
      initiatorType: "img",
      startTime: 900,
      responseStart: 950,
      responseEnd: 1100,
      transferSize: 0,
      nextHopProtocol: "h2",
    },
    {
      name: "https://easel.vibea.dev/api/fonts/inter/late.woff2",
      initiatorType: "css",
      startTime: 1500,
      responseStart: 1510,
      responseEnd: 1520,
      transferSize: 30_000,
      nextHopProtocol: "h2",
    },
  ],
};

async function spansOf(input: z.input<typeof pageTiming>) {
  const scope = createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] });
  onTestFinished(async () => {
    await scope.close();
  });
  const live = await scope.ready;
  return live.run(pageLoadSpans, { input });
}

test("a page load gives one trace that a flame chart draws: the load, then the document with dns, connect, tls, first byte and download, then each file, the parse and the app up to the open mark", async () => {
  const spans = await spansOf(openedPage);
  const [load, document] = spans;
  if (!load || !document) throw new Error("the page load gave no load span and no document span");

  expect(spans.map((span) => span.name)).toEqual([
    "page.load",
    "page.document",
    "page.dns",
    "page.connect",
    "page.tls",
    "page.firstByte",
    "page.download",
    "page.parse",
    "page.file",
    "page.file",
    "page.app",
  ]);
  expect(new Set(spans.map((span) => span.traceId)).size).toBe(1);
  expect(load).toMatchObject({
    parentSpanId: undefined,
    start: origin,
    end: origin + 1200,
    attributes: { route: "/s", protocol: "h2", navigation: "navigate", opened: true },
    events: [{ name: "easel:open", time: origin + 1200, attributes: {} }],
  });
  expect(document.parentSpanId).toBe(load.spanId);

  const phases = spans.filter((span) => span.parentSpanId === document.spanId);
  expect(phases.map((span) => [span.name, Number(span.end) - span.start])).toEqual([
    ["page.dns", 8],
    ["page.connect", 20],
    ["page.tls", 30],
    ["page.firstByte", 125],
    ["page.download", 2],
  ]);

  const files = spans.filter((span) => span.name === "page.file").map((span) => span.attributes);
  expect(files).toEqual([
    {
      file: "/assets/index.js",
      kind: "script",
      bytes: 81_000,
      cached: false,
      firstByteMs: 15,
      protocol: "h2",
    },
    { file: "/api/pictures", kind: "img", bytes: 0, cached: true, firstByteMs: 50, protocol: "h2" },
  ]);
  expect(JSON.stringify(spans)).not.toContain("never-in-a-trace");
  expect(spans.find((span) => span.name === "page.app")).toMatchObject({ start: origin + 380 });
});

test("a page on an open connection and with no open mark, such as the sign-in page, leaves out the dns, connect and tls, and ends at its load event", async () => {
  const spans = await spansOf({
    ...openedPage,
    openAt: undefined,
    files: [],
    page: {
      ...newConnection,
      domainLookupStart: 2,
      domainLookupEnd: 2,
      connectStart: 2,
      secureConnectionStart: 0,
      connectEnd: 2,
      requestStart: 3,
      loadEventEnd: 900,
    },
  });
  const [load] = spans;

  expect(spans.map((span) => span.name)).toEqual([
    "page.load",
    "page.document",
    "page.firstByte",
    "page.download",
    "page.parse",
    "page.app",
  ]);
  expect(load?.end).toBe(origin + 900);
  expect(load?.attributes.opened).toBe(false);
  expect(load?.events).toEqual([]);
});
