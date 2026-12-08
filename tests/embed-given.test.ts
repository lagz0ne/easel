import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";

import { givenServe } from "@/embed/given.server";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function given() {
  const design = mkdtempSync(join(tmpdir(), "easel-given-"));
  closers.push(() => rmSync(design, { recursive: true, force: true }));
  await Bun.write(join(design, "given", "live", "list.png"), "png");
  await Bun.write(join(design, "given", "doop", "list.html"), "<p>the doop frame</p>");

  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());
  return (name: string, state: string) =>
    scope.run(givenServe, { input: { design, name, state } }).then((html) => ({ design, html }));
}

test("what was given shows an image of design/given/<name>/<state> in a page, and an HTML file as it is", async () => {
  const serve = await given();

  const image = await serve("live", "list");
  expect(image.html).toContain(
    `<img alt="list · given live" src="/@fs${join(image.design, "given", "live", "list.png")}"`,
  );
  expect((await serve("doop", "list")).html).toBe("<p>the doop frame</p>");
});

test("a state that was not given shows an empty cell, and a name with a path in it is not read", async () => {
  const serve = await given();

  expect((await serve("live", "empty")).html).toContain(">no state empty in live</body>");
  expect((await serve("..", "list")).html).toContain("data-easel-empty");
  expect((await serve("live", "../doop/list")).html).toContain(">no state ? in live</body>");
});
