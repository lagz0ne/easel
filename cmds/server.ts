import { serve, ws } from "@tinkered/bun";
import { bunSqlite } from "@tinkered/bun/sqlite";
import { createScope } from "@tinkered/core";

import { defineMain } from "~/base/main";
import { health } from "~/components/health";
import { largeRoutes, routes } from "~/components/requests/index.server";
import { telemetryEnv } from "~/components/telemetry/env.server";
import { telemetry } from "~/components/telemetry/index.server";

import { access } from "@/access";
import {
  browserOps,
  openOps,
  signInWithCode,
  signInWithLink,
  signOut,
} from "@/access/browser.server";
import { accessEnv } from "@/access/env.server";
import { accessDoor, byToken, owner, user } from "@/access/guards.server";
import { loginOps } from "@/access/login.server";
import { accessServer } from "@/access/store.server";
import { ownerOps, renameOps, userOps } from "@/access/users.server";
import { frames } from "@/frames";
import { socketMaxPayload } from "@/frames/contract";
import { drawAheadServer } from "@/frames/draw-ahead.server";
import { imageRoute } from "@/frames/images.server";
import { framesLoads, framesOps, mayRead } from "@/frames/ops.server";
import { pictureRoute, picturesServer } from "@/frames/pictures.server";
import { shareEnv } from "@/frames/share-env.server";
import { mayName, passOps, shareOps, shareServer } from "@/frames/share.server";
import { framesServer } from "@/frames/store.server";
import { greet } from "@/greet";
import { greetOps } from "@/greet/greet.server";
import { home } from "@/home";
import { homeEnv } from "@/home/env.server";
import { homeServer } from "@/home/feed.server";
import { issues } from "@/issues";
import { issueOps, membersOnly, signedIn } from "@/issues/ops.server";
import { kit } from "@/kit";
import { fontRoute } from "@/kit/fonts.server";
import { kitOps } from "@/kit/ops.server";
import { portClient, portServer } from "@/kit/port-link";
import { runtimeRoute } from "@/kit/runtime.server";
import { mcpHttp, mcpMaxBody, mcpMeta } from "@/mcp/http.server";
import { mcpFetch } from "@/mcp/server";
import { ops } from "@/ops";
import { opsOwnerOps, opsServer, opsUserOps, ready } from "@/ops/ops.server";
import { observePanics } from "@/ops/panic.server";
import { parts } from "@/parts";
import { partsOps, partsServer } from "@/parts/ops.server";
import { queue } from "@/queue";
import { channelOps } from "@/queue/channels.server";
import { dispatchServer } from "@/queue/dispatch.server";
import { queueEnv } from "@/queue/env.server";
import { mayAct } from "@/queue/guards.server";
import { queueOps, requestOps } from "@/queue/ops.server";
import { startsOps } from "@/queue/starts.server";
import { queueServer } from "@/queue/store.server";
import { release } from "@/release";
import { stage } from "@/stage";
import { stageModuleRoute, stageOps } from "@/stage/ops.server";
import { stageServer } from "@/stage/store.server";
import { todo } from "@/todo";
import { todoOps } from "@/todo/ops.server";
import { firstHomeRoute, firstPageRoute, firstServer } from "@/viewer/first.server";
import { words } from "@/words";
import { wordsOps } from "@/words/ops.server";

import { clientEntry, files, siteHtmlOf, sitePagesOf } from "./pages";
import { runtime } from "./runtime";

const defaults = { PORT: "4318", GIT_SHA: "dev", BUILD: "0" };

