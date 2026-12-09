import { operation } from "@tinkered/core";
import { createElement } from "react";
import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";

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

export type SiteSection = { name: string; pages: LoadedPage[] };

const loadedPage = z.custom<LoadedPage>(
  (value) => typeof value === "object" && value !== null && "path" in value,
);

export const siteSections = operation({
  label: "embed.siteSections",
  input: z.array(loadedPage),
  run: (_, { input: pages }) => {
    const byPath = new Map(pages.map((page) => [page.path, page]));
    const keys = new Map(
      pages.map((page) => [
        page.path,
        (page.path === "" ? [] : page.path.split("/")).map((name, at, parts) => ({
          name,
          order: byPath.get(parts.slice(0, at + 1).join("/"))?.order ?? Number.POSITIVE_INFINITY,
        })),
      ]),
    );
    const sorted = [...pages].sort((one, other) => {
      const mine = keys.get(one.path) ?? [];
      const theirs = keys.get(other.path) ?? [];
      const at = mine.findIndex((part, place) => part.name !== theirs[place]?.name);
      const [left, right] = [mine[at], theirs[at]];
      if (left === undefined || right === undefined) {
        return mine.length - theirs.length;
      }

      return left.order - right.order || left.name.localeCompare(right.name);
    });

    return sorted.reduce<SiteSection[]>((sections, page) => {
      const top = page.path.split("/")[0] ?? "";
      const folder = top !== "" && pages.some((one) => one.path.startsWith(`${top}/`));
      const name = folder ? top : "";
      const last = sections.at(-1);
      if (last === undefined || last.name !== name) return [...sections, { name, pages: [page] }];

      return [...sections.slice(0, -1), { name, pages: [...last.pages, page] }];
    }, []);
  },
});

export const pageMount = operation({
  label: "embed.pageMount",
  input: z.object({
    host: z.custom<HTMLElement>((value) => value instanceof HTMLElement),
    Page: component,
    file: z.string(),
  }),
  run: (_, { input: { host, Page, file } }) => {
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
      host.dispatchEvent(new Event(pageShownEvent, { bubbles: true }));
    };
    root.render(createElement("div", { ref: shown }, createElement(Page)));

    return root;
  },
});
