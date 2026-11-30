import type { Menu } from "@base-ui/react/menu";
import { data, operation, resource } from "@tinkered/core";
import { useData, useRun } from "@tinkered/react";
import type { ReactNode } from "react";
import { z } from "zod";

export type MenuParts = typeof Menu;

const parts = data<MenuParts | null>({ label: "viewer.menuParts", initial: null });

const asked = data<{ id: string; open: boolean } | null>({
  label: "viewer.menuAsked",
  initial: null,
});

const openMark = "easel:open";

const loadWhenIdleWithinMs = 4000;

const loadLatestWithNoOpenMs = 10_000;

export const menuCode = resource({
  label: "viewer.menuCode",
  target: "scope",
  depends: { parts: parts.controller },
  factory: ({ parts }, ctx) => {
    const state = { loading: false, closed: false, asked: false, idle: 0 };
    ctx.defer(() => {
      state.closed = true;
      globalThis.cancelIdleCallback?.(state.idle);
    });

    const owned = {
      load() {
        if (state.loading || state.closed || parts.get()) return;

        state.loading = true;
        void import("@base-ui/react/menu").then(
          (code) => state.closed || parts.set(code.Menu),
          () => {
            state.loading = false;
          },
        );
      },
      whenIdle() {
        if (state.asked || state.closed) return;

        state.asked = true;
        const idle = globalThis.requestIdleCallback;
        if (!idle) return owned.load();

        state.idle = idle(() => owned.load(), { timeout: loadWhenIdleWithinMs });
      },
    };

    if (performance.getEntriesByName(openMark, "mark").length > 0) owned.whenIdle();
    else {
      const watch = new PerformanceObserver(
        (seen) => seen.getEntriesByName(openMark, "mark").length > 0 && owned.whenIdle(),
      );
      watch.observe({ type: "mark" });
      ctx.defer(() => watch.disconnect());
      void ctx.clock.sleep(loadLatestWithNoOpenMs).then(() => owned.whenIdle());
    }

    return owned;
  },
});

export const wantMenu = operation({
  label: "viewer.wantMenu",
  input: z.object({ id: z.string(), open: z.boolean(), focus: z.boolean() }),
  depends: { code: menuCode, asked: asked.controller },
  run: ({ code, asked }, { input: { id, open, focus } }) => {
    asked.set(focus ? { id, open } : null);

    code.load();
  },
});

type TriggerProps = {
  className: string;
  "aria-label"?: string;
  title?: string;
  "data-own"?: string;
  "data-own-pointer"?: boolean;
};

type ShellProps = {
  id: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger: TriggerProps;
  face: ReactNode;
  children: (menu: MenuParts) => ReactNode;
};

export function MenuShell({ id, open, onOpenChange, trigger, face, children }: ShellProps) {
  const menu = useData(parts);
  const ask = useData(asked, (a) => (a?.id === id ? a.open : null));
  const want = useRun(wantMenu);
  const forget = () => ask !== null && want.run({ input: { id, open: false, focus: false } });
  if (!menu) {
    return (
      <button
        type="button"
        {...trigger}
        aria-haspopup="menu"
        aria-expanded={false}
        data-menu-code="waiting"
        onPointerEnter={() => want.run({ input: { id, open: false, focus: false } })}
        onFocus={() => want.run({ input: { id, open: false, focus: true } })}
        onClick={() => {
          want.run({ input: { id, open: true, focus: true } });
          onOpenChange?.(true);
        }}
      >
        {face}
      </button>
    );
  }

  return (
    <menu.Root
      modal={false}
      open={open}
      defaultOpen={ask === true}
      onOpenChange={(next) => {
        if (!next) forget();
        onOpenChange?.(next);
      }}
    >
      <menu.Trigger {...trigger} autoFocus={ask !== null} onBlur={forget}>
        {face}
      </menu.Trigger>
      <menu.Portal>{children(menu)}</menu.Portal>
    </menu.Root>
  );
}
