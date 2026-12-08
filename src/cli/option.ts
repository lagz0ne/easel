import { mkdir, mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { optionChain, optionRead, optionRecord } from "@/embed/option.server";

import { exits } from "./exit";
import { say } from "./output";

const optionName = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/, "a name of small letters, digits and -");

const optionActs = [
  z.object({
    kind: z.literal("take"),
    name: optionName,
    paths: z.array(z.string().min(1)).min(1),
    remove: z.boolean(),
  }),
  z.object({ kind: z.literal("show"), name: optionName }),
  z.object({ kind: z.literal("merge"), name: optionName }),
  z.object({ kind: z.literal("patch"), name: optionName }),
  z.object({ kind: z.literal("drop"), name: optionName }),
] as const;

export const optionActCommand = z.discriminatedUnion("kind", [...optionActs]);

export const optionCommand = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("new"), name: optionName, from: optionName.optional() }),
  ...optionActs,
]);

export type OptionCommand = z.infer<typeof optionCommand>;

export const newFile = "new";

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

export const optionWhere = operation({
  label: "cli.optionWhere",
  input: z.string(),
  depends: { optionGit },
  run: async ({ optionGit }, { input: home }) => {
    const top = await optionGit.run({
      input: { cwd: home, args: ["rev-parse", "--show-toplevel"] },
    });
    if (top.exit !== 0) return { kind: "noRepo" as const, why: top.errors.trim() };

    const root = top.text.trim();
    return { kind: "found" as const, root, options: join(home, "design", "options") };
  },
});

export const pathExists = operation({
  label: "cli.pathExists",
  input: z.string(),
  run: (_, { input: path }) =>
    stat(path).then(
      () => true,
      () => false,
    ),
});

export const writeRecord = operation({
  label: "cli.optionWriteRecord",
  input: z.object({ options: z.string(), name: z.string(), record: optionRecord }),
  run: async (_, { input: { options, name, record } }) => {
    await mkdir(join(options, name), { recursive: true });
    await Bun.write(join(options, name, "option.json"), `${JSON.stringify(record, null, 2)}\n`);
  },
});

export const blobOf = operation({
  label: "cli.optionBlobOf",
  input: z.object({ root: z.string(), path: z.string() }),
  depends: { optionGitText },
  run: async ({ optionGitText }, { input: { root, path } }) => {
    const text = await optionGitText.run({
      input: { cwd: root, args: ["hash-object", "-w", path] },
    });
    return text.trim();
  },
});

export const optionOwnFiles = operation({
  label: "cli.optionOwnFiles",
  input: z.object({ options: z.string(), name: z.string() }),
  run: async (_, { input: { options, name } }) => {
    const folder = join(options, name);
    const entries = await readdir(folder, { withFileTypes: true, recursive: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) => relative(folder, join(entry.parentPath, entry.name)))
      .filter((path) => path !== "option.json")
      .sort();
  },
});

export const optionBefore = operation({
  label: "cli.optionBefore",
  input: z.object({ root: z.string(), options: z.string(), name: z.string(), path: z.string() }),
  depends: { optionChain, pathExists },
  run: async ({ optionChain, pathExists }, { input: { root, options, name, path } }) => {
    const chain = await optionChain.run({ input: { options, option: name } });
    for (const one of chain.slice(1)) {
      const held = join(options, one.name, path);
      if (await pathExists.run({ input: held })) return held;
    }

    return join(root, path);
  },
});

export const optionNew = operation({
  label: "cli.optionNew",
  input: z.object({ options: z.string(), name: optionName, from: optionName.optional() }),
  depends: { pathExists, writeRecord, say },
  run: async (deps, { input: { options, name, from } }) => {
    if (await deps.pathExists.run({ input: join(options, name) })) {
      const text = `option new: design/options/${name} exists. Pick another name, or easel option drop ${name}.`;
      deps.say.run({ input: { json: { exists: name }, text, error: true } });
      return exits.no;
    }

    if (
      from !== undefined &&
      !(await deps.pathExists.run({ input: join(options, from, "option.json") }))
    ) {
      const text = `option new: no option ${from}. Name an option of design/options/ in --from.`;
      deps.say.run({ input: { json: { missing: from }, text, error: true } });
      return exits.no;
    }

    const record = from === undefined ? { files: {} } : { from, files: {} };
    await deps.writeRecord.run({ input: { options, name, record } });
    const text = `option new: design/options/${name}${from === undefined ? "" : ` from ${from}`}`;
    deps.say.run({ input: { json: { name, from }, text } });
    return exits.ok;
  },
});

