import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

export const givenPath = "/_easel/given";

const givenEnds = [".png", ".jpg", ".jpeg", ".webp", ".svg", ".html"] as const;

const plainName = /^[\w.-]+$/;

const givenAsk = z.object({ design: z.string(), name: z.string(), state: z.string() });

export const givenFile = operation({
  label: "embed.givenFile",
  input: givenAsk,
  run: async (_, { input: { design, name, state } }) => {
    const plain = [name, state].every((part) => plainName.test(part) && !part.startsWith("."));
    if (!plain) {
      return { kind: "none" as const };
    }

    const found = await Promise.all(
      givenEnds.map(async (end) => {
        const path = join(design, "given", name, `${state}${end}`);
        const held = await stat(path).catch(() => null);
        return held?.isFile() === true ? path : null;
      }),
    );
    const path = found.find((one) => one !== null);
    if (path === undefined || path === null) {
      return { kind: "none" as const };
    }

    return path.endsWith(".html")
      ? { kind: "html" as const, path }
      : { kind: "image" as const, path };
  },
});

export const givenServe = operation({
  label: "embed.givenServe",
  input: givenAsk,
  depends: { givenFile },
  run: async (deps, { input }) => {
    const file = await deps.givenFile.run({ input });
    const { name, state } = input;

    switch (file.kind) {
      case "html":
        return readFile(file.path, "utf8");
      case "image":
        return `<!doctype html><html><body style="margin:0;background:#fff"><img alt="${state} · given ${name}" src="/@fs${file.path}" style="display:block;width:100%"></body></html>`;
      case "none":
        return `<!doctype html><html><body data-easel-empty style="margin:0;height:100vh;display:grid;place-items:center;font:13px system-ui,sans-serif;color:#777">no state ${plainName.test(state) ? state : "?"} in ${plainName.test(name) ? name : "?"}</body></html>`;
    }
  },
});
