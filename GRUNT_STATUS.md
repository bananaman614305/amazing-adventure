## Current task

**Round 203: Sable's idle small talk — code + tests complete, focused browser
check 13/13, ready to commit and run the suites.** Sable the Cartographer was
the last cast member without an idle block, and her fourth-map errand moves
four times (offered, started, drawn, paid) so a guessed line is likeliest to
lie. New pure module `src/sableidle.js`: the opening reads live state in
order (the errand's stage from the quest row, then the terrace visit, then a
remembered topic other than the errand/terrace, else the generic cartographer
line); four choices (How stands the fourth map? / Which hour do you draw
best? / Anyone else draw maps? / What happens to the old maps?) whose
replies read the quest row, the reading flags and the memory table.
SHEET_ORDER is pinned against fourthmap.js's MAP_PHASES. The choice menu was
designed new (deliberately not duplicating Sable's standing choices — the
round-202 dedupe). Wired into `src/dialogue.js` at all three terminal nodes
(knowsKey/knowsLanterns, hasSeenTerrace, fallback) via
`idleChoices(sableIdle(state, idleRng(state, 'sable')), 'Sable the Cartographer')`;
Sable's idleRng salt 0x2545f491 is in the salt chain. Manifest updated
(238 files). Tests: `tests/sableidle.test.mjs` 32/32; four Sable wiring tests
appended to `tests/dialogue.test.mjs` (61/61; the live-stage test asserts the
errand *reply* since Sable's node openings are hand-built). Full unit suite:
2826/2827 — the only fail is the stale `dist/` preview digest (expected until
rebuild). Focused browser check `scripts/test-round203.mjs`: 13/13 (screenshot
output/playwright/round203-sable-idle.png, 626142 bytes). Next: commit sources,
rebuild dist, commit dist, run desktop+mobile suites once, release.

## Next steps

1. **Watch PR #81** (rounds 200–202; round 201 is release 1b961d76 at head
   5826f7a, round 202 is release 33269686 at head 2bfad6e). When the host
   reports the PR merged, run `node scripts/check-pages.mjs` against the
   exact served build before reporting any of them deployed.
2. **Host-side deployment is still stalled.** gh-pages is at b10bff2a
   (2026-12-04) while remote main is at 1e304ed; no Pages deployments since.
   Recorded in /worker/state/outbox/needs-supervision.json.
3. **Round 196 recovery is queued on the host side**: rebased tip b547d1b
   (byte-identical tree to verified eff5a3d) with verifications 8e0663b3 /
   1c5598f3 / 131e8a74; prepare fresh from b547d1b once those verify.
4. **Round 203 (Sable's idle small talk)**: sources + tests + focused check
   done; commit, rebuild dist, desktop/mobile suites, grunt-release
   verify/prepare/review/advance. The survey of idle modules' live-state
   gating and of stale player-facing text still to run inline (subagents hit
   HTTP 429 earlier).
5. **Watch PR #81 once the host merges it** (it now carries rounds 200, 201
   and 202 as ancestors): run `node scripts/check-pages.mjs` against the
   exact served build before reporting any of them deployed.
