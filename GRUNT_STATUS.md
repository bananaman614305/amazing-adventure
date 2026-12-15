## Current task

**Round 205: Pip's note errand is fully implemented, committed, and verified
locally; closing out through the trusted release channel.** HEAD is
`9d371f2` on `grunt/round205` (sources `0020847`, dist rebuild `9d371f2`),
tree clean. `src/pipnote.js` is the new pure chore: `pipnoteEligible` gates on
the cheer quest done + errand untaken + no note in the pack; `startPipnote`
puts `pip_note` in the pack and steps to `note_carried`; `deliverPipnote`
requires step + paper together, removes the paper, and pays Mara's two coins +
Keepers standing once keyed on `pipnotePaid` (pay at the act, matching her
line); `finishPipnote` closes on the report back to Pip and pays nothing.
Wiring: Pip/Mara dialogue branches, `pip_note` item + `pipnote` quest +
`CHORE_ORDER` in `src/state.js`, objective lines, epilogue side-work line,
`pipidle` RECALL topics, manifest entry + regenerated `release-manifest.json`,
`pipnote` actions in the chore dead-end proof (where "started" now means any
in-progress step, since the errand jumps straight to `note_carried`), and the
errand walked through real menus in `scripts/playthrough.mjs`. Evidence:
`tests/pipnote.test.mjs` 11 tests; unit suite 2839/2839; desktop browser
463/463; focused `scripts/test-round205.mjs` 14/14 with screenshot
`output/playwright/round205-pip-note.png` (byte size only, no visual
inspection claimed); reachability spine 835151 states 0 dead ends, chore pass
10752 states 0 dead ends. Self-review of the full diff found no economy,
totality, dialogue-reachability or manifest issues (two review subagents died
on free-pool HTTP 429, so the review was done directly).

Host verifications at head `9d371f2`: unit tests
`1c9c88f4-8b60-44c1-81bb-b5d8c1c9073c` = completed (receipt: exitCode 0,
unchanged, artifactDigest a0207136…); desktop browser
`e51a0928-b2e2-4b1d-882d-50735aae2e6b` = completed (same receipt shape);
mobile `d54176d1-edfc-494e-a497-1a46de636518` = FAILED host-side
(`execution_failed`, no receipt) after a local 191/192 flake on the Pixel 7
fps floor (0.9 fps vs the 1 fps floor — swiftshader noise also seen in rounds
200/201). Remedy per CLAUDE.md is rerun, never weakening the check: the
confirmed local rerun is in flight now (log `/worker/state/claude-tmp/
mobile205-rerun.log`); once it passes 192/192, re-queue the host mobile
verification at the unchanged head, poll to completed, then `prepare` (body
`/worker/state/claude-tmp/round205-body.md`), `review` approve (summary
`/worker/state/claude-tmp/round205-review-summary.md`), and `advance`.

The round-204 note two paragraphs below stands (verifications
`73dd58b5` / `36e4c1c3` / `fbfb5009`, release `031787ba`, PR #82). The older
corrections also stand: PR #81 merged (remote main 22c3d13 contains recovery
head b547d1b; releases 408c88c6/71d1c840 are moot — do not re-advance); the
`travelStartLine` touch clause is NOT stale.

## Next steps

1. **Close out round 205 (in flight)**: confirm the mobile rerun passes 192/192,
   re-queue the host mobile verification at the unchanged head
   (`grunt-release verify release mobile`), poll to completed with receipt,
   then `prepare --head 9d371f2e5bd780fff51ce34369286abbaab1c1c1 --branch
   grunt/round205 --title "Round 205: Pip's note" --body-file
   /worker/state/claude-tmp/round205-body.md --verification-id
   1c9c88f4-8b60-44c1-81bb-b5d8c1c9073c --verification-id
   e51a0928-b2e2-4b1d-882d-50735aae2e6b --verification-id <new mobile id>`,
   then `review` approve at the exact head with
   `/worker/state/claude-tmp/round205-review-summary.md`, then `advance` and
   poll `status`. If the rerun flakes the same fps check again, rerun once
   more; do not touch the check.
2. **Watch the Pages publication**: the live site still serves the 2026-12-04
   build (digest 91d566c4) against local digest f39fc86e (round-203 build) —
   the one open host-side ask, recorded in /worker/state/outbox/
   needs-supervision.json. Run `node scripts/check-pages.mjs` and report a
   round deployed only when it returns matches:true for the exact served
   build. Moot/blocked records, do not re-advance: 408c88c6, 71d1c840,
   08f1dc8f, c503557f, 9cbfda45, f1bde81e.
3. **Round 206 candidates**: the main.js refusal-surfacing gap (the refusal
   regex misses the wicks/tally/maps/pipnote refusal texts; unreachable from
   rendered nodes because every chore node's guard matches its `do()`
   precondition) — a real, small, self-contained fix; or a second lane
   resident so Wren (20.8 m from her nearest neighbour, in no ambient pair)
   can be overheard talking.
