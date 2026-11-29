import { operation } from "@tinkered/core";
import { z } from "zod";

import { htmlOf } from "./easel.server";
import {
  CARD,
  COPY_ATTRS,
  ENTITIES,
  NATIVE,
  SAMPLE_CLASSES,
  frameIn,
  jsonText,
  loginIn,
} from "./tables";
import type { Css, Finding, Instance, Parsed, Themed, Tokens } from "./tables";

type Open = {
  inst: Instance | undefined;
  sample: boolean;
  raw: boolean;
  style: Css | undefined;
  prop: string | undefined;
};

type Now = {
  tag: string;
  inst: Instance | undefined;
  nearest: Instance | undefined;
  sample: boolean;
  style: Css | undefined;
};

export const frameTokens = operation({
  label: "designProof.frameTokens",
  input: z.string(),
  run: (_, { input: html }): Tokens => {
    const own = new Map<string, Themed>();
    const css = [...html.matchAll(/<style data-doop-tokens>([\s\S]*?)<\/style>/g)]
      .map((block) => block[1] ?? "")
      .join("\n");
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const theme = (rule[1] ?? "").includes("dark") ? "dark" : "light";
      const pairs = (rule[2] ?? "")
        .split(";")
        .map(
          (d) =>
            [
              d.slice(0, Math.max(d.indexOf(":"), 0)).trim(),
              d.slice(d.indexOf(":") + 1).trim(),
            ] as const,
        )
        .filter(([name]) => name !== "");
      for (const [name, value] of pairs) own.set(name, { ...own.get(name), [theme]: value });
    }

    return own;
  },
});

