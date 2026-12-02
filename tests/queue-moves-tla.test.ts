import { readFileSync } from "node:fs";

import { expect, test } from "vite-plus/test";
import { z } from "zod";

import {
  guardSchema,
  guardWord,
  guardWordSql,
  moves,
  movesSql,
  setSchema,
  setWord,
  setWordSql,
} from "@/queue/moves";
import { guardWordTla, requestTla, setWordTla } from "@/queue/moves-tla";

const checkedIn = readFileSync(
  new URL("../docs/statecharts/models/request/Request.tla", import.meta.url),
  "utf8",
);

const actionOf = (model: string, name: string) =>
  model.split("\n\n").find((block) => block.split("\n").includes(`${name} ==`)) ?? "";

const guardsOfMove = z.union([guardSchema.transform((guard) => [guard]), guardSchema.array()]);

const editOfARowThatIsNotPosted = {
  ...moves,
  edit: { ...moves.edit, from: { posted: false } },
} as const;

const answerFromPerson = {
  ...moves,
  answer: { ...moves.answer, from: { status: ["person"] } },
} as const;

test("the checked-in Request.tla is the text that the move table gives", () => {
  expect(checkedIn).toBe(requestTla.parse(moves));
});

test("each move of the table gives one action and one disjunct of Next", () => {
  const model = requestTla.parse(moves);
  const next = model.split("\n\n").find((block) => block.startsWith("Next ==")) ?? "";

  for (const name of [
    "ViewerAdds",
    "AgentClaims",
    "AgentExtends",
    "AgentReleases",
    "AgentRaises",
    "AgentDeclines",
    "AgentAsks",
    "AgentResolves",
    "ViewerEdits",
    "ViewerNotes",
    "ViewerAnswers",
    "ViewerAccepts",
    "ViewerReopens",
    "ViewerCloses",
    "LeaseRunsOut",
  ]) {
    expect(actionOf(model, name)).not.toBe("");
    expect(next.split("\n")).toContain(`  \\/ ${name}`);
  }
});

test("a copy of the table with one changed guard changes the TLA+ action and the SQL together", () => {
  const model = requestTla.parse(moves);
  const changed = requestTla.parse(answerFromPerson);

  expect(actionOf(changed, "ViewerAnswers")).not.toBe(actionOf(model, "ViewerAnswers"));
  expect(actionOf(changed, "ViewerAnswers").split("\n")).toContain('  /\\ status = "person"');
  expect(actionOf(model, "ViewerAnswers").split("\n")).toContain('  /\\ status = "asking"');
  expect(actionOf(changed, "ViewerCloses")).toBe(actionOf(model, "ViewerCloses"));

  expect(movesSql.parse(moves).answer.where).toBe(
    "status = 'asking' AND (raised_by IS NULL OR $person = 1)",
  );
  expect(movesSql.parse(answerFromPerson).answer.where).toBe("status = 'person'");
});

test("each guard word of the table has a defined SQL side and a defined TLA+ side", () => {
  const sides = Object.values(moves).flatMap((move) =>
    guardsOfMove.parse(move.from).flatMap((guard) =>
      guardWord.options.flatMap((word) =>
        guard[word] === undefined
          ? []
          : [
              {
                word,
                sql: guardWordSql[word].parse(guard[word]).kind,
                tla: guardWordTla[word].parse(guard[word]).kind,
              },
            ],
      ),
    ),
  );

  expect(new Set(sides.map((side) => side.word))).toEqual(new Set(guardWord.options));
  for (const side of sides) {
    expect(side).toEqual({
      word: side.word,
      sql: side.word === "posted" ? "newRow" : "where",
      tla: ["room", "agreed", "decider"].includes(side.word) ? "sqlOnly" : "conjunct",
    });
  }
});

test("each set word of the table has a defined SQL side and a defined TLA+ side", () => {
  const sides = Object.values(moves).flatMap((move) =>
    setWord.options.flatMap((word) => {
      const value = setSchema.parse(move.set)[word];
      return value === undefined
        ? []
        : [
            {
              word,
              sql: setWordSql[word].safeParse(value).success,
              tla: setWordTla[word].parse(value).kind,
            },
          ];
    }),
  );

  expect(new Set(sides.map((side) => side.word))).toEqual(new Set(setWord.options));
  for (const side of sides) {
    expect(side).toEqual({
      word: side.word,
      sql: true,
      tla: side.word === "queued" || side.word === "agreement" ? "sqlOnly" : "conjunct",
    });
  }
});

test("the header of Request.tla says that the model assumes that each request is agreed", () => {
  expect(requestTla.parse(moves)).toContain("The model assumes that each request is agreed.");
});

test("an UPDATE move whose guard says posted is refused; the INSERT of add takes it", () => {
  expect(movesSql.safeParse(editOfARowThatIsNotPosted).success).toBe(false);
  expect(movesSql.parse(moves).add.where).toBe(
    movesSql.parse({ ...moves, add: { ...moves.add, from: { room: true } } }).add.where,
  );
});