const takeInput = z.object({
  home: z.string(),
  root: z.string(),
  options: z.string(),
  name: optionName,
  remove: z.boolean(),
});

export const optionTakeOne = operation({
  label: "cli.optionTakeOne",
  input: takeInput.extend({ asked: z.string() }),
  depends: { optionBefore, pathExists, blobOf },
  run: async (deps, { input: { home, root, options, name, remove, asked } }) => {
    const path = relative(root, resolve(home, asked));
    if (path.startsWith("..") || /(^|\/)design\/options\//.test(path)) {
      return { kind: "outside" as const, path: asked };
    }

    const before = await deps.optionBefore.run({ input: { root, options, name, path } });
    if (!(await deps.pathExists.run({ input: before }))) return { kind: "missing" as const, path };

    const blob = await deps.blobOf.run({ input: { root, path: before } });
    if (!remove) {
      const target = join(options, name, path);
      await mkdir(dirname(target), { recursive: true });
      await Bun.write(target, Bun.file(before));
    }

    return { kind: "taken" as const, path, blob };
  },
});

export const optionTake = operation({
  label: "cli.optionTake",
  input: takeInput.extend({ paths: z.array(z.string()) }),
  depends: { optionRead, optionTakeOne, writeRecord, say },
  run: async (deps, { input }) => {
    const { options, name, remove } = input;
    const record = await deps.optionRead.run({ input: { options, option: name } });
    const files = { ...record.files };
    const removed = new Set(record.removed ?? []);
    for (const asked of input.paths) {
      const one = await deps.optionTakeOne.run({ input: { ...input, asked } });
      if (one.kind === "outside") {
        const text = `option take: ${one.path} is outside the repo or in design/options. Name a file of the repo.`;
        deps.say.run({ input: { json: { outside: one.path }, text, error: true } });
        return exits.no;
      }

      if (one.kind === "missing") {
        const text = `option take: no file ${one.path}. Write a new file in design/options/${name}/${one.path}.`;
        deps.say.run({ input: { json: { missing: one.path }, text, error: true } });
        return exits.no;
      }

      files[one.path] = one.blob;
      if (remove) removed.add(one.path);
    }

    const gone = removed.size > 0 ? { removed: [...removed].sort() } : {};
    await deps.writeRecord.run({ input: { options, name, record: { ...record, files, ...gone } } });
    const verb = remove ? "removes" : "takes";
    const lines = [
      `option ${name} ${verb} ${input.paths.length} files`,
      ...input.paths.map((one) => `  ${one}`),
    ];
    deps.say.run({ input: { json: { name, taken: input.paths, remove }, text: lines.join("\n") } });
    return exits.ok;
  },
});

const classOrder = [
  "look",
  "composition",
  "client state",
  "data",
  "place",
  "words",
  "answers",
  "logic",
] as const;

type ChangeKind = (typeof classOrder)[number];

