# Round 206: Wren gets a lane neighbour so she can be overheard

## Problem

The ambient system (src/ambient.js) picks a scripted pair from `PAIRS` when two
NPCs stand within `AMBIENT_RANGE` (4.5 m) and the player is within earshot. With
the shipped cast, **no configured pair is ever in range**: the nearest real
pair is halden/pip at 1.9 m at dusk, but `['halden','pip']` is not in `PAIRS`
(all five configured pairs are >4.5 m apart at every phase — computed
distances in GRUNT_STATUS). Wren is the loneliest: her nearest neighbour is
oswin at 19.9–22.6 m, so she is in no pair at all and can never be overheard.

## Fix (three parts, all in the existing NPC pipeline — no GLB, no new areas)

1. **New NPC `cob`** — "Cob the Lane Porter", a second lane resident. Entry in
   `NPC_DATA` (src/npcs.js), home `'lane'`, routine within 4.5 m of Wren at
   every phase:
   - day:  x 8.0, z -21.6, facing -1.4  (3.3 m from Wren)
   - dusk: x 8.6, z -20.4, facing -2.0  (3.1 m)
   - night:x 10.8, z -23.4, facing 0.9   (3.5 m)
   Palette follows the porter role: earthy coat, dark skin/hair, amber accent.
   Procedural fallback only (no `CAST_ASSETS` entry — the ledger clerk, not a
   lead); `upgradeNPCs` skips ids without an asset entry.

2. **New pair `['wren', 'cob']`** appended to `PAIRS`, plus a new script
   `shift_change` in `SCRIPTS` — a two-person, three-line, 2-speaker alternating
   bank about the gate/lantern-keeping hand-over, which is what a porter and a
   toll clerk would actually talk about.

3. **`wrenNods` idle topic** in the new pure module `src/cobidle.js` (mirrors
   `wrenidle.js` exactly): opening reads live state first (gate lit
   `laneEverLit` flag → lit bank; else dark bank), then the remembered
   `memory.cob.lastTopic`, else the generic line. Choices are
   `{ label, topic, reply }`; `do` is a no-op carrying the topic so
   `dialogue.js`'s `applyChoice` writes the memory through the ordinary
   `remember` path. Exported as `cobIdle(state, rng)` returning `{ node }`.
   Dialogue wiring: in the wren block, when her routine spot is within
   `TALK_RANGE` of Cob's (i.e. they are standing together at the ledger), offer
   Cob's idle choices with speaker 'Cob the Lane Porter'.

## Truthfulness

- The overheard pipeline (main.js `maybeStartAmbient` → `canOverhear` → render)
  works on NPC positions, so an overheard wren/cob exchange needs **no main.js
  change**; the lane framing (lanecarries.js) fires unchanged.
- Idles never claim spendable facts: `laneEverLit` is the only live check, the
  same narrow rule wrenidle.js uses.
- Reachability: `stateKey` is memory-only (lastTopic invisible), so a new NPC
  id changes nothing there; memory defaults live in `memoryFor`, so a saved
  game without `memory.cob` reads defaults.
- No ambient cue sound pairing needed: `cueWithGain` fires on the pair's
  position generically.

## Files touched

- `src/npcs.js` — NPC_DATA entry (cob).
- `src/ambient.js` — PAIRS entry + SCRIPTS bank (pure data, same shape).
  The lane pair carries its own script key (`shift_change`), so
  `chooseAmbientPair` returns it in `pair.key` and `buildExchange`
  honours it; the shared outcome ladder remains for the other pairs.
- `src/cobidle.js` — NEW pure module.
- `src/dialogue.js` — import `cobIdle`, wire into the wren block when Cob is
  near; maybe also mention Cob in wren's idle (not required — keep scope tight).
- `src/manifest.js` — REQUIRED_FILES += `src/cobidle.js`; `npm run
  release:manifest`.
- `tests/cobidle.test.mjs` — NEW unit suite (opening banks, memory recall,
  totality, determinism — mirrors wrenidle tests).
- `tests/ambient.test.mjs` — extend the known-NPCs set to include wren/cob
  (id set currently hardcodes 5 ids).
- `tests/reachability.test.mjs` — add 'cob' to the NPCS lists (memory-key
  invariance).
- `scripts/test-roundN.mjs` — a check that a `cob` NPC exists in the scene
  graph, positioned near Wren at dusk, and that an ambient pair can form
  (or a new focused check file; follow the round-N naming of the current cycle).

## Verification plan

- Unit suite focused: `node --test tests/cobidle.test.mjs tests/ambient.test.mjs tests/reachability.test.mjs`.
- Full unit suite before dist rebuild.
- Browser: new focused check via scripts/test-roundN.mjs (cob mesh present,
  near wren at dusk; idle block reachable through dialogue choices); full
  desktop + mobile suites once at the end of the round.
- No GPU work: no Blender, no Kaggle. Procedural palette only.
