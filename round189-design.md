# Round 189 design — Pip, the child who notices things

The NPC-depth survey after round 188 (which gave Wren an idle block) ranks Pip
as the thinnest of the six. Pip's whole `talk` is 11 nodes: the `cheer` quest
ladder (none / started / watched / done), two one-line questions in the default
node, and one in the `started` node. It reads only `quests.cheer`,
`memory.pip.talks` and `memory.pip.opinion`, consults no perks, items or flags,
and never reads `lastTopic`. Pip also hands the player `pip_ribbon`
(state.js:934) — a keepsake the journal calls "the only thing I have that is
worth anything" — and no dialogue anywhere reads it back. Her own stated trait at
dialogue.js:615 ("notice things nobody asks me about") is an unused hook.

Round 189 therefore mirrors the round-188 Wren pattern for Pip, in two
independent parts plus a small test-gap fix. No quest, reward, flag, item or
coin source/sink is added.

## Part A — `src/pipidle.js`: Pip's idle block as a pure module

Pure data module in the style of `src/wrenidle.js`: import-free, no Three.js, no
DOM, no clock, no `Math.random`. One export:

- `pipIdle(state, rng)` → `{ changed, node }` where `node` is plain
  `{ speaker: 'Pip', text, choices }` and each choice is `{ label, topic, reply }`.
  `changed` is true only for a usable plain-object state; a null/non-object state
  gets one fixed line and `changed: false`, so nothing is remembered.

Four idle topics, each something a child who runs messages would actually know:

| label | topic | reads |
| --- | --- | --- |
| Do you still have my ribbon? | `ribbon` | `inventory` holds `pip_ribbon` |
| What do you see from the wall? | `wall` | `quests.cheer`, `flags.laneEverLit` |
| What is beyond the gate? | `gate` | `quests.key` (gate opened) |
| Does Oswin ever pay you for messages? | `trader` | `perks.oswin_debt`, `perks.oswin_favour` |

The opening line reads live state first, in priority order: the ribbon in the
pack (the thing Pip gave you and never gets to see again), the lanterns having
been watched (`cheer` done), the gate standing open (`key` done), then a generic
line. Each bank has several seeded variants. If no live fact outranks it and
`memory.pip.lastTopic` is an *own* key of the recall bank (never `in` — the
round-188 review defect), Pip opens on the recall of what you last asked, unless
the live opening is already that topic.

Totality is the contract: hostile state (null, malformed quests/perks/flags/
inventory/memory), and a null, throwing, NaN or infinite rng all produce a
deterministic node; text never contains `NaN`, `undefined` or `null`.

## Part B — wiring in `src/dialogue.js`

- Import `pipIdle`; generalise the existing `idleRng(state)` to
  `idleRng(state, npcId)` (the NPC id is mixed into the seed salt, so Pip and
  Wren walk different variant sequences from the same talk count).
- Generalise the round-188 `idleChoices(idle)` helper to take the speaker name,
  so Wren's block and Pip's block share one wrapper (each choice's `do` returns
  `{ changed:false, message:'', topic }`, so `applyChoice` stays the single
  `remember` site; each `next` is a terminal node with the reply).
- Pip's **default** node keeps the existing quest-start choice ("What is so
  special about the lanterns?") and gains the four idle questions before Leave.
- Pip's **done** node gains the same four questions before Leave. This is where
  the ribbon first matters: after the quest, the ribbon is in the pack, so Pip
  opens on it and answers "Do you still have my ribbon?" truthfully.

The `started` and `watched` nodes stay as they are: they are mid-errand and
should push the player forward, not offer small talk.

## Part C — reachability test gaps (`scripts/reachability.mjs`, `tests/reachability.test.mjs`)

Independent of Pip, the survey found two real gaps in the dead-end proof:

1. `buyOswinWare` (state.js:381) is a pure coin sink (rope, 3 coins) that is
   only offered inside a nested Oswin node, so `actionsFrom()` never enumerates
   it. Ignoring a coin *sink* can hide a coin-starved dead end, so the proof is
   optimistic exactly where it should be pessimistic. Add
   `['buyOswinWare:rope', (t) => S.buyOswinWare(t, 'rope')]` to the world list
   and re-measure the pinned `explored` count (inventory and coin bucket are
   already in `stateKey`, so rope-holding states are distinct).
2. The cap is 1,000,000 and the graph is ~540k states: the `truncated === false`
   assertion passes with little headroom and a growth in the graph would first
   turn into a much slower run, not a failure with a clear reason. Add a
   `1000000 - result.explored >= 100000` headroom assertion so the cap gets
   raised deliberately rather than silently approached.

## Checks

- Unit: `node --test tests/pipidle.test.mjs` (12+ tests mirroring
  `tests/wrenidle.test.mjs`), plus the full fast suite.
- Reachability: run `tests/reachability.test.mjs` once, re-pin `explored`.
- Focused browser `scripts/test-round189.mjs` (`npm run test:round189`): Pip's
  default node offers the four idle labels; taking the ribbon choice records
  `memory.pip.lastTopic === 'ribbon'`; the next visit opens on the recall;
  `cheer` done + ribbon held opens differently from ribbon spent; the module is
  total in the page; no page errors. Screenshot saved by byte size only.
- Manifest: `src/pipidle.js` and `scripts/test-round189.mjs` added where the
  repo keeps them (`REQUIRED_FILES` for src, package.json script), then
  `npm run release:manifest` and `node scripts/build-preview.mjs`.

## Part D — honesty fixes found by the audit

An audit of player-facing text for spent-item claims found four lines where
live state can contradict the words. All four are small and are fixed here:

1. `src/state.js` `journalEntries`: the toll `waived` step line claims "Oswin
   owes you a favour now" — but the favour can be redeemed at the stall before
   the player tells Halden the toll is settled. The step now falls back to
   past tense while `!hasPerk(state,'oswin_favour')`.
2. `src/state.js` `journalEntries`: the arrears `delivered` step tells the
   player to carry Mara's mark even on a save where the mark is gone (a
   dropped save or hand-edited file; `reissueArrearsMark` exists for exactly
   that). It now says the mark is gone and Mara can write another.
3. `src/dialogue.js` Halden's post-waive reply: "You are collecting favours
   like a trader" is false once the favour was already called in; the past
   tense reads on the live perk.
4. `src/dialogue.js` Pip's done opening: "You still wear my ribbon?" keyed on
   opinion, not possession; now also requires `hasItem(state,'pip_ribbon')`,
   matching the contract `pipidle.js` already honours.

Both new journal tests live in `tests/state.test.mjs`; the dialogue tests for
the Halden line live in `tests/dialogue.test.mjs`.

## Honesty audit (carried from the round-188 notes)

An audit of the remaining player-facing text for spent-item claims is run
alongside this round; the epilogue's ledger/cover and arrears lines are checked
for claiming the `oswin_favour` perk or the keeper receipt/note. Anything found
false is fixed in this round; anything already honest is recorded as such in the
status file.
