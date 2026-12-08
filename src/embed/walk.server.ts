import { createHash } from "node:crypto";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";

import { operation, resource } from "@tinkered/core";
import {
  type Declaration,
  type ExportDefaultDeclarationKind,
  type JSXAttributeItem,
  type JSXElementName,
  type JSXMemberExpressionObject,
  type Program,
  type Statement,
  Visitor,
} from "oxc-parser";
import { z } from "zod";

import { oxc } from "@/kit/oxc.server";

export type HostOpening = {
  start: number;
  nameEnd: number;
  id: string | null;
  name: JSXElementName;
  attributes: JSXAttributeItem[];
};

export type TopDeclaration = { start: number; end: number; name: string };

const easelIdName = "data-easel-id";

const localSource = /^(\.|\/|@\/|~\/|#)/;

export const embedJsx = resource({
  label: "embed.jsx",
  target: "scope",
  depends: { oxc },
  factory: ({ oxc }) => ({
    parse: (path: string, source: string) => {
      const parsed = oxc.parseSync(path, source);
      const first = parsed.errors[0];
      if (first) throw new Error(`${path}: ${first.message}`);
      return parsed.program;
    },
    openings: (program: Program) => {
      const found: HostOpening[] = [];
      new Visitor({
        JSXOpeningElement: (node) => {
          const mark = node.attributes.find(
            (one) =>
              one.type === "JSXAttribute" &&
              one.name.type === "JSXIdentifier" &&
              one.name.name === easelIdName,
          );
          const value =
            mark?.type === "JSXAttribute" && mark.value?.type === "Literal" ? mark.value.value : "";

          const id = mark === undefined ? null : String(value);
          const { attributes } = node;
          found.push({
            start: node.start,
            nameEnd: node.name.end,
            id,
            name: node.name,
            attributes,
          });
        },
      }).visit(program);
      return found;
    },
  }),
});

export const jsxRoot = operation({
  label: "embed.jsxRoot",
  input: z.custom<JSXElementName>(),
  run: (_, { input: name }) => {
    let at: JSXElementName | JSXMemberExpressionObject = name;
    while (at.type === "JSXMemberExpression") {
      at = at.object;
    }

    return at.type === "JSXIdentifier" ? at.name : "";
  },
});

export const packageImports = operation({
  label: "embed.packageImports",
  input: z.custom<Program>(),
  run: (_, { input: program }) =>
    program.body.flatMap((statement) => {
      if (statement.type !== "ImportDeclaration" || statement.importKind === "type") {
        return [];
      }

      const source = statement.source.value;
      if (localSource.test(source) || source === "react") {
        return [];
      }

      return statement.specifiers.map((one) => one.local.name);
    }),
});

export const elementOpenings = operation({
  label: "embed.elementOpenings",
  input: z.custom<Program>(),
  depends: { embedJsx, jsxRoot, packageImports },
  run: ({ embedJsx, jsxRoot, packageImports }, { input: program }) => {
    const packaged = new Set(packageImports.run({ input: program }));
    return embedJsx.openings(program).filter((opening) => {
      const root = jsxRoot.run({ input: opening.name });
      const host = opening.name.type === "JSXIdentifier" && /^[a-z]/.test(root);
      return host || packaged.has(root);
    });
  },
});

const sourceFile = z.object({ path: z.string(), source: z.string() });

export const declarationOf = operation({
  label: "embed.declarationOf",
  input: z.custom<Statement>(),
  run: (_, { input: statement }) => {
    const exported =
      statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration";
    return { inner: exported ? statement.declaration : statement };
  },
});

export const declarationName = operation({
  label: "embed.declarationName",
  input: z.custom<Statement | Declaration | ExportDefaultDeclarationKind>(),
  run: (_, { input: declaration }) => {
    if (declaration.type === "FunctionDeclaration") return declaration.id?.name ?? null;
    if (declaration.type !== "VariableDeclaration") return null;

    const id = declaration.declarations[0]?.id;
    return id?.type === "Identifier" ? id.name : null;
  },
});

export const insertAt = operation({
  label: "embed.insertAt",
  input: z.object({ source: z.string(), inserts: z.array(z.tuple([z.number(), z.string()])) }),
  run: (_, { input: { source, inserts } }) => {
    const late = [...inserts].sort((a, b) => b[0] - a[0]);
    return late.reduce((text, [at, add]) => text.slice(0, at) + add + text.slice(at), source);
  },
});

export const addEaselIds = operation({
  label: "embed.addIds",
  input: sourceFile,
  depends: { embedJsx, insertAt, elementOpenings },
  run: ({ embedJsx, insertAt, elementOpenings }, { input: { path, source }, random }) => {
    const program = embedJsx.parse(path, source);
    const bare = elementOpenings.run({ input: program }).filter((opening) => opening.id === null);
    const inserts = bare.map((opening): [number, string] => {
      const id = Math.floor(random.next() * 2 ** 32)
        .toString(16)
        .padStart(8, "0");
      return [opening.nameEnd, ` ${easelIdName}="${id}"`];
    });
    return { source: insertAt.run({ input: { source, inserts } }), added: bare.length };
  },
});

export const topDeclarations = operation({
  label: "embed.topDeclarations",
  input: z.custom<Program>(),
  depends: { declarationOf, declarationName },
  run: ({ declarationOf, declarationName }, { input: program }) =>
    program.body.flatMap((statement): TopDeclaration[] => {
      const { inner } = declarationOf.run({ input: statement });
      const name = inner === null ? null : declarationName.run({ input: inner });
      return name === null ? [] : [{ start: statement.start, end: statement.end, name }];
    }),
});

const viewSource = sourceFile.extend({ file: z.string() });

export const viewOpenings = operation({
  label: "embed.viewOpenings",
  input: viewSource,
  depends: { embedJsx, topDeclarations, elementOpenings },
  run: ({ embedJsx, topDeclarations, elementOpenings }, { input: { path, source, file } }) => {
    const program = embedJsx.parse(path, source);
    const tops = topDeclarations.run({ input: program });
    return elementOpenings.run({ input: program }).flatMap((opening) => {
      const top = tops.find((one) => one.start <= opening.start && opening.start < one.end);
      if (opening.id === null || top === undefined) {
        return [];
      }

      return [{ nameEnd: opening.nameEnd, id: opening.id, view: `${file}#${top.name}` }];
    });
  },
});

export const stampViews = operation({
  label: "embed.stampViews",
  input: viewSource,
  depends: { insertAt, viewOpenings },
  run: ({ insertAt, viewOpenings }, { input }) => {
    const inserts = viewOpenings
      .run({ input })
      .map((opening): [number, string] => [opening.nameEnd, ` data-easel-view="${opening.view}"`]);
    const source = insertAt.run({ input: { source: input.source, inserts } });
    return { source, stamped: inserts.length };
  },
});

export const staticClass = operation({
  label: "embed.staticClass",
  input: z.custom<JSXAttributeItem[]>(),
  run: (_, { input: attributes }) => {
    const found = attributes.find(
      (one) =>
        one.type === "JSXAttribute" &&
        one.name.type === "JSXIdentifier" &&
        one.name.name === "className",
    );
    if (found?.type !== "JSXAttribute" || found.value?.type !== "Literal") return "";

    return String(found.value.value);
  },
});

export const stampSrc = operation({
  label: "embed.stampSrc",
  input: viewSource,
  depends: { embedJsx, insertAt, topDeclarations, elementOpenings, staticClass },
  run: (deps, { input: { path, source, file } }) => {
    const program = deps.embedJsx.parse(path, source);
    const tops = deps.topDeclarations.run({ input: program });
    const seen = new Map<string, number>();

    const inserts = deps.elementOpenings.run({ input: program }).flatMap((opening) => {
      const top = tops.find((one) => one.start <= opening.start && opening.start < one.end);
      if (opening.id !== null || top === undefined) return [];

      const view = `${file}#${top.name}`;
      const tag = source.slice(opening.name.start, opening.name.end);
      const style = deps.staticClass.run({ input: opening.attributes });
      const what = `${view}|${tag}|${style}`;

      const count = seen.get(what) ?? 0;
      seen.set(what, count + 1);
      const id = createHash("sha1").update(`${what}|${count}`).digest("hex").slice(0, 8);

      const insert: [number, string] = [
        opening.nameEnd,
        ` ${easelIdName}="${id}" data-easel-view="${view}"`,
      ];
      return [insert];
    });

    const stamped = deps.insertAt.run({ input: { source, inserts } });
    return { source: stamped, stamped: inserts.length };
  },
});

const capsulesList = "capsules: [";

const tagsList = "tags: [";

const presetsList = "presets: [";

export const scopeLists = operation({
  label: "embed.scopeLists",
  input: z.object({ source: z.string(), at: z.number() }),
  run: (_, { input: { source, at } }) => {
    const tags = source.indexOf(tagsList);
    const presets = source.indexOf(presetsList);
    const fresh = [
      tags < 0 ? `${tagsList}wireLayers(easelLayers)], ` : "",
      presets < 0 ? `${presetsList}...easelLayers.presets], ` : "",
    ].join("");

    const inserts: Array<[number, string]> = [[at, fresh]];
    if (tags >= 0) inserts.push([tags + tagsList.length, "wireLayers(easelLayers), "]);
    if (presets >= 0) inserts.push([presets + presetsList.length, "...easelLayers.presets, "]);
    return inserts;
  },
});

export const injectStage = operation({
  label: "embed.injectStage",
  input: z.object({ source: z.string(), stage: z.string(), wire: z.string(), answers: z.string() }),
  depends: { insertAt, scopeLists },
  run: ({ insertAt, scopeLists }, { input: { source, stage, wire, answers } }) => {
    const at = source.indexOf(capsulesList);
    if (at < 0) return { kind: "noCapsules" as const };

    const head = [
      `import { easelStage } from ${JSON.stringify(stage)};`,
      `import { wireLayers } from ${JSON.stringify(wire)};`,
      `import easelLayers from ${JSON.stringify(answers)};`,
      "",
    ].join("\n");
    const inserts: Array<[number, string]> = [
      [0, head],
      ...scopeLists.run({ input: { source, at } }),
      [
        at + capsulesList.length,
        "easelStage({ act: easelLayers.act, marks: easelLayers.marks, shown: easelLayers.case }), ",
      ],
    ];
    return { kind: "injected" as const, source: insertAt.run({ input: { source, inserts } }) };
  },
});

export const dropEarlyRpc = operation({
  label: "embed.dropEarlyRpc",
  input: z.string(),
  run: (_, { input: html }) => html.replace(/<script>\s*window\.earlyRpc[\s\S]*?<\/script>\s*/, ""),
});

export const graphViews = operation({
  label: "embed.graphViews",
  input: z.string(),
  run: (_, { input: graph }) => {
    const views: Record<string, { reads: string[]; runs: string[] }> = {};
    for (const line of graph.split("\n")) {
      const found = /^view (\S+) reads\{([^}]*)\} runs\{([^}]*)\}/.exec(line);
      if (found?.[1] === undefined) continue;
      const [reads, runs] = [found[2] ?? "", found[3] ?? ""].map((part) =>
        part.split(",").filter((one) => one.length > 0),
      );
      views[found[1]] = { reads: reads ?? [], runs: runs ?? [] };
    }
    return views;
  },
});

