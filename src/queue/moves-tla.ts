import { z } from "zod";

import { requestStatus } from "./cells";
import {
  guardSchema,
  guardWord,
  inWork,
  moveActor,
  moveName,
  setSchema,
  setWord,
  type GuardWord,
  type SetWord,
} from "./moves";

type MoveName = z.infer<typeof moveName>;

type SetWords = z.infer<typeof setSchema>;

const actionName = {
  add: "ViewerAdds",
  raise: "AgentRaises",
  next: "AgentClaims",
  extend: "AgentExtends",
  release: "AgentReleases",
  decline: "AgentDeclines",
  ask: "AgentAsks",
  resolve: "AgentResolves",
  edit: "ViewerEdits",
  note: "ViewerNotes",
  answer: "ViewerAnswers",
  accept: "ViewerAccepts",
  reopen: "ViewerReopens",
  close: "ViewerCloses",
  leaseEnd: "LeaseRunsOut",
} as const satisfies Record<MoveName, string>;

const moveTold = {
  add: "request.add",
  raise: "request.raise: the agent asks a person to decide a conflict (SR6)",
  next: "request.next: the claim, one try more",
  extend: "request.extend: the lease goes on",
  release: "request.release --reason: no outcome; the try counts",
  decline: "request.decline: an outcome; the lease ends (judged rule 10)",
  ask: "request.ask: an outcome; the lease ends (judged rule 10)",
  resolve: "request.resolve: an outcome; the lease ends (judged rule 10)",
  edit: "request.edit: before an agent starts, or to make clear a request that needs a person",
  note: "request.note (product#7): a note to a request in work only adds a message",
  answer: "request.answer",
  accept: "request.accept",
  reopen: "request.reopen",
  close: "request.close: also while an agent works on it (E4.1 N9)",
  leaseEnd: "claimedUntil passes, with no write",
} as const satisfies Record<MoveName, string>;

const actorTold = {
  viewer: "a viewer",
  agent: "the agent",
  clock: "the clock",
} as const satisfies Record<z.infer<typeof moveActor>, string>;

const statusTla = requestStatus
  .array()
  .readonly()
  .transform((statuses) => {
    const listed = statuses.map((status) => `"${status}"`).join(", ");
    return statuses.length === 1 ? `status = ${listed}` : `status \\in {${listed}}`;
  });

const tlaSide = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("conjunct"), conjunct: z.string() }),
  z.object({ kind: z.literal("sqlOnly"), reason: z.string() }),
]);

export type TlaSide = z.infer<typeof tlaSide>;

const conjunct = z.string().transform((term): TlaSide => ({ kind: "conjunct", conjunct: term }));

export const guardWordTla = {
  posted: guardSchema.shape.posted
    .unwrap()
    .transform(() => 'status = "unposted"')
    .pipe(conjunct),
  status: statusTla.pipe(conjunct),
  live: guardSchema.shape.live
    .unwrap()
    .transform((live): string => (live ? "live" : "~live"))
    .pipe(conjunct),
  holder: guardSchema.shape.holder
    .unwrap()
    .transform(() => "live")
    .pipe(conjunct),
  triesBelow: guardSchema.shape.triesBelow
    .unwrap()
    .transform(() => "tries < NeedsPersonAfter")
    .pipe(conjunct),
  accepted: guardSchema.shape.accepted
    .unwrap()
    .transform(() => "~accepted")
    .pipe(conjunct),
  room: guardSchema.shape.room
    .unwrap()
    .transform((): TlaSide => ({ kind: "sqlOnly", reason: "the count of open requests" })),
  agreed: guardSchema.shape.agreed
    .unwrap()
    .transform((): TlaSide => ({ kind: "sqlOnly", reason: "the agreement of a person" })),
  decider: guardSchema.shape.decider
    .unwrap()
    .transform((): TlaSide => ({ kind: "sqlOnly", reason: "the decision of a person" })),
} as const satisfies Record<GuardWord, z.ZodType<TlaSide>>;

const termsTla = guardSchema.transform((guard) => [
  ...new Set(
    guardWord.options.flatMap((word) => {
      const side = guard[word] === undefined ? undefined : guardWordTla[word].parse(guard[word]);
      return side?.kind === "conjunct" ? [side.conjunct] : [];
    }),
  ),
]);

