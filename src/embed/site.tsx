import type { Scope } from "@tinkered/core";

import { canvasStart } from "./site-canvas";
import { siteCss } from "./site-css";
import { pageMount } from "./site-pages";
import type { LoadedPage, SiteSection } from "./site-pages";
import { snapStart } from "./site-snap";
import {
  Breadcrumb,
  Button,
  Separator,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuText,
  SidebarProvider,
  SidebarTrigger,
} from "./site-ui";
import { verdictStart } from "./verdict";

const sidebarId = "easel-pages";

const pageBox = "flex min-w-0 flex-col gap-6 p-6";

const finding = "easel-finding font-mono text-sm text-amber-400";

type MenuEntry = { name: string; path: string; page: LoadedPage | undefined; deeper: boolean };

type MenuProps = { pages: readonly LoadedPage[]; current: string; level: number };

function MenuNode({ entry, pages, current, level }: MenuProps & { entry: MenuEntry }) {
  const href = `/easel/${entry.path}`;
  const active = entry.path === current;
  const label = entry.page?.title ?? entry.name;
  const shown =
    entry.page === undefined ? (
      <SidebarMenuText>{entry.name}</SidebarMenuText>
    ) : level === 1 ? (
      <SidebarMenuButton href={href} active={active}>
        {label}
      </SidebarMenuButton>
    ) : (
      <SidebarMenuSubButton href={href} active={active}>
        {label}
      </SidebarMenuSubButton>
    );
  const deeper = entry.deeper ? (
    <SidebarMenuSub>
      <MenuLevel folder={entry.path} pages={pages} current={current} level={level + 1} />
    </SidebarMenuSub>
  ) : null;

  return level === 1 ? (
    <SidebarMenuItem>
      {shown}
      {deeper}
    </SidebarMenuItem>
  ) : (
    <li data-slot="sidebar-menu-sub-item" className="relative">
      {shown}
      {deeper}
    </li>
  );
}

function MenuLevel({
  folder,
  pages,
  current,
  level,
  home,
}: MenuProps & { folder: string; home?: LoadedPage }) {
  const prefix = folder === "" ? "" : `${folder}/`;
  const names = [
    ...new Set(
      pages
        .filter((page) => page.path !== folder && page.path.startsWith(prefix))
        .map((page) => page.path.slice(prefix.length).split("/")[0] ?? ""),
    ),
  ];
  const entries: MenuEntry[] = names
    .map((name) => ({ name, path: `${prefix}${name}` }))
    .map((entry) => ({ ...entry, page: pages.find((page) => page.path === entry.path) }))
    .map((entry) => ({
      ...entry,
      deeper: pages.some((one) => one.path.startsWith(`${entry.path}/`)),
    }))
    .sort(
      (one, other) =>
        (one.page?.order ?? Number.POSITIVE_INFINITY) -
          (other.page?.order ?? Number.POSITIVE_INFINITY) || one.name.localeCompare(other.name),
    );
  if (level > 0) {
    return entries.map((entry) => (
      <MenuNode key={entry.path} entry={entry} pages={pages} current={current} level={level} />
    ));
  }

  return <MenuGroups entries={entries} pages={pages} current={current} home={home} />;
}

function MenuGroups({
  entries,
  pages,
  current,
  home,
}: Omit<MenuProps, "level"> & { entries: readonly MenuEntry[]; home?: LoadedPage }) {
  const groups = entries.reduce<MenuEntry[][]>((runs, entry) => {
    const last = runs.at(-1);
    if (entry.deeper || last === undefined || last[0]?.deeper === true) return [...runs, [entry]];

    return [...runs.slice(0, -1), [...last, entry]];
  }, []);
  const homeItem =
    home === undefined ? null : (
      <SidebarMenuItem>
        <SidebarMenuButton href="/easel" active={current === ""}>
          {home.title ?? "home"}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );

  return (
    <>
      {home === undefined || groups[0]?.[0]?.deeper === false ? null : (
        <SidebarGroup>
          <SidebarMenu>{homeItem}</SidebarMenu>
        </SidebarGroup>
      )}
      {groups.map((group, at) => {
        const head = group[0];
        if (head === undefined || !head.deeper) {
          return (
            <SidebarGroup key={head?.path ?? at}>
              <SidebarMenu>
                {at === 0 ? homeItem : null}
                {group.map((entry) => (
                  <MenuNode
                    key={entry.path}
                    entry={entry}
                    pages={pages}
                    current={current}
                    level={1}
                  />
                ))}
              </SidebarMenu>
            </SidebarGroup>
          );
        }

        return (
          <SidebarGroup key={head.path}>
            <SidebarGroupLabel>{head.name}</SidebarGroupLabel>
            <SidebarMenu>
              {head.page === undefined ? null : (
                <MenuNode
                  entry={{ ...head, deeper: false }}
                  pages={pages}
                  current={current}
                  level={1}
                />
              )}
              <MenuLevel folder={head.path} pages={pages} current={current} level={1} />
            </SidebarMenu>
          </SidebarGroup>
        );
      })}
    </>
  );
}

function BoardPage({ page, scope }: { page: LoadedPage; scope: Pick<Scope.Handle, "run"> }) {
  const { shown } = page;
  switch (shown.kind) {
    case "failed":
      return (
        <div data-easel-page="done" className={pageBox}>
          <p className={finding}>{`${page.file} easel/page ${shown.message}`}</p>
        </div>
      );
    case "page":
      return (
        <div
          data-easel-page="loading"
          className={pageBox}
          ref={(host) => {
            if (host === null) return;

            const root = scope.run(pageMount, {
              input: { host, Page: shown.Page, file: page.file },
            });
            return () => queueMicrotask(() => root.unmount());
          }}
        />
      );
  }
}

