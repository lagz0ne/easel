import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { afterEach, expect, test } from "vite-plus/test";
import { z } from "zod";
import * as mini from "zod/mini";

import { contractBase } from "@/embed/base";
import { greetApi } from "@/greet/contract";
import { kitApi } from "@/kit/contract";
import { todoApi } from "@/todo/contract";

const closers: Array<() => unknown> = [];

afterEach(async () => {
  for (const close of closers.splice(0).reverse()) await close();
});

async function scopeOf() {
  const scope = await createScope({ capsules: [exits({ file: process.env.TINKER_EXITS })] }).ready;
  closers.push(() => scope.close());

  return scope;
}

test("each output of the todo, greet and kit contracts gets a base that passes its contract, but a refine that the JSON schema cannot show", async () => {
  const scope = await scopeOf();
  const contracts = { ...todoApi.contracts, ...greetApi.contracts, ...kitApi.contracts };

  const made = await Promise.all(
    Object.entries(contracts).map(([address, contract]) =>
      scope.run(contractBase, { input: { address, output: contract.output } }),
    ),
  );
  expect(made.filter((one) => one.kind !== "made").map((one) => one.address)).toEqual([
    "texts.list",
  ]);
  expect(made.length).toBeGreaterThan(3);
});

test("the base of one address is the same each time, and another address gets another value", async () => {
  const scope = await scopeOf();
  const output = z.object({
    id: z.string(),
    count: z.number().int().min(1).max(50),
    at: z.iso.datetime(),
  });

  const first = await scope.run(contractBase, { input: { address: "a.one", output } });
  const again = await scope.run(contractBase, { input: { address: "a.one", output } });
  const other = await scope.run(contractBase, { input: { address: "a.two", output } });
  expect(again).toEqual(first);
  expect(first).toMatchObject({ kind: "made", value: { at: "2026-12-01T09:30:00.000Z" } });
  expect(other.kind === "made" && first.kind === "made" ? other.value : null).not.toEqual(
    first.kind === "made" ? first.value : null,
  );
});

test("a union, an array, an enum and a reused shape each give a value of the contract", async () => {
  const scope = await scopeOf();
  const person = z.object({ email: z.email(), name: z.string().min(2) });
  const output = z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("home"),
      people: z.array(person).min(1),
      lead: person,
      shelf: z.enum(["active", "kept"]),
    }),
    z.object({ kind: z.literal("gone") }),
  ]);

  const made = await scope.run(contractBase, { input: { address: "project.home", output } });
  expect(made.kind).toBe("made");
});

test("a value that the walk cannot make gives one line for each issue, and a schema with no JSON schema is named", async () => {
  const scope = await scopeOf();
  const output = z.object({ sha: z.string().regex(/^[0-9a-f]{40}$/) });

  expect(await scope.run(contractBase, { input: { address: "build.sha", output } })).toEqual({
    kind: "unmade",
    address: "build.sha",
    issues: [expect.stringMatching(/^sha /)],
    draft: expect.anything(),
  });

  const bare = { "~standard": { validate: (value: unknown) => ({ value }) } };
  expect(await scope.run(contractBase, { input: { address: "a.bare", output: bare } })).toEqual({
    kind: "noSchema",
    address: "a.bare",
  });

  const late = {
    "~standard": {
      validate: (value: unknown) => Promise.resolve({ value }),
      jsonSchema: { output: () => ({ type: "string" }) },
    },
  };
  expect(await scope.run(contractBase, { input: { address: "a.late", output: late } })).toEqual({
    kind: "unmade",
    address: "a.late",
    issues: ["the output schema checks values async"],
    draft: expect.anything(),
  });
});

test("a contract in zod/mini, with no Standard JSON Schema, gets its base through z.toJSONSchema", async () => {
  const scope = await scopeOf();
  const output = mini.object({ title: mini.string(), count: mini.number() });

  expect(await scope.run(contractBase, { input: { address: "mini.card", output } })).toMatchObject({
    kind: "made",
    value: { title: expect.any(String), count: expect.any(Number) },
  });
});

test("a classic zod list of zod/mini members with a part that JSON schema cannot show still gets a base, as the board cells of an app give", async () => {
  const scope = await scopeOf();
  const member = mini.object({ person: mini.string(), seen: mini.custom<unknown>(() => true) });
  const output = z.array(member);

  expect(await scope.run(contractBase, { input: { address: "news.ask", output } })).toMatchObject({
    kind: "made",
    value: expect.any(Array),
  });
});
