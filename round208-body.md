# Round 208: the ledger deduction — Cob and Oswin's three letters

Wren's missing toll ledger could previously be found only by asking Wren where
to look (the rumour, which books the barrel spot). This round adds the
deduction route: while the hunt is 'started', Cob hands over two letters
(the barrel letter, the pattern letter) and Oswin one (the pledge letter)
through an "Ask about the ledger." dialogue choice. The first letter sets
the `ledger_clues` flag, which opens the barrels without the rumour; the
close is `recoverViaDeduction` in `src/ledgerclues.js`, which walks the quest
'started'->'booked' and calls `recoverLedger`, because the state machine only
records 'recovered' through the booked door.

## What changed

- `src/ledgerclues.js` (new, pure): the three letters as data
  (`LEDGER_CLUE_IDS`, per-letter flag/item/label tables), collection while
  'started' only (`collectClue`), the deduction flag set by the first letter
  alone, `collectAll` for the batched surface, `deduced`/`missingClues`/
  `allCluesLine` for the UI, and `recoverViaDeduction` as the close.
- `src/dialogue.js`: Cob and Oswin each offer "Ask about the ledger."
  while the hunt is 'started' and the letter is not held; Wren's 'started'
  node names the deduction as the other route.
- `src/main.js`: the barrel pickup branches — `recoverLedger` when the hunt
  is 'booked' (the rumour route), `recoverViaDeduction` when the barrels
  were opened by the deduction flag.
- `src/state.js`: no change; the quest steps are the existing 'started' and
  'booked'.
- `src/manifest.js` + `release-manifest.json`: the new module is required;
  `npm run release:manifest` re-ran clean.
- `scripts/test-round2.mjs`: check 17b drives the full deduction in the
  browser (warm standing via the waived toll, the hunt started through
  Wren's offer, the three letters collected barrel -> pledge -> pattern,
  the barrels visible on the deduction flag, and the ledger taken at its
  spot). The Oswin-neutral line check accepts both the fresh and
  already-talked opening lines.
- `scripts/reachability.mjs`: the spine proof keys the quest step and the
  three letter items but not the four clue flags (`ledger_clues`,
  `clueBarrelSeen`, `cluePledgeSeen`, `cluePatternSeen`): they are read
  only by the offers the dialogue enumeration already covers, and keying
  them forked the ledger hunt into 16 graph copies (measured: 846415
  states with the exclusion vs over 1.2M with them keyed, at the cap).
  A dead import left over from that experiment was removed.

## Checks

- `node --test tests/*.test.mjs`: 2881/2881 pass, including 21 new
  ledgerclues tests and the re-pinned reachability proof (846415 states,
  cap 1.2M, headroom >= 100000, 0 dead ends, startReachable true).
- Desktop browser suite (`npm run test:browser`): 468/468 checks pass.
- Mobile suite (`npm run test:mobile`): trusted check
  22060537-f9e1-46cd-b21a-c6e863eb9498.
- Prior local mobile runs crashed with TargetClosedError inside
  `playSession` (scripts/test-mobile.mjs:712, the post-context-loss
  evidence evaluate) on this GPU-less host; Chrome headless and puppeteer
  launch were verified working in isolation, and the failure signature is
  environmental, not a code regression. The trusted check above is the
  authoritative mobile result.

## Notes

- Economy: the letters are hasItem-guarded, one-time, no restock, no dawn
  reset, matching the house economy rule.
- The deduction flag is set by the first letter alone and stays set once;
  the remaining letters still land.
- `recoverViaDeduction` refuses once the hunt has moved past 'started'
  (the rumour route owns 'booked' and beyond).
