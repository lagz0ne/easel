import { join } from "node:path";

import { z } from "zod";

export const proofArgs = z
  .object({
    args: z.array(z.string()),
    env: z.record(z.string(), z.string().optional()),
    cwd: z.string(),
  })
  .transform(({ args, env, cwd }) => ({
    help: args.some((arg) => arg === "--help" || arg === "-h"),
    service: env.OTEL_SERVICE_NAME || "easel-design-proof",
    home: env.EASEL_CONFIG_HOME || join(env.HOME ?? "", ".config/easel-agent"),
    epics: join(cwd, "docs/epics.md"),
  }));
