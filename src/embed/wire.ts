import { capsule, operation, tag, transport } from "@tinkered/core";
import { z } from "zod";

export type WireAnswers = Readonly<Record<string, unknown>>;

export const wireAnswers = tag<WireAnswers>({ label: "embed.wireAnswers", default: {} });

const wireUrl = tag<string>({ label: "embed.wireUrl" });
const wireMeta = tag<transport.MetaOp>({ label: "embed.wireMeta" });
const wireRenew = tag<transport.RenewOp>({ label: "embed.wireRenew" });
const wireCodec = tag<transport.Codec>({ label: "embed.wireCodec" });
const wireSocket = tag<(url: string) => WebSocket>({ label: "embed.wireSocket" });
const wireConnect = tag<"eager" | "lazy">({ label: "embed.wireConnect" });
const wireHeaders = tag<Readonly<Record<string, string>>>({ label: "embed.wireHeaders" });

export const wireReply = operation({
  label: "embed.wireReply",
  input: z.string(),
  depends: { wireAnswers },
  run: ({ wireAnswers }, { input: address }) => {
    if (!Object.hasOwn(wireAnswers, address)) {
      return {
        ok: false as const,
        kind: "missing" as const,
        payload: { easel: "no-answer", address },
      };
    }

    return { ok: true as const, value: wireAnswers[address] };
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
