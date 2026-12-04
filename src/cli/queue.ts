import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { operation } from "@tinkered/core";
import { z } from "zod";

import { loginApi } from "@/access/contract";
import { canvasKey } from "@/frames/contract";
import { queue } from "@/queue";
import { message, request } from "@/queue/cells";
import { channelSuccessKinds } from "@/queue/channels";
import type { ChannelAddress } from "@/queue/channels";
import {
  lease,
  maxWait,
  queueContracts,
  queueSuccessKinds,
  requestContracts,
  requestSuccessKinds,
  state,
  stateOf,
} from "@/queue/contract";
import type { QueueAddress, RequestAddress } from "@/queue/contract";

import { designHome } from "./design";
import { elementLine } from "./design-push";
import { exits, faultExit } from "./exit";
import { say } from "./output";
import { callDeadline } from "./settings";

export const queueCommand = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("next"),
    canvas: z.string().optional(),
    n: z.string().optional(),
    wait: z.string().optional(),
    lease: z.string().optional(),
  }),
  z.object({ kind: z.literal("extend"), claim: z.string(), lease: z.string().optional() }),
  z.object({ kind: z.literal("release"), claim: z.string(), reason: z.string() }),
  z.object({ kind: z.literal("decline"), claim: z.string(), reason: z.string() }),
  z.object({
    kind: z.literal("ask"),
    claim: z.string(),
    text: z.string(),
    html: z.string().optional(),
    options: z.array(z.string()).optional(),
  }),
  z.object({
    kind: z.literal("resolve"),
    claim: z.string(),
    text: z.string(),
    html: z.string().optional(),
    build: z.number().optional(),
  }),
  z.object({
    kind: z.literal("requests"),
    canvas: z.string().optional(),
    state: z.string().optional(),
  }),
  z.object({ kind: z.literal("edit"), canvas: z.string(), n: z.string(), text: z.string() }),
  z.object({
    kind: z.literal("close"),
    canvas: z.string(),
    n: z.string(),
    text: z.string().optional(),
  }),
  z.object({
    kind: z.literal("raise"),
    canvas: z.string(),
    stage: z.string(),
    text: z.string(),
    options: z.array(z.string()).optional(),
    at: z.string().optional(),
  }),
]);

export type QueueCommand = z.infer<typeof queueCommand>;

const badFlag = {
  canvas: "--canvas takes a canvas's key: `easel canvas ls` prints them",
  n: "the number of a request is 1 or more, and --n needs --canvas: `easel requests` prints them",
  wait: "--wait takes seconds, 0 or more",
  lease: "--lease takes seconds, 30 to 3600",
  state: `--state takes one of ${state.options.join(", ")}`,
  html: "--html takes the path of an HTML file that can be read",
  at: "--at takes the place in the stage frame as <x>,<y>, for example --at 120,40",
} as const;

const seconds = z.string().regex(/^\d+$/).transform(Number);

const flag = {
  canvas: canvasKey.optional(),
  n: seconds.pipe(z.number().int().positive()),
  wait: seconds,
  lease: seconds.pipe(lease),
  state: state.optional(),
} as const;

const nextFlags = z
  .object({
    canvas: flag.canvas,
    n: flag.n.optional(),
    wait: flag.wait.default(0),
    lease: flag.lease.optional(),
  })
  .refine((typed) => typed.n === undefined || typed.canvas !== undefined, { path: ["n"] });

const listFlags = z.object({ canvas: flag.canvas, state: flag.state });

const badLine = operation({
  label: "cli.queueBadLine",
  input: z.array(z.object({ path: z.array(z.unknown()) })),
  run: (_, { input: issues }) => {
    const named = z.enum(["canvas", "n", "wait", "lease", "state"]).safeParse(issues[0]?.path[0]);

    return named.success ? badFlag[named.data] : badFlag.n;
  },
});

const usage = operation({
  label: "cli.queueUsage",
  input: z.string(),
  depends: { say },
  run: ({ say }, { input: text }) => {
    say.run({ input: { json: { usage: text }, text, error: true } });

    return exits.usage;
  },
});

