import { cp, mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";

import { operation, tag } from "@tinkered/core";
import { z } from "zod";

import { addEaselIds } from "@/embed/walk.server";

import { designAnnotations } from "./design-annotations";
import { designCheck } from "./design-check";
import { fixtureCheck, fixtureCommand, fixtureList, fixtureNew } from "./design-fixtures";
import { designLook, lookCommand } from "./design-look";
import { designPush, pushCommand } from "./design-push";
import { exits } from "./exit";
import { optionCommand } from "./option";
import { optionRun } from "./option-run";
import { say } from "./output";
import { reviewCommand, reviewRun } from "./review";

const appPath = z
  .string()
  .trim()
  .min(1)
  .refine((path) => !isAbsolute(path), "a path of the app, not an absolute path")
  .refine((path) => !path.split(/[\\/]/).includes(".."), "a path inside the app, with no ..")
  .refine((path) => path.split(/[\\/]/)[0] !== "design", "a path outside design/");

const designCopyCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("copy"), paths: z.array(appPath).min(1), force: z.boolean() }),
  z.object({ kind: z.literal("patch") }),
  z.object({ kind: z.literal("ids") }),
  z.object({ kind: z.literal("fixture"), act: fixtureCommand }),
]);

const designHomeCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("look"), act: lookCommand }),
  z.object({ kind: z.literal("annotations") }),
  z.object({ kind: z.literal("push"), act: pushCommand }),
  z.object({ kind: z.literal("option"), act: optionCommand }),
  z.object({ kind: z.literal("check") }),
  z.object({ kind: z.literal("review"), act: reviewCommand }),
]);

export const designCommand = z.discriminatedUnion("kind", [
  ...designCopyCommand.options,
  ...designHomeCommand.options,
]);

export type DesignCommand = z.infer<typeof designCommand>;

export const designHome = tag<string>({ label: "cli.designHome", default: "." });

const designBase = z.object({
  commit: z.string().regex(/^[0-9a-f]{40,64}$/),
  paths: z.array(appPath).min(1),
});

const easelIdMark = / data-easel-id="[0-9a-f]+"/g;

