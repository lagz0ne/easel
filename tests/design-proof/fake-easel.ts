import { z } from "zod";

export type FakeFrame = {
  id: string;
  name: string;
  page: string;
  status?: string;
  w?: number;
  h?: number;
  html?: string;
};

export type FakeEasel = {
  canvases: Record<string, Array<FakeFrame>>;
  requests: Array<{ frameId: string; n: number }>;
  parts: Array<{ name: string; copies: Array<{ canvas: string; id: string; edited: number }> }>;
  build: number;
  fail?: string;
  failFrom?: number;
};

const calls = new WeakMap<FakeEasel, Map<string, number>>();

export const callCount = (now: FakeEasel, name: string) => calls.get(now)?.get(name) ?? 0;

const countCall = (now: FakeEasel, name: string) => {
  const counted = calls.get(now) ?? new Map<string, number>();
  calls.set(now, counted);
  const n = (counted.get(name) ?? 0) + 1;
  counted.set(name, n);
  return n;
};

const call = z.object({
  id: z.number(),
  params: z.object({
    name: z.string(),
    arguments: z.object({ canvas: z.string().optional(), id: z.string().optional() }),
  }),
});

function answerOf(now: FakeEasel, name: string, args: { canvas?: string; id?: string }) {
  const frames = now.canvases[args.canvas ?? ""] ?? [];
  const answers: Record<string, () => unknown> = {
    list_frames: () => ({
      frames: frames.map(({ html: _html, ...frame }) => ({
        status: "draft",
        w: 1,
        h: 1,
        version: 1,
        ...frame,
      })),
    }),
    show_frame_parts: () => ({ html: frames.find((frame) => frame.id === args.id)?.html ?? "" }),
    list_requests: () => ({ requests: now.requests }),
    list_parts: () => ({ parts: now.parts }),
  };
  return answers[name]?.();
}

export function fakeEasel(state: { now: FakeEasel }) {
  return Bun.serve({
    port: 0,
    fetch: async (request) => {
      const path = new URL(request.url).pathname;
      if (path === "/api/version" && state.now.fail === "version") {
        return new Response("refused", { status: 500 });
      }

      if (path === "/api/version") return Response.json({ build: state.now.build });

      const asked = call.parse(await request.json());
      const name = asked.params.name;
      const n = countCall(state.now, name);
      if (name === state.now.fail && n >= (state.now.failFrom ?? 1)) {
        return Response.json({ error: "refused" }, { status: 500 });
      }

      const answer = answerOf(state.now, name, asked.params.arguments);
      const content = answer === undefined ? [] : [{ type: "text", text: JSON.stringify(answer) }];
      return Response.json({ jsonrpc: "2.0", id: asked.id, result: { content } });
    },
  });
}
