import { exits } from "@tinkered/cli/test";
import { createScope, operation } from "@tinkered/core";
import { makeTestClock } from "@tinkered/core/testing";
import { expect, onTestFinished, test } from "vite-plus/test";

import { httpBackend } from "~/components/http";
import { telemetry } from "~/components/telemetry";
import type { Telemetry } from "~/components/telemetry";

const clock = makeTestClock({ now: 1_000_000 });
const tabChildSpanMs = 20;

const quick = operation({ label: "test.quickChild", run: () => 1 });

const slow = operation({
  label: "test.slowChild",
  run: () => {
    clock.advance(tabChildSpanMs + 10);
    return 1;
  },
});

const broken = operation({
  label: "test.brokenChild",
  run: (): number => {
    throw new Error("broken child");
  },
});

const parent = operation({
  label: "test.parent",
  depends: { quick, slow },
  run: ({ quick, slow }) => quick.run() + slow.run(),
});

const parentOfBroken = operation({
  label: "test.parentOfBroken",
  depends: { broken },
  run: ({ broken }) => broken.run(),
});

async function tab(childSpanMs?: number) {
  const sent: Telemetry.Batch[] = [];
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
      telemetry.browser({ service: "test-tab", childSpanMs }),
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

  const exported = (name: string) =>
    sent.flatMap((batch) => batch.traces).filter((span) => span.name === name);

  return { live, settle, exported };
}

test("with childSpanMs, the tab leaves out a quick child span, and keeps the entry span and a slow child", async () => {
  const at = await tab(tabChildSpanMs);

  at.live.run(parent);
  await at.settle();

  expect(at.exported("test.parent")).toHaveLength(1);
  expect(at.exported("test.slowChild")).toHaveLength(1);
  expect(at.exported("test.quickChild")).toHaveLength(0);
});

test("with childSpanMs, the tab keeps a quick child span that failed", async () => {
  const at = await tab(tabChildSpanMs);

  expect(() => at.live.run(parentOfBroken)).toThrow("broken child");
  await at.settle();

  expect(at.exported("test.brokenChild")).toHaveLength(1);
});

test("with the default tags, the tab exports each child span", async () => {
  const at = await tab();

  at.live.run(parent);
  await at.settle();

  expect(at.exported("test.quickChild")).toHaveLength(1);
  expect(at.exported("test.slowChild")).toHaveLength(1);
});
