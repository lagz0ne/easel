import { ownerContracts } from "@/access/contract";
import type { StageApp } from "@/stage/run";

import { iaLayout } from "./layout";
import { iaWorld, people } from "./world.server";

const frames = "src/ia/frames.tsx";

export const iaApp: StageApp = {
  world: iaWorld,
  screens: [
    {
      name: "open",
      view: { name: "OpenShown", props: {}, file: frames },
      scope: { name: "openScope", file: frames },
    },
    {
      name: "sign-in",
      cell: "home.signInStep",
      view: { name: "SignIn", props: { site: { mode: "approve", project: null } } },
    },
    {
      name: "home",
      view: { name: "HomeShown", props: {}, file: frames },
      scope: { name: "homeScope", file: frames },
      contracts: [ownerContracts],
      calls: [
        { call: "users.me", input: null },
        { call: "rows.ask", input: { read: "where", part: {} } },
        { call: "codes.ask", input: { read: "where", part: {} } },
      ],
      watches: [
        { watch: "rows", input: { read: "where", part: {} } },
        { watch: "codes", input: { read: "where", part: {} } },
      ],
    },
  ],
  roles: {
    owner: people.owner,
    member: people.member,
    revoked: people.revoked,
    nobody: null,
  },
  skip: [],
  layout: iaLayout,
};
