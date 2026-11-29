import { TestRunner, beforeEach, onTestFinished } from "vite-plus/test";

const vitestHookTimeoutMs = 10_000;
const timeToReportBeforeTheLimitMs = 500;

const startOfTheTry = new WeakMap<object, number>();

beforeEach((context) => {
  startOfTheTry.set(context.task, Date.now());
});

export function endOfTheWait() {
  const test = TestRunner.getCurrentTest();
  const started = test ? (startOfTheTry.get(test) ?? test.result?.startTime) : undefined;
  const limit =
    test && started !== undefined ? started + test.timeout : Date.now() + vitestHookTimeoutMs;
  return limit - timeToReportBeforeTheLimitMs;
}

export function endOfTheWaitOfTheTestThatRuns() {
  const outsideOfATest = endOfTheWait();
  return () => (TestRunner.getCurrentTest() ? endOfTheWait() : outsideOfATest);
}

const pauseInAWindowMs = 10;

export async function provesNothingIn(what: string, happened: () => boolean, windowMs: number) {
  const end = Date.now() + windowMs;

  for (;;) {
    if (happened()) {
      throw new Error(
        `${what} happened in a window of ${String(windowMs)} ms in which nothing must happen`,
      );
    }

    const left = end - Date.now();

    if (left <= 0) return;

    await Bun.sleep(Math.min(pauseInAWindowMs, left));
  }
}

export async function until(
  what: string,
  seen: () => boolean,
  shown: () => unknown,
  pause: () => Promise<void> = () => Bun.sleep(10),
) {
  const end = endOfTheWait();
  const test = { ended: false };
  onTestFinished(() => {
    test.ended = true;
  });
  while (!seen()) {
    if (test.ended || Date.now() >= end) {
      throw new Error(
        `the wait for ${what} ended at the time limit of the test; last seen: ${JSON.stringify(shown())}`,
      );
    }
    await pause();
  }
}
