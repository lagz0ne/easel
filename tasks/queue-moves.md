# Mission: queue-moves

Lead: easel-85 (paseo lead 4ecd827). Accepted: 2026-11-28, "Accept the top of queue-moves. The generated Request.tla replaces the hand file." Done: -.

## Mission

An agent reads the moves of the request card from one typed table in `src/queue`: the SQL and the TLA+ model of the request both come from it. (E13, northstar "as designed"; lagz0ne/tinkered#91)

## Success

- `src/queue/moves.ts` has one typed entry for each move of a request (13 ops and the lease end): its actor, its guard and its set.
- `src/queue/store.server.ts` has no hand-written guard or set of a move. Each such SQL statement comes from the table.
- `docs/statecharts/models/request/Request.tla` is generated from the table. A test fails when the file differs from the generated text.
- A change of one guard in the table changes the SQL and the generated TLA+ together.
- `scripts/statecharts.sh --check request-life` prints `ok` on the generated model. The chart in `docs/statecharts/request-life.md` stays the same.
- The tests of the queue ops pass with no change to them: the same answer kinds and refusals.

## Nono

- Not in: a CHECK constraint or another migration of `queue_requests`. Back when the person asks for it after a scan of the live rows.
- Not in: the 7 view states of `stateOf` as data, and the models of other screens. Back when the E13 requirements name them.
- Not in: changes to Tinker or to the format of `tinker.graph` (upstream tinkered#91). Back when Tinker gives guards and states.
- Must not: change the contract of the queue ops (`src/queue/contract.ts`): their answer kinds, refusals and inputs.
- Must not: add a statement to the claim (`next`). The claim stays one SQL statement.
- Must not: make a request on the live easel as a test. A live request starts a request agent.

## Verify

- `offload --timeout 15min -- bunx vitest run tests/queue-moves.test.ts tests/queue-viewer.test.ts tests/queue-lease.test.ts tests/queue-add.test.ts tests/mcp-kinds.test.ts tests/cli-queue.test.ts`: all pass.
- `offload -- scripts/statecharts.sh --check request-life`: prints `ok`, exit 0.
- `offload -- bun run check:plain`: `tinker check: OK`.
- `grep -n "SET status" src/queue/store.server.ts`: no match.
- A test edits one guard in a copy of the table and sees both the SQL and the TLA+ text change.
- A new reviewer subagent that did not build the work.
- Live: `/api/version` shows the ship, and CI `gates` is green on it. Confirms: the person reads the generated `Request.tla`.

## Touching

- `tasks/queue-moves.md`, `docs/handoff/queue-moves.md`
- `src/queue/moves.ts`, `src/queue/moves-tla.ts` (new), `src/queue/store.server.ts`, `scripts/request-tla.ts` (new)
- `tests/queue-moves.test.ts`, `tests/queue-moves-tla.test.ts` (new)
- `docs/statecharts/models/request/` (Request.tla becomes generated)
- `tinker.graph` (the lines `queue.*` only, ship with `-p`)

## Plan

- [x] T1 table and SQL: `src/queue/moves.ts`, `src/queue/store.server.ts`, `tests/queue-moves.test.ts`. The SQL of each move comes from the table; a parity test holds the SQL of today; the queue tests stay green. Ship 1. model: opus/high, tries: 2 (checker: fix, then ok). Shipped d85356b with the normal gate: `--full` was red two times, in browser tests that do not load `src/queue` (`viewer-kit.test.tsx:809`, `viewer-cases.test.tsx` decision 4), at load 10 to 14.
- [x] T2 TLA+ from the table: `src/queue/moves-tla.ts`, `scripts/request-tla.ts`, `docs/statecharts/models/request/Request.tla`, the drift test. `statecharts.sh --check request-life` prints `ok`. Ship 2. model: opus/high, tries: 2 (checker: fix, the guard word `posted`; then SHIP).
- [x] T2b two nits of the T2 checker: the set words `queued` and `agreement` get an explicit `sqlOnly` side in `setTla`; the header of `Request.tla` says that `agreed` is not in the model, so the liveness property assumes that each request is agreed. Paths: `src/queue/moves.ts`, `src/queue/moves-tla.ts`, `tests/queue-moves-tla.test.ts`, `Request.tla`.
- [ ] T3 review and live: a new checker gives a verdict for each success line; `/api/version` shows ship 2.

## Facts

- The moves today, with file:line: `~/work/tmp/2026-11-28-queue-moves-facts/facts.md`.
- Prior art: XState (a machine config with guards), AASM (Rails, `transitions from:, to:, guard:`), Python `transitions`. Each keeps the guard and the target in one data table. This mission does the same.
- `Request.cfg` has `NeedsPersonAfter = 2`; the code cap is `maxTries` 3. The generator keeps the constant name, and the cfg keeps 2 for TLC speed.
