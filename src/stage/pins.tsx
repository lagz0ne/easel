import { data, operation } from "@tinkered/core";
import { useData, useRun } from "@tinkered/react";
import type { MouseEvent } from "react";
import { z } from "zod";

import { frames } from "@/frames";
import { queue } from "@/queue";
import { requestMode } from "@/viewer/draft";

import type { BoardFrame } from "./contract";
import { stage } from "./index";

import "./pins.css";

const pinStep = z.enum(["typing", "sending", "unknown", "notSent"]);

const pinWhy = z.enum(["none", "gone", "full", "slow", "failed"]);

const stagePin = z.object({
  canvas: z.string(),
  stageKey: z.string(),
  x: z.number(),
  y: z.number(),
  text: z.string(),
  key: z.string(),
  step: pinStep,
  why: pinWhy,
});

export type StagePin = z.infer<typeof stagePin>;

export const stagePinFor = data<string | null>({ label: "stage.pinFor", initial: null });

export const stagePinDraft = data<StagePin | null>({ label: "stage.pinDraft", initial: null });

const heldPin = z.object({ step: z.enum(["sending", "unknown"]) });

export const startStagePin = operation({
  label: "stage.startPin",
  input: z.string(),
  depends: { pinFor: stagePinFor.controller, draft: stagePinDraft.controller },
  run: ({ pinFor, draft }, { input }) => {
    if (heldPin.safeParse(draft.get()).success) return { kind: "held" } as const;
    pinFor.set(pinFor.get() === input ? null : input);
    return { kind: "started" } as const;
  },
});

export const placeStagePin = operation({
  label: "stage.placePin",
  input: stagePin.pick({ canvas: true, stageKey: true, x: true, y: true }),
  depends: { draft: stagePinDraft.controller },
  run: ({ draft }, { input, random }) => {
    const now = draft.get();
    if (heldPin.safeParse(now).success) return { kind: "held" } as const;
    const kept = { text: now?.text ?? "", key: now?.key ?? random.uuid() };
    draft.set({ ...input, ...kept, step: "typing", why: "none" });
    return { kind: "placed" } as const;
  },
});

export const typeStagePin = operation({
  label: "stage.typePin",
  input: z.string(),
  depends: { draft: stagePinDraft.controller },
  run: ({ draft }, { input }) => {
    const now = draft.get();
    if (now && !heldPin.safeParse(now).success) draft.set({ ...now, text: input });
  },
});

export const cancelStagePin = operation({
  label: "stage.cancelPin",
  depends: { draft: stagePinDraft.controller, pinFor: stagePinFor.controller },
  run: ({ draft, pinFor }) => {
    if (heldPin.safeParse(draft.get()).success) return { kind: "held" } as const;
    draft.set(null);
    pinFor.set(null);
    return { kind: "cancelled" } as const;
  },
});

const sentPin = operation({
  label: "stage.sentPin",
  input: z.object({
    pin: stagePin,
    answer: z.object({ kind: z.string(), n: z.number().optional() }),
  }),
  depends: {
    draft: stagePinDraft.controller,
    pinFor: stagePinFor.controller,
    mode: requestMode.controller,
  },
  run: ({ draft, pinFor, mode }, { input: { pin, answer } }) => {
    const why = pinWhy.exclude(["none", "failed"]).safeParse(answer.kind);
    if (answer.kind === "added") {
      draft.set(null);
      pinFor.set(null);
      mode.set(false);
      return { kind: "added" } as const;
    }
    draft.set({ ...pin, step: "notSent", why: why.success ? why.data : "failed" });
    return { kind: "notSent" } as const;
  },
});

export const sendStagePin = operation({
  label: "stage.sendPin",
  depends: { draft: stagePinDraft.controller, add: queue.viewer["request.add"], sentPin },
  run: async ({ draft, add, sentPin }) => {
    const pin = draft.get();
    if (!pin || pin.step === "sending" || pin.text.trim() === "") {
      return { kind: "notReady" } as const;
    }

    draft.set({ ...pin, step: "sending", why: "none" });
    const { canvas, stageKey, x, y, text, key } = pin;
    const input = { canvas, frameId: null, version: null, stage: stageKey, x, y, text, key };
    const answer = await add.run({ input }).catch(() => null);
    if (answer === null) {
      draft.set({ ...pin, step: "unknown", why: "failed" });
      return { kind: "unknown" } as const;
    }
    return sentPin.run({ input: { pin, answer } });
  },
});

const pinTold = {
  none: "",
  gone: "This frame is gone. Nothing was sent.",
  full: "The canvas has too many open requests. Nothing was sent.",
  slow: "Too many requests. Wait, then send again.",
  failed: "The send failed. Send again.",
} as const;

