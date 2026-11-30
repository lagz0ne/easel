import { z } from "zod";

export const shareEnv = z
  .object({ EASEL_SHARE_OPENS_PER_MINUTE: z.coerce.number().int().positive().optional() })
  .transform((env) =>
    env.EASEL_SHARE_OPENS_PER_MINUTE === undefined
      ? {}
      : { opensPerMinute: env.EASEL_SHARE_OPENS_PER_MINUTE },
  );
