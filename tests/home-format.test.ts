import { expect, test, vi } from "vite-plus/test";

test("a canvas page does not pay for the date formats of the home page: the home module makes no Intl.DateTimeFormat when it loads", async () => {
  const made = vi.spyOn(Intl, "DateTimeFormat");

  await import("@/home/home");

  expect(made).not.toHaveBeenCalled();
});
