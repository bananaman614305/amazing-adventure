# Round 242 — the arrears errand gets its Sable terrace line

## The gap

Round 172 gave Sable a reaction on the north terrace for every quest that
moves the view; round 226 added `cheer` and `pipnote`, calling them "the last
two errands with no terrace line". Round 240 made the key reaction follow the
key errand through its `found` and `done` steps. `arrears` — the lane's
arrears, Wren's pouch carried south to Mara and her mark carried back north —
was still the one spine errand absent from `REACTIONS` in `src/terrace.js`.
A player carrying the pouch south or the mark back north climbed the ramp and
the mapmaker had nothing to say about the one errand whose whole shape is a
walk the terrace overlooks.

## What changed

`src/terrace.js`:

- `REACTIONS.arrears` (the started line) points at what the terrace can see:
  the gate below the east end of the terrace wall, the plaza and Mara at the
  fountain. It never names the mark (it does not exist yet) and never says the
  books balance (they are still short).
- `REACTION_LABELS.arrears = 'The arrears, from up here?'` — a short button
  line with the same grammar as the other labels.
- Four exported constants for the later states, chosen by `reactionLine` from
  the same guarded reads the key reaction uses:
  - `ARREARS_DELIVERED_LINE` — her mark goes back north through the gate,
    the column stays open until Wren reads it. It never claims the mark is in
    the pack (`reissueArrearsMark` exists because a dropped save can lose it)
    and never says the books balance.
  - `ARREARS_DONE_PAY_LINE` — the receipt, the books balance for the first
    time in a month.
  - `ARREARS_DONE_FORGIVE_LINE` — Mara forgave, the books stay short, the
    Watch has questions.
  - `ARREARS_SETTLED_LINE` — the neutral line for a `done` row whose recorded
    outcome is missing or unreadable: closed, one way or another, without
    guessing which way the money went.
- `safeArrearsStatus` and `arrearsOutcome` read `state.quests.arrears` and
  `state.outcomes.arrears` through the module's throwing-getter-safe `read`.
  The outcome `deliverArrears` records before the row collapses to `'done'`
  is the only place the settled branch survives, so the done line depends on
  it. A junk non-empty step keeps the started line; `null`/missing row and
  hostile tables read as untouched and Sable says nothing.
- The header now names both state-aware errands (key, round 240; arrears,
  round 242).

`tests/terrace.test.mjs`: two new tests — the five live states (fresh,
started, delivered, done/pay, done/forgive, done/lost) select the documented
line, the wording rules hold, the five lines are distinct, `terraceReactions`
carries the same line under the label and lists arrears after ledger; and
totality on junk rows, null/array/throwing quests, and six broken outcomes
tables, all reading as the settled line without throwing.

`scripts/test-round242.mjs`: 8-check browser script driving the real booted
game (quality pinned low) through the states via the real state actions
(`startArrears`, `deliverArrears`, `finishArrears`), the live Sable node at a
seen terrace, the junk and hostile tables, determinism, a screenshot and
page-error capture.

## What did not change

Every other reaction and label, the key branch from round 240, the key note
from round 241, all dialogue branches, state actions and rewards, the
manifest, assets and the public API. No new file in `src/`.

## Note on process

Both parallel subagent launches for this round failed on free-pool capacity
(HTTP 503 "already running"; HTTP 429 no tool-capable adapter). Per the
standing brief that is capacity, not a stop reason: the tree was verified
untouched and the round was implemented directly in the main session.