export const designGit = operation({
  label: "cli.designGit",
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

export const designGitText = operation({
  label: "cli.designGitText",
  input: z.object({ cwd: z.string(), args: z.array(z.string()) }),
  depends: { designGit },
  run: async ({ designGit }, { input }) => {
    const ran = await designGit.run({ input });
    if (ran.exit !== 0) throw new Error(`git ${input.args.join(" ")}: ${ran.errors.trim()}`);
    return ran.text;
  },
});

export const readDesignBase = operation({
  label: "cli.designReadBase",
  input: z.string(),
  run: async (_, { input: home }) => {
    const base = Bun.file(join(home, "design", "base.json"));
    if (!(await base.exists())) return null;
    return designBase.parse(await base.json());
  },
});

export const stripEaselIds = operation({
  label: "cli.designStripIds",
  input: z.string(),
  run: async (_, { input: dir }) => {
    const entries = await readdir(dir, { withFileTypes: true, recursive: true });
    const sources = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
      .map((entry) => join(entry.parentPath, entry.name));
    await Promise.all(
      sources.map(async (path) => {
        const text = await Bun.file(path).text();
        const plain = text.replace(easelIdMark, "");
        if (plain !== text) await Bun.write(path, plain);
      }),
    );
  },
});

export const putCopyOver = operation({
  label: "cli.designPutCopy",
  input: z.object({ copy: z.string(), app: z.string(), paths: z.array(appPath) }),
  depends: { stripEaselIds },
  run: async ({ stripEaselIds }, { input: { copy, app, paths } }) => {
    for (const path of paths) {
      await rm(join(app, path), { recursive: true, force: true });
      await cp(join(copy, path), join(app, path), { recursive: true });
    }
    await stripEaselIds.run({ input: app });
  },
});

export const designRepo = operation({
  label: "cli.designRepo",
  input: z.string(),
  depends: { designGitText },
  run: async ({ designGitText }, { input: home }) => {
    const top = await designGitText.run({
      input: { cwd: home, args: ["rev-parse", "--show-toplevel"] },
    });
    const sub = await designGitText.run({
      input: { cwd: home, args: ["rev-parse", "--show-prefix"] },
    });
    return { top: top.trim(), sub: sub.trim() };
  },
});

export const diffCopyInTree = operation({
  label: "cli.designDiffInTree",
  input: z.object({ tree: z.string(), sub: z.string(), copy: z.string(), paths: z.array(appPath) }),
  depends: { designGitText, putCopyOver },
  run: async ({ designGitText, putCopyOver }, { input: { tree, sub, copy, paths } }) => {
    await putCopyOver.run({ input: { copy, app: join(tree, sub), paths } });

    const named = paths.map((path) => join(sub, path));
    await designGitText.run({ input: { cwd: tree, args: ["add", "-A", "--", ...named] } });

    const patch = await designGitText.run({
      input: { cwd: tree, args: ["diff", "--cached", "--binary"] },
    });
    const names = await designGitText.run({
      input: { cwd: tree, args: ["diff", "--cached", "--name-only"] },
    });
    return { patch, files: names.split("\n").filter((name) => name.length > 0) };
  },
});

export const makeDesignPatch = operation({
  label: "cli.designMakePatch",
  input: z.object({ home: z.string(), base: designBase }),
  depends: { designRepo, designGitText, diffCopyInTree },
  run: async ({ designRepo, designGitText, diffCopyInTree }, { input: { home, base } }) => {
    const { top, sub } = await designRepo.run({ input: home });
    const dir = await mkdtemp(join(tmpdir(), "easel-patch-"));
    const tree = join(dir, "tree");

    const add = ["worktree", "add", "--detach", tree, base.commit];
    await designGitText.run({ input: { cwd: top, args: add } });

    try {
      const copy = join(home, "design", "copy");
      return await diffCopyInTree.run({ input: { tree, sub, copy, paths: base.paths } });
    } finally {
      const remove = ["worktree", "remove", "--force", tree];
      await designGitText.run({ input: { cwd: top, args: remove } });
      await rm(dir, { recursive: true, force: true });
    }
  },
});

export const designPatch = operation({
  label: "cli.designPatch",
  depends: { designHome, readDesignBase, makeDesignPatch, say },
  run: async ({ designHome, readDesignBase, makeDesignPatch, say }) => {
    const home = resolve(designHome);
    const base = await readDesignBase.run({ input: home });
    if (base === null) {
      const text = "no design/base.json. Run easel copy first.";
      say.run({ input: { json: { missing: "design/base.json" }, text, error: true } });
      return exits.no;
    }

    const { patch, files } = await makeDesignPatch.run({ input: { home, base } });
    await Bun.write(join(home, "design", "out.patch"), patch);
    const bytes = new TextEncoder().encode(patch).length;
    const head = `patch: ${files.length} files, ${bytes} bytes`;
    const text = [head, ...files.map((name) => `  ${name}`)].join("\n");
    say.run({ input: { json: { files, bytes }, text } });
    return exits.ok;
  },
});

export const unsavedCopyFiles = operation({
  label: "cli.designUnsavedFiles",
  input: z.string(),
  depends: { readDesignBase, makeDesignPatch },
  run: async ({ readDesignBase, makeDesignPatch }, { input: home }) => {
    const base = await readDesignBase.run({ input: home });
    if (base === null) return 0;

    const { patch, files } = await makeDesignPatch.run({ input: { home, base } });
    const saved = Bun.file(join(home, "design", "out.patch"));
    const held = (await saved.exists()) && (await saved.text()) === patch;
    return held ? 0 : files.length;
  },
});

export const absentPaths = operation({
  label: "cli.designAbsentPaths",
  input: z.object({ home: z.string(), paths: z.array(appPath) }),
  run: async (_, { input: { home, paths } }) => {
    const found = await Promise.all(
      paths.map((path) =>
        stat(join(home, path)).then(
          () => true,
          () => false,
        ),
      ),
    );
    return paths.filter((_, index) => !found[index]);
  },
});

export const writeDesignCopy = operation({
  label: "cli.designWriteCopy",
  input: z.object({ home: z.string(), paths: z.array(appPath), commit: z.string() }),
  run: async (_, { input: { home, paths, commit } }) => {
    const copy = join(home, "design", "copy");
    await rm(copy, { recursive: true, force: true });
    for (const path of paths) {
      await mkdir(dirname(join(copy, path)), { recursive: true });
      await cp(join(home, path), join(copy, path), { recursive: true });
    }
    const base = `${JSON.stringify({ commit, paths }, null, 2)}\n`;
    await Bun.write(join(home, "design", "base.json"), base);
  },
});

export const designCopy = operation({
  label: "cli.designCopy",
  input: z.object({ paths: z.array(appPath).min(1), force: z.boolean() }),
  depends: { designHome, designGit, absentPaths, unsavedCopyFiles, writeDesignCopy, say },
  run: async (deps, { input: { paths, force } }) => {
    const home = resolve(deps.designHome);
    const head = await deps.designGit.run({ input: { cwd: home, args: ["rev-parse", "HEAD"] } });
    if (head.exit !== 0) {
      const text = `copy: ${home} is not in a git repo with a commit. Run easel copy in the folder of the app.`;
      deps.say.run({ input: { json: { git: head.errors.trim() }, text, error: true } });
      return exits.no;
    }

    const absent = await deps.absentPaths.run({ input: { home, paths } });
    if (absent.length > 0) {
      const text = `copy: no ${absent.join(", ")} in ${home}. Name the paths of the frontend of the app.`;
      deps.say.run({ input: { json: { absent }, text, error: true } });
      return exits.no;
    }

    const unsaved = force ? 0 : await deps.unsavedCopyFiles.run({ input: home });
    if (unsaved > 0) {
      const text = `the copy has ${unsaved} changed files that no patch holds. Run easel patch first, or easel copy --force.`;
      deps.say.run({ input: { json: { unsaved }, text, error: true } });
      return exits.no;
    }

    const commit = head.text.trim();
    await deps.writeDesignCopy.run({ input: { home, paths, commit } });
    const text = `copy: ${paths.length} ${paths.length === 1 ? "path" : "paths"} at ${commit.slice(0, 8)}`;
    deps.say.run({ input: { json: { commit, paths }, text } });
    return exits.ok;
  },
});

export const designIds = operation({
  label: "cli.designIds",
  depends: { designHome, addEaselIds, say },
  run: async ({ designHome, addEaselIds, say }) => {
    const copy = join(resolve(designHome), "design", "copy");
    const found = await stat(copy).then(
      () => true,
      () => false,
    );
    if (!found) {
      const text = "no design/copy. Run easel copy first.";
      say.run({ input: { json: { missing: "design/copy" }, text, error: true } });
      return exits.no;
    }

    const entries = await readdir(copy, { withFileTypes: true, recursive: true });
    const paths = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".tsx"))
      .map((entry) => join(entry.parentPath, entry.name));

    let added = 0;
    let files = 0;
    for (const path of paths) {
      const source = await Bun.file(path).text();
      const out = addEaselIds.run({ input: { path, source } });
      if (out.added === 0) continue;

      await Bun.write(path, out.source);
      added += out.added;
      files += 1;
    }

    const text = `ids: ${added} elements in ${files} files`;
    say.run({ input: { json: { added, files }, text } });
    return exits.ok;
  },
});

