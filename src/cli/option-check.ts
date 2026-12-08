import { cp, mkdir, readdir, realpath, rm, symlink } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { optionChain } from "@/embed/option.server";

import { fixtureFindings } from "./design-fixtures";
import { exits } from "./exit";
import { optionBehind, pathExists } from "./option";
import { optionGit, optionGitText } from "./option-git";
import { say } from "./output";

const checkInput = z.object({
  home: z.string(),
  root: z.string(),
  options: z.string(),
  name: z.string(),
});

export const optionLayerFiles = operation({
  label: "cli.optionLayerFiles",
  input: z.object({ options: z.string(), name: z.string() }),
  depends: { optionChain },
  run: async ({ optionChain }, { input: { options, name } }) => {
    const chain = await optionChain.run({ input: { options, option: name } });
    const files = new Map<string, string>();
    for (const one of [...chain].reverse()) {
      const folder = join(options, one.name);
      const entries = await readdir(folder, { withFileTypes: true, recursive: true });
      for (const entry of entries.filter((item) => item.isFile() && item.name !== "option.json")) {
        const held = join(entry.parentPath, entry.name);
        files.set(relative(folder, held), held);
      }

      for (const path of one.removed) files.delete(path);
    }

    const removed = chain.flatMap((one) => one.removed);
    return { files: [...files.entries()], removed };
  },
});

export const repoFiles = operation({
  label: "cli.optionRepoFiles",
  input: z.string(),
  depends: { optionGitText },
  run: async ({ optionGitText }, { input: root }) => {
    const args = ["ls-files", "-co", "--exclude-standard", "-z"];
    const text = await optionGitText.run({ input: { cwd: root, args } });
    return text.split("\0").filter((path) => path.length > 0);
  },
});

export const moduleNames = operation({
  label: "cli.optionModuleNames",
  input: z.string(),
  run: async (_, { input: modules }) => {
    const names = await readdir(modules);
    const lists = await Promise.all(
      names.map(async (name) =>
        name.startsWith("@")
          ? (await readdir(join(modules, name))).map((one) => `${name}/${one}`)
          : [name],
      ),
    );
    return lists.flat();
  },
});

export const linkModule = operation({
  label: "cli.optionLinkModule",
  input: z.object({ root: z.string(), tree: z.string(), modules: z.string(), name: z.string() }),
  run: async (_, { input: { root, tree, modules, name } }) => {
    const held = join(root, modules, name);
    const [home, real] = await Promise.all([realpath(root), realpath(held).catch(() => held)]);

    const inside = relative(home, real);
    const workspace = !inside.startsWith("..") && !inside.split("/").includes("node_modules");
    const place = join(tree, modules, name);

    await mkdir(dirname(place), { recursive: true });
    await symlink(workspace ? join(tree, inside) : held, place);
  },
});

export const linkModules = operation({
  label: "cli.optionLinkModules",
  input: z.object({ root: z.string(), tree: z.string(), paths: z.array(z.string()) }),
  depends: { pathExists, moduleNames, linkModule },
  run: async (deps, { input: { root, tree, paths } }) => {
    const packages = paths.filter(
      (path) => path === "package.json" || path.endsWith("/package.json"),
    );
    const homes = new Set(["", ...packages.map((path) => relative(".", dirname(path)))]);
    for (const home of homes) {
      const modules = join(home, "node_modules");
      if (!(await deps.pathExists.run({ input: join(root, modules) }))) continue;

      const names = await deps.moduleNames.run({ input: join(root, modules) });
      await Promise.all(
        names.map((name) => deps.linkModule.run({ input: { root, tree, modules, name } })),
      );
    }
  },
});

export const mergedTree = operation({
  label: "cli.optionMergedTree",
  input: checkInput,
  depends: { repoFiles, optionLayerFiles, linkModules, pathExists },
  run: async (deps, { input: { home, root, options, name } }) => {
    const local = join(home, "design", ".easel");
    const tree = join(local, "merged", name);
    await rm(tree, { recursive: true, force: true });
    await Bun.write(join(local, ".gitignore"), "*\n");

    const paths = await deps.repoFiles.run({ input: root });
    const apart = [relative(root, options), relative(root, local)].map((path) => `${path}/`);
    const kept = paths.filter((one) => !apart.some((folder) => one.startsWith(folder)));
    for (const path of kept) {
      if (!(await deps.pathExists.run({ input: join(root, path) }))) continue;

      await mkdir(dirname(join(tree, path)), { recursive: true });
      await cp(join(root, path), join(tree, path));
    }

    const layer = await deps.optionLayerFiles.run({ input: { options, name } });
    for (const [path, held] of layer.files) {
      await mkdir(dirname(join(tree, path)), { recursive: true });
      await cp(held, join(tree, path));
    }

    for (const path of layer.removed) await rm(join(tree, path), { force: true });

    await deps.linkModules.run({ input: { root, tree, paths } });
    return { tree, app: join(tree, relative(root, home)), own: layer.files.map(([path]) => path) };
  },
});