const invalid = operation({
  label: "cli.queueInvalid",
  input: z.array(z.object({ path: z.array(z.unknown()), message: z.string() })),
  depends: { say },
  run: ({ say }, { input: issues }) => {
    const why = issues.map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`);
    const text = `the input is wrong: ${why.join("; ")}`;
    say.run({ input: { json: { invalid: why }, text, error: true } });

    return exits.invalid;
  },
});

const address = z.enum([
  "request.raise",
  "request.next",
  "request.extend",
  "request.release",
  "request.decline",
  "request.ask",
  "request.resolve",
  "request.list",
  "request.edit",
  "request.close",
  "request.deliveries",
  "channel.set",
  "channel.list",
  "channel.remove",
] satisfies Array<QueueAddress | RequestAddress | ChannelAddress>);

const lists = { ...queueSuccessKinds, ...requestSuccessKinds, ...channelSuccessKinds };

export const queueExitOf = operation({
  label: "cli.queueExitOf",
  input: z.object({ address, kind: z.string() }),
  run: (_, { input }) => {
    const list: readonly string[] = lists[input.address];

    return list.some((kind) => kind === input.kind) ? exits.ok : exits.no;
  },
});

export const queueDeadline = operation({
  label: "cli.queueDeadline",
  input: address,
  depends: { callDeadline },
  run: ({ callDeadline }, { input, clock, signal }) => {
    const stop = new AbortController();
    const late = loginApi.fault.make(input, "link", { late: callDeadline }, undefined);
    clock.sleep(callDeadline, AbortSignal.any([signal, stop.signal])).then(
      () => stop.abort(late),
      () => undefined,
    );

    return stop;
  },
});

export const queueFault = operation({
  label: "cli.queueFault",
  input: z.unknown(),
  depends: { faultExit },
  run: ({ faultExit }, { input: error }) => {
    const known =
      queue.api.fault.is(error) || queue.viewer.fault.is(error) || queue.channels.fault.is(error)
        ? loginApi.fault.make(
            error.address,
            error.fault,
            error.payload,
            error.traceId,
            error.execution,
          )
        : error;

    return faultExit.run({ input: known });
  },
});

const refusalText = operation({
  label: "cli.queueRefusalText",
  input: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("wrongState"), state }),
    z.object({ kind: z.literal("lost") }),
    z.object({ kind: z.literal("gone") }),
    z.object({ kind: z.literal("slow"), retryIn: z.number() }),
    z.object({ kind: z.literal("full") }),
  ]),
  run: (_, { input }) => {
    switch (input.kind) {
      case "wrongState":
        return `wrongState: the request is ${input.state} now. Nothing was written.`;
      case "lost":
        return "lost: this claim is not the live lease of the request (it ran out, or a newer claim took it). Nothing was written: run `easel next` again.";
      case "gone":
        return "gone: no such request. Nothing was written.";
      case "slow":
        return `slow: too many calls; try again in ${Math.ceil(input.retryIn / 1000)} s. Nothing was written.`;
      case "full":
        return "full: the canvas has 200 requests that are not resolved and not closed. Nothing was written.";
    }
  },
});

const requestLine = operation({
  label: "cli.requestLine",
  input: z.object({ request, now: z.number() }),
  depends: { stateOf },
  run: ({ stateOf }, { input: { request: r, now } }) => {
    const at =
      r.stageKey !== null
        ? `stage frame ${r.stageKey} rev ${r.stageRev}`
        : r.frameId === null
          ? "on the canvas"
          : `frame ${r.frameId} v${r.version}`;
    const shown = stateOf.run({ input: { request: r, now } });
    const by = shown === "inWork" ? ` by ${r.claimedBy}` : "";

    return `${r.canvas} #${r.n}\t${shown}${by}\t${r.author}\t${at}\ttries ${r.tries}`;
  },
});

const messageLine = operation({
  label: "cli.messageLine",
  input: message,
  run: (_, { input: m }) => {
    const options = m.options ? ` [${m.options.map((o, i) => `${i}: ${o}`).join(", ")}]` : "";
    const html = m.html === null ? "" : " (with an HTML part)";

    return `${m.from} (${m.kind}): ${m.text ?? ""}${options}${html}`;
  },
});

const claimed = queueContracts["request.next"].output.options[0];

const placeLine = operation({
  label: "cli.placeLine",
  input: claimed,
  run: (_, { input: got }) => {
    if (got.frame) {
      const { id, name, version } = got.frame;
      const saw = got.saw ? `; the viewer saw v${got.saw.version}` : "";

      return `the frame now: ${id} "${name}" v${version}${saw} (\`easel get ${got.request.canvas} ${id}\`)`;
    }
    if (got.frames === null) return "the frame was removed";

    return `the frames: ${got.frames.map((f) => `${f.id} "${f.name}"`).join(", ") || "none"}`;
  },
});

