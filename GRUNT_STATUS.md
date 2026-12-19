## Current task

**Round 212 implemented and committed; all local evidence green.**
Round 212 removes a fixed dialogue line that lied about the world. Halden
the Guard's done branch offered *"Who else has a key?"* and answered
*"Mara, the captain, and me. That is the whole list, and it stays that
way."* There is no captain anywhere in the game — a grep for "captain"
across `src/`, `tests/`, `scripts/` and `index.html` finds nothing but
that line. The answer now reads live state: *"No one, now. You found my
key and brought it back — that is the only key to the gate, and it
stays at my belt. But the Watch remembers what you carried it through.
If Oswin has been weighing your debt or owing you a favour, that is
yours to call in, not mine."*, spreading the existing
`[...markerChoice(state), ...favourChoice(state)]` helpers into the
answer node's choices — the same house pattern Oswin's own nodes use —
so an owed redemption (Oswin's marker item, the waived-favour perk) is
offered exactly when the player holds it, with its real standing-adjusted
coin label. This also closes a reachability gap: the done branch offered
no redemption before, so a player holding Oswin's marker had to walk to
Oswin to spend it. The tally hand-off line in the same block ("I will pay
for the tally. Two coins…") was audited in the same pass:
`TALLY_REWARD` is `{ coins: 2, …}`, so the spoken number is honest and
the line is untouched. Committed at `a6d715b` (design note, sources),
`21631df` (dist rebuild) and `304a000` (browser check). Unit focus
checks: dialogue 68/68 (six new tests: no fabricated holder, marker
spendable with its real 2-coins label, favour with its real 3-coins
label when the perk is held, no redemption when nothing is owed, the
question waits for the done branch, the marker is spent once). New
`scripts/test-round212.mjs` 16/16 through the live booted game
(mid-errand the question is absent; the done answer names no fabricated
holder; the marker call-in is offered on the answer node and spending
consumes the token and pays; the favour call-in appears with the perk
held; with nothing owed the answer offers no redemption and Halden still
speaks; screenshot saved by byte size; no page errors). Full unit suite
2936/2936 pass (was 2930/2930). Desktop browser suite 468/468 exit 0.
Mobile browser suite 192/192 exit 0. **Round-212 release ready:**
sources a6d715b, dist rebuild 21631df, browser check 304a000, this
checkpoint commit; release body
/worker/state/outbox/round212-release.md. Round-211 release
0ba6a1fe stays at `pull_request` PR #84, unmerged; kept polling, not
blocking round 212.


## Next steps

1. Round-212 release: the three trusted verifications are queued
   against the clean HEAD dc3f080 (plan id `release`). Poll each with
   `grunt-release verify-status ID` / `verify-result ID` until exit 0
   unchanged:true, then `prepare --head dc3f080 --branch grunt/round211
   --title "Round 212: Halden's key answer stops naming a captain"
   --body-file /worker/state/outbox/round212-release.md
   --verification-id <tests-id> --verification-id <browser-id>
   --verification-id <mobile-id>`, self-review with
   `review <release-id> --head dc3f080 --verdict approve
   --summary-file /worker/state/outbox/round212-review.md`, then
   `advance` and poll status toward PR #85. Report deployed only after
   `node scripts/check-pages.mjs` matches:true for the exact served
   build.
2. Round-211 release 0ba6a1fe is at phase `pull_request` (PR #84,
   unmerged). Poll until the host merges and deploys, then run
   `node scripts/check-pages.mjs` — report deployed only on
   matches:true for the exact served build. No new commits until it
   lands (stale_evidence).
3. Rounds 208-210 records share PR #83 with round 210 — the host
   advances them in its own order. Keep polling; do not re-advance the
   moot records (0435c38f and the round-196 recovery pair 408c88c6,
   71d1c840). Then run `node scripts/check-pages.mjs` — report
   deployed only on matches:true for the exact served build.
