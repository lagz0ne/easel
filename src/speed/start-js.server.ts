import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { operation } from "@tinkered/core";
import { z } from "zod";

const filesThePageLoadsAtStart =
  /<(?:script[^>]*\ssrc|link[^>]*rel="modulepreload"[^>]*\shref)="\/(?<file>[^"]+\.js)"/g;

export const startJs = operation({
  label: "speed.startJs",
  input: z.object({ client: z.string(), kb: z.number().positive() }),
  run: (_, { input: { client, kb } }) => {
    const page = join(client, "index.html");
    if (!existsSync(page)) {
      return {
        kind: "noBuild",
        line: "speed: start JS not measured: no client build",
        steps: [],
      } as const;
    }

    const files = [...readFileSync(page, "utf8").matchAll(filesThePageLoadsAtStart)].map(
      (found) => {
        const file = found.groups?.file ?? "";
        const bytes = gzipSync(readFileSync(join(client, file)), { level: 9 }).length;
        return { file, bytes, kb: Math.round(bytes / 102.4) / 10 };
      },
    );
    const total = Math.round(files.reduce((sum, one) => sum + one.bytes, 0) / 102.4) / 10;
    const each = files.map((one) => `${one.file.replace(/^assets\//, "")} ${one.kb}`).join(", ");
    const said = `speed: start JS ${total} KB gzip, budget ${kb} KB (${each})`;

    if (total > kb) {
      return {
        kind: "overBudget",
        line: `${said}  overBudget: lower the JS, or raise startJs in speed.json with its reason`,
        steps: ["overBudget" as const],
        total,
      } as const;
    }
    return { kind: "inTime", line: `${said}  inTime`, steps: [], total } as const;
  },
});
