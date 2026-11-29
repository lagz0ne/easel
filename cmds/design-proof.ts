import { run } from "@tinkered/bun";
import { createScope } from "@tinkered/core";

import { defineMain } from "~/base/main";
import { telemetryEnv } from "~/components/telemetry/env.server";
import { telemetry } from "~/components/telemetry/index.server";

import { proofArgs } from "@/design-proof/args";
import { designProof } from "@/design-proof/run.server";

const usage = `bun cmds/design-proof.ts

The design proof (docs/design-canvas.md, docs/method.md). It reads the canvases design-system and
product of the live easel through MCP, and checks each main, each epic frame and each frame that
asks for sign-off against the rules of the design system: tokens, contrast, CSS, copy, parts,
the trace of the epic IDs (docs/epics.md), the E8 kit frames and the page Live.
The tables of the proof (EPIC_PAGES, COMPONENTS, GATE_PAGES, NOT_SHOWN) are in
src/design-proof/tables.ts.

It signs in with the hosts file of EASEL_CONFIG_HOME (~/.config/easel-agent when not set): the
member vibea-claude. It reads docs/epics.md of the current directory.
Exit: 0 when it prints "design proof: OK"; 1 when it finds a fault, or when there is no login.`;

const main = defineMain(async ({ args, env, cwd, signal, stdout, stderr, exit }) => {
  const asked = proofArgs.parse({ args: [...args], env, cwd });
  if (asked.help) {
    stdout.write(`${usage}\n`);
    exit(0);
    return { closed: Promise.resolve() };
  }

  const app = createScope({
    signal,
    capsules: [
      telemetry.server({
        ...telemetryEnv.parse(env),
        service: asked.service,
      }),
      designProof({ output: stdout, home: asked.home, epics: asked.epics }),
    ],
  });
  const live = await app.ready;
  const proved = await live.run(designProof.designProofRun);
  switch (proved.kind) {
    case "proven":
      exit(0);
      return app;
    case "findings":
      exit(1);
      return app;
    case "signedOut":
      stderr.write(`${proved.said}\n`);
      exit(1);
      return app;
    case "failed":
      stderr.write(`${proved.said}\n`);
      exit(1);
      return app;
  }
});

export default main;

if (import.meta.main) await run(main);
