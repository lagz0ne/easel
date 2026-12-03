import { capsule, data, isEventFor, operation, tag, transport } from "@tinkered/core";
import { z } from "zod";

import { firstPage } from "@/frames/contract";
import { firstScriptId } from "@/viewer/first-link";
import type { GivenReply } from "@/viewer/first-link";

const services = tag<readonly transport.Service[]>({ label: "firstPage.services" });

export const pageHtml = tag<string>({ label: "firstPage.html" });

const asked = z.object({ address: z.string(), value: z.unknown() });

type Asked = z.infer<typeof asked>;

type Answered = { readonly ok: true; readonly value: unknown } | null;

const answerAsked = operation({
  label: "firstPage.answer",
  input: asked,
  run: (): Promise<Answered> => {
    throw new Error("firstPage: no server here");
  },
});

const serverSide = data<{ protocol: transport.Protocol; side: transport.ServerSide } | null>({
  label: "firstPage.serverSide",
  initial: null,
});

export const firstServer = capsule({
  label: "firstPage.server",
  config: { services: services.required, html: pageHtml.required },
  exports: { answer: answerAsked },
  hooks: {
    async start({ config, load, next, raise, log }) {
      const protocol = await load(transport.protocol, transport.kept);
      const routes = protocol.routesOf(
        config.services,
        (kind, payload) => raise(kind, Object(payload)),
        log,
        true,
      );

      load(serverSide, transport.kept).set({ protocol, side: { routes } });
      return next();
    },
    run(event) {
      const kept = event.load(serverSide, transport.kept).get();
      if (!kept || !isEventFor(event, answerAsked)) return event.next();

      const hook = { run: event.run, log: event.log, signal: event.call?.signal };
      return kept.protocol
        .answer(kept.side, hook, { ...event.input, meta: {} })
        .then((reply): Answered => (reply?.ok ? { ok: true, value: reply.value } : null));
    },
  },
});

const canvasOf = z.object({ canvas: z.string() });

export const canvasAsks = canvasOf.transform(({ canvas }): readonly Asked[] => [
  { address: "pages.ask", value: { read: "where", part: { canvas } } },
  { address: "users.me", value: null },
  { address: "requests.ask", value: { read: "where", part: { canvas } } },
  { address: "messages.ask", value: { read: "where", part: { canvas } } },
  { address: "kit.ask", value: { read: "of", part: { canvas } } },
  { address: "client.ask", value: { read: "of", part: { canvas } } },
  { address: "serverClock.ask", value: { read: "of", part: { canvas } } },
  { address: "stagePages.ask", value: { read: "where", part: { canvas } } },
  { address: "rows.ask", value: { read: "of", part: { canvas } } },
]);

export const homeAsks: readonly Asked[] = [
  { address: "users.me", value: null },
  { address: "rows.ask", value: { read: "where", part: {} } },
  { address: "codes.ask", value: { read: "where", part: {} } },
];

export const pageAsks = z
  .object({ canvas: z.string(), page: z.string().nullable() })
  .transform(({ canvas, page }): readonly Asked[] =>
    page === null
      ? []
      : [
          { address: "frames.ask", value: { read: "where", part: { canvas, page } } },
          { address: "sections.ask", value: { read: "where", part: { canvas, page } } },
        ],
  );

const pageKeys = z
  .array(z.object({ key: z.string(), order: z.number() }))
  .transform((pages) => pages.toSorted((a, b) => a.order - b.order).map((p) => p.key))
  .catch([]);

export const shownPageOf = z
  .object({ wanted: z.string().optional(), pages: z.custom<Answered>() })
  .transform(({ wanted, pages }) => {
    if (!pages?.ok) return null;

    const keys = pageKeys.parse(pages.value);
    if (wanted !== undefined && keys.includes(wanted)) return wanted;
    return keys[0] ?? firstPage.key;
  });

const pageKeysOf = z
  .custom<Answered>()
  .transform((pages): string[] => (pages?.ok ? pageKeys.parse(pages.value) : []));

const pageHeaders = {
  "content-type": "text/html;charset=utf-8",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "content-security-policy": "frame-ancestors 'none'",
  "x-frame-options": "DENY",
};

const escapedLess = "\\u003c";

export const htmlWith = z
  .object({ html: z.string(), given: z.custom<readonly GivenReply[]>() })
  .transform(({ html, given }) => {
    const text = JSON.stringify(given).replaceAll("<", escapedLess);
    const script = `<script type="application/json" id="${firstScriptId}">${text}</script>`;
    return html.replace("</head>", `${script}</head>`);
  });

const givenOf = z
  .object({ asks: z.custom<readonly Asked[]>(), replies: z.custom<readonly Answered[]>() })
  .transform(({ asks, replies }) =>
    asks.flatMap((one, at): GivenReply[] => {
      const reply = replies[at];
      return reply ? [{ ...one, reply }] : [];
    }),
  );

export const firstPageRoute = operation({
  label: "firstPage.route",
  input: z.object({ canvas: z.string(), page: z.string().optional() }),
  depends: { answer: answerAsked, html: pageHtml.required },
  run: async ({ answer, html }, { input }) => {
    const first = canvasAsks.parse(input);
    const asking = first.map((one) => answer.run({ input: one }));

    const pages = await (asking[0] ?? null);
    const page = shownPageOf.parse({ wanted: input.page, pages });
    const others = pageKeysOf.parse(pages).filter((key) => key !== page);
    const second = [page, ...others].flatMap((one) =>
      pageAsks.parse({ canvas: input.canvas, page: one }),
    );
    const replies = await Promise.all([
      ...asking,
      ...second.map((one) => answer.run({ input: one })),
    ]);

    const given = givenOf.parse({ asks: [...first, ...second], replies });
    return new Response(htmlWith.parse({ html, given }), { headers: pageHeaders });
  },
});

export const firstHomeRoute = operation({
  label: "firstPage.home",
  input: z.object({}),
  depends: { answer: answerAsked, html: pageHtml.required },
  run: async ({ answer, html }) => {
    const replies = await Promise.all(homeAsks.map((one) => answer.run({ input: one })));

    const given = givenOf.parse({ asks: homeAsks, replies });
    return new Response(htmlWith.parse({ html, given }), { headers: pageHeaders });
  },
});
