import { expect, expectTypeOf, test } from "vite-plus/test";

import { moves, movesSql, type Move, type RequestStatus } from "@/queue/moves";
import { changeSqlOf, moveStatements } from "@/queue/store.server";

const flat = (sql: string) => sql.replace(/\s+/g, " ").trim();

const headOf = (sql: string) => flat(sql).split(" RETURNING ")[0] ?? "";

function splitTop(text: string, separator: string) {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;

  for (let at = 0; at < text.length; at += 1) {
    const char = text[at];
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth === 0 && text.startsWith(separator, at)) {
      parts.push(text.slice(start, at).trim());
      start = at + separator.length;
      at += separator.length - 1;
    }
  }
  parts.push(text.slice(start).trim());

  return parts;
}

const between = (text: string, from: string, to: string) => {
  const begin = text.indexOf(from);
  const end = text.indexOf(to, begin + from.length);
  expect(begin).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(begin);
  return text.slice(begin + from.length, end);
};

const today = {
  waitingIn: `status = 'open' AND (claimed_until IS NULL OR claimed_until <= $now)
  AND tries < $max AND ($canvas IS NULL OR canvas = $canvas) AND ($n IS NULL OR n = $n)
  AND (agreed_at IS NOT NULL OR $open = 1)`,
  claimSet: `claimed_by = $me, claimed_until = $until,
  claimed_at = $now, claim_digest = $digest, tries = tries + 1, updated = $now,
  claim_version = (SELECT f.version FROM frames_frames f
    WHERE f.canvas = queue_requests.canvas AND f.id = queue_requests.frame_id),
  claim_kit = (SELECT MAX(version) FROM kit_versions)`,
  openCount:
    "SELECT COUNT(*) AS open FROM queue_requests WHERE canvas = $canvas AND status IN ('open', 'asking', 'person')",
  insert: `INSERT INTO queue_requests (id, canvas, n, frame_id, version, kit, x, y, page, author, key,
               status, tries, queued_at, created, updated, agreed_at, agreed_by)
             SELECT $id, $canvas, COALESCE(MAX(n), 0) + 1, $frame, $version,
               MIN(COALESCE($kit, $past), (SELECT MAX(version) FROM kit_versions)), $x, $y, $page,
               $author, $key,
               'open', 0, $now, $now, $now, CASE WHEN $person THEN $now END,
               CASE WHEN $person THEN $author END
             FROM queue_requests WHERE canvas = $canvas`,
  newTextAgreement: `, agreed_at = CASE WHEN $person THEN $now END,
  agreed_by = CASE WHEN $person THEN $from END`,
  endLease: "claimed_by = NULL, claimed_until = NULL, claimed_at = NULL, claim_digest = NULL",
};

const viewerSql = {
  edit: {
    set: `status = 'open', tries = 0, queued_at = $now, claimed_by = NULL, claimed_until = NULL,
      claimed_at = NULL, claim_digest = NULL${today.newTextAgreement}`,
    where: `(status = 'open' AND (claimed_until IS NULL OR claimed_until <= $now)) OR status = 'person'`,
  },
  note: {
    set: `tries = CASE WHEN status = 'open' AND claimed_until > $now THEN tries ELSE 0 END,
      status = 'open'${today.newTextAgreement}`,
    where: "status IN ('open', 'person')",
  },
  answer: {
    set: `status = 'open', tries = 0${today.newTextAgreement}`,
    where: "status = 'asking' AND (raised_by IS NULL OR $person = 1)",
  },
  accept: { set: "accepted_by = $from", where: "status = 'resolved' AND accepted_by IS NULL" },
  reopen: {
    set: `status = 'open', tries = 0, accepted_by = NULL, queued_at = $now${today.newTextAgreement}`,
    where: `status = 'resolved' AND (${today.openCount}) < 200`,
  },
  close: {
    set: `status = 'closed', claimed_by = NULL, claimed_until = NULL, claimed_at = NULL,
      claim_digest = NULL`,
    where: "status IN ('open', 'asking', 'person') AND (raised_by IS NULL OR $person = 1)",
  },
} as const;

const endSql = {
  extend: "claimed_until = $until",
  release: `${today.endLease}, queued_at = $now`,
  decline: `status = 'person', ${today.endLease}`,
  ask: `status = 'asking', ${today.endLease}`,
  resolve: `status = 'resolved', ${today.endLease}`,
} as const;