function Board({ page, scope }: { page: LoadedPage; scope: Pick<Scope.Handle, "run"> }) {
  const parts = page.path === "" ? [] : page.path.split("/");
  const title = page.title ?? parts.at(-1) ?? "home";
  const crumb = [...parts.slice(0, -1), title].join(" / ");

  return (
    <article
      data-easel-board={page.path}
      data-easel-title={crumb}
      aria-label={crumb}
      className="flex w-max min-w-[480px] flex-col rounded-xl border bg-background shadow-sm"
      ref={(board) => {
        if (board !== null) scope.run(verdictStart, { input: { root: board, page: page.path } });
      }}
    >
      <header className="flex items-baseline gap-3 border-b px-6 py-3">
        <h3 className="text-lg font-semibold">{title}</h3>
        <span className="font-mono text-xs text-muted-foreground">{page.file}</span>
      </header>
      <BoardPage page={page} scope={scope} />
    </article>
  );
}

function SiteHeader({ crumb, missing }: { crumb: string; missing: string | null }) {
  return (
    <header className="z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4">
      <SidebarTrigger target={sidebarId} />
      <Separator orientation="vertical" className="mr-2 md:hidden" />
      <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
        <Breadcrumb parts={[crumb]} />
      </div>
      {missing === null ? null : (
        <p data-easel-missing="" className={finding}>
          {`No page at /easel/${missing}. Add design/pages/${missing}.tsx.`}
        </p>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="max-md:hidden"
          data-easel-zoom-step="out"
          aria-label="zoom out"
        >
          −
        </Button>
        <output
          data-easel-zoom-label=""
          className="w-12 text-center text-xs text-muted-foreground tabular-nums max-md:hidden"
        >
          100%
        </output>
        <Button
          variant="ghost"
          size="icon"
          className="max-md:hidden"
          data-easel-zoom-step="in"
          aria-label="zoom in"
        >
          +
        </Button>
        <Button variant="outline" size="sm" data-easel-zoom-step="fit">
          Fit page
        </Button>
      </div>
    </header>
  );
}

function SiteCanvas({
  sections,
  start,
  scope,
}: {
  sections: readonly SiteSection[];
  start: string;
  scope: Pick<Scope.Handle, "run">;
}) {
  return (
    <div
      data-easel-canvas=""
      role="region"
      aria-label="canvas"
      className="relative min-h-0 flex-1 touch-none overflow-hidden bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[24px_24px] data-easel-moving:select-none"
      ref={(canvas) => {
        if (canvas === null) return;

        const snaps = scope.run(snapStart, { input: canvas });
        const started = scope.run(canvasStart, { input: { canvas, start } });
        return () => {
          started.listening.abort();
          if (snaps.kind === "on") snaps.listening.abort();
        };
      }}
    >
      <div
        data-easel-world=""
        className="absolute top-0 left-0 flex w-max origin-top-left flex-col gap-24 p-16"
      >
        {sections.map((section, at) => (
          <section
            key={`${String(at)} ${section.name}`}
            aria-label={section.name === "" ? "pages" : section.name}
            data-easel-section={section.name}
            className="flex flex-col gap-6"
          >
            <h2 className="text-3xl font-semibold text-muted-foreground">
              {section.name === "" ? "pages" : section.name}
            </h2>
            <div className="flex items-start gap-16">
              {section.pages.map((one) => (
                <Board key={one.path} page={one} scope={scope} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

function SiteBody({
  pages,
  sections,
  start,
  missing,
  scope,
}: {
  pages: readonly LoadedPage[];
  sections: readonly SiteSection[];
  start: string;
  missing: string | null;
  scope: Pick<Scope.Handle, "run">;
}) {
  const home = pages.find((one) => one.path === "");
  const shown = pages.find((one) => one.path === start);
  const parts = start === "" ? [] : start.split("/");
  const crumb = [...parts.slice(0, -1), shown?.title ?? parts.at(-1) ?? "home"].join(" / ");

  return (
    <SidebarProvider>
      <style>{siteCss}</style>
      <Sidebar id={sidebarId}>
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton href="/easel" active={false} size="lg">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
                  e
                </span>
                <span className="grid leading-tight">
                  <span className="font-semibold">easel</span>
                  <span className="text-xs text-sidebar-foreground/70">design site</span>
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent>
          <nav aria-label="pages">
            <MenuLevel folder="" pages={pages} current={start} level={0} home={home} />
          </nav>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <div className="flex h-svh min-w-0 flex-col">
          <SiteHeader crumb={crumb} missing={missing} />
          <SiteCanvas sections={sections} start={start} scope={scope} />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export function EaselSite({
  pages,
  sections,
  current,
  scope,
}: {
  pages: readonly LoadedPage[];
  sections: readonly SiteSection[];
  current: string;
  scope: Pick<Scope.Handle, "run">;
}) {
  const page = pages.find((one) => one.path === current);
  const start = page === undefined ? (sections[0]?.pages[0]?.path ?? "") : current;
  const missing = page === undefined && current !== "" ? current : null;

  return (
    <SiteBody pages={pages} sections={sections} start={start} missing={missing} scope={scope} />
  );
}
