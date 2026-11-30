import { exits } from "@tinkered/cli/test";
import { createScope } from "@tinkered/core";
import { ScopeProvider, useResource } from "@tinkered/react";
import { createRoot } from "react-dom/client";
import { expect, onTestFinished, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser/context";

import { MenuShell, menuCode } from "@/viewer/menu-code";

function mountZoomMenu(top = 0) {
  const scope = createScope({ capsules: [exits({ store: localStorage })] });
  const host = document.createElement("div");
  host.style.marginTop = `${top}px`;
  document.body.append(host);

  const root = createRoot(host);
  root.render(
    <ScopeProvider scope={scope}>
      <button type="button">Before</button>
      <MenuShell
        id="zoom"
        trigger={{ className: "e-dock-btn", "aria-label": "Zoom 100%" }}
        face={<output>100%</output>}
      >
        {(Menu) => (
          <Menu.Positioner>
            <Menu.Popup aria-label="Zoom">
              <Menu.Item>Zoom to fit</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        )}
      </MenuShell>
    </ScopeProvider>,
  );
  onTestFinished(async () => {
    root.unmount();
    host.remove();
    await scope.close();
  });
}

const awayFromTheLastPointerPx = 300;

const trigger = () => page.getByRole("button", { name: "Zoom 100%" });

test("a menu trigger draws before the menu code loads, and a click opens the menu when the code comes", async () => {
  mountZoomMenu();
  await expect.element(trigger()).toHaveAttribute("data-menu-code", "waiting");

  await userEvent.click(trigger());

  await expect.element(page.getByRole("menuitem", { name: "Zoom to fit" })).toBeVisible();
});

test("keyboard focus on a trigger moves to the real trigger when the menu code comes, and Enter opens the menu", async () => {
  mountZoomMenu(awayFromTheLastPointerPx);
  await expect.element(trigger()).toHaveAttribute("data-menu-code", "waiting");
  const plain = trigger().element();
  page.getByRole("button", { name: "Before" }).element().focus();

  await userEvent.tab();

  await expect
    .poll(
      () => document.activeElement !== plain && document.activeElement?.getAttribute("aria-label"),
    )
    .toBe("Zoom 100%");
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("menuitem", { name: "Zoom to fit" })).toBeVisible();
});

function OpenCanvasStand() {
  useResource(menuCode);
  return null;
}

function mountWithThePreload() {
  const scope = createScope({ capsules: [exits({ store: localStorage })] });
  const host = document.createElement("div");
  host.style.marginTop = `${awayFromTheLastPointerPx}px`;
  document.body.append(host);

  const root = createRoot(host);
  root.render(
    <ScopeProvider scope={scope}>
      <OpenCanvasStand />
      <MenuShell
        id="zoom"
        trigger={{ className: "e-dock-btn", "aria-label": "Zoom 100%" }}
        face="100%"
      >
        {(Menu) => <Menu.Positioner />}
      </MenuShell>
    </ScopeProvider>,
  );
  onTestFinished(async () => {
    root.unmount();
    host.remove();
    await scope.close();
  });
}

const theIdleWaitOfTheMenuCodeAndItsImportMs = 10_000;

const idleTurnOrHalfASecond = () =>
  new Promise((done) => requestIdleCallback(done, { timeout: 500 }));

test("the menu code waits for the mark easel:open, so it does not take the network from the first frames; then it loads when the browser is idle", async () => {
  performance.clearMarks("easel:open");
  mountWithThePreload();
  await expect.element(trigger()).toHaveAttribute("data-menu-code", "waiting");

  await idleTurnOrHalfASecond();
  await idleTurnOrHalfASecond();
  expect(trigger().element()).toHaveAttribute("data-menu-code", "waiting");
  performance.mark("easel:open");

  await expect
    .element(trigger(), { timeout: theIdleWaitOfTheMenuCodeAndItsImportMs })
    .not.toHaveAttribute("data-menu-code");
});
