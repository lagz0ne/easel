import { operation } from "@tinkered/core";
import { createElement } from "react";
import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";

import { frameWatch } from "./frames";
import { pageShownEvent } from "./verdict";

export type SitePage = { path: string; file: string; load: () => Promise<unknown> };

export type LoadedPage = {
  path: string;
  file: string;
  title?: string;
  order?: number;
  shown: { kind: "page"; Page: ComponentType } | { kind: "failed"; message: string };
};

const component = z.custom<ComponentType>((value) => typeof value === "function");

const pageModule = z
  .object({
    default: component.optional(),
    meta: z.object({ title: z.string().optional(), order: z.number().optional() }).optional(),
  })
  .loose();

const sitePage = z.object({
  path: z.string(),
  file: z.string(),
  load: z.custom<() => Promise<unknown>>((value) => typeof value === "function"),
});

export const pageLoad = operation({
  label: "embed.pageLoad",
  input: sitePage,
  run: async (_, { input: { path, file, load } }): Promise<LoadedPage> => {
    const settled = await load().then(
      (module) => pageModule.safeParse(module),
      (error: unknown) => ({ success: false as const, error }),
    );
    if (!settled.success) {
      const { error } = settled;
      const message = error instanceof Error ? error.message : String(error);
      return { path, file, shown: { kind: "failed", message } };
    }

    const { default: Page, meta } = settled.data;
    if (Page === undefined) {
      const message = "the default export is not a component";
      return { path, file, ...meta, shown: { kind: "failed", message } };
    }

    return { path, file, ...meta, shown: { kind: "page", Page } };
  },
});

export const sitePagesLoad = operation({
  label: "embed.sitePagesLoad",
  input: z.array(sitePage),
  depends: { pageLoad },
  run: ({ pageLoad }, { input: pages }) =>
    Promise.all(pages.map((page) => pageLoad.run({ input: page }))),
});

export const pageMount = operation({
  label: "embed.pageMount",
  input: z.object({
    host: z.custom<HTMLElement>((value) => value instanceof HTMLElement),
    Page: component,
    file: z.string(),
  }),
  depends: { frameWatch },
  run: ({ frameWatch }, { input: { host, Page, file } }) => {
    const box = host.ownerDocument.createElement("div");
    host.replaceChildren(box);
    const root = createRoot(box, {
      onUncaughtError: (error) => {
        const finding = host.ownerDocument.createElement("p");
        finding.className = "easel-finding";
        finding.textContent = `${file} easel/page ${error instanceof Error ? error.message : String(error)}`;
        host.replaceChildren(finding);
        host.dataset.easelPage = "done";
      },
    });
    const shown = (element: HTMLDivElement | null) => {
      if (element === null) return;

      host.dataset.easelPage = "done";
      frameWatch.run({ input: host });
      host.dispatchEvent(new Event(pageShownEvent, { bubbles: true }));
    };
    root.render(createElement("div", { ref: shown }, createElement(Page)));

    return root;
  },
});
