import {
  createRootRouteWithContext,
  createRoute,
  Outlet,
  useLocation,
} from "@tanstack/react-router";
import type { Scope } from "@tinkered/core";
import { useData } from "@tinkered/react";
import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { z } from "zod";

import { baseVersion } from "~/components/health";

import { HomePage, OpenPage } from "@/home/home";
import { readHome, readSignInLink } from "@/home/signin";
import { Board, IssuesHome, Thread } from "@/issues/board";
import { stagePagesShown } from "@/stage/pages";
import { TodoList } from "@/todo/todo-list";
import { Canvas } from "@/viewer/canvas";
import type { Staged } from "@/viewer/find";
import { openPage } from "@/viewer/gate";
import { stagePagePrefix } from "@/viewer/pages";
import { Opening, Viewer } from "@/viewer/viewer";
import { readTextsPage } from "@/words/page-data";
import { TextsPage } from "@/words/texts";

export const openingNoHold = { pendingComponent: Opening, pendingMs: 0, pendingMinMs: 0 } as const;

const root = createRootRouteWithContext<{ scope: Pick<Scope.Starting, "run"> }>()({
  component: Outlet,
});

const index = createRoute({
  getParentRoute: () => root,
  path: "/",
  loader: ({ context, abortController }) =>
    context.scope.run(readHome, { input: { stop: abortController.signal } }),
  component: () => <HomePage {...index.useLoaderData()} />,
});

const open = createRoute({
  getParentRoute: () => root,
  path: "/open",
  loader: ({ context, abortController }) =>
    context.scope.run(readSignInLink, { input: { stop: abortController.signal } }),
  component: () => <OpenPage link={open.useLoaderData()} />,
});

const LazyStageFrames = lazy(() => import("@/stage/canvas-frames"));

const LazyStageOver = lazy(() =>
  import("@/stage/canvas-frames").then((parts) => ({ default: parts.StageOver })),
);

const LazyStaged = lazy(() =>
  import("@/stage/staged").then((parts) => ({ default: parts.StagedRows })),
);

const LazyOldLink = lazy(() =>
  import("@/stage/staged").then((parts) => ({ default: parts.OldStageLink })),
);

type StagedProps = { canvas: string; children: (staged: Staged) => ReactNode };

function StagedRows({ canvas, children }: StagedProps) {
  return (
    <Suspense fallback={null}>
      <LazyStaged canvas={canvas}>{children}</LazyStaged>
    </Suspense>
  );
}

type SignedInProps = {
  canvas: string;
  me: { name: string; owner: boolean };
  aim: string;
  oldLayer: boolean;
};

function SignedInCanvas({ canvas, me, aim, oldLayer }: SignedInProps) {
  const staged = useData(stagePagesShown({ canvas }));
  const keys = JSON.stringify({
    loaded: staged.loaded,
    keys: staged.pages.map((p) => stagePagePrefix + p.page),
  });
  const first = staged.pages[0]?.page;
  if (oldLayer && !staged.loaded) return <Opening />;

  const parts = {
    keys,
    pages: staged.pages,
    Frames: LazyStageFrames,
    Over: LazyStageOver,
    Staged: StagedRows,
  };
  const view = <Canvas canvas={canvas} opening={<Opening />} me={me} aim={aim} stage={parts} />;
  if (!oldLayer) return view;

  const firstKey = first === undefined ? "" : stagePagePrefix + first;
  return (
    <Suspense fallback={<Opening />}>
      <LazyOldLink canvas={canvas} first={firstKey}>
        {view}
      </LazyOldLink>
    </Suspense>
  );
}

const canvas = createRoute({
  getParentRoute: () => root,
  path: "/c/$canvas",
  validateSearch: z.looseObject({ layer: z.unknown().optional() }),
  loader: ({ context, abortController }) =>
    context.scope.run(readHome, { input: { stop: abortController.signal } }),
  ...openingNoHold,
  component: () => {
    const { who, site } = canvas.useLoaderData();
    const key = canvas.useParams().canvas;
    const oldLayer = canvas.useSearch({ select: (at) => at.layer === "stage" });
    const aim = useLocation({ select: (at) => at.hash });
    if (who.kind !== "in") return <HomePage who={who} site={site} />;

    const me = { name: who.name, owner: who.owner };
    return <SignedInCanvas canvas={key} me={me} aim={aim} oldLayer={oldLayer} />;
  },
});

const texts = createRoute({
  getParentRoute: () => root,
  path: "/texts",
  loader: ({ context, abortController }) =>
    context.scope.run(readTextsPage, { input: { stop: abortController.signal } }),
  component: () => <TextsPage {...texts.useLoaderData()} />,
});

const todo = createRoute({ getParentRoute: () => root, path: "/todo", component: TodoList });

const issues = createRoute({ getParentRoute: () => root, path: "/issues", component: IssuesHome });

const team = createRoute({
  getParentRoute: () => root,
  path: "/issues/$team",
  component: () => (
    <>
      <Board teamId={team.useParams().team} />
      <Outlet />
    </>
  ),
});

const thread = createRoute({
  getParentRoute: () => team,
  path: "$id",
  component: () => <Thread teamId={team.useParams().team} issueId={thread.useParams().id} />,
});

const share = createRoute({
  getParentRoute: () => root,
  path: "/s/$link",
  loader: ({ context, params, abortController }) =>
    context.scope.run(openPage, { input: { link: params.link, stop: abortController.signal } }),
  ...openingNoHold,
  component: () => <Viewer link={share.useParams().link} />,
});

const tinker = createRoute({
  getParentRoute: () => root,
  path: "/tinker",
  component: () => (
    <main>
      <h1>Tinker base</h1>
      <p>tinker-app {baseVersion}</p>
    </main>
  ),
});

export const routeTree = root.addChildren([
  index,
  open,
  canvas,
  texts,
  todo,
  issues,
  team.addChildren([thread]),
  share,
  tinker,
]);
