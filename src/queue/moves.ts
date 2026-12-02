import { z } from "zod";

import { requestStatus } from "./cells";
import { maxOpen } from "./contract";

export type RequestStatus = z.infer<typeof requestStatus>;

export const guardSchema = z.object({
  posted: z.literal(false).optional(),
  status: requestStatus.array().readonly().optional(),
  live: z.boolean().optional(),
  holder: z.literal(true).optional(),
  triesBelow: z.literal("maxTries").optional(),
  accepted: z.literal(false).optional(),
  room: z.literal(true).optional(),
  agreed: z.literal(true).optional(),
  decider: z.literal(true).optional(),
});

export type Guard = z.input<typeof guardSchema>;

const triesWord = z.enum(["zero", "plusOne", "keepInWork"]);

const claimWord = z.enum(["take", "drop", "extend", "lapse"]);

const acceptedWord = z.enum(["who", "nobody"]);

export const setSchema = z.object({
  status: requestStatus.optional(),
  claim: claimWord.optional(),
  tries: triesWord.optional(),
  acceptedBy: acceptedWord.optional(),
  queued: z.literal("now").optional(),
  agreement: z.literal("renew").optional(),
});

export const setWord = setSchema.keyof();

export type SetWord = z.infer<typeof setWord>;

export const moveActor = z.enum(["viewer", "agent", "clock"]);

export type Move = {
  readonly actor: z.infer<typeof moveActor>;
  readonly from: Guard | readonly Guard[];
  readonly set: Readonly<z.input<typeof setSchema>>;
};

export const moveName = z.enum([
  "add",
  "raise",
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
    from: { posted: false, room: true },
    set: { status: "open", tries: "zero", queued: "now", agreement: "renew" },
  },
  raise: {
    actor: "agent",
    from: { posted: false, room: true },
    set: { status: "asking", tries: "zero", queued: "now" },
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
    from: { status: ["asking"], decider: true },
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
    from: { status: ["open", "asking", "person"], decider: true },
    set: { status: "closed", claim: "drop" },
  },
  leaseEnd: { actor: "clock", from: inWork, set: { claim: "lapse" } },
} as const satisfies MoveTable;

export const lapseToWaiting = {
  ...moves.leaseEnd.from,
  triesBelow: moves.next.from.triesBelow,
} as const satisfies Guard;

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

export const guardWord = guardSchema.keyof();

export type GuardWord = z.infer<typeof guardWord>;

const sqlSide = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("where"), term: z.string() }),
  z.object({ kind: z.literal("newRow"), reason: z.string() }),
]);

export type SqlSide = z.infer<typeof sqlSide>;

const whereTerm = z.string().transform((term): SqlSide => ({ kind: "where", term }));

export const guardWordSql = {
  posted: guardSchema.shape.posted.unwrap().transform((): SqlSide => ({
    kind: "newRow",
    reason: "the INSERT of add makes the row, so no WHERE term tests it",
  })),
  status: statusIn.pipe(whereTerm),
  live: guardSchema.shape.live
    .unwrap()
    .transform((live): string => liveTerm[live ? "live" : "notLive"])
    .pipe(whereTerm),
  holder: guardSchema.shape.holder
    .unwrap()
    .transform(() => "claim_digest = $digest AND claimed_until > $now")
    .pipe(whereTerm),
  triesBelow: guardSchema.shape.triesBelow
    .unwrap()
    .transform(() => "tries < $max")
    .pipe(whereTerm),
  accepted: guardSchema.shape.accepted
    .unwrap()
    .transform(() => "accepted_by IS NULL")
    .pipe(whereTerm),
  room: guardSchema.shape.room
    .unwrap()
    .transform(() => `(${openCount}) < ${maxOpen}`)
    .pipe(whereTerm),
  agreed: guardSchema.shape.agreed
    .unwrap()
    .transform(() => "(agreed_at IS NOT NULL OR $open = 1)")
    .pipe(whereTerm),
  decider: guardSchema.shape.decider
    .unwrap()
    .transform(() => "(raised_by IS NULL OR $person = 1)")
    .pipe(whereTerm),
} as const satisfies Record<GuardWord, z.ZodType<SqlSide>>;

