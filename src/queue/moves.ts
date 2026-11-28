import { z } from "zod";

import { requestStatus } from "./cells";
import { maxOpen } from "./contract";

export type RequestStatus = z.infer<typeof requestStatus>;

const guardSchema = z.object({
  status: requestStatus.array().readonly().optional(),
  live: z.boolean().optional(),
  holder: z.literal(true).optional(),
  triesBelow: z.literal("maxTries").optional(),
  accepted: z.literal(false).optional(),
  room: z.literal(true).optional(),
  agreed: z.literal(true).optional(),
});

export type Guard = z.input<typeof guardSchema>;

const triesWord = z.enum(["zero", "plusOne", "keepInWork"]);

const claimWord = z.enum(["take", "drop", "extend", "lapse"]);

const acceptedWord = z.enum(["who", "nobody"]);

export type Move = {
  readonly actor: "viewer" | "agent" | "clock";
  readonly from: Guard | readonly Guard[];
  readonly set: {
    readonly status?: RequestStatus;
    readonly tries?: z.infer<typeof triesWord>;
    readonly claim?: z.infer<typeof claimWord>;
    readonly acceptedBy?: z.infer<typeof acceptedWord>;
    readonly queued?: "now";
    readonly agreement?: "renew";
  };
};

export const moveName = z.enum([
  "add",
  "next",
  "extend",
  "release",
  "decline",
  "ask",
  "resolve",
  "edit",
  "note",
  "answer",
  "accept",
  "reopen",
  "close",
  "leaseEnd",
]);

export const writtenMove = moveName.exclude(["leaseEnd"]);

export type MoveTable = Readonly<Record<z.infer<typeof moveName>, Move>>;

const holder = { status: ["open"], holder: true } as const satisfies Guard;

export const inWork = { status: ["open"], live: true } as const satisfies Guard;

export const holdsRoom = ["open", "asking", "person"] as const satisfies readonly RequestStatus[];

export const moves = {
  add: {
    actor: "viewer",
    from: { room: true },
    set: { status: "open", tries: "zero", queued: "now", agreement: "renew" },
  },
  next: {
    actor: "agent",
    from: { status: ["open"], live: false, triesBelow: "maxTries", agreed: true },
    set: { claim: "take", tries: "plusOne" },
  },
  extend: { actor: "agent", from: holder, set: { claim: "extend" } },
  release: { actor: "agent", from: holder, set: { claim: "drop", queued: "now" } },
  decline: { actor: "agent", from: holder, set: { status: "person", claim: "drop" } },
  ask: { actor: "agent", from: holder, set: { status: "asking", claim: "drop" } },
  resolve: { actor: "agent", from: holder, set: { status: "resolved", claim: "drop" } },
  edit: {
    actor: "viewer",
    from: [{ status: ["open"], live: false }, { status: ["person"] }],
    set: { status: "open", tries: "zero", queued: "now", claim: "drop", agreement: "renew" },
  },
  note: {
    actor: "viewer",
    from: { status: ["open", "person"] },
    set: { tries: "keepInWork", status: "open", agreement: "renew" },
  },
  answer: {
    actor: "viewer",
    from: { status: ["asking"] },
    set: { status: "open", tries: "zero", agreement: "renew" },
  },
  accept: {
    actor: "viewer",
    from: { status: ["resolved"], accepted: false },
    set: { acceptedBy: "who" },
  },
  reopen: {
    actor: "viewer",
    from: { status: ["resolved"], room: true },
    set: { status: "open", tries: "zero", acceptedBy: "nobody", queued: "now", agreement: "renew" },
  },
  close: {
    actor: "viewer",
    from: { status: ["open", "asking", "person"] },
    set: { status: "closed", claim: "drop" },
  },
  leaseEnd: { actor: "clock", from: inWork, set: { claim: "lapse" } },
} as const satisfies MoveTable;

const statusIn = requestStatus
  .array()
  .readonly()
  .transform((statuses) => {
    const listed = statuses.map((status) => `'${status}'`).join(", ");
    return statuses.length === 1 ? `status = ${listed}` : `status IN (${listed})`;
  });

export const openCount = `SELECT COUNT(*) AS open FROM queue_requests WHERE canvas = $canvas AND ${statusIn.parse(holdsRoom)}`;

const liveTerm = {
  live: "claimed_until > $now",
  notLive: "(claimed_until IS NULL OR claimed_until <= $now)",
} as const;

