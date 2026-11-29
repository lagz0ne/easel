import { tag } from "@tinkered/core";
import { z } from "zod";

export declare namespace DesignProof {
  type Output = { write(text: string): unknown };
}

export const proofOutput = tag<DesignProof.Output>({ label: "designProof.output" });

export const configHome = tag({ label: "designProof.configHome", parse: z.string().min(1) });

export const epicsFile = tag({
  label: "designProof.epicsFile",
  default: "docs/epics.md",
  parse: z.string().min(1),
});
