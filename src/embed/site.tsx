import type { Scope } from "@tinkered/core";

import { pageMount } from "./site-pages";
import type { LoadedPage } from "./site-pages";

const siteStyle = `
html { background: #121212; }
.easel-site { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; background: #121212; color: #e8e8e8; font: 14px/1.4 system-ui, sans-serif; }
.easel-site nav { padding: 24px 16px; border-right: 1px solid #2a2a2a; }
.easel-site nav ul { list-style: none; margin: 0; padding: 0 0 0 12px; }
.easel-site nav > ul { padding: 0; }
.easel-site nav li { margin: 2px 0; }
.easel-site nav a { color: #c8c8c8; text-decoration: none; }
.easel-site nav a[aria-current="page"] { color: #fff; font-weight: 600; }
.easel-site nav span { color: #9a9a9a; }
.easel-site > section { padding: 24px; min-width: 0; }
.easel-site .easel-finding { color: #f59e0b; font-family: ui-monospace, monospace; }
`;

function PageLink({ page, name, current }: { page: LoadedPage; name: string; current: string }) {
  return (
    <a
      href={page.path === "" ? "/easel" : `/easel/${page.path}`}
      aria-current={page.path === current ? "page" : undefined}
    >
      {page.title ?? name}
    </a>
  );
}

function MenuLevel({
  folder,
  pages,
  current,
}: {
  folder: string;
  pages: readonly LoadedPage[];
  current: string;
}) {
  const prefix = folder === "" ? "" : `${folder}/`;
  const names = [
    ...new Set(
      pages
        .filter((page) => page.path !== folder && page.path.startsWith(prefix))
        .map((page) => page.path.slice(prefix.length).split("/")[0] ?? ""),
    ),
  ];
  const items = names
    .map((name) => ({ name, path: `${prefix}${name}` }))
    .map((item) => ({ ...item, page: pages.find((page) => page.path === item.path) }))
    .map((item) => ({ ...item, order: item.page?.order ?? Number.POSITIVE_INFINITY }))
    .sort((one, other) => one.order - other.order || one.name.localeCompare(other.name));

  return (
    <ul>
      {items.map(({ name, path, page }) => (
        <li key={path}>
          {page === undefined ? (
            <span>{name}</span>
          ) : (
            <PageLink page={page} name={name} current={current} />
          )}
          {pages.some((one) => one.path.startsWith(`${path}/`)) ? (
            <MenuLevel folder={path} pages={pages} current={current} />
          ) : null}
        </li>
      ))}
    </ul>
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
      <section aria-label="page" data-easel-page="done">
        {`No page at /easel/${current}. Add design/pages/${current}.tsx.`}
      </section>
    );
  }

  const { shown } = page;
  switch (shown.kind) {
    case "failed":
      return (
        <section aria-label="page" data-easel-page="done">
          <p className="easel-finding">{`${page.file} easel/page ${shown.message}`}</p>
        </section>
      );
    case "page":
      return (
        <section
          aria-label="page"
          data-easel-page="loading"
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

  return (
    <div className="easel-site">
      <style>{siteStyle}</style>
      <nav aria-label="pages">
        <ul>
          {home === undefined ? null : (
            <li>
              <PageLink page={home} name="home" current={current} />
            </li>
          )}
        </ul>
        <MenuLevel folder="" pages={pages} current={current} />
      </nav>
      <PageArea
        key={current}
        page={pages.find((one) => one.path === current)}
        current={current}
        scope={scope}
      />
    </div>
  );
}