const guardTla = z
  .union([termsTla.transform((terms) => [terms]), termsTla.array().readonly()])
  .transform((alternatives) =>
    alternatives.length === 1
      ? alternatives.flat()
      : [
          alternatives
            .map((terms) => (terms.length > 1 ? `(${terms.join(" /\\ ")})` : terms.join(" /\\ ")))
            .join(" \\/ "),
        ],
  );

const liveAfter = {
  take: "TRUE",
  extend: "TRUE",
  drop: "FALSE",
  lapse: "FALSE",
} as const satisfies Record<NonNullable<SetWords["claim"]>, string>;

const triesAfter = {
  zero: "0",
  plusOne: "tries + 1",
  keepInWork: `(IF ${termsTla.parse(inWork).join(" /\\ ")} THEN tries ELSE 0)`,
} as const satisfies Record<NonNullable<SetWords["tries"]>, string>;

const acceptedAfter = {
  who: "TRUE",
  nobody: "FALSE",
} as const satisfies Record<NonNullable<SetWords["acceptedBy"]>, string>;

export const setWordTla = {
  status: setSchema.shape.status
    .unwrap()
    .transform((status) => `status' = "${status}"`)
    .pipe(conjunct),
  claim: setSchema.shape.claim
    .unwrap()
    .transform((claim) => `live' = ${liveAfter[claim]}`)
    .pipe(conjunct),
  tries: setSchema.shape.tries
    .unwrap()
    .transform((tries) => `tries' = ${triesAfter[tries]}`)
    .pipe(conjunct),
  acceptedBy: setSchema.shape.acceptedBy
    .unwrap()
    .transform((who) => `accepted' = ${acceptedAfter[who]}`)
    .pipe(conjunct),
  queued: setSchema.shape.queued
    .unwrap()
    .transform((): TlaSide => ({ kind: "sqlOnly", reason: "the order of the queue" })),
  agreement: setSchema.shape.agreement
    .unwrap()
    .transform((): TlaSide => ({ kind: "sqlOnly", reason: "the agreement of a person" })),
} as const satisfies Record<SetWord, z.ZodType<TlaSide>>;

const modelVariables = ["status", "live", "tries", "accepted"] as const;

const setTla = setSchema.transform((set) => {
  const primed = setWord.options.flatMap((word) => {
    const side = set[word] === undefined ? undefined : setWordTla[word].parse(set[word]);
    return side?.kind === "conjunct" ? [side.conjunct] : [];
  });
  const kept = modelVariables.filter(
    (variable) => !primed.some((term) => term.startsWith(`${variable}' = `)),
  );

  return [
    ...primed,
    ...(kept.length === 0
      ? []
      : [`UNCHANGED ${kept.length === 1 ? kept.join("") : `<<${kept.join(", ")}>>`}`]),
  ];
});

const moveTla = z.object({ actor: moveActor, from: guardTla, set: setTla });

const top = String.raw`EXTENDS Naturals

CONSTANT NeedsPersonAfter

VARIABLES
  status,   \* "unposted" | "open" | "asking" | "resolved" | "person" | "closed"
  live,     \* an agent holds a live lease
  tries,    \* claims since the request was posted or sent back
  accepted  \* a viewer accepted the result

vars == <<status, live, tries, accepted>>

NeedsPerson ==
  \/ status = "person"
  \/ status = "open" /\ ~live /\ tries >= NeedsPersonAfter
Waiting == status = "open" /\ ~live /\ tries < NeedsPersonAfter

TypeOK ==
  /\ status \in {"unposted", "open", "asking", "resolved", "person", "closed"}
  /\ live \in BOOLEAN
  /\ tries \in 0..NeedsPersonAfter
  /\ accepted \in BOOLEAN

Init ==
  /\ status = "unposted"
  /\ live = FALSE
  /\ tries = 0
  /\ accepted = FALSE`;

const closed = String.raw`\* A closed request stays as it is.
Closed ==
  /\ status = "closed"
  /\ UNCHANGED vars`;

