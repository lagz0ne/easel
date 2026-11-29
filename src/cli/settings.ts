import { tag } from "@tinkered/core";
import { z } from "zod";

const positive = z.number().int().positive();

export const cliDefaults = {
  callDeadline: 60_000,
  shotTries: 3,
} as const;

export const callDeadline = tag({
  label: "cli.callDeadline",
  default: cliDefaults.callDeadline,
  parse: positive,
});

export const shotTries = tag({
  label: "cli.shotTries",
  default: cliDefaults.shotTries,
  parse: positive,
});
