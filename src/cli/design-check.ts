import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { envFile, envWrite } from "@/embed/env.server";
import { pageTree } from "@/embed/site.server";

import { exits } from "./exit";
import { pathExists } from "./option";
import { typeErrors } from "./option-check";
import { say } from "./output";

const shownConfig = z.object({ files: z.array(z.string()).default([]) }).loose();

const typesFix =
  "fix: change the file so tsc passes: a case of design/cases, an option of design/options, args that fit the props of the item";

export const designReadFiles = operation({
  label: "cli.designReadFiles",
  input: z.string(),
  run: async (_, { input: design }) => {
    const ran = Bun.spawn(
      ["bunx", "--no-install", "tsc", "--showConfig", "-p", join(design, "tsconfig.json")],
      { cwd: design, stdout: "pipe", stderr: "pipe" },
    );
    const [text] = await Promise.all([new Response(ran.stdout).text(), ran.exited]);
    const parsed = shownConfig.safeParse(JSON.parse(text || "{}"));
    const files = parsed.success ? parsed.data.files : [];
    return files.map((file) => join(design, file));
  },
});

export const designUnread = operation({
  label: "cli.designUnread",
  input: z.object({ home: z.string(), design: z.string() }),
  depends: { designReadFiles, pageTree },
  run: async (deps, { input: { home, design } }) => {
    const read = new Set(await deps.designReadFiles.run({ input: design }));
    const pages = await deps.pageTree.run({ input: design });
    const wanted = [...pages.map((page) => page.at), join(design, envFile)];
    return wanted
      .filter((file) => !read.has(file))
      .map(
        (file) =>
          `${file.slice(home.length + 1)} easel/design-types tsc does not read this file\n  fix: add "pages" and "${envFile}" to the include of design/tsconfig.json`,
      );
  },
});

export const designCheck = operation({
  label: "cli.designCheck",
  input: z.string(),
  depends: { envWrite, pathExists, designUnread, typeErrors, say },
  run: async (deps, { input: home }) => {
    const design = join(home, "design");
    await deps.envWrite.run({ input: design });

    const findings: string[] = [];
    if (!(await deps.pathExists.run({ input: join(design, "tsconfig.json") }))) {
      findings.push(
        `design/tsconfig.json easel/design-types the design part has no tsconfig\n  fix: write design/tsconfig.json as in step 3 of the guide, with "pages" and "${envFile}" in its include`,
      );
    } else {
      findings.push(...(await deps.designUnread.run({ input: { home, design } })));
      const errors = await deps.typeErrors.run({ input: { tree: home, app: design } });
      findings.push(
        ...errors
          .filter((one) => one.path.startsWith("design/"))
          .map((one) => `${one.path}:${one.line} easel/design-types ${one.message}\n  ${typesFix}`),
      );
    }

    const head =
      findings.length === 0 ? "easel check: OK" : `easel check: ${findings.length} findings`;
    deps.say.run({ input: { json: { findings }, text: [...findings, head].join("\n") } });
    return findings.length === 0 ? exits.ok : exits.no;
  },
});