const claimedText = operation({
  label: "cli.claimedText",
  input: claimed,
  depends: { requestLine, messageLine, placeLine },
  run: ({ requestLine, messageLine, placeLine }, { input: got }) =>
    [
      `claim: ${got.claim}`,
      `until: ${new Date(got.until).toISOString()}`,
      got.note,
      requestLine.run({ input: { request: got.request, now: got.now } }),
      placeLine.run({ input: got }),
      ...got.messages.map((m) => messageLine.run({ input: m })),
    ].join("\n"),
});

const nextText = operation({
  label: "cli.nextText",
  input: queueContracts["request.next"].output,
  depends: { claimedText },
  run: ({ claimedText }, { input: answer }) => {
    switch (answer.kind) {
      case "claimed":
        return claimedText.run({ input: answer });
      case "empty":
        return "empty: no request waits";
    }
  },
});

const callNext = operation({
  label: "cli.callNext",
  input: queueContracts["request.next"].input,
  depends: { queueFault, deadline: queueDeadline, call: queue.api["request.next"] },
  run: async ({ queueFault, deadline, call }, { input }) => {
    const stop = deadline.run({ input: "request.next" });
    const reply = await call.settle({ input, signal: stop.signal });
    stop.abort();

    if (reply.status === "cancelled") {
      return { answered: false as const, exit: queueFault.run({ input: reply.reason }) };
    }
    if (reply.status === "failed") {
      return { answered: false as const, exit: queueFault.run({ input: reply.error }) };
    }

    return { answered: true as const, answer: reply.value };
  },
});

const nextSay = operation({
  label: "cli.nextSay",
  input: queueContracts["request.next"].output,
  depends: { say, nextText, designHome, elementLine },
  run: async ({ say, nextText, designHome, elementLine }, { input: answer }) => {
    const text = nextText.run({ input: answer });
    const home = resolve(designHome);
    const element =
      answer.kind === "claimed"
        ? await elementLine.run({ input: { home, ...answer.request } })
        : null;
    if (element === null) {
      say.run({ input: { json: answer, text } });
      return;
    }

    say.run({ input: { json: { ...answer, element }, text: `${text}\n${element}` } });
  },
});

export const next = operation({
  label: "cli.next",
  input: queueCommand.options[0],
  depends: { usage, badLine, callNext, nextSay, exitOf: queueExitOf },
  run: async ({ usage, badLine, callNext, nextSay, exitOf }, { input, clock }) => {
    const flags = nextFlags.safeParse(input);
    if (!flags.success) return usage.run({ input: badLine.run({ input: flags.error.issues }) });

    const { wait: waitFor, ...scope } = flags.data;
    const end = clock.currentTimeMillis() + waitFor * 1000;
    for (;;) {
      const left = Math.ceil(Math.max(0, end - clock.currentTimeMillis()) / 1000);
      const sent = await callNext.run({ input: { ...scope, wait: Math.min(maxWait, left) } });
      if (!sent.answered) return sent.exit;

      const { answer } = sent;
      if (answer.kind === "claimed" || clock.currentTimeMillis() >= end) {
        await nextSay.run({ input: answer });

        return exitOf.run({ input: { address: "request.next", kind: answer.kind } });
      }
    }
  },
});

const htmlFile = operation({
  label: "cli.htmlFile",
  input: z.string().optional(),
  run: (_, { input: path }) => {
    if (path === undefined) return null;

    try {
      return readFileSync(path, "utf8");
    } catch {
      return false;
    }
  },
});

const holderInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("extend"), input: queueContracts["request.extend"].input }),
  z.object({ kind: z.literal("release"), input: queueContracts["request.release"].input }),
  z.object({ kind: z.literal("decline"), input: queueContracts["request.decline"].input }),
  z.object({ kind: z.literal("ask"), input: queueContracts["request.ask"].input }),
  z.object({ kind: z.literal("resolve"), input: queueContracts["request.resolve"].input }),
]);

const holderCommand = z.discriminatedUnion("kind", [
  queueCommand.options[1],
  queueCommand.options[2],
  queueCommand.options[3],
  queueCommand.options[4],
  queueCommand.options[5],
]);