const rules = String.raw`----
\* Rules, in the reader's words.

\* The state table: only an open request is in work.
OnlyAnOpenRequestIsInWork == live => status = "open"

\* E4.2 M14, journey "A viewer answers and decides": a request with a question is not in
\* the queue, and never needs a person by the count of tries.
AQuestionWaitsForAViewer == status = "asking" => ~Waiting /\ ~live /\ ~NeedsPerson

\* Judged rule 9: a viewer changes the state of a request in work only to take it back (close
\* it). A note adds a message and changes no state.
AViewerOnlyTakesBackARequestInWork == [][(live /\ ViewerStep) => status' = "closed"]_vars

\* E4.1 N9: a request that the viewer takes back never shows a result.
ATakenBackRequestNeverShowsAResult == [][status = "closed" => status' # "resolved"]_vars

\* Judged rules 9 and 11: a request that comes back to the queue starts with no tries.
ARequestComesBackWithNoTries ==
  [][(status \notin {"unposted", "open"} /\ status' = "open") => tries' = 0]_vars

\* E4.2 M15, journey "A viewer answers and decides", step 3: a result stays resolved until
\* a viewer opens it again.
AResultStaysResolvedUntilReopened ==
  [][status = "resolved" => status' \in {"resolved", "open"}]_vars

\* E4.3 P4, journey "A request no agent finishes", step 3: only a viewer or a user takes a
\* request away from a person, by an edit or a close.
OnlyAPersonActsOnARequestThatNeedsAPerson ==
  [][(NeedsPerson /\ ~NeedsPerson') => (ViewerEdits \/ ViewerNotes \/ ViewerCloses)]_vars

\* product#7: a note to a request in work keeps the claim, the state and the tries. The agent
\* goes on, with the note.
ANoteKeepsTheAgentAtWork ==
  [][(live /\ ViewerNotes) => (live' /\ status' = status /\ tries' = tries)]_vars

\* A closed request stays closed.
AClosedRequestStaysClosed == [][status = "closed" => status' = "closed"]_vars

\* E4.3 P6: every try ends: a lease never stays live.
EveryTryEnds == live ~> ~live

\* E4.3 P1: once no viewer acts, a request comes to rest with an outcome or with a person.
\* It never goes round the queue with no end.
ARequestEndsWithAnOutcomeOrAPerson ==
  (<>[][~ViewerStep]_vars) => <>[](status # "open" \/ NeedsPerson)

====
`;

export const requestTla = z.record(moveName, moveTla).transform((table) => {
  const named = moveName.options.map((name) => ({
    name,
    action: actionName[name],
    ...table[name],
  }));
  const unions = [
    ["AgentStep", named.filter((move) => move.actor === "agent").map((move) => move.action)],
    ["ViewerStep", named.filter((move) => move.actor === "viewer").map((move) => move.action)],
    ["Next", [...named.map((move) => move.action), "Closed"]],
  ] as const;

  return [
    String.raw`\* Generated from src/queue/moves.ts by "bun scripts/request-tla.ts --write". Do not edit this file.
---- MODULE Request ----
\* SPEC-queue.md: the states of one request, and who can move it. queue-lease (Queue.tla)
\* checks the claim, the lease and the handles between agents; this model keeps one agent
\* and a lease that is live or not, and adds the viewers, the outcomes and the way back.
\*
\* Stored: status, tries, accepted. Derived: in work (a live lease) and "needs a person"
\* (status person, or open, not in work, tries at the cap). Viewers are any viewer of the link,
\* or a user through the CLI: each call is one conditional write (judged rule 9), so a call in
\* the wrong state answers wrongState and writes nothing.
\*
\* NeedsPersonAfter is 3 in the spec. The config uses 2; the rules do not depend on it.
\*
\* Each action comes from one move of the table in src/queue/moves.ts: its guard gives the
\* conjuncts before the first primed variable, and its set gives the rest. The guard word posted
\* gives status = "unposted"; in the SQL, the INSERT of add or raise makes the row, so it gives no
\* term. The guard words room, agreed and decider (the count of open requests, the agreement of a
\* person, and the person who decides a raised request) have no variable here, so they give no
\* conjunct. The set words queued and agreement (the
\* order of the queue, and the agreement of a person) also give no conjunct.
\* In the code, no agent claims a request with no agreement, so it waits.
\* The model assumes that each request is agreed.`,
    top,
    ...named.map((move) =>
      [
        `\\* By ${actorTold[move.actor]}: ${moveTold[move.name]}.`,
        `${move.action} ==`,
        ...[...move.from, ...move.set].map((conjunct) => `  /\\ ${conjunct}`),
      ].join("\n"),
    ),
    closed,
    ...unions.map(([union, actions]) =>
      [`${union} ==`, ...actions.map((action) => `  \\/ ${action}`)].join("\n"),
    ),
    String.raw`\* Agents keep working the queue, and time passes. Viewers need not act.
Spec == Init /\ [][Next]_vars /\ WF_vars(AgentClaims) /\ WF_vars(LeaseRunsOut)`,
    rules,
  ].join("\n\n");
});
