import type { Scope } from "@tinkered/core";

import { siteCss } from "./site-css";
import { pageMount } from "./site-pages";
import type { LoadedPage } from "./site-pages";
import {
  Breadcrumb,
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

const sidebarId = "easel-pages";

const pageBox = "flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6";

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

function PageArea({
  page,
  current,
  scope,
}: {
  page: LoadedPage | undefined;
  current: string;
  scope: Pick<Scope.Handle, "run">;
}) {
  if (page === undefined) {
    return (
      <section aria-label="page" data-easel-page="done" className={pageBox}>
        {`No page at /easel/${current}. Add design/pages/${current}.tsx.`}
      </section>
    );
  }

  const { shown } = page;
  switch (shown.kind) {
    case "failed":
      return (
        <section aria-label="page" data-easel-page="done" className={pageBox}>
          <p className={finding}>{`${page.file} easel/page ${shown.message}`}</p>
        </section>
      );
    case "page":
      return (
        <section
          aria-label="page"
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

export function EaselSite({
  pages,
  current,
  scope,
}: {
  pages: readonly LoadedPage[];
  current: string;
  scope: Pick<Scope.Handle, "run">;
}) {
  const home = pages.find((one) => one.path === "");
  const page = pages.find((one) => one.path === current);
  const parts = current === "" ? [home?.title ?? "home"] : current.split("/");
  const crumbs = parts.map((part, at) =>
    at === parts.length - 1 && page?.title !== undefined ? page.title : part,
  );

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
            <MenuLevel folder="" pages={pages} current={current} level={0} home={home} />
          </nav>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur">
          <SidebarTrigger target={sidebarId} />
          <Separator orientation="vertical" className="mr-2 md:hidden" />
          <Breadcrumb parts={crumbs} />
        </header>
        <PageArea key={current} page={page} current={current} scope={scope} />
      </SidebarInset>
    </SidebarProvider>
  );
}