const extendCall = operation({
  label: "cli.extendCall",
  input: queueCommand.options[1],
  run: (_, { input: { kind, claim, lease: typed } }) => {
    const leased = flag.lease.optional().safeParse(typed);
    if (!leased.success) return { bad: badFlag.lease };

    return { bad: null, call: { kind, input: { claim, lease: leased.data } } };
  },
});

const partCall = operation({
  label: "cli.partCall",
  input: z.discriminatedUnion("kind", [queueCommand.options[4], queueCommand.options[5]]),
  depends: { htmlFile },
  run: ({ htmlFile }, { input }) => {
    const html = htmlFile.run({ input: input.html });
    if (html === false) return { bad: badFlag.html };

    const { kind, claim, text } = input;
    const part = html === null ? {} : { html };
    const options = input.kind === "ask" && input.options?.length ? { options: input.options } : {};
    const build = input.kind === "resolve" && input.build ? { build: input.build } : {};

    return { bad: null, call: { kind, input: { claim, text, ...part, ...options, ...build } } };
  },
});

const holderCall = operation({
  label: "cli.holderCall",
  input: holderCommand,
  depends: { extendCall, partCall },
  run: ({ extendCall, partCall }, { input }) => {
    switch (input.kind) {
      case "extend":
        return extendCall.run({ input });
      case "release":
      case "decline":
        return {
          bad: null,
          call: { kind: input.kind, input: { claim: input.claim, reason: input.reason } },
        };
      case "ask":
      case "resolve":
        return partCall.run({ input });
    }
  },
});

const settleHolder = operation({
  label: "cli.settleHolder",
  input: z.object({ call: holderInput, signal: z.instanceof(AbortSignal) }),
  depends: {
    extend: queue.api["request.extend"],
    release: queue.api["request.release"],
    decline: queue.api["request.decline"],
    ask: queue.api["request.ask"],
    resolve: queue.api["request.resolve"],
  },
  run: (calls, { input: { call, signal } }) => {
    switch (call.kind) {
      case "extend":
        return calls.extend.run({ input: call.input, signal });
      case "release":
        return calls.release.run({ input: call.input, signal });
      case "decline":
        return calls.decline.run({ input: call.input, signal });
      case "ask":
        return calls.ask.run({ input: call.input, signal });
      case "resolve":
        return calls.resolve.run({ input: call.input, signal });
    }
  },
});

const sendHolder = operation({
  label: "cli.sendHolder",
  input: holderInput,
  depends: { queueFault, settleHolder, deadline: queueDeadline },
  run: async ({ queueFault, settleHolder, deadline }, { input: call }) => {
    const stop = deadline.run({ input: `request.${call.kind}` });
    try {
      const answer = await settleHolder.run({ input: { call, signal: stop.signal } });

      return { answered: true as const, answer };
    } catch (error) {
      return { answered: false as const, exit: queueFault.run({ input: error }) };
    } finally {
      stop.abort();
    }
  },
});

const holderDone = {
  released: "released: the request waits again, at the back of the queue",
  declined: "declined: the request needs a person",
  asked: "asked: the request waits for a viewer",
  resolved: "resolved",
  needsBuild:
    "needsBuild: a build request is resolved with the build that holds the change: easel resolve <claim> --text <t> --build <n>",
} as const;

const holderText = operation({
  label: "cli.holderText",
  input: z.union([
    queueContracts["request.extend"].output,
    queueContracts["request.release"].output,
    queueContracts["request.decline"].output,
    queueContracts["request.ask"].output,
    queueContracts["request.resolve"].output,
  ]),
  depends: { refusalText },
  run: ({ refusalText }, { input: answer }) => {
    if (answer.kind === "wrongState" || answer.kind === "lost" || answer.kind === "gone") {
      return { text: refusalText.run({ input: answer }), error: true };
    }
    if (answer.kind === "notLive") {
      const text = `notLive: easel serves build ${answer.live}. Resolve when your build is live, with --build <n> at most ${answer.live}.`;
      return { text, error: true };
    }
    if (answer.kind === "needsBuild") return { text: holderDone.needsBuild, error: true };
    if (answer.kind === "extended") {
      const until = `extended: until ${new Date(answer.until).toISOString()}`;
      const notes = answer.notes.map((m) => `\n${m.from} (note): ${m.text ?? ""}`);
      return { text: until + notes.join(""), error: false };
    }

    return { text: holderDone[answer.kind], error: false };
  },
});

