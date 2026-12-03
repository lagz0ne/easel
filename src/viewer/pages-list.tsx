import { useData, useRun } from "@tinkered/react";

import type { BoardPage } from "@/stage/contract";

import { MenuShell } from "./menu-code";
import type { MenuParts } from "./menu-code";
import { openMenu, setMenu } from "./overlays";
import { pageList, pickPage, stagePagePrefix } from "./pages";

type PageProps = { canvas: string; page: string; stagePages: readonly BoardPage[] };

export function PagesButton({ canvas, page, stagePages }: PageProps) {
  const open = useData(openMenu, (m) => m === "pages");
  const canvasName = useData(pageList({ canvas })).find((p) => p.key === page)?.name;
  const stageName = stagePages.find((p) => stagePagePrefix + p.page === page)?.page;
  const name = canvasName ?? stageName;
  const set = useRun(setMenu);

  return (
    <MenuShell
      id="pages"
      open={open}
      onOpenChange={(next) => set.run({ input: { menu: "pages", open: next } })}
      trigger={{ className: "e-dock-btn e-dock-page", "aria-label": "Pages", title: "Pages" }}
      face={
        <>
          <svg className="e-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
            <path d="M14 3v6h6" />
          </svg>
          <span className="e-dock-page-name">{name ?? page}</span>
        </>
      }
    >
      {(Menu) => (
        <Menu.Positioner className="e-menu-pos" side="top" sideOffset={8}>
          <PagesMenu canvas={canvas} page={page} stagePages={stagePages} Menu={Menu} />
        </Menu.Positioner>
      )}
    </MenuShell>
  );
}

function PagesMenu({ canvas, page, stagePages, Menu }: PageProps & { Menu: MenuParts }) {
  const all = useData(pageList({ canvas }));
  const pick = useRun(pickPage);

  return (
    <Menu.Popup className="e-menu e-pages" aria-label="Pages">
      <Menu.RadioGroup value={page}>
        {all.map((p) => (
          <Menu.RadioItem
            key={p.key}
            value={p.key}
            aria-label={`${p.name}, ${p.frames} ${p.frames === 1 ? "frame" : "frames"}`}
            onClick={() => pick.run({ input: { canvas, page: p.key, shown: page } })}
          >
            <span className="e-pages-name">{p.name}</span>
            <span className="e-menu-n">{p.frames}</span>
          </Menu.RadioItem>
        ))}
        {stagePages.map((p) => (
          <Menu.RadioItem
            key={stagePagePrefix + p.page}
            value={stagePagePrefix + p.page}
            aria-label={`${p.page}, stage page, ${p.frames} ${p.frames === 1 ? "frame" : "frames"}`}
            onClick={() =>
              pick.run({ input: { canvas, page: stagePagePrefix + p.page, shown: page } })
            }
          >
            <span className="e-pages-name">{p.page}</span>
            <span className="e-pages-mark">stage</span>
            <span className="e-menu-n">{p.frames}</span>
          </Menu.RadioItem>
        ))}
      </Menu.RadioGroup>
    </Menu.Popup>
  );
}
