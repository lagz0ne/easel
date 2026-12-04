import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { expect, onTestFinished, test } from "vite-plus/test";

import { wireLayers, wireReply, wireUnnamed } from "@/embed/wire";

test("a frame of a strict case lists each member that the case does not name, once, in a bar at the bottom", async () => {
  const scope = await createScope({
    tags: [wireLayers({ fixtures: [], variants: {}, strict: true })],
    capsules: [exits({ store: localStorage })],
  }).ready;
  onTestFinished(async () => {
    await scope.close();
    document.querySelector("aside[data-easel-unnamed]")?.remove();
  });

  expect(scope.run(wireReply, { input: "bugNews.ask" })).toEqual({
    ok: false,
    kind: "missing",
    payload: { easel: "unnamed", address: "bugNews.ask" },
  });
  scope.run(wireReply, { input: "account.status" });
  scope.run(wireReply, { input: "bugNews.ask" });

  expect(scope.run(wireUnnamed)).toEqual(["account.status", "bugNews.ask"]);
  expect(document.querySelectorAll("aside[data-easel-unnamed]")).toHaveLength(1);
  const bar = document.querySelector<HTMLElement>("aside[data-easel-unnamed]");
  expect(bar?.textContent).toBe(
    "easel: this strict case does not name account.status, bugNews.ask. Name each in the answers of the case.",
  );
  expect(bar === null ? "none" : getComputedStyle(bar).position).toBe("fixed");
});