export const typeErrors = operation({
  label: "cli.optionTypeErrors",
  input: z.object({ tree: z.string(), app: z.string() }),
  run: async (_, { input: { tree, app } }) => {
    const ran = Bun.spawn(
      ["bunx", "--no-install", "tsc", "--noEmit", "--pretty", "false", "-p", app],
      {
        cwd: app,
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [text, errors] = await Promise.all([
      new Response(ran.stdout).text(),
      new Response(ran.stderr).text(),
      ran.exited,
    ]);
    const lines = `${text}${errors}`.split("\n");

    return lines.flatMap((line) => {
      const found = /^(.+?)\((\d+),\d+\): error (TS\d+: .*)$/.exec(line);
      if (found === null) return [];

      const [, file = "", at = "0", message = ""] = found;
      return [{ path: relative(tree, join(app, file)), line: Number(at), message }];
    });
  },
});

export const freshErrors = operation({
  label: "cli.optionFreshErrors",
  input: z.object({ tree: z.string(), app: z.string(), root: z.string(), home: z.string() }),
  depends: { typeErrors },
  run: async ({ typeErrors }, { input: { tree, app, root, home } }) => {
    const [errors, known] = await Promise.all([
      typeErrors.run({ input: { tree, app } }),
      typeErrors.run({ input: { tree: root, app: home } }),
    ]);

    const seen = new Set(known.map((one) => `${one.path} ${one.message}`));
    const fresh = errors.filter((one) => !seen.has(`${one.path} ${one.message}`));
    return { fresh, known: known.length };
  },
});

const behindFile = z.object({
  path: z.string(),
  start: z.string(),
  now: z.string().nullable(),
  before: z.string(),
});

export const mergeResult = operation({
  label: "cli.optionMergeResult",
  input: z.object({ root: z.string(), options: z.string(), name: z.string(), one: behindFile }),
  depends: { optionGit, optionGitText },
  run: async (deps, { input: { root, options, name, one } }) => {
    if (one.now === null) return "src has no such file";

    const base = join(options, name, `.${one.start}.start`);
    const args = ["cat-file", "-p", one.start];
    await Bun.write(base, await deps.optionGitText.run({ input: { cwd: root, args } }));

    const merge = ["merge-file", "-p", "-q", join(options, name, one.path), base, one.before];
    const ran = await deps.optionGit.run({ input: { cwd: root, args: merge } });
    await rm(base, { force: true });
    return ran.exit === 0
      ? "the 3-way merge is clean"
      : `the 3-way merge has ${ran.exit} conflicts`;
  },
});

export const behindLines = operation({
  label: "cli.optionBehindLines",
  input: checkInput,
  depends: { optionBehind, mergeResult },
  run: async (deps, { input: { root, options, name } }) => {
    const behind = await deps.optionBehind.run({ input: { root, options, name } });
    const lines: string[] = [];
    for (const one of behind) {
      const result = await deps.mergeResult.run({ input: { root, options, name, one } });
      const what = `src changed this file after the option took it; ${result}`;
      lines.push(`${one.path} easel/behind ${name}: ${what}\n  fix: easel option merge ${name}`);
    }

    return lines;
  },
});

export const optionCheck = operation({
  label: "cli.optionCheck",
  input: checkInput,
  depends: { behindLines, mergedTree, freshErrors, fixtureFindings, say },
  run: async (deps, { input }) => {
    const behind = await deps.behindLines.run({ input });
    const merged = await deps.mergedTree.run({ input });
    const { tree, app } = merged;
    const types = await deps.freshErrors.run({
      input: { tree, app, root: input.root, home: input.home },
    });
    const errors = types.fresh;
    const own = new Set(merged.own);
    const mine = errors.filter((one) => own.has(one.path));
    const owed = [
      ...new Set(errors.filter((one) => !own.has(one.path)).map((one) => one.path)),
    ].sort();
    const fixtures = await deps.fixtureFindings.run({ input: merged.app });

    const findings = [
      ...behind,
      ...mine.map(
        (one) =>
          `${one.path}:${one.line} easel/option-types ${one.message}\n  fix: change the file in the option`,
      ),
      ...fixtures.findings,
    ];
    const head =
      findings.length === 0
        ? `easel option check ${input.name}: OK`
        : `easel option check ${input.name}: ${findings.length} findings`;
    const owedLines =
      owed.length === 0
        ? ["owed: none"]
        : [
            `owed: ${owed.length} files outside the option that delivery must change`,
            ...owed.map((path) => `  ${path}`),
          ];
    const knownLines =
      types.known === 0 ? [] : [`src: ${types.known} type errors without the option, not counted`];
    const result = { name: input.name, findings, owed };
    await Bun.write(
      join(input.home, "design", ".easel", "options", `${input.name}.json`),
      `${JSON.stringify(result, null, 2)}\n`,
    );
    deps.say.run({
      input: { json: result, text: [...findings, ...owedLines, ...knownLines, head].join("\n") },
    });

    return findings.length === 0 ? exits.ok : exits.no;
  },
});