const sidesOfGuard = guardSchema.transform((guard) =>
  guardWord.options.flatMap((word) =>
    guard[word] === undefined ? [] : [guardWordSql[word].parse(guard[word])],
  ),
);

const alternativesSql = z.union([
  sidesOfGuard.transform((sides) => [sides]),
  sidesOfGuard.array().readonly(),
]);

const whereOfAlternatives = sqlSide
  .array()
  .array()
  .readonly()
  .transform((alternatives) =>
    alternatives
      .map((sides) => sides.flatMap((side) => (side.kind === "where" ? [side.term] : [])))
      .map((terms) => {
        if (terms.length === 0) return "TRUE";

        return alternatives.length > 1 && terms.length > 1
          ? `(${terms.join(" AND ")})`
          : terms.join(" AND ");
      })
      .join(" OR "),
  );

export const guardSql = alternativesSql
  .refine((alternatives) => alternatives.flat().every((side) => side.kind === "where"), {
    message: "posted is a word of an INSERT: an UPDATE needs a row, so its guard cannot say posted",
  })
  .pipe(whereOfAlternatives);

const insertGuardSql = alternativesSql.pipe(whereOfAlternatives);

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

export const setWordSql = {
  status: requestStatus.transform((status): readonly Pair[] => [["status", `'${status}'`]]),
  claim: claimWord.transform((claim): readonly Pair[] => claimPairs[claim]),
  tries: triesWord.transform((tries): readonly Pair[] => [["tries", triesValue[tries]]]),
  acceptedBy: acceptedWord.transform((who): readonly Pair[] => [
    ["accepted_by", acceptedValue[who]],
  ]),
  queued: z.literal("now").transform((): readonly Pair[] => [["queued_at", "$now"]]),
  agreement: z.literal("renew").transform((): readonly Pair[] => agreementPairs),
} as const satisfies Record<SetWord, z.ZodType<readonly Pair[]>>;

const setItem = z.union([
  z.tuple([z.literal("status"), setWordSql.status]).transform(([, pairs]) => pairs),
  z.tuple([z.literal("tries"), setWordSql.tries]).transform(([, pairs]) => pairs),
  z.tuple([z.literal("claim"), setWordSql.claim]).transform(([, pairs]) => pairs),
  z.tuple([z.literal("acceptedBy"), setWordSql.acceptedBy]).transform(([, pairs]) => pairs),
  z.tuple([z.literal("queued"), setWordSql.queued]).transform(([, pairs]) => pairs),
  z.tuple([z.literal("agreement"), setWordSql.agreement]).transform(([, pairs]) => pairs),
]);

const setPairs = z
  .record(z.string(), z.string())
  .transform((set) => Object.entries(set))
  .pipe(setItem.array())
  .transform((items) => items.flat().concat([["updated", "$now"]]));

const moveTexts = z
  .object({
    actor: moveActor,
    from: z.string(),
    set: z.tuple([z.string(), z.string()]).readonly().array(),
  })
  .transform(({ from, set }) => ({
    set: set.map(([column, value]) => `${column} = ${value}`).join(", "),
    where: from,
    columns: set.map(([column]) => column).join(", "),
    values: set.map(([, value]) => value).join(", "),
  }));

const updateSqlOf = z.object({ actor: moveActor, from: guardSql, set: setPairs }).pipe(moveTexts);

const insertSqlOf = z
  .object({ actor: moveActor, from: insertGuardSql, set: setPairs })
  .pipe(moveTexts);

const updateMove = writtenMove.exclude(["add", "raise"]);

export const movesSql = z
  .record(moveName, z.unknown())
  .transform((table) => ({
    add: table.add,
    raise: table.raise,
    updates: Object.fromEntries(updateMove.options.map((name) => [name, table[name]])),
  }))
  .pipe(
    z.object({
      add: insertSqlOf,
      raise: insertSqlOf,
      updates: z.record(updateMove, updateSqlOf),
    }),
  )
  .transform(({ add, raise, updates }) => ({ add, raise, ...updates }));

export const moveSql = movesSql.parse(moves);