const flagWord = z.enum(["holder", "triesBelow", "accepted", "room", "agreed"]);

const flagTerm = {
  holder: "claim_digest = $digest AND claimed_until > $now",
  triesBelow: "tries < $max",
  accepted: "accepted_by IS NULL",
  room: `(${openCount}) < ${maxOpen}`,
  agreed: "(agreed_at IS NOT NULL OR $open = 1)",
} as const satisfies Record<z.infer<typeof flagWord>, string>;

const termsOf = guardSchema.transform((guard) => [
  ...[guard.status]
    .filter((status) => status !== undefined)
    .map((status) => statusIn.parse(status)),
  ...[guard.live]
    .filter((live) => live !== undefined)
    .map((live) => liveTerm[live ? "live" : "notLive"]),
  ...flagWord.options.filter((word) => guard[word] !== undefined).map((word) => flagTerm[word]),
]);

export const guardSql = z
  .union([termsOf.transform((terms) => [terms]), termsOf.array().readonly()])
  .transform((alternatives) =>
    alternatives
      .map((terms) =>
        alternatives.length > 1 && terms.length > 1
          ? `(${terms.join(" AND ")})`
          : terms.join(" AND "),
      )
      .join(" OR "),
  );

type Pair = readonly [column: string, value: string];

const claimPairs = {
  take: [
    ["claimed_by", "$me"],
    ["claimed_until", "$until"],
    ["claimed_at", "$now"],
    ["claim_digest", "$digest"],
    [
      "claim_version",
      "(SELECT f.version FROM frames_frames f WHERE f.canvas = queue_requests.canvas AND f.id = queue_requests.frame_id)",
    ],
    ["claim_kit", "(SELECT MAX(version) FROM kit_versions)"],
  ],
  drop: [
    ["claimed_by", "NULL"],
    ["claimed_until", "NULL"],
    ["claimed_at", "NULL"],
    ["claim_digest", "NULL"],
  ],
  extend: [["claimed_until", "$until"]],
  lapse: [],
} as const satisfies Record<z.infer<typeof claimWord>, readonly Pair[]>;

const triesValue = {
  zero: "0",
  plusOne: "tries + 1",
  keepInWork: `CASE WHEN ${guardSql.parse(inWork)} THEN tries ELSE 0 END`,
} as const satisfies Record<z.infer<typeof triesWord>, string>;

const agreementPairs = [
  ["agreed_at", "CASE WHEN $person THEN $now END"],
  ["agreed_by", "CASE WHEN $person THEN $from END"],
] as const satisfies readonly Pair[];

const acceptedValue = {
  who: "$from",
  nobody: "NULL",
} as const satisfies Record<z.infer<typeof acceptedWord>, string>;

const setItem = z.union([
  z
    .tuple([z.literal("status"), requestStatus])
    .transform(([, status]): readonly Pair[] => [["status", `'${status}'`]]),
  z
    .tuple([z.literal("tries"), triesWord])
    .transform(([, tries]): readonly Pair[] => [["tries", triesValue[tries]]]),
  z
    .tuple([z.literal("claim"), claimWord])
    .transform(([, claim]): readonly Pair[] => claimPairs[claim]),
  z
    .tuple([z.literal("acceptedBy"), acceptedWord])
    .transform(([, who]): readonly Pair[] => [["accepted_by", acceptedValue[who]]]),
  z
    .tuple([z.literal("queued"), z.literal("now")])
    .transform((): readonly Pair[] => [["queued_at", "$now"]]),
  z
    .tuple([z.literal("agreement"), z.literal("renew")])
    .transform((): readonly Pair[] => agreementPairs),
]);

const setPairs = z
  .record(z.string(), z.string())
  .transform((set) => Object.entries(set))
  .pipe(setItem.array())
  .transform((items) => items.flat().concat([["updated", "$now"]]));

const moveSqlOf = z
  .object({ actor: z.enum(["viewer", "agent", "clock"]), from: guardSql, set: setPairs })
  .transform(({ from, set }) => ({
    set: set.map(([column, value]) => `${column} = ${value}`).join(", "),
    where: from,
    columns: set.map(([column]) => column).join(", "),
    values: set.map(([, value]) => value).join(", "),
  }));

export const movesSql = z.record(moveName, moveSqlOf);

export const moveSql = movesSql.parse(moves);
