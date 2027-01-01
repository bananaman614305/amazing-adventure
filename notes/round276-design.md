# Round 276 — Pip's reply banks and Oswin's stall wording

## Why

Round 275 moved Oswin's six hand-built openings into `src/oswinidle.js`. The
same survey found the rest of the hand-built dialogue: Pip's errand replies
(watched opening, ribbon handover, the note errand's three lines, who lights
the lanterns, the started opening, "why the wall" and the lantern hook with its
plea) and the whole of Oswin's sell node (pitch and the three purchase
answers). Literal strings in `dialogue.js` can only be read through a booted
browser, so the wording could not be held to a contract in the unit suite.

## What changed

- `src/pipidle.js`: ten two-entry banks and exports drawn with the existing
  seeded `pick(bank, rng)` — `pipWatchedOpening`, `pipRibbonReply`,
  `pipNoteCarriedReply`, `pipNoteReminderReply`, `pipNoteDoneReply`,
  `pipWhoLightsReply`, `pipStartedOpening`, `pipWhyWallReply`, `pipHookReply`,
  `pipHookPleaseReply`. The first variant of every bank is the original line
  verbatim, so existing dialogue tests (/Did you see it/, /ribbon/i …) hold.
- `src/oswinidle.js`: `oswinSellOpening`, `oswinAlreadyOwnedReply`,
  `oswinBoughtReply(price, rng)` (a non-finite price falls back to the rope's
  three coins rather than printing NaN) and `oswinCannotAffordReply`.
- `src/dialogue.js`: `oswinSellNode` draws from `idleRng(state, 'oswin')`; Pip's
  talk uses a per-visit `idleRng(state, 'pip')` thunk so a reply uses the same
  seeded stream as the rest of the node. The now-unused `memoryFor` import and
  `mem` local were removed.
- `tests/pipidle.test.mjs` / `tests/oswinidle.test.mjs`: first variant equals
  the original, alternate reachable at 0.9, contract regexes hold, hostile rng
  is total, determinism.
- `scripts/test-round276.mjs`: pure-bank checks plus live conversations through
  the booted game (fresh Pip's hook, started Pip, watched Pip's ribbon, done
  Pip's who-lights and the note errand's three lines, Oswin's stall: pitch,
  bought, already-owned, coins-first). 15/15 PASS.

## Split

Two fork subagents ran in parallel (Pip banks; Oswin sell banks). The Pip
subagent failed with HTTP 429 (capacity) and the parent did its work; the
Oswin subagent completed and its changes were reviewed before wiring.
