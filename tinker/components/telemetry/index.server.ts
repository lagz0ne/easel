import { capsule } from "@tinkered/core";

import { routes } from "~/components/requests/index.server";

import { consoleOutput } from "./console";
import { browserSink, telemetryOrigin, telemetryRoute, telemetrySink } from "./ingest.server";
import { queueSend, queueSink } from "./observer";
import { quiet } from "./records";
import {
  logLevel,
  logsUrl,
  resourceAttributes,
  serviceVersion,
  spanHistory,
  telemetryService,
  telemetrySide,
  tracesUrl,
} from "./settings";
import { ringSink, telemetryWorker, threadSink } from "./thread.server";

export type { Telemetry } from "./records";
export { exportHealth } from "./health";

export type { ThreadSettings, ThreadMessage, ThreadRing, ThreadWorker } from "./thread.server";
export { threadDrain } from "./drain.server";

const sends = {
  service: telemetryService.required,
  tracesUrl: tracesUrl.optional,
  logsUrl: logsUrl.optional,
  console: consoleOutput,
  version: serviceVersion,
  resource: resourceAttributes,
} as const;

const records = { level: logLevel, history: spanHistory, origin: telemetryOrigin } as const;

export const telemetry = {
  server: capsule({
    label: "telemetry",
    config: { ...sends, ...records },
    tags: [telemetrySide("server")],
    exports: { browser: browserSink },
    hooks: queueSink,
  }),
  thread: capsule({
    label: "telemetry",
    config: { ...sends, ...records, worker: telemetryWorker.required },
    tags: [telemetrySide("server")],
    exports: { ring: ringSink },
    hooks: threadSink,
  }),
  tabs: capsule({
    label: "telemetry.tabs",
    config: { origin: telemetryOrigin, sink: telemetrySink.required },
    tags: [routes.ns({ op: telemetryRoute, ns: quiet })],
    exports: { route: telemetryRoute },
  }),
  worker: capsule({
    label: "telemetry",
    config: sends,
    tags: [telemetrySide("server")],
    hooks: queueSend,
  }),
};