export const designFixture = operation({
  label: "cli.designFixture",
  input: fixtureCommand,
  depends: { designHome, fixtureNew, fixtureList, fixtureCheck },
  run: (deps, { input }) => {
    const home = resolve(deps.designHome);
    switch (input.kind) {
      case "new":
        return deps.fixtureNew.run({ input: { home, area: input.area, api: input.api } });
      case "list":
        return deps.fixtureList.run({ input: home });
      case "check":
        return deps.fixtureCheck.run({ input: home });
    }
  },
});

export const designAtHome = operation({
  label: "cli.designAtHome",
  input: designHomeCommand,
  depends: {
    designHome,
    designLook,
    designAnnotations,
    designPush,
    optionRun,
    designCheck,
    reviewRun,
  },
  run: (deps, { input }) => {
    const home = resolve(deps.designHome);
    switch (input.kind) {
      case "look":
        return deps.designLook.run({ input: { home, ...input.act } });
      case "annotations":
        return deps.designAnnotations.run({ input: home });
      case "push":
        return deps.designPush.run({ input: { home, ...input.act } });
      case "option":
        return deps.optionRun.run({ input: { home, act: input.act } });
      case "check":
        return deps.designCheck.run({ input: home });
      case "review":
        return deps.reviewRun.run({ input: { home, act: input.act } });
    }
  },
});

export const designRun = operation({
  label: "cli.design",
  input: designCommand,
  depends: { designCopy, designPatch, designIds, designFixture, designAtHome },
  run: (deps, { input }) => {
    const atHome = designHomeCommand.safeParse(input);
    if (atHome.success) return deps.designAtHome.run({ input: atHome.data });

    const copyCommand = designCopyCommand.parse(input);
    switch (copyCommand.kind) {
      case "copy":
        return deps.designCopy.run({ input: copyCommand });
      case "patch":
        return deps.designPatch.run();
      case "ids":
        return deps.designIds.run();
      case "fixture":
        return deps.designFixture.run({ input: copyCommand.act });
    }
  },
});