const pathKinds: ReadonlyArray<readonly [RegExp, ChangeKind]> = [
  [/\.css$/, "look"],
  [/\/src\/ui\/tokens\//, "look"],
  [/(^|\/)design\/(fixtures|cases)\//, "answers"],
  [/(^|\/)(i18n|messages)\//, "words"],
  [/contract\.ts$/, "data"],
  [/routes\.tsx?$/, "place"],
];

export const cellCount = operation({
  label: "cli.optionCellCount",
  input: z.string(),
  run: (_, { input: source }) => (source.match(/\bdata(<[^>]*>)?\(\{/g) ?? []).length,
});

export const optionKind = operation({
  label: "cli.optionKind",
  input: z.object({ path: z.string(), text: z.string(), was: z.string() }),
  depends: { cellCount },
  run: ({ cellCount }, { input: { path, text, was } }): ChangeKind => {
    const hit = pathKinds.find(([pattern]) => pattern.test(path));
    if (hit !== undefined) return hit[1];
    if (cellCount.run({ input: text }) !== cellCount.run({ input: was })) return "client state";

    return path.endsWith(".tsx") ? "composition" : "logic";
  },
});

export const newMatches = operation({
  label: "cli.optionNewMatches",
  input: z.object({ pattern: z.instanceof(RegExp), text: z.string(), was: z.string() }),
  run: (_, { input: { pattern, text, was } }) => {
    const had = new Set(was.match(pattern) ?? []);
    return [...new Set(text.match(pattern) ?? [])].filter((one) => !had.has(one));
  },
});

export const optionNotes = operation({
  label: "cli.optionNotes",
  input: z.object({ kind: z.string(), text: z.string(), was: z.string() }),
  depends: { newMatches },
  run: ({ newMatches }, { input: { kind, text, was } }) => {
    if (kind === "words") {
      const pattern = /^\s*"?[\w.]+"?:/gm;
      const keys = newMatches.run({ input: { pattern, text, was } });
      return keys.map((key) => `+ text ${key.trim().replace(/:$/, "").replaceAll('"', "")}`);
    }

    if (kind !== "place") return [];

    const routes = newMatches.run({ input: { pattern: /path: "[^"]+"/g, text, was } });
    return routes.map((one) => `+ route ${one.slice("path: ".length)}`);
  },
});

export const lineCounts = operation({
  label: "cli.optionLineCounts",
  input: z.object({ cwd: z.string(), before: z.string().nullable(), after: z.string() }),
  depends: { optionGit },
  run: async ({ optionGit }, { input: { cwd, before, after } }) => {
    if (before === null) {
      const lines = (await readFile(after, "utf8")).split("\n").length;
      return { added: lines, removed: 0 };
    }

    const args = ["diff", "--no-index", "--numstat", before, after];
    const ran = await optionGit.run({ input: { cwd, args } });
    const [added = "0", removed = "0"] = ran.text.split("\t");
    return { added: Number(added), removed: Number(removed) };
  },
});

const showInput = z.object({ root: z.string(), options: z.string(), name: optionName });

export const optionShowFile = operation({
  label: "cli.optionShowFile",
  input: showInput.extend({ path: z.string() }),
  depends: { optionBefore, pathExists, optionKind, optionNotes, lineCounts },
  run: async (deps, { input: { root, options, name, path } }) => {
    const before = await deps.optionBefore.run({ input: { root, options, name, path } });
    const found = await deps.pathExists.run({ input: before });
    const held = join(options, name, path);
    const text = await readFile(held, "utf8");
    const was = found ? await readFile(before, "utf8") : "";

    const kind = deps.optionKind.run({ input: { path, text, was } });
    const notes = deps.optionNotes.run({ input: { kind, text, was } });
    const counts = { cwd: root, before: found ? before : null, after: held };
    const { added, removed } = await deps.lineCounts.run({ input: counts });

    const state = found ? "changed" : "new";
    const layer = /src\/ui\/(atoms|molecules|organisms|templates|tokens)\//.exec(path)?.[1];
    const lines = [
      `  ${kind.padEnd(13)}${state.padEnd(8)}+${added} -${removed}  ${path}`,
      ...notes.map((note) => `      ${note}`),
      ...(layer === undefined ? [] : [`      design system, layer ${layer}`]),
    ];
    return { row: { path, kind, state, added, removed }, lines };
  },
});

export const optionShow = operation({
  label: "cli.optionShow",
  input: showInput,
  depends: { optionRead, optionOwnFiles, optionShowFile, say },
  run: async (deps, { input }) => {
    const { options, name } = input;
    const record = await deps.optionRead.run({ input: { options, option: name } });
    const files = await deps.optionOwnFiles.run({ input: { options, name } });
    const shown = await Promise.all(
      files.map((path) => deps.optionShowFile.run({ input: { ...input, path } })),
    );
    const gone = (record.removed ?? []).map((path) => ({
      row: { path, kind: "composition", state: "removed", added: 0, removed: 0 },
      lines: [`  ${"composition".padEnd(13)}${"removed".padEnd(8)}       ${path}`],
    }));

    const all = [...shown, ...gone];
    const kinds = all.map((one) => one.row.kind);
    const classes = classOrder
      .filter((kind) => kinds.includes(kind))
      .map((kind) => `${kind} ${kinds.filter((one) => one === kind).length}`);
    const owed = kinds.includes("data")
      ? `a contract changes: run easel option check ${name} for the owed server files`
      : "none from a contract";
    const from = record.from === undefined ? "" : ` (from ${record.from})`;
    const lines = [
      `option ${name}${from}`,
      ...all.flatMap((one) => one.lines),
      `classes: ${classes.join(", ") || "none"}`,
      `server work: ${owed}`,
    ];
    const json = { name, from: record.from, files: all.map((one) => one.row) };
    deps.say.run({ input: { json, text: lines.join("\n") } });
    return exits.ok;
  },
});

export const optionBehind = operation({
  label: "cli.optionBehind",
  input: z.object({ root: z.string(), options: z.string(), name: optionName }),
  depends: { optionRead, optionBefore, pathExists, optionGitText },
  run: async (deps, { input: { root, options, name } }) => {
    const record = await deps.optionRead.run({ input: { options, option: name } });
    const behind: Array<{ path: string; start: string; now: string | null; before: string }> = [];
    for (const [path, start] of Object.entries(record.files)) {
      if (start === newFile) continue;

      const before = await deps.optionBefore.run({ input: { root, options, name, path } });
      if (!(await deps.pathExists.run({ input: before }))) {
        behind.push({ path, start, now: null, before });
        continue;
      }

      const args = ["hash-object", before];
      const now = (await deps.optionGitText.run({ input: { cwd: root, args } })).trim();
      if (now !== start) behind.push({ path, start, now, before });
    }

    return behind;
  },
});

const behindFile = z.object({
  path: z.string(),
  start: z.string(),
  now: z.string().nullable(),
  before: z.string(),
});

export const optionMergeFile = operation({
  label: "cli.optionMergeFile",
  input: showInput.extend({ one: behindFile, work: z.string() }),
  depends: { optionGit, optionGitText, blobOf },
  run: async (deps, { input: { root, options, name, one, work } }) => {
    if (one.now === null) {
      const line = `  gone      ${one.path}: src has no such file. Keep it as a new file, or drop it.`;
      return { line, conflicts: 1, blob: one.start };
    }

    const base = join(work, "base");
    const args = ["cat-file", "-p", one.start];
    await Bun.write(base, await deps.optionGitText.run({ input: { cwd: root, args } }));
    const ours = join(options, name, one.path);
    const labels = ["-L", `option ${name}`, "-L", "start", "-L", "src"];
    const merge = ["merge-file", ...labels, ours, base, one.before];
    const ran = await deps.optionGit.run({ input: { cwd: root, args: merge } });
    const blob = await deps.blobOf.run({ input: { root, path: one.before } });
    if (ran.exit === 0) return { line: `  clean     ${one.path}`, conflicts: 0, blob };

    const line = `  conflict  ${one.path}: ${ran.exit} conflicts. Edit the marks of git in the option file.`;
    return { line, conflicts: ran.exit, blob };
  },
});

export const optionMerge = operation({
  label: "cli.optionMerge",
  input: showInput,
  depends: { optionBehind, optionRead, optionMergeFile, writeRecord, say },
  run: async (deps, { input }) => {
    const { options, name } = input;
    const behind = await deps.optionBehind.run({ input });
    if (behind.length === 0) {
      deps.say.run({
        input: {
          json: { name, behind: [], conflicts: 0 },
          text: `option merge: ${name} is not behind`,
        },
      });
      return exits.ok;
    }

    const record = await deps.optionRead.run({ input: { options, option: name } });
    const files = { ...record.files };
    const work = await mkdtemp(join(tmpdir(), "easel-option-merge-"));
    const results = [];
    try {
      for (const one of behind) {
        const merged = await deps.optionMergeFile.run({ input: { ...input, one, work } });
        files[one.path] = merged.blob;
        results.push(merged);
      }
    } finally {
      await rm(work, { recursive: true, force: true });
    }

    await deps.writeRecord.run({ input: { options, name, record: { ...record, files } } });
    const conflicts = results.reduce((total, one) => total + one.conflicts, 0);
    const head = `option merge: ${behind.length} files of ${name}, ${conflicts} conflicts`;
    const text = [head, ...results.map((one) => one.line)].join("\n");
    deps.say.run({
      input: { json: { name, behind: behind.map((one) => one.path), conflicts }, text },
    });
    return conflicts === 0 ? exits.ok : exits.no;
  },
});

export const startText = operation({
  label: "cli.optionStartText",
  input: z.object({ root: z.string(), start: z.string().optional(), path: z.string() }),
  depends: { optionGitText },
  run: async ({ optionGitText }, { input: { root, start, path } }) => {
    if (start === undefined || start === newFile) return readFile(join(root, path), "utf8");

    return optionGitText.run({ input: { cwd: root, args: ["cat-file", "-p", start] } });
  },
});

export const patchSides = operation({
  label: "cli.optionPatchSides",
  input: showInput.extend({ work: z.string() }),
  depends: { optionRead, optionOwnFiles, startText },
  run: async (deps, { input: { root, options, name, work } }) => {
    const record = await deps.optionRead.run({ input: { options, option: name } });
    const files = await deps.optionOwnFiles.run({ input: { options, name } });
    await mkdir(join(work, "a"), { recursive: true });
    await mkdir(join(work, "b"), { recursive: true });
    for (const path of files) {
      await mkdir(dirname(join(work, "b", path)), { recursive: true });
      await Bun.write(join(work, "b", path), Bun.file(join(options, name, path)));
    }

    const known = Object.entries(record.files).filter(
      ([path, start]) => start !== newFile && files.includes(path),
    );
    const sides = [...known.map(([path]) => path), ...(record.removed ?? [])];
    for (const path of sides) {
      const text = await deps.startText.run({ input: { root, start: record.files[path], path } });
      await mkdir(dirname(join(work, "a", path)), { recursive: true });
      await Bun.write(join(work, "a", path), text);
    }
  },
});

export const optionPatch = operation({
  label: "cli.optionPatch",
  input: showInput,
  depends: { patchSides, optionGit, say },
  run: async (deps, { input }) => {
    const work = await mkdtemp(join(tmpdir(), "easel-option-patch-"));
    try {
      await deps.patchSides.run({ input: { ...input, work } });
      const prefixes = ["--src-prefix=", "--dst-prefix="];
      const args = ["diff", "--no-index", "--no-color", "--full-index", ...prefixes, "a", "b"];
      const ran = await deps.optionGit.run({ input: { cwd: work, args } });
      if (ran.exit > 1) throw new Error(`git diff: ${ran.errors.trim()}`);

      deps.say.run({
        input: { json: { name: input.name, patch: ran.text }, text: ran.text.trimEnd() },
      });
      return exits.ok;
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  },
});

export const optionDrop = operation({
  label: "cli.optionDrop",
  input: z.object({ options: z.string(), name: optionName }),
  depends: { say },
  run: async ({ say }, { input: { options, name } }) => {
    await rm(join(options, name), { recursive: true, force: true });
    say.run({
      input: { json: { dropped: name }, text: `option drop: design/options/${name} is gone` },
    });
    return exits.ok;
  },
});

export const optionAct = operation({
  label: "cli.optionAct",
  input: z.object({
    home: z.string(),
    root: z.string(),
    options: z.string(),
    act: optionActCommand,
  }),
  depends: { optionTake, optionShow, optionMerge, optionPatch, optionDrop },
  run: (deps, { input: { home, root, options, act } }) => {
    const at = { root, options, name: act.name };
    switch (act.kind) {
      case "take":
        return deps.optionTake.run({
          input: { ...at, home, paths: act.paths, remove: act.remove },
        });
      case "show":
        return deps.optionShow.run({ input: at });
      case "merge":
        return deps.optionMerge.run({ input: at });
      case "patch":
        return deps.optionPatch.run({ input: at });
      case "drop":
        return deps.optionDrop.run({ input: { options, name: act.name } });
    }
  },
});

export const optionRun = operation({
  label: "cli.option",
  input: z.object({ home: z.string(), act: optionCommand }),
  depends: { optionWhere, pathExists, optionNew, optionAct, say },
  run: async (deps, { input: { home, act } }) => {
    const where = await deps.optionWhere.run({ input: home });
    if (where.kind === "noRepo") {
      const text = `option: ${home} is not in a git repo. Run easel option in the folder of the app.`;
      deps.say.run({ input: { json: { git: where.why }, text, error: true } });
      return exits.no;
    }

    const { root, options } = where;
    if (act.kind === "new") {
      return deps.optionNew.run({ input: { options, name: act.name, from: act.from } });
    }

    if (!(await deps.pathExists.run({ input: join(options, act.name, "option.json") }))) {
      const text = `option: no option ${act.name} in design/options. Run: easel option new ${act.name}`;
      deps.say.run({ input: { json: { missing: act.name }, text, error: true } });
      return exits.no;
    }

    return deps.optionAct.run({ input: { home, root, options, act } });
  },
});
