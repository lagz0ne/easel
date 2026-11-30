import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import { makeTestClock } from "@tinkered/core/testing";
import { expect, onTestFinished, test } from "vite-plus/test";

import { httpBackend } from "~/components/http";
import { telemetry } from "~/components/telemetry";
import type { Telemetry } from "~/components/telemetry";

import { until } from "./support/wait";

const work = operation({ label: "test.idleWork", run: () => 1 });

const msgOf = (value: unknown) => {
  const msg: unknown = Object(value).msg;
  return typeof msg === "string" ? msg : "";
};

async function tab() {
  const clock = makeTestClock({ now: 1_000_000 });
  const shown: string[] = [];
  const sent: Telemetry.Batch[] = [];
  const page = new EventTarget();

  const scope = createScope({
    clock,
    tags: [
      httpBackend(async (_input, init) => {
        sent.push(JSON.parse(typeof init?.body === "string" ? init.body : "{}"));
        return new Response(null, { status: 204 });
      }),
    ],
    capsules: [
      exits({ file: process.env.TINKER_EXITS }),
      telemetry.browser({
        service: "test-tab",
        consoleSpans: true,
        firstSendMark: "test:never",
        errors: page,
        console: {
          error: (value: unknown) => shown.push(msgOf(value)),
          warn: (value: unknown) => shown.push(msgOf(value)),
          info: (value: unknown) => shown.push(msgOf(value)),
        },
      }),
    ],
  });
  onTestFinished(async () => {
    await scope.close();
  });
  const live = await scope.ready;

  const settle = async () => {
    for (let at = 0; at < 3; at++) {
      clock.advance(1000);
      for (let i = 0; i < 20; i++) await Promise.resolve();
      await new Promise((done) => setTimeout(done, 0));
    }
  };

  const spanLines = () => shown.filter((msg) => msg === "core.span");
  const traces = () =>
    sent.flatMap((batch) => batch.traces).filter((span) => span.name === "test.idleWork");

  return { live, page, settle, spanLines, traces };
}

test("the tab does no span work in the task that ran the operations: it writes the spans in a later idle turn", async () => {
  const at = await tab();
  await at.settle();
  const before = at.spanLines().length;

  for (let index = 0; index < 20; index++) at.live.run(work);
  expect(at.spanLines()).toHaveLength(before);

  await at.settle();
  expect(at.spanLines()).toHaveLength(before + 20);
});

test("a tab that the person leaves sends its spans at once, also before its first send mark", async () => {
  const at = await tab();

  for (let index = 0; index < 5; index++) at.live.run(work);
  at.page.dispatchEvent(new Event("pagehide"));

  await until("the batch of the left tab", () => at.traces().length === 5, at.traces);
});