export default defineMain(async ({ env, args, signal, stdout, stderr, exit }) => {
  const refused = [
    { code: 64, text: "Usage: bun cmds/host.ts\n", when: args.length > 0 },
    {
      code: 78,
      text: "easel serve: production needs BUILD, a build number above 0; the image sets it\n",
      when: !/^(?!production )|^production [1-9]\d*$/.test(`${env.NODE_ENV} ${env.BUILD}`),
    },
  ].find((check) => check.when);
  if (refused) {
    stderr.write(refused.text);
    exit(refused.code);
    return { closed: Promise.resolve() };
  }

  const origin = env.PUBLIC_ORIGIN || undefined;
  const sends = {
    ...telemetryEnv.parse(env),
    service: env.OTEL_SERVICE_NAME,
    console: stdout,
    origin,
  };
  const auth = accessEnv.parse(env);
  const sink =
    env.NODE_ENV === "production"
      ? telemetry.thread({ ...sends, worker: new URL("./telemetry-worker.js", import.meta.url) })
      : telemetry.server(sends);
  const opsSide = opsServer({
    database: auth.file,
    next: "ring" in sink ? sink.ring : sink.browser,
  });
  const tabs = telemetry.tabs({ origin, sink: opsSide.tabSink });
  const site = { mode: auth.mode, project: homeEnv.parse(env).project };
  const pages = await sitePagesOf.parseAsync({ built: files, site });
  const html = await siteHtmlOf.parseAsync({ built: files, site });
  const set = { ...defaults, ...env };
  const socket = ws.server({
    path: "/rpc",
    services: [
      access.login,
      access.browser,
      access.open,
      access.user,
      access.owner,
      access.rename,
      greet.api,
      todo.board,
      todo.api,
      issues.board,
      issues.api,
      ops.user,
      ops.owner,
      frames.api,
      frames.board,
      frames.viewer,
      frames.pass,
      kit.api,
      words.api,
      parts.api,
      queue.api,
      queue.viewer,
      queue.channels,
      queue.starts,
      home.board,
      home.codes,
      stage.api,
      stage.board,
    ],
    origin,
    maxPayload: socketMaxPayload,
  });
  const door = accessDoor({ inner: socket, loopbackOnly: auth.mode === "open" });
  const mcpServices = [
    access.user,
    access.owner,
    ops.user,
    ops.owner,
    frames.api,
    kit.api,
    words.api,
    parts.api,
    queue.api,
  ];
  const mcpChannel = new MessageChannel();
  const mcpScope = createScope({
    signal,
    tags: [mcpFetch((path) => fetch(new URL(path, `http://127.0.0.1:${set.PORT}`)))],
    capsules: [
      portClient({ port: Promise.resolve(mcpChannel.port2), meta: mcpMeta }),
      ...mcpServices.map((api) => api({ remote: portClient })),
    ],
  });
  const table = routes({
    stop: signal,
    table: {
      "GET /api/health": health,
      "POST /auth/code": signInWithCode,
      "POST /auth/open": signInWithLink,
      "POST /auth/out": signOut,
      "GET /api/version": release.version,
      "GET /install.sh": release.install,
      "GET /api/ready": ready,
      "POST /api/telemetry": tabs.route,
      "GET /api/pictures/{canvas}/{id}/{version}": pictureRoute,
      "GET /api/images/{canvas}/{sha}": imageRoute,
      "GET /api/stage/m/{name}": stageModuleRoute,
      "GET /api/runtime/{kit}/{sha}/{file}": runtimeRoute,
      "GET /api/fonts/{dir}/{file}": fontRoute,
      ...(html === null ? {} : { "GET /": firstHomeRoute, "GET /c/{canvas}": firstPageRoute }),
      "GET /.well-known/oauth-protected-resource": mcpHttp.resource,
      "GET /.well-known/oauth-protected-resource/mcp": mcpHttp.resource,
      "GET /.well-known/oauth-authorization-server": mcpHttp.issuer,
      "GET /oauth/authorize": mcpHttp.authorize,
      "POST /oauth/authorize": mcpHttp.authorize,
      "POST /oauth/token": mcpHttp.token,
    },
  });
  const mcpTable = largeRoutes({
    stop: signal,
    maxBody: mcpMaxBody,
    table: {
      "POST /mcp": mcpHttp.route,
      "GET /mcp": mcpHttp.route,
      "DELETE /mcp": mcpHttp.route,
    },
  });
  const app = createScope({
    signal,
    capsules: [
      serve({
        port: Number(set.PORT),
        pages,
        websocket: door,
        handlers: [table, mcpTable],
        paths: [
          "/install.sh",
          "/mcp",
          "/.well-known/*",
          "/oauth/*",
          "/auth/*",
          ...(html === null ? [] : ["/", "/c/:canvas"]),
        ],
        development: env.NODE_ENV !== "production",
        stdout,
      }),
      sink,
      tabs,
      bunSqlite({ file: auth.file }),
      accessServer({
        mode: auth.mode,
        origin: auth.origin,
        stdout,
        trusted: auth.trusted,
        durable: auth.durable,
      }),
      access.login({ implement: loginOps }),
      access.browser({ implement: browserOps }),
      access.open({ implement: openOps, onStart: [user, byToken] }),
      access.user({ implement: userOps, onStart: [user] }),
      access.owner({ implement: ownerOps, onStart: [user, owner] }),
      access.rename({ implement: renameOps, onStart: [user, owner] }),
      picturesServer({ chromium: env.EASEL_CHROMIUM, database: auth.file }),
      framesServer({ stdout, runtime }),
      drawAheadServer,
      frames.api({ implement: framesOps, onStart: [user] }),
      frames.board({ serve: true, load: framesLoads, onStart: [mayRead] }),
      stageServer,
      stage.api({ implement: stageOps, onStart: [user] }),
      stage.board({ serve: true, onStart: [user] }),
      shareServer(shareEnv.parse(env)),
      frames.viewer({ implement: shareOps }),
      frames.pass({ implement: passOps, onStart: [mayName] }),
      kit.api({ implement: kitOps, onStart: [user] }),
      words.api({ implement: wordsOps, onStart: [user] }),
      partsServer,
      parts.api({ implement: partsOps, onStart: [user] }),
      queueServer({ stdout }),
      queue.api({ implement: queueOps, onStart: [user] }),
      queue.viewer({ implement: requestOps, onStart: [mayAct] }),
      dispatchServer({ fetch, agreement: queueEnv.parse(env).agreement }),
      queue.channels({ implement: channelOps, onStart: [user, owner] }),
      queue.starts({ implement: startsOps, onStart: [user] }),
      homeServer(),
      home.board({ serve: true, onStart: [user] }),
      home.codes({ serve: true, onStart: [user, owner] }),
      release({
        commit: set.GIT_SHA,
        build: Number(set.BUILD),
        origin: auth.origin,
        client: clientEntry,
      }),
      opsSide,
      ops.user({ implement: opsUserOps, onStart: [user] }),
      ops.owner({ implement: opsOwnerOps, onStart: [user, owner] }),
      greet.api({ implement: greetOps }),
      todo.board({ serve: true }),
      todo.api({ implement: todoOps }),
      issues.board({ serve: true, onStart: [signedIn, membersOnly] }),
      issues.api({ implement: issueOps, onStart: [signedIn] }),
      door,
      socket,
      portServer({ services: mcpServices }),
      mcpHttp({
        origin: auth.origin,
        scope: mcpScope.ready,
      }),
      ...(html === null
        ? []
        : [
            firstServer({
              services: [access.user, frames.board, stage.board, home.board, home.codes],
              html,
            }),
          ]),
      table,
      mcpTable,
    ],
  });

  const live = await app.ready;
  const mcpStop = new AbortController();
  const mcpPort = live.run(portServer.accept, {
    input: { port: mcpChannel.port1, stop: AbortSignal.any([signal, mcpStop.signal]) },
  });
  live.onClose(async () => {
    mcpStop.abort();
    await mcpPort;
    await (await mcpScope.ready).close();
  });
  const to = { scope: live, exit, closed: app.closed, stderr };
  live.onClose(live.run(observePanics, { input: to }));
  return app;
});
