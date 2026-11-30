import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";

import { httpBackend } from "~/components/http";
import { telemetry } from "~/components/telemetry";
import type { Telemetry } from "~/components/telemetry";

test("a tab sends the timings of its page load as one trace after the open mark: the load, its document with the first byte, the parse and the app", async () => {
  const sent: Telemetry.Batch[] = [];
  const scope = createScope({
    tags: [
      httpBackend(async (_input, init) => {
        sent.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}"));
        return new Response(null, { status: 204 });
      }),
    ],
    capsules: [
      exits({ store: localStorage }),
      telemetry.browser({ service: "test-tab", firstSendMark: "test:page-open" }),
    ],
  });
  onTestFinished(async () => {
    await scope.close();
  });
  await scope.ready;
  performance.mark("test:page-open");

  const pageSpans = () =>
    sent.flatMap((batch) => batch.traces).filter((span) => span.name.startsWith("page."));
  await expect
    .poll(() => pageSpans().map((span) => span.name), { timeout: 5000 })
    .toEqual(
      expect.arrayContaining([
        "page.load",
        "page.document",
        "page.firstByte",
        "page.parse",
        "page.app",
      ]),
    );

  const [load] = pageSpans().filter((span) => span.name === "page.load");
  const document = pageSpans().find((span) => span.name === "page.document");
  expect(document?.parentSpanId).toBe(load?.spanId);
  expect(load?.events.map((event) => event.name)).toEqual(["test:page-open"]);
  expect(pageSpans().filter((span) => span.name === "page.load")).toHaveLength(1);
});
