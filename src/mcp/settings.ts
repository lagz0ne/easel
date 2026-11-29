import { tag } from "@tinkered/core";
import { z } from "zod";

const positive = z.number().int().positive();

export const mcpDefaults = {
  codeLife: 60_000,
  agentSide: 1568,
  jpegQuality: 90,
} as const;

export const codeLife = tag({
  label: "mcp.codeLife",
  default: mcpDefaults.codeLife,
  parse: positive,
});

export const agentSide = tag({
  label: "mcp.agentSide",
  default: mcpDefaults.agentSide,
  parse: positive,
});

export const jpegQuality = tag({
  label: "mcp.jpegQuality",
  default: mcpDefaults.jpegQuality,
  parse: positive.max(100),
});