export const parseFrame = operation({
  label: "designProof.parseFrame",
  input: z.object({ frame: z.string(), html: z.string() }),
  run: async (_, { input: { frame, html } }): Promise<Parsed> => {
    const parsed: Parsed = { instances: [], css: [], natives: [], copy: "" };
    const stack: Array<Open> = [];
    const blank: Now = {
      tag: "",
      inst: undefined,
      nearest: undefined,
      sample: false,
      style: undefined,
    };
    let now = blank;

    const openInstance = (el: HTMLRewriterTypes.Element) => {
      const instanceOf = el.getAttribute("data-doop-instance");
      const id = instanceOf ?? el.getAttribute("data-doop-component");
      const nearest = stack.findLast((o) => o.inst !== undefined)?.inst;
      const inst =
        id === null
          ? undefined
          : {
              frame,
              comp: id,
              rev: el.getAttribute("data-doop-rev") ?? "",
              props: {},
              text: "",
              parent: nearest,
              main: instanceOf === null,
            };
      if (inst !== undefined) parsed.instances.push(inst);

      now = { ...blank, tag: el.tagName.toLowerCase(), inst, nearest };
    };

    const readProps = (el: HTMLRewriterTypes.Element) => {
      const raw = el.getAttribute("data-doop-props");
      if (now.inst === undefined || raw === null) return;

      const read = jsonText.safeParse(ENTITIES.reduce((t, [from, to]) => t.replace(from, to), raw));
      const value = read.success ? read.data : undefined;
      if (typeof value !== "object" || value === null) return;

      now.inst.props = Object.fromEntries(
        Object.entries(value).flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as const] : [])),
      );
    };

    const markSample = (el: HTMLRewriterTypes.Element) => {
      const classes = (el.getAttribute("class") ?? "").split(/\s+/);
      const inCard = now.nearest?.comp === CARD && el.getAttribute("data-doop-slot") === "body";
      const sample = stack.at(-1)?.sample === true || classes.some((c) => SAMPLE_CLASSES.has(c));
      now = { ...now, sample: sample || inCard };
    };

    const noteNative = () => {
      if (!NATIVE.has(now.tag) || now.sample) return;
      if (now.inst !== undefined || now.nearest !== undefined) return;

      parsed.natives.push(now.tag);
    };

    const noteAttrs = (el: HTMLRewriterTypes.Element) => {
      if (now.sample) return;

      const style = el.getAttribute("style");
      if (style !== null) parsed.css.push({ owner: "inline", css: `x{${style}}` });
      for (const a of COPY_ATTRS) {
        const v = el.getAttribute(a);
        const decoded =
          v === null ? null : ENTITIES.reduce((t, [from, to]) => t.replace(from, to), v);
        if (decoded !== null) parsed.copy += `${decoded}\n`;
      }
    };

    const openStyle = (el: HTMLRewriterTypes.Element) => {
      if (now.tag !== "style" || el.hasAttribute("data-doop-tokens")) return;

      const owner =
        el.getAttribute("data-doop-component-css") ??
        el.getAttribute("data-doop-component-source") ??
        "frame";
      const block = { owner, css: "" };
      parsed.css.push(block);
      now = { ...now, style: block };
    };

    const pushOpen = (el: HTMLRewriterTypes.Element) => {
      if (el.selfClosing || !el.canHaveContent) return;

      const raw = now.tag === "style" || now.tag === "script";
      const owner = now.inst ?? now.nearest;
      const named = el.getAttribute("data-doop-prop");
      const prop = owner?.main === true && named !== null ? named : undefined;
      stack.push({ inst: now.inst, sample: now.sample, raw, style: now.style, prop });
      el.onEndTag(() => {
        stack.pop();
      });
    };

    const styleText = (t: HTMLRewriterTypes.Text) => {
      const style = stack.at(-1)?.style;
      if (style !== undefined) style.css += t.text;
    };

    const copyText = (t: HTMLRewriterTypes.Text) => {
      const open = stack.at(-1);
      if (open?.style !== undefined || open?.raw === true || open?.sample === true) return;

      parsed.copy += ENTITIES.reduce((text, [from, to]) => text.replace(from, to), t.text);
      if (t.lastInTextNode) parsed.copy += "\n";
    };

    const instanceText = (t: HTMLRewriterTypes.Text) => {
      if (stack.at(-1)?.style !== undefined) return;

      const text = t.lastInTextNode ? `${t.text} ` : t.text;
      for (const o of stack) if (o.inst !== undefined) o.inst.text += text;
    };

    const propText = (t: HTMLRewriterTypes.Text) => {
      const open = stack.at(-1);
      const inst = stack.findLast((o) => o.inst !== undefined)?.inst;
      if (open?.style !== undefined || open?.prop === undefined || inst === undefined) return;

      inst.props[open.prop] = (inst.props[open.prop] ?? "") + t.text;
    };

    const rewriter = new HTMLRewriter()
      .on("*", { element: openInstance, text: styleText })
      .on("*", { element: markSample, text: copyText })
      .on("*", { element: noteNative, text: instanceText })
      .on("*", { element: noteAttrs, text: propText })
      .on("*", { element: openStyle })
      .on("*", { element: readProps })
      .on("*", { element: pushOpen });
    await rewriter.transform(new Response(html)).text();

    for (const i of parsed.instances) i.text = i.text.replace(/\s+/g, " ").trim();
    return parsed;
  },
});

export const loadFrame = operation({
  label: "designProof.loadFrame",
  input: z.object({ frame: frameIn, login: loginIn }),
  depends: { htmlOf, frameTokens, parseFrame },
  run: async (deps, { input: { frame: f, login } }) => {
    const read = await deps.htmlOf.run({ input: { login, canvas: f.canvas, id: f.id } });
    if (read.kind === "failed") return read;

    const html = read.html;
    if (html === undefined) {
      const io: Finding = { frame: f.id, rule: "IO", what: "the frame has no document" };
      return { kind: "empty", frame: f, io } as const;
    }

    const tokens = deps.frameTokens.run({ input: html });
    const parsed = await deps.parseFrame.run({ input: { frame: f.id, html } });
    return { kind: "loaded", frame: f, tokens, parsed } as const;
  },
});
