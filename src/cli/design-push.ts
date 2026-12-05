import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import {
  boxAt,
  pushedFile,
  pushedFrame,
  pushedPath,
  snapshotKey,
  snapshotMeta,
  snapshotsPath,
} from "@/embed/snapshot";
import { graphViews } from "@/embed/walk.server";
import { canvasKey, putOutput } from "@/frames/contract";

import { copyIdViews } from "./design-annotations";
import { exits } from "./exit";
import { sendPut } from "./frames";
import { say } from "./output";

export const pushCommand = z.object({ canvas: canvasKey });

const snapshotFile = z.object({
  key: z.string(),
  size: z.object({ w: z.number(), h: z.number() }),
  html: z.string(),
  hash: z.string(),
});

const readJson = operation({
  label: "cli.readJson",
  input: z.string(),
  run: async (_, { input: path }) => {
    const file = Bun.file(path);
    if (!(await file.exists())) {
      return null;
    }

    return file.json().then(
      (value: unknown) => value,
      () => null,
    );
  },
});

export const readPushed = operation({
  label: "cli.readPushed",
  input: z.string(),
  depends: { readJson },
  run: async ({ readJson }, { input: home }) => {
    const read = pushedFile.safeParse(await readJson.run({ input: join(home, pushedPath) }));

    return read.success ? read.data : { canvas: "", frames: {} };
  },
});

export const snapshotFiles = operation({
  label: "cli.snapshotFiles",
  input: z.string(),
  run: async (_, { input: home }) => {
    const folder = join(home, snapshotsPath);
    const names = await readdir(folder).then(
      (found) => found,
      () => [],
    );
    const files = [];
    for (const name of names.filter((one) => one.endsWith(".html")).toSorted()) {
      const key = name.slice(0, -".html".length);
      const sized = snapshotKey.safeParse(key);
      if (sized.success) {
        const [, w = "0", h = "0"] = /@(\d+)x(\d+)$/.exec(key) ?? [];
        const html = await Bun.file(join(folder, name)).text();
        const hash = new Bun.CryptoHasher("sha256").update(html).digest("hex");
        files.push({ key, size: { w: Number(w), h: Number(h) }, html, hash });
      }
    }

    return files;
  },
});

const putSnapshot = operation({
  label: "cli.putSnapshot",
  input: z.object({ canvas: canvasKey, file: snapshotFile, known: pushedFrame.nullable() }),
  depends: { sendPut },
  run: async ({ sendPut }, { input: { canvas, file, known } }) => {
    const command =
      known === null
        ? { canvas, name: file.key, size: file.size }
        : { canvas, id: known.id, base: known.version };
    const sent = await sendPut.run({ input: { command, doc: { html: file.html }, bytes: 0 } });
    if (!sent.answered) {
      return { exit: sent.exit, answer: null };
    }

    return { exit: null, answer: sent.answer };
  },
});

export const putLine = operation({
  label: "cli.putLine",
  input: z.object({ key: z.string(), hash: z.string(), answer: putOutput }),
  run: (_, { input: { key, hash, answer } }) => {
    if (answer.kind === "created" || answer.kind === "updated" || answer.kind === "unchanged") {
      const frame = { id: answer.id, version: answer.version, hash };

      return { line: `${key}: ${answer.kind} ${answer.id} v${answer.version}`, frame };
    }
    if (answer.kind === "stale") {
      const line = `${key}: stale: a person changed the frame ${answer.id} on the canvas (v${answer.version}). Delete its line in ${pushedPath} to put a new frame.`;

      return { line, frame: null };
    }

    return { line: `${key}: ${answer.kind}`, frame: null };
  },
});

const pushOne = operation({
  label: "cli.pushOne",
  input: z.object({ canvas: canvasKey, file: snapshotFile, known: pushedFrame.nullable() }),
  depends: { putSnapshot, putLine },
  run: async ({ putSnapshot, putLine }, { input }) => {
    const first = await putSnapshot.run({ input });
    const gone = first.answer?.kind === "gone" && input.known !== null;
    const sent = gone ? await putSnapshot.run({ input: { ...input, known: null } }) : first;
    if (sent.answer === null) {
      return { exit: sent.exit, line: "", frame: null };
    }

    const { key, hash } = input.file;
    return { exit: null, ...putLine.run({ input: { key, hash, answer: sent.answer } }) };
  },
});

