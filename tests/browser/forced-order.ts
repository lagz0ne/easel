import { onTestFinished } from "vite-plus/test";
import { z } from "zod";

const hello = z.object({ easel: z.literal("hello") });

export function twiceEachHello() {
  const again = (event: MessageEvent) => {
    if (!event.isTrusted || !hello.safeParse(event.data).success) return;
    dispatchEvent(new MessageEvent("message", { data: event.data, source: event.source }));
  };
  addEventListener("message", again, { capture: true });
  onTestFinished(() => removeEventListener("message", again, { capture: true }));
}

export function lateHellos(from: Window | null, n: number) {
  for (let i = 0; i < n; i++) {
    dispatchEvent(new MessageEvent("message", { data: { easel: "hello" }, source: from }));
  }
}

export function latestAnswer<Answer extends { probe: number }>(
  answer: z.ZodType<Answer>,
  target: () => Window | null | undefined,
  nextProbe: () => number,
) {
  const mine: number[] = [];
  const answers = new Map<number, Answer>();
  const hear = (event: MessageEvent) => {
    const read = answer.safeParse(event.data);
    if (read.success && mine.includes(read.data.probe)) answers.set(read.data.probe, read.data);
  };

  addEventListener("message", hear);
  onTestFinished(() => removeEventListener("message", hear));

  return () => {
    const latest = mine.map((asked) => answers.get(asked)).findLast((one) => one !== undefined);

    const asked = nextProbe();
    mine.push(asked);
    target()?.postMessage({ probe: asked }, "*");

    return latest;
  };
}
