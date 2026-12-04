import { capsule, operation, resource, tag, transport } from "@tinkered/core";
import { z } from "zod";

import { layerAnswer, layerFind, layerPick } from "./layers";
import type { Layers } from "./layers";

export type WireAnswers = Readonly<Record<string, unknown>>;

export const wireAnswers = tag<WireAnswers>({ label: "embed.wireAnswers", default: {} });

export const wireLayers = tag<Layers>({
  label: "embed.wireLayers",
  default: { fixtures: [], variants: {} },
});

const wireUrl = tag<string>({ label: "embed.wireUrl" });
const wireMeta = tag<transport.MetaOp>({ label: "embed.wireMeta" });
const wireRenew = tag<transport.RenewOp>({ label: "embed.wireRenew" });
const wireCodec = tag<transport.Codec>({ label: "embed.wireCodec" });
const wireSocket = tag<(url: string) => WebSocket>({ label: "embed.wireSocket" });
const wireConnect = tag<"eager" | "lazy">({ label: "embed.wireConnect" });
const wireHeaders = tag<Readonly<Record<string, string>>>({ label: "embed.wireHeaders" });

export const wireMisses = resource({
  label: "embed.wireMisses",
  factory: () => ({ unnamed: new Set<string>() }),
});

export const wireUnnamed = operation({
  label: "embed.wireUnnamed",
  depends: { wireMisses },
  run: ({ wireMisses }) => [...wireMisses.unnamed].sort(),
});

const missBar = [
  "position: fixed",
  "left: 8px",
  "right: 8px",
  "bottom: 8px",
  "z-index: 2147483647",
  "padding: 8px 12px",
  "border-radius: 6px",
  "background: #1e1e1e",
  "color: #f59e0b",
  "font: 13px/1.4 system-ui, sans-serif",
].join("; ");

export const missBanner = operation({
  label: "embed.missBanner",
  input: z.array(z.string()),
  run: (_, { input: addresses }) => {
    const body = globalThis.document?.body;
    if (body === undefined || body === null) {
      return { kind: "hidden" as const };
    }

    const bar =
      body.querySelector<HTMLElement>("aside[data-easel-unnamed]") ??
      body.appendChild(document.createElement("aside"));
    bar.dataset.easelUnnamed = "";
    bar.setAttribute("style", missBar);
    bar.textContent = `easel: this strict case does not name ${addresses.join(", ")}. Name each in the answers of the case.`;
    return { kind: "shown" as const, addresses };
  },
});

const asked = z.object({ address: z.string(), value: z.unknown() });

export const wireFromLayers = operation({
  label: "embed.wireFromLayers",
  input: asked,
  depends: { wireLayers, layerFind, layerAnswer, layerPick },
  run: (deps, { input: { address, value } }) => {
    const { fixtures, variants } = deps.wireLayers;
    const found = deps.layerFind.run({ input: { fixtures: [...fixtures], address } });
    if (found === null) {
      return {
        ok: false as const,
        kind: "missing" as const,
        payload: { easel: "no-answer", address },
      };
    }

    const name = deps.layerPick.run({ input: { answer: variants[address], input: value } });
    const answered = deps.layerAnswer.run({ input: { address, name, ...found } });
    switch (answered.kind) {
      case "answer":
        return { ok: true as const, value: answered.value };
      case "fault":
        return {
          ok: false as const,
          kind: answered.fault.kind,
          payload: answered.fault.payload ?? null,
        };
      case "bad":
        return {
          ok: false as const,
          kind: "missing" as const,
          payload: { easel: "bad-answer", ...answered },
        };
    }
  },
});

export const wireReply = operation({
  label: "embed.wireReply",
  input: asked,
  depends: { wireAnswers, wireLayers, wireFromLayers, wireMisses, wireUnnamed, missBanner },
  run: (deps, { input }) => {
    const { address } = input;
    if (Object.hasOwn(deps.wireAnswers, address)) {
      return { ok: true as const, value: deps.wireAnswers[address] };
    }

    const unnamed = !Object.hasOwn(deps.wireLayers.variants, address);
    if (deps.wireLayers.strict === true && unnamed) {
      deps.wireMisses.unnamed.add(address);
      deps.missBanner.run({ input: deps.wireUnnamed.run() });
      return {
        ok: false as const,
        kind: "missing" as const,
        payload: { easel: "unnamed", address },
      };
    }

    return deps.wireFromLayers.run({ input });
  },
});

const askShape = z.object({
  read: z.enum(["of", "where"]),
  part: z.union([z.string(), z.record(z.string(), z.union([z.string(), z.number()]))]),
  window: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

export const wireStamp = operation({
  label: "embed.wireStamp",
  input: z.object({ value: z.unknown(), ask: z.unknown() }),
  run: (_, { input: { value, ask } }) => {
    const asked = askShape.safeParse(ask);
    if (!asked.success || typeof asked.data.part === "string" || !Array.isArray(value)) {
      return value;
    }

    const part = asked.data.part;
    return value.map((member) =>
      typeof member === "object" && member !== null ? { ...member, ...part } : member,
    );
  },
});

export const wireCall = operation({
  label: "embed.wireCall",
  input: transport.callInput,
  depends: { wireReply, wireStamp },
  run: async ({ wireReply, wireStamp }, { input }) => {
    const reply = wireReply.run({ input: { address: input.address, value: input.value } });
    if (!reply.ok) return reply;

    const value = wireStamp.run({ input: { value: reply.value, ask: input.value } });
    return { ok: true as const, value };
  },
});

export const wireWatch = operation({
  label: "embed.wireWatch",
  input: transport.watchInput,
  depends: { wireReply },
  run: async ({ wireReply }, { input }) => {
    const ask = askShape.safeParse(input.value);
    input.push(
      ask.success
        ? { ok: true, value: ask.data }
        : wireReply.run({ input: { address: input.address, value: input.value } }),
    );
    const { left } = input;
    if (left === undefined || left.aborted) return;

    await new Promise<void>((done) => left.addEventListener("abort", () => done(), { once: true }));
  },
});

export const wireReset = operation({ label: "embed.wireReset", run: () => undefined });

export const easelWire = capsule({
  label: "easel.wire",
  config: {
    url: wireUrl.optional,
    meta: wireMeta.optional,
    renew: wireRenew.optional,
    codec: wireCodec.optional,
    socket: wireSocket.optional,
    connect: wireConnect.optional,
    headers: wireHeaders.optional,
  },
  exports: { call: wireCall, watch: wireWatch, reset: wireReset },
});
