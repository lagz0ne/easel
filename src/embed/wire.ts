import { capsule, operation, tag, transport } from "@tinkered/core";
import { z } from "zod";

import { layerAnswer, layerFind } from "./layers";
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

export const wireFromLayers = operation({
  label: "embed.wireFromLayers",
  input: z.string(),
  depends: { wireLayers, layerFind, layerAnswer },
  run: (deps, { input: address }) => {
    const { fixtures, variants } = deps.wireLayers;
    const found = deps.layerFind.run({ input: { fixtures: [...fixtures], address } });
    if (found === null) {
      return {
        ok: false as const,
        kind: "missing" as const,
        payload: { easel: "no-answer", address },
      };
    }

    const name = variants[address] ?? "base";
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
  input: z.string(),
  depends: { wireAnswers, wireLayers, wireFromLayers },
  run: (deps, { input: address }) => {
    if (Object.hasOwn(deps.wireAnswers, address)) {
      return { ok: true as const, value: deps.wireAnswers[address] };
    }

    const unnamed = !Object.hasOwn(deps.wireLayers.variants, address);
    if (deps.wireLayers.strict === true && unnamed) {
      return {
        ok: false as const,
        kind: "missing" as const,
        payload: { easel: "unnamed", address },
      };
    }

    return deps.wireFromLayers.run({ input: address });
  },
});

export const wireCall = operation({
  label: "embed.wireCall",
  input: transport.callInput,
  depends: { wireReply },
  run: ({ wireReply }, { input }) => Promise.resolve(wireReply.run({ input: input.address })),
});

export const wireWatch = operation({
  label: "embed.wireWatch",
  input: transport.watchInput,
  depends: { wireReply },
  run: async ({ wireReply }, { input }) => {
    input.push(wireReply.run({ input: input.address }));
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
