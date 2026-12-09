import { operation, tag } from "@tinkered/core";
import { z } from "zod";

export const verdictEvent = "easel:verdict";

export const verdictsEvent = "easel:verdicts";

export const verdictsAsk = "easel:verdicts-ask";

export const codeEvent = "easel:code";

export const pageShownEvent = "easel:page-shown";

export const codeQuietMs = 1500;

export const hotPath = "/_easel/hot";

export const verdictShape = z.object({
  page: z.string(),
  state: z.string(),
  value: z.enum(["ok", "wrong"]),
  code: z.string(),
});

export const verdictList = z.array(verdictShape);

export type Verdict = z.infer<typeof verdictShape>;

const element = z.custom<HTMLElement>((value) => value instanceof HTMLElement);

const verdictAsk = z.object({ state: z.string(), value: z.enum(["ok", "wrong"]) });

const codeTold = z.object({ state: z.string(), code: z.string() });

const keptUrls = z.array(z.string());

export const verdictHot = tag<() => unknown>({
  label: "embed.verdictHot",
  default: () => import.meta.hot,
});

export const verdictFetch = tag<() => typeof fetch | null>({
  label: "embed.verdictFetch",
  default: () =>
    typeof document === "object" && document.documentElement.hasAttribute("data-easel-review")
      ? fetch
      : null,
});

const hotReplies = z.array(z.object({ event: z.string(), body: z.unknown() }));

type HotHandler = (body: unknown) => void;

type HttpHot = {
  on: (event: string, handler: HotHandler) => void;
  send: (event: string, body: unknown) => void;
};

const httpHots = new WeakMap<typeof fetch, HttpHot>();

export const httpChannel = operation({
  label: "embed.httpChannel",
  depends: { verdictFetch },
  run: ({ verdictFetch }) => {
    const ask = verdictFetch();
    if (ask === null) {
      return { kind: "off" as const };
    }

    const kept = httpHots.get(ask);
    if (kept !== undefined) {
      return { kind: "on" as const, hot: kept, send: kept.send, on: kept.on };
    }

    const handlers = new Map<string, HotHandler[]>();
    const hot: HttpHot = {
      on: (event, handler) => {
        handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      },
      send: (event, body) => {
        const init = {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ event, body }),
        };
        void ask(hotPath, init)
          .then((answer) => answer.json())
          .then(
            (replies: unknown) => {
              const read = hotReplies.safeParse(replies);
              for (const reply of read.success ? read.data : []) {
                for (const handler of handlers.get(reply.event) ?? []) handler(reply.body);
              }
            },
            () => undefined,
          );
      },
    };
    httpHots.set(ask, hot);
    return { kind: "on" as const, hot, send: hot.send, on: hot.on };
  },
});

export const hotChannel = operation({
  label: "embed.hotChannel",
  depends: { verdictHot, httpChannel },
  run: ({ verdictHot, httpChannel }) => {
    const hot = verdictHot();
    const held = typeof hot === "object" && hot !== null;
    const send: unknown = held ? Reflect.get(hot, "send") : null;
    const on: unknown = held ? Reflect.get(hot, "on") : null;
    if (typeof send !== "function" || typeof on !== "function") {
      return httpChannel.run();
    }

    return { kind: "on" as const, hot, send, on };
  },
});

export const verdictShow = operation({
  label: "embed.verdictShow",
  input: z.object({ root: element, page: z.string() }),
  run: (_, { input: { root, page } }) => {
    const parsed = verdictList.safeParse(JSON.parse(root.dataset.easelVerdicts ?? "[]"));
    const verdicts = parsed.success ? parsed.data : [];
    const marks = [...root.querySelectorAll<HTMLElement>("[data-easel-verdict]")];

    return marks.map((mark) => {
      const state = mark.dataset.easelVerdict ?? "";
      const verdict = verdicts.find((one) => one.page === page && one.state === state);
      const code = mark.dataset.easelCode;

      const stale = verdict !== undefined && code !== undefined && code !== verdict.code;
      const shown = verdict === undefined ? "not read" : stale ? "read again" : verdict.value;

      mark.textContent = shown;
      mark.dataset.easelShown = shown;
      return shown;
    });
  },
});

export const codeAsk = operation({
  label: "embed.codeAsk",
  input: z.object({
    frame: z.custom<HTMLIFrameElement>((value) => value instanceof HTMLIFrameElement),
    page: z.string(),
    state: z.string(),
  }),
  depends: { hotChannel },
  run: ({ hotChannel }, { input: { frame, page, state } }) => {
    const channel = hotChannel.run();
    const view = frame.contentWindow;
    if (channel.kind === "off" || view === null) {
      return { kind: "off" as const };
    }

    const kept = keptUrls.safeParse(JSON.parse(frame.dataset.easelUrls ?? "null"));
    const urls = kept.success
      ? kept.data
      : [
          view.location.href,
          ...view.performance.getEntriesByType("resource").map((entry) => entry.name),
        ];
    Reflect.apply(channel.send, channel.hot, [codeEvent, { page, state, urls }]);
    return { kind: "asked" as const, urls: urls.length };
  },
});

export const verdictStart = operation({
  label: "embed.verdictStart",
  input: z.object({ root: element, page: z.string() }),
  depends: { hotChannel, verdictShow, codeAsk },
  run: ({ hotChannel, verdictShow, codeAsk }, { input: { root, page } }) => {
    const channel = hotChannel.run();
    if (channel.kind === "off") {
      return { kind: "off" as const };
    }

    const { hot, send, on } = channel;
    root.addEventListener(verdictEvent, (event) => {
      const asked = verdictAsk.safeParse(event instanceof CustomEvent ? event.detail : null);
      if (!asked.success) return;

      const at = `[data-easel-verdict="${CSS.escape(asked.data.state)}"]`;
      const code = root.querySelector<HTMLElement>(at)?.dataset.easelCode ?? "";
      Reflect.apply(send, hot, [verdictEvent, { page, ...asked.data, code }]);
    });
    root.addEventListener(pageShownEvent, () => verdictShow.run({ input: { root, page } }));
    root.addEventListener(
      "load",
      (event) => {
        const frame = event.target;
        if (!(frame instanceof HTMLIFrameElement)) return;

        const state = frame.closest<HTMLElement>("[data-easel-state-frame]")?.dataset
          .easelStateFrame;
        if (state === undefined) return;

        setTimeout(() => codeAsk.run({ input: { frame, page, state } }), codeQuietMs);
      },
      true,
    );

    Reflect.apply(on, hot, [
      verdictsEvent,
      (body: unknown) => {
        const list = verdictList.safeParse(
          typeof body === "object" && body !== null ? Reflect.get(body, "verdicts") : null,
        );
        root.dataset.easelVerdicts = JSON.stringify(list.success ? list.data : []);
        verdictShow.run({ input: { root, page } });
      },
    ]);
    Reflect.apply(on, hot, [
      codeEvent,
      (body: unknown) => {
        const told = codeTold.safeParse(body);
        if (!told.success) return;

        const at = `[data-easel-verdict="${CSS.escape(told.data.state)}"]`;
        const mark = root.querySelector<HTMLElement>(at);
        if (mark === null) return;

        mark.dataset.easelCode = told.data.code;
        verdictShow.run({ input: { root, page } });
      },
    ]);
    Reflect.apply(send, hot, [verdictsAsk, { page }]);
    return { kind: "on" as const };
  },
});
