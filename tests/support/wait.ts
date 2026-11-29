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
