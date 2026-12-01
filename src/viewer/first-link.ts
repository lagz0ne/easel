import { capsule, operation, resource, tag, transport } from "@tinkered/core";
import { z } from "zod";

export const firstScriptId = "easel-first";

const givenReply = z.object({
  address: z.string(),
  value: z.unknown(),
  reply: z.object({ ok: z.literal(true), value: z.unknown() }),
});

export type GivenReply = z.infer<typeof givenReply>;

const givenReplies = z.array(givenReply).catch([]);

export const askText = z
  .object({ address: z.string(), value: z.unknown() })
  .transform(({ address, value }) => {
    const text = JSON.stringify(value ?? null, (_key, inner: unknown) =>
      inner !== null && typeof inner === "object" && !Array.isArray(inner)
        ? Object.fromEntries(Object.entries(inner).toSorted(([a], [b]) => a.localeCompare(b)))
        : inner,
    );
    return `${address} ${text}`;
  });

export const pageTextOf = z
  .string()
  .nullable()
  .transform((text): readonly GivenReply[] => {
    try {
      return givenReplies.parse(JSON.parse(text ?? "[]"));
    } catch {
      return [];
    }
  });

const replies = tag<readonly GivenReply[]>({ label: "firstLink.replies" });

const innerCall = tag<transport.Call>({ label: "firstLink.innerCall" });

const innerWatch = tag<transport.Watch>({ label: "firstLink.innerWatch" });

const askTakenWait = 1000;

const givenLeft = resource({
  label: "firstLink.givenLeft",
  target: "scope",
  depends: { given: replies.required },
  factory: ({ given }) => {
    const texts = given.map((one) => [askText.parse(one), one.reply] as const);
    const left = new Map<string, transport.Reply>(texts);
    const taken = new Map(texts.map(([text]) => [text, new AbortController()]));

    return {
      has: (asked: string) => left.has(asked),
      take: (asked: string) => {
        const reply = left.get(asked);
        left.delete(asked);
        taken.get(asked)?.abort();
        return reply;
      },
      takenSignal: (asked: string) => taken.get(asked)?.signal ?? AbortSignal.abort(),
    };
  },
});

const call: transport.Call = operation({
  label: "firstLink.call",
  input: transport.callInput,
  depends: { left: givenLeft, inner: innerCall.required },
  run: ({ left, inner }, { input, signal }) => {
    const given = left.take(askText.parse(input));

    return given ? Promise.resolve(given) : inner.run({ input, signal });
  },
});

const watch: transport.Watch = operation({
  label: "firstLink.watch",
  input: transport.watchInput,
  depends: { left: givenLeft, inner: innerWatch.required },
  run: ({ left, inner }, { input, signal, clock }) => {
    const asked = askText.parse({ address: `${input.address}.ask`, value: input.value });
    if (!left.has(asked)) return inner.run({ input, signal });

    input.push({ ok: true, value: input.value });
    const pageAskDone = clock
      .sleep(askTakenWait, left.takenSignal(asked))
      .catch(() => undefined)
      .then(() => clock.sleep(0));
    const push = (reply: transport.Reply) => void pageAskDone.then(() => input.push(reply));

    return inner.run({ input: { ...input, push }, signal });
  },
});

export const firstLink = capsule({
  label: "firstLink",
  config: { replies: replies.required, call: innerCall.required, watch: innerWatch.required },
  exports: { call, watch },
});
