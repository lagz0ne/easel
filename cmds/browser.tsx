import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ws } from "@tinkered/bun/client";
import { createScope } from "@tinkered/core";
import { ScopeProvider } from "@tinkered/react";
import { createRoot } from "react-dom/client";

import { TinkerError, TinkerNotFound } from "~/base/fallbacks";
import { abortReasons } from "~/components/errors";
import { telemetry } from "~/components/telemetry";

import { access } from "@/access";
import { frames } from "@/frames";
import { greet } from "@/greet";
import { home } from "@/home";
import { issues } from "@/issues";
import { queue } from "@/queue";
import { routeTree } from "@/routes";
import { stage } from "@/stage";
import { todo } from "@/todo";
import { firstLink, firstScriptId, pageTextOf } from "@/viewer/first-link";
import { tabMeta } from "@/viewer/gate";
import { words } from "@/words";

const stop = new AbortController();

const given = pageTextOf.parse(document.getElementById(firstScriptId)?.textContent ?? null);

const app = createScope({
  signal: stop.signal,
  capsules: [
    telemetry.browser({
      service: "easel-web",
      console,
      firstSendMark: "easel:open",
      childSpanMs: 20,
      errors: window,
    }),
    ws.client({
      url: `${location.origin.replace(/^http/, "ws")}/rpc`,
      meta: tabMeta,
      connect: "eager",
    }),
    firstLink({ replies: given, call: ws.client.call, watch: ws.client.watch }),
    greet.api({ remote: ws.client }),
    access.browser({ remote: ws.client }),
    access.user({ remote: firstLink }),
    access.owner({ remote: ws.client }),
    home.board({ read: firstLink }),
    home.codes({ read: firstLink }),
    todo.board({ read: ws.client }),
    todo.api({ remote: ws.client }),
    issues.board({ read: ws.client }),
    issues.api({ remote: ws.client }),
    frames.board({ read: firstLink }),
    frames.api({ remote: ws.client }),
    frames.viewer({ remote: ws.client }),
    frames.pass({ remote: ws.client }),
    queue.viewer({ remote: ws.client }),
    queue.starts({ remote: ws.client }),
    words.api({ remote: ws.client }),
    stage.board({ read: firstLink }),
    stage.api({ remote: ws.client }),
  ],
});

window.addEventListener("pagehide", (event) => {
  if (!event.persisted) stop.abort(abortReasons.closed);
});

import.meta.hot?.dispose(async () => {
  stop.abort(abortReasons.closed);
  await app.closed;
});

const router = createRouter({
  routeTree,
  context: { scope: app },
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultErrorComponent: TinkerError,
  defaultNotFoundComponent: TinkerNotFound,
  Wrap: ({ children }) => <ScopeProvider scope={app}>{children}</ScopeProvider>,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

createRoot(document.getElementById("app")!).render(<RouterProvider router={router} />);