const pushAll = operation({
  label: "cli.pushAll",
  input: z.object({
    canvas: canvasKey,
    files: z.array(snapshotFile),
    known: z.record(z.string(), pushedFrame),
  }),
  depends: { pushOne },
  run: async ({ pushOne }, { input: { canvas, files, known } }) => {
    const frames = { ...known };
    const lines: string[] = [];
    for (const file of files) {
      const before = known[file.key] ?? null;
      if (before?.hash === file.hash) {
        lines.push(`${file.key}: same as ${before.id} v${before.version}`);
        continue;
      }

      const sent = await pushOne.run({ input: { canvas, file, known: before } });
      if (sent.exit !== null) {
        return { exit: sent.exit, frames, lines };
      }

      lines.push(sent.line);
      if (sent.frame !== null) {
        frames[file.key] = sent.frame;
      }
    }

    return { exit: null, frames, lines };
  },
});

export const designPush = operation({
  label: "cli.designPush",
  input: z.object({ home: z.string(), canvas: canvasKey }),
  depends: { snapshotFiles, readPushed, pushAll, say },
  run: async (deps, { input: { home, canvas } }) => {
    const files = await deps.snapshotFiles.run({ input: home });
    if (files.length === 0) {
      const text = `easel push: no snapshots in ${snapshotsPath}. Open /easel: each frame saves its snapshot.`;
      deps.say.run({ input: { json: { missing: snapshotsPath }, text, error: true } });
      return exits.no;
    }

    const pushed = await deps.readPushed.run({ input: home });
    const known = pushed.canvas === canvas ? pushed.frames : {};
    const done = await deps.pushAll.run({ input: { canvas, files, known } });
    await Bun.write(
      join(home, pushedPath),
      `${JSON.stringify({ canvas, frames: done.frames }, null, 2)}\n`,
    );
    if (done.exit !== null) {
      return done.exit;
    }

    const missed = files.filter((file) => done.frames[file.key]?.hash !== file.hash).length;
    const summary = `easel push: ${files.length - missed} of ${files.length} snapshots on ${canvas}`;
    const text = [...done.lines, summary].join("\n");
    deps.say.run({ input: { json: { canvas, frames: done.frames, missed }, text } });
    return missed === 0 ? exits.ok : exits.no;
  },
});

const snapshotBoxes = operation({
  label: "cli.snapshotBoxes",
  input: z.object({ home: z.string(), key: z.string() }),
  depends: { readJson },
  run: async ({ readJson }, { input: { home, key } }) => {
    const read = snapshotMeta.safeParse(
      await readJson.run({ input: join(home, snapshotsPath, `${key}.json`) }),
    );

    return read.success ? read.data : null;
  },
});

const viewsOfCopy = operation({
  label: "cli.viewsOfCopy",
  input: z.string(),
  depends: { copyIdViews },
  run: async ({ copyIdViews }, { input: home }) => {
    const copy = join(home, "design", "copy");
    const found = await stat(copy).then(
      () => true,
      () => false,
    );
    if (!found) {
      return {};
    }

    return copyIdViews.run({ input: copy });
  },
});

const viewFactsOfApp = operation({
  label: "cli.viewFactsOfApp",
  input: z.object({ home: z.string(), view: z.string() }),
  depends: { graphViews },
  run: async ({ graphViews }, { input: { home, view } }) => {
    const graph = await readFile(join(home, "tinker.graph"), "utf8").then(
      (text) => text,
      () => "",
    );
    const facts = graphViews.run({ input: graph })[view] ?? { reads: [], runs: [] };

    return `reads{${facts.reads.join(",")}} runs{${facts.runs.join(",")}}`;
  },
});

export const elementLine = operation({
  label: "cli.elementLine",
  input: z.object({
    home: z.string(),
    canvas: z.string(),
    frameId: z.string().nullable(),
    x: z.number(),
    y: z.number(),
  }),
  depends: { readPushed, snapshotBoxes, boxAt, viewsOfCopy, viewFactsOfApp },
  run: async (deps, { input: { home, canvas, frameId, x, y } }) => {
    const pushed = await deps.readPushed.run({ input: home });
    const key = Object.keys(pushed.frames).find((one) => pushed.frames[one]?.id === frameId);
    if (pushed.canvas !== canvas || key === undefined) {
      return null;
    }

    const meta = await deps.snapshotBoxes.run({ input: { home, key } });
    if (meta === null) {
      return `the element: unknown, as ${snapshotsPath}/${key}.json has no boxes`;
    }

    const at = deps.boxAt.run({ input: { boxes: meta.boxes, x, y } });
    if (at.kind === "none") {
      return `the element: none at ${x},${y} of ${key}`;
    }

    const views = await deps.viewsOfCopy.run({ input: home });
    const view = views[at.box.id];
    if (view === undefined) {
      return `the element: ${at.box.id} in no view, as design/copy has no such id now (${key}, base ${meta.base})`;
    }

    const facts = await deps.viewFactsOfApp.run({ input: { home, view } });
    return `the element: ${at.box.id} in ${view} ${facts} (${key}, base ${meta.base})`;
  },
});