export const designLayers = operation({
  label: "embed.designLayers",
  input: z.string(),
  run: async (_, { input: design }) => {
    const [fixtures = [], cases = []] = await Promise.all(
      ["fixtures", "cases"].map((part) =>
        readdir(join(design, part)).then(
          (names) =>
            names
              .filter((name) => name.endsWith(".ts"))
              .sort()
              .map((name) => join(design, part, name)),
          () => [],
        ),
      ),
    );

    const named = cases.map((path): [string, string] => [
      path.slice(path.lastIndexOf("/") + 1, -".ts".length),
      path,
    ]);
    const notes = join(design, "annotations.json");
    const annotations = await stat(notes).then(
      () => notes,
      () => null,
    );
    return { fixtures, cases: Object.fromEntries(named), annotations };
  },
});

export const itemStamps = operation({
  label: "embed.itemStamps",
  input: z.object({ source: z.string(), path: z.string() }),
  run: (_, { input: { source, path } }) =>
    [...source.matchAll(/^export (?:function|const) ([A-Z][\w$]*)/gm)]
      .map((found) => found[1] ?? "")
      .map(
        (name) =>
          `\nif (Object(${name}) === ${name}) Reflect.set(${name}, "easelItem", ${JSON.stringify(`${path}#${name}`)});`,
      )
      .join(""),
});

export const designChange = operation({
  label: "embed.designChange",
  input: z.object({ design: z.string(), path: z.string() }),
  run: (_, { input: { design, path } }) => {
    if (path.startsWith(`${join(design, "pages")}/`)) return { kind: "pages" as const };

    const parts = [join(design, "fixtures"), join(design, "cases")];
    const layer = parts.some((part) => path.startsWith(`${part}/`));
    if (layer || path === join(design, "annotations.json")) {
      return { kind: "layers" as const };
    }

    return { kind: "other" as const };
  },
});