const unknownTold = "The save is not known. Send again: the request is not sent twice.";

const shownRequest = z.union([
  z.object({ status: z.enum(["open", "asking", "person"]) }),
  z.object({ status: z.literal("resolved"), acceptedBy: z.null() }),
]);

function PinBox({ row, pin }: { row: BoardFrame; pin: StagePin }) {
  const type = useRun(typeStagePin);
  const send = useRun(sendStagePin);
  const cancel = useRun(cancelStagePin);
  const told = pin.step === "unknown" ? unknownTold : pinTold[pin.why];

  return (
    <form
      className="e-stage-pin-box"
      aria-label={`Request on ${row.key}`}
      onSubmit={(event) => {
        event.preventDefault();
        void send.run();
      }}
    >
      <textarea
        aria-label="Request text"
        value={pin.text}
        readOnly={heldPin.safeParse(pin).success}
        onChange={(event) => void type.run({ input: event.target.value })}
      />
      {told ? <p role="status">{told}</p> : null}
      <p>
        <button type="submit" disabled={pin.step === "sending"}>
          Send
        </button>
        {heldPin.safeParse(pin).success ? null : (
          <button type="button" onClick={() => void cancel.run()}>
            Cancel
          </button>
        )}
      </p>
    </form>
  );
}

export function StagePinDraft({ row }: { row: BoardFrame }) {
  const draft = useData(stagePinDraft, (pin) => (pin?.stageKey === row.key ? pin : null));
  if (!draft) return null;

  return <PinBox row={row} pin={draft} />;
}

export function StagePinBar({ row }: { row: BoardFrame }) {
  const picking = useData(stagePinFor, (key) => key === row.key);
  const start = useRun(startStagePin);

  return (
    <>
      <button
        type="button"
        className="e-stage-request"
        aria-pressed={picking}
        onClick={() => void start.run({ input: row.key })}
      >
        Request on {row.role} · {row.state}
      </button>
      <StagePinDraft row={row} />
    </>
  );
}

export function StagePins({ row, picking: forced }: { row: BoardFrame; picking?: boolean }) {
  const picked = useData(stagePinFor, (key) => key === row.key);
  const picking = forced ?? picked;
  const draft = useData(stagePinDraft, (pin) => (pin?.stageKey === row.key ? pin : null));
  const asks = useData(frames.board.requests.where({ canvas: row.canvas }));
  const place = useRun(placeStagePin);
  const pins = asks.filter((r) => r.stageKey === row.key && shownRequest.safeParse(r).success);

  const placeAt = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.round(((event.clientX - box.left) / box.width) * row.width);
    const y = Math.round(((event.clientY - box.top) / box.height) * row.height);
    void place.run({ input: { canvas: row.canvas, stageKey: row.key, x, y } });
  };

  return (
    <div
      className="e-stage-pins"
      data-picking={picking ? "" : undefined}
      data-own-pointer={picking ? "" : undefined}
      aria-label={picking ? `Place a pin on ${row.key}` : undefined}
      onClick={picking ? placeAt : undefined}
    >
      {pins.map((r) => (
        <span
          key={r.n}
          className="e-stage-pin"
          style={{ left: `${(r.x / row.width) * 100}%`, top: `${(r.y / row.height) * 100}%` }}
        >
          #{r.n}
        </span>
      ))}
      {draft ? (
        <span
          className="e-stage-pin"
          data-draft=""
          style={{
            left: `${(draft.x / row.width) * 100}%`,
            top: `${(draft.y / row.height) * 100}%`,
          }}
        >
          +
        </span>
      ) : null}
    </div>
  );
}

export function StageGonePins({ canvas }: { canvas: string }) {
  const asks = useData(frames.board.requests.where({ canvas }));
  const onStage = asks.filter((r) => r.stageKey !== null && shownRequest.safeParse(r).success);
  if (onStage.length === 0) return null;

  return <GonePins canvas={canvas} asks={onStage} />;
}

type ShownAsk = { n: number; stageKey: string | null };

function GonePins({ canvas, asks }: { canvas: string; asks: readonly ShownAsk[] }) {
  const members = useData(stage.board.stageFrames.where({ canvas }));
  const keys = new Set(members.map((one) => one.key));
  const gone = asks.filter((r) => r.stageKey !== null && !keys.has(r.stageKey));
  if (gone.length === 0) return null;

  return (
    <section className="e-stage-gone" aria-label="Requests on gone stage frames">
      {gone.map((r) => (
        <p key={r.n}>
          #{r.n}: frame gone ({r.stageKey})
        </p>
      ))}
    </section>
  );
}