export const holder = operation({
  label: "cli.holder",
  input: holderCommand,
  depends: { say, usage, invalid, holderCall, sendHolder, holderText, exitOf: queueExitOf },
  run: async (deps, { input }) => {
    const { say, usage, invalid, holderCall, sendHolder, holderText, exitOf } = deps;
    const read = holderCall.run({ input });
    if (read.bad !== null) return usage.run({ input: read.bad });

    const parsed = holderInput.safeParse(read.call);
    if (!parsed.success) return invalid.run({ input: parsed.error.issues });

    const sent = await sendHolder.run({ input: parsed.data });
    if (!sent.answered) return sent.exit;

    const { answer } = sent;
    say.run({ input: { json: answer, ...holderText.run({ input: answer }) } });

    return exitOf.run({ input: { address: `request.${input.kind}`, kind: answer.kind } });
  },
});

export const requestsLs = operation({
  label: "cli.requests",
  input: queueCommand.options[6],
  depends: {
    say,
    usage,
    badLine,
    requestLine,
    exitOf: queueExitOf,
    queueFault,
    deadline: queueDeadline,
    list: queue.api["request.list"],
  },
  run: async (deps, { input, clock }) => {
    const { say, usage, badLine, requestLine, exitOf, queueFault, deadline, list } = deps;
    const flags = listFlags.safeParse(input);
    if (!flags.success) return usage.run({ input: badLine.run({ input: flags.error.issues }) });

    const stop = deadline.run({ input: "request.list" });
    const reply = await list.settle({ input: flags.data, signal: stop.signal });
    stop.abort();

    if (reply.status === "cancelled") return queueFault.run({ input: reply.reason });
    if (reply.status === "failed") return queueFault.run({ input: reply.error });

    const answer = reply.value;
    const now = clock.currentTimeMillis();
    const lines = answer.requests.map((r) => requestLine.run({ input: { request: r, now } }));
    say.run({ input: { json: answer, text: lines.join("\n") || "no request" } });

    return exitOf.run({ input: { address: "request.list", kind: answer.kind } });
  },
});

const userCommand = z.discriminatedUnion("kind", [
  queueCommand.options[7],
  queueCommand.options[8],
]);

const userInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("edit"), input: requestContracts["request.edit"].input }),
  z.object({ kind: z.literal("close"), input: requestContracts["request.close"].input }),
]);

const userCall = operation({
  label: "cli.userCall",
  input: userCommand,
  run: (_, { input: { kind, canvas, n: typed, text } }) => {
    const n = flag.n.safeParse(typed);
    if (!n.success) return { bad: badFlag.n };

    const said = text === undefined ? {} : { text };

    return { bad: null, call: { kind, input: { canvas, n: n.data, ...said } } };
  },
});

const settleUser = operation({
  label: "cli.settleUser",
  input: z.object({ call: userInput, signal: z.instanceof(AbortSignal) }),
  depends: { edit: queue.viewer["request.edit"], close: queue.viewer["request.close"] },
  run: (calls, { input: { call, signal } }) => {
    switch (call.kind) {
      case "edit":
        return calls.edit.run({ input: call.input, signal });
      case "close":
        return calls.close.run({ input: call.input, signal });
    }
  },
});

const sendUser = operation({
  label: "cli.sendUser",
  input: userInput,
  depends: { queueFault, settleUser, deadline: queueDeadline },
  run: async ({ queueFault, settleUser, deadline }, { input: call }) => {
    const stop = deadline.run({ input: `request.${call.kind}` });
    try {
      const answer = await settleUser.run({ input: { call, signal: stop.signal } });

      return { answered: true as const, answer };
    } catch (error) {
      return { answered: false as const, exit: queueFault.run({ input: error }) };
    } finally {
      stop.abort();
    }
  },
});

const notPersonText =
  "notPerson: an agent raised this request, so only an owner decides it or closes it. Nothing was written.";

const userText = operation({
  label: "cli.userText",
  input: z.object({
    named: z.string(),
    answer: z.union([
      requestContracts["request.edit"].output,
      requestContracts["request.close"].output,
    ]),
  }),
  depends: { refusalText },
  run: ({ refusalText }, { input: { named, answer } }) => {
    switch (answer.kind) {
      case "edited":
        return { text: `edited: ${named} waits again, with no tries`, error: false };
      case "closed":
        return { text: `closed: ${named}`, error: false };
      case "wrongState":
      case "gone":
      case "slow":
        return { text: refusalText.run({ input: answer }), error: true };
      case "notPerson":
        return { text: notPersonText, error: true };
    }
  },
});