test.each(Object.entries(viewerSql))("the viewer move %s keeps the SQL of today", (kind, sql) => {
  const statements = new Map(Object.entries(moveStatements.change));
  expect(headOf(statements.get(kind) ?? "")).toBe(
    flat(`UPDATE queue_requests SET ${sql.set}, updated = $now
      WHERE canvas = $canvas AND n = $n AND (${sql.where})`),
  );
});

test.each(Object.entries(endSql))("the agent move %s keeps the SQL of today", (kind, set) => {
  const statements = new Map(Object.entries(moveStatements.end));
  expect(headOf(statements.get(kind) ?? "")).toBe(
    flat(`UPDATE queue_requests SET ${set}, updated = $now
      WHERE id = $id AND (status = 'open' AND claim_digest = $digest AND claimed_until > $now)`),
  );
});

test("the claim keeps one statement with the set and the guard of today in another order", () => {
  const claim = flat(moveStatements.claim);
  const set = between(
    claim,
    "UPDATE queue_requests SET ",
    " WHERE id = (SELECT id FROM queue_requests WHERE ",
  );
  const guard = between(
    claim,
    " WHERE id = (SELECT id FROM queue_requests WHERE ",
    " ORDER BY queued_at, canvas, n LIMIT 1) RETURNING ",
  );
  const [wrapped = "", ...scope] = splitTop(guard, " AND ");

  expect(wrapped.startsWith("(")).toBe(true);
  expect(wrapped.endsWith(")")).toBe(true);

  expect(splitTop(set, ",").toSorted()).toEqual(splitTop(flat(today.claimSet), ",").toSorted());
  expect([...splitTop(wrapped.slice(1, -1), " AND "), ...scope].toSorted()).toEqual(
    splitTop(flat(today.waitingIn), " AND ").toSorted(),
  );
  expect(claim.endsWith(", claim_version AS claimVersion")).toBe(true);
  expect(claim.split(";")).toHaveLength(1);
});

test("the lease end counts the leases in work of today", () => {
  expect(moveStatements.lapse).toBe("status = 'open' AND claimed_until > $now AND tries < $max");
});

test("the add checks the room with the count of today and inserts the same values", () => {
  expect(flat(moveStatements.room)).toBe(flat(`SELECT (${today.openCount}) < 200 AS room`));

  const columnsOf = (insert: string) =>
    splitTop(between(flat(insert), "INSERT INTO queue_requests (", ") SELECT "), ",");
  const valuesOf = (insert: string) =>
    splitTop(
      between(flat(insert), ") SELECT ", " FROM queue_requests WHERE canvas = $canvas"),
      ",",
    );
  const pairsOf = (insert: string) =>
    Object.fromEntries(columnsOf(insert).map((column, at) => [column, valuesOf(insert)[at]]));

  expect(headOf(moveStatements.add).endsWith("FROM queue_requests WHERE canvas = $canvas")).toBe(
    true,
  );
  expect(pairsOf(headOf(moveStatements.add))).toEqual({
    ...pairsOf(today.insert),
    agreed_by: "CASE WHEN $person THEN $from END",
    stage_key: "$stage",
    stage_rev: "$stageRev",
  });
});

test("a copy of the table with one changed guard gives another WHERE", () => {
  const sql = movesSql.parse(moves);
  const changed = movesSql.parse({
    ...moves,
    answer: { ...moves.answer, from: { status: ["person"] } },
  });

  expect(changed.answer.where).not.toBe(sql.answer.where);
  expect(changed.answer.where).toBe("status = 'person'");
  expect(changed.answer.set).toBe(sql.answer.set);
  expect(changed.close.where).toBe(sql.close.where);
  expect(
    headOf(
      changeSqlOf.parse({ ...moves, answer: { ...moves.answer, from: { status: ["person"] } } })
        .answer,
    ),
  ).toBe(
    flat(`UPDATE queue_requests SET ${viewerSql.answer.set}, updated = $now
      WHERE canvas = $canvas AND n = $n AND (status = 'person')`),
  );
  expect(changeSqlOf.parse(moves).answer).toBe(moveStatements.change.answer);
});

test("each move of the table names its actor, and a set status is a request status", () => {
  expect(Object.keys(moves).toSorted()).toEqual(
    [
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
    ].toSorted(),
  );
  expect(moves.leaseEnd.actor).toBe("clock");
  expectTypeOf<NonNullable<Move["set"]["status"]>>().toEqualTypeOf<RequestStatus>();
  expectTypeOf<"opened">().not.toExtend<RequestStatus>();
});
