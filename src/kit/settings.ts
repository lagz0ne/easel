import { tag } from "@tinkered/core";
import { z } from "zod";

export const kitDefaults = {
  textsTries: 3,
  chartWeight: 2.5,
  copyTrees: 400,
} as const;

export const textsTries = tag({
  label: "kit.textsTries",
  default: kitDefaults.textsTries,
  parse: z.number().int().positive(),
});

export const chartWeight = tag({
  label: "kit.chartWeight",
  default: kitDefaults.chartWeight,
  parse: z.number().positive(),
});

export const copyTrees = tag({
  label: "kit.copyTrees",
  default: kitDefaults.copyTrees,
  parse: z.number().int().positive(),
});
