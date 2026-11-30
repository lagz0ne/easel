import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router";
import { operation, resource } from "@tinkered/core";
import type { transport } from "@tinkered/core";
import { useResource } from "@tinkered/react";
import { z } from "zod";

import { access } from "@/access";
import { home } from "@/home";
import { HomePage, OpenPage } from "@/home/home";
import { readHome, readSignInLink, takeHash } from "@/home/signin";

const frameRemote = z.object({
  call: z.custom<transport.Call>(),
  watch: z.custom<transport.Watch>(),
});

export const homeScope = operation({
  label: "ia.homeScope",
  input: frameRemote,
  run: (_, { input: remote }) => ({
    capsules: [
      access.user({ remote }),
      access.owner({ remote }),
      access.browser({ remote }),
      home.board({ read: remote }),
      home.codes({ read: remote }),
    ],
    tags: [],
  }),
});

export const openScope = operation({
  label: "ia.openScope",
  input: frameRemote,
  run: (_, { input: remote }) => ({
    capsules: [access.user({ remote }), access.browser({ remote })],
    tags: [{ tag: takeHash, value: String }],
  }),
});

const homeRead = resource({
  label: "ia.homeRead",
  depends: { readHome },
  factory: ({ readHome }) => readHome.run({ input: {} }),
});

const openRead = resource({
  label: "ia.openRead",
  depends: { readSignInLink },
  factory: ({ readSignInLink }) => readSignInLink.run({ input: {} }),
});

function HomeAtRoot() {
  const { who, site } = useResource(homeRead);
  return <HomePage who={who} site={site} />;
}

function OpenAtRoot() {
  const link = useResource(openRead);
  return <OpenPage link={link} />;
}

const homeRouter = createRouter({
  routeTree: createRootRoute({ component: HomeAtRoot }),
  history: createMemoryHistory({ initialEntries: ["/"] }),
});

const openRouter = createRouter({
  routeTree: createRootRoute({ component: OpenAtRoot }),
  history: createMemoryHistory({ initialEntries: ["/open"] }),
});

export function HomeShown() {
  return <RouterProvider router={homeRouter} />;
}

export function OpenShown() {
  return <RouterProvider router={openRouter} />;
}
