import { operation } from "@tinkered/core";
import { z } from "zod";

import { stageMember } from "./contract";

export const sha256Of = operation({
  label: "stage.sha256Of",
  input: z.string(),
  run: (_, { input }) => new Bun.CryptoHasher("sha256").update(input).digest("hex"),
});

export const canonicalJson = operation({
  label: "stage.canonicalJson",
  input: z.unknown(),
  run: (_, { input }) =>
    JSON.stringify(input, (_key, value: unknown) =>
      value !== null && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
        : value,
    ),
});

export const memberHashOf = operation({
  label: "stage.memberHashOf",
  input: stageMember,
  depends: { sha256Of, canonicalJson },
  run: ({ sha256Of, canonicalJson }, { input }) =>
    sha256Of.run({ input: canonicalJson.run({ input }) }),
});
