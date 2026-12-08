import { operation } from "@tinkered/core";
import { z } from "zod";

export const optionGit = operation({
  label: "cli.optionGit",
  input: z.object({ cwd: z.string(), args: z.array(z.string()) }),
  run: async (_, { input: { cwd, args } }) => {
    const ran = Bun.spawn(["git", "-C", cwd, ...args], { stdout: "pipe", stderr: "pipe" });
    const [text, errors, exit] = await Promise.all([
      new Response(ran.stdout).text(),
      new Response(ran.stderr).text(),
      ran.exited,
    ]);
    return { exit, text, errors };
  },
});

export const optionGitText = operation({
  label: "cli.optionGitText",
  input: z.object({ cwd: z.string(), args: z.array(z.string()) }),
  depends: { optionGit },
  run: async ({ optionGit }, { input }) => {
    const ran = await optionGit.run({ input });
    if (ran.exit !== 0) throw new Error(`git ${input.args.join(" ")}: ${ran.errors.trim()}`);
    return ran.text;
  },
});
