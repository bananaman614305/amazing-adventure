## Current task

**Round 208 in progress: the ledger deduction (Cob + Oswin's three
letters).** HEAD is `5558bb6` on `grunt/round205`, uncommitted work:
`src/ledgerclues.js` (pure module: LEDGER_CLUE_IDS, CLUE_FLAG
`ledger_clues`, clueFlagFor/clueItemFor/clueLabel, ledgerStatus,
hasClue/clueCount/missingClues/deduced/allCluesLine, collectClue,
collectAll, recoverViaDeduction), `tests/ledgerclues.test.mjs`
(24 tests, all green), `src/dialogue.js` (wired: Cob and Oswin each
hand a letter through "Ask about the ledger.", Wren's 'started' node
names the deduction), `src/main.js` (syncPickups opens the barrels on
CLUE_FLAG; the pickup branches recoverViaDeduction vs recoverLedger),
`src/manifest.js` + release-manifest.json regenerated, `scripts/
test-round2.mjs` deduction check with api.setState before syncPickups.

Design: while the hunt is 'started', Cob (barrel, pattern) and Oswin
(pledge) hand over letters via the ledger question. The first letter
sets ledger_clues, which opens the barrels without the rumour; the
deduction's close is recoverViaDeduction (ledgerclues.js) — it walks
the quest 'started'->'booked' then calls recoverLedger, because the
state machine only records 'recovered' through the booked door. The
world's setLedgerVisible reads the flag; the proof keys the quest
step and the three letter items but NOT the four clue flags (they are
read only by the offers the dialogue enumeration already covers).

Reachability proof re-pinned: the clue flags are excluded from
`stateKey`'s flags segment (see `hints` list in
`scripts/reachability.mjs`), so the spine graph stays 846415 states
and the 1.2M cap / 100000 headroom / exact explored pins hold
(measured run, 0 dead ends, startReachable true). `tests/
reachability.test.mjs` gained a test pinning the four-flag exclusion.

Local: `node --test tests/ledgerclues.test.mjs` 24/24; `tests/
reachability.test.mjs` 12/12; `tests/dialogue.test.mjs` 61/61. The
full unit suite still fails 3 until dist/ is rebuilt (preview staleness
is expected pre-rebuild) and the other two were the proof pins now
re-pinned. `scripts/measure-reach.tmp.mjs` is a temp file and must be
deleted before commit.

## Next steps

1. **Finish round 208 checks**: delete `scripts/measure-reach.tmp.mjs`;
   run the full unit suite `node --test tests/*.test.mjs`; commit
   sources; run `node scripts/build-preview.mjs`; commit dist/; then
   the desktop browser suite `npm run test:browser` (the deduction
   check is in the round-2 harness), then `npm run test:mobile` —
   one browser suite at a time.
2. **Release round 208**: at the clean committed head run
   `grunt-release verify release tests`, `verify release browser`,
   `verify release mobile`, poll `verify-result`/`verify-status` until
   exitCode 0 + unchanged:true, then `prepare --head SHA --branch
   grunt/round205 --title ... --body-file ... --verification-id ...`,
   review approve with a <=2000-char summary, advance; the host
   handles PR/merge/Pages. Update GRUNT_STATUS.md release ids as they
   appear.
3. **Round 206+207 publication (in flight)**: releases
   `7ba48b3b-1dc9-4894-a6ca-dd8f0f3ed53e` and
   `4cb3a8a2-e4bc-46fc-9e3e-53c032c8a28c` both sit at
   `pull_request` (PR #83); poll `grunt-release status` for
   merge/deployment and run `node scripts/check-pages.mjs` — report
   deployed only on matches:true for the exact served build (live site
   serves digest 91d566c4 vs local 297aab4d, matches:false).
4. **Close out round 205 (blocked host gate)**: release
   `0435c38f-51dd-4fac-b75e-514c098871ba` at head `35c89c11` reads
   `phase:"blocked", reason:"verification_required"`; cannot be
   reviewed or advanced from the shell. Moot/blocked records, do not
   re-advance: 408c88c6, 71d1c840, 08f1dc8f, c503557f, 9cbfda45,
   f1bde81e.
