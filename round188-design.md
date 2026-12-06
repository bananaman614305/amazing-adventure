# Round 188 design — Wren, the clerk who keeps the book

The NPC-depth survey ranked all six NPCs. Wren is the clear outlier: the only
idle branch in her talk body is a single "How are the accounts?" question
(dialogue.js:1158), she appears in zero of the five ambient PAIRS
(ambient.js:14-20), and nothing in her dialogue ever reads a memory field —
`memoryFor` is called but `mem.opinion` and `mem.lastTopic` are never
consulted for her, while Mara, Halden and Sable all consult theirs. The other
NPCs each have real small talk and at least one memory read; Wren's dialogue is
almost entirely quest-gated, and her `!unlocked` refusal is a dead end for a
new player (one substantive reply, then Leave).

The design below fixes that with three independent, testable parts. Nothing
touches the coin economy, the quest graph, or any flag. All new content is
pure, seeded where random is wanted, and total.

## Part A — `src/wrenidle.js`: the idle block as a pure module

Wren needs the small-talk depth the other five NPCs already have. Her idle
topics are the ones her life already establishes: the toll book, the lane
lanterns she watches burn, why the gate matters, and the trader who is always
short. This is a pure module — no Three.js, no DOM, no clock. It exports a
single function that, given (state, rng), returns the next idle node. Whether
it is called, and from which node, is `dialogue.js`'s job (Part C).

Exports:

- `wrenIdle(state, rng)` — returns a `{ node, changed }` descriptor. `node` is
  an already-built dialogue `node(...)` with Wren's name, text and a small set
  of `label:` choices; `changed` is true if the exchange should advance
  `remember(state, 'wren', ...)`. Total on hostile state (malformed quest
  status, missing perks, null rng → a deterministic default line), never
  throws, never emits NaN.
- The idle text keys off the live world so it stays truthful after round 187's
  spent-reward honesty: if `keeper_promise` is held she remarks on the lane
  lanterns burning steady; if `oswin_debt` is in perks she asks whether Oswin
  has settled; the gate-lanterns question reads `laneEverLit`.

The choices inside the node record a memory topic, so Part C can feed
`remember`. The module owns *what* the idle lines are; it never calls
`remember` itself (that is `applyChoice`'s single site, dialogue.js:1175).

## Part B — `src/wrenscripts.js`: Wren's ambient script bank

Wren appears in zero ambient PAIRS. To let her join the plaza script bank we
give her a topic the others can talk about with her: the toll book. New pure
module with one export:

- `wrenScripts()` — returns the two or three `wren_*` entries that
  `ambient.js`'s SCRIPTS can merge in. Kept separate from `ambient.js` so the
  pair/topic data stays in a module named for the NPC, and so Part A and Part B
  can be tested without importing the Three-free but quest-coupled ambient
  module. Deterministic — no rng.

## Part C — wiring in `dialogue.js`, `ambient.js`, `main.js`

- `dialogue.js`: the fallback idle node at the end of Wren's `talk` gains the
  idle block from Part A as the first choice (before "How are the accounts?"),
  and the `!unlocked` refusal gains one substantive reply ("What does the
  Market trust rest on?") so the dead end opens. The standing greeting and the
  faction-tier suffix are unchanged.
- `ambient.js`: add Wren to PAIRS as `['wren', 'mara']` and `['oswin',
  'wren']` (the two NPCs her quests already cross), and merge `wrenScripts()`
  into SCRIPTS. The lane_lit/lane_dark and toll_* scripts already key off
  state she owns, so her presence needs no new `scriptKeyFor` branch.
- `main.js`: no change unless Part C needs a call site for the new idle node —
  it does not; the idle node is offered by the existing fallback.

## Round-183 audit honesty

No new quest, reward, flag, item, or coin source/sink is added. The audit
table stays as-is: nothing new to name in a done text, nothing new to mark
`leaveAsIs`. The one new node type (idle) does not touch `journalEntries` or
the epilogue.

## Checks

- Unit: `node --test tests/wrenidle.test.mjs tests/wrenscripts.test.mjs` plus
  the full fast suite. Cover: totality on hostile state, determinism (two
  identical runs → byte-identical node), the live-state text keys
  (keeper_promise / oswin_debt / laneEverLit), and the memory topic recorded
  by each choice.
- Focused browser `test:round188`: overhear a wren-mara exchange, trigger the
  idle node from Wren's talk, confirm the refusal reply opens. Screenshot by
  byte size, poll both announce regions.
- Full unit suite once, plus the trusted-release browser and mobile checks at
  the committed head.