export const userAct = operation({
  label: "cli.userAct",
  input: userCommand,
  depends: {
    say,
    usage,
    invalid,
    userCall,
    sendUser,
    userText,
    exitOf: queueExitOf,
  },
  run: async (deps, { input }) => {
    const read = deps.userCall.run({ input });
    if (read.bad !== null) return deps.usage.run({ input: read.bad });

    const parsed = userInput.safeParse(read.call);
    if (!parsed.success) return deps.invalid.run({ input: parsed.error.issues });

    const sent = await deps.sendUser.run({ input: parsed.data });
    if (!sent.answered) return sent.exit;

    const { answer } = sent;
    const named = `${input.canvas} #${parsed.data.input.n}`;
    deps.say.run({ input: { json: answer, ...deps.userText.run({ input: { named, answer } }) } });

    return deps.exitOf.run({ input: { address: `request.${input.kind}`, kind: answer.kind } });
  },
});

const raiseAt = z
  .string()
  .regex(/^\d+(\.\d+)?,\d+(\.\d+)?$/)
  .transform((typed) => typed.split(",").map(Number))
  .pipe(z.tuple([z.number(), z.number()]));

const raisedText = operation({
  label: "cli.raisedText",
  input: z.object({ named: z.string(), answer: queueContracts["request.raise"].output }),
  depends: { refusalText },
  run: ({ refusalText }, { input: { named, answer } }) => {
    switch (answer.kind) {
      case "raised":
        return {
          text: `raised: ${named.split(" ")[0]} #${answer.n} waits for a person to decide`,
          error: false,
        };
      case "gone":
        return {
          text: `gone: the canvas has no stage frame ${named.split(" ")[1]}. Nothing was written.`,
          error: true,
        };
      case "full":
        return { text: refusalText.run({ input: answer }), error: true };
    }
  },
});

const sendRaise = operation({
  label: "cli.sendRaise",
  input: queueContracts["request.raise"].input,
  depends: { queueFault, deadline: queueDeadline, call: queue.api["request.raise"] },
  run: async ({ queueFault, deadline, call }, { input }) => {
    const stop = deadline.run({ input: "request.raise" });
    const reply = await call.settle({ input, signal: stop.signal });
    stop.abort();

    if (reply.status === "cancelled") {
      return { answered: false as const, exit: queueFault.run({ input: reply.reason }) };
    }
    if (reply.status === "failed") {
      return { answered: false as const, exit: queueFault.run({ input: reply.error }) };
    }

    return { answered: true as const, answer: reply.value };
  },
});

export const raise = operation({
  label: "cli.raise",
  input: queueCommand.options[9],
  depends: { say, usage, invalid, sendRaise, raisedText, exitOf: queueExitOf },
  run: async (deps, { input, random }) => {
    const at = raiseAt.safeParse(input.at ?? "24,24");
    if (!at.success) return deps.usage.run({ input: badFlag.at });

    const [x, y] = at.data;
    const call = {
      canvas: input.canvas,
      stage: input.stage,
      x,
      y,
      text: input.text,
      options: input.options ?? [],
      key: random.uuid(),
    };
    const parsed = queueContracts["request.raise"].input.safeParse(call);
    if (!parsed.success) return deps.invalid.run({ input: parsed.error.issues });

    const sent = await deps.sendRaise.run({ input: parsed.data });
    if (!sent.answered) return sent.exit;

    const { answer } = sent;
    const named = `${input.canvas} ${input.stage}`;
    deps.say.run({ input: { json: answer, ...deps.raisedText.run({ input: { named, answer } }) } });

    return deps.exitOf.run({ input: { address: "request.raise", kind: answer.kind } });
  },
});

export const queueRun = operation({
  label: "cli.queue",
  input: queueCommand,
  depends: { next, holder, requestsLs, userAct, raise },
  run: (ops, { input }) => {
    if (input.kind === "next") return ops.next.run({ input });
    if (input.kind === "raise") return ops.raise.run({ input });
    if (input.kind === "requests") return ops.requestsLs.run({ input });
    if (input.kind === "edit" || input.kind === "close") return ops.userAct.run({ input });
    return ops.holder.run({ input });
  },
});
