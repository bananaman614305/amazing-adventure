## Current task

**Round 211 implemented and committed; local evidence green; browser suites running.**
Round 211 closes the gap the design found: the cheer quest sends the
player to the north wall at dusk to watch the lanterns light the
plaza, but no idle module read the phase, so the cast never remarked
on the plaza's one nightly event. New pure module `src/duskidle.js`
owns the shared beat: `lanternsAlight(phase)` is true only at dusk and
night, and `lanternOpening(rng)` draws one seeded line from a five-line
bank. All seven idle modules now take a `phase` argument and open on
the lantern observation only when no live fact and no recalled topic
has won the opening, keeping the round-188 order: live fact > recall >
dusk light > generic default. `dialogue.js` threads `ctx.phase` from
the clock into every idle call site and every NPC `talk(state, ctx)`;
`main.js` builds the ctx from `phaseAt`. Committed at `40f9a37`
(sources, 21 files) and `6512a31` (dist rebuild); `duskidle` in
`src/manifest.js` and `release-manifest.json` regenerated. Unit focus
checks: 8 idle files 212/212. New
`scripts/test-round211.mjs` 9/9 through the live booted game (dusk
opening is a lantern observation, day keeps the generic line, the
held ribbon and the recalled trader topic each outrank the dusk
light, screenshot saved by byte size, no page errors). Full unit
suite 2930/2930 pass (223 s). **Awaiting desktop + mobile browser
suites** (desktop running), then the round-211 release via
`grunt-release` (or the PR-only fallback if no channel). Round-210
release 3feece57 stays at `pull_request` PR #83, unmerged; kept
polling, not blocking round 211.

Round 210 implemented and committed; all local evidence green.
Round 210 fixes the two fixed dialogue lines that lied about live
game state. Oswin's standing "Ask about Halden." always reported
the key as lost even while carried or returned; it now delegates
to haldenReply in src/oswinidle.js, which reads the same quest
table Halden's own idle block reads (none/started -> lost, found ->
carried, done -> gate open). The idle block gains the fifth choice
"The guard" with the same read, so the subject is never guessed
anywhere Oswin speaks. Pip's "Why not go up and look yourself?"
on the cheer-done node still called the stairs not for children;
it now delegates to whyNotGoUpReply in src/pipidle.js, which reads
cheer done and key done in all four combinations (child rule /
climb-acknowledged / gate-open walk-again). questIsDone became
defensive (try/catch) so a hostile quests table reads as
not-done instead of throwing. Committed at `5c11041` (sources)
and `7b1567e` (dist rebuild, digest 3cf913b7); checkpoint
`bb0df92` records the green suites. Unit focus checks: oswinidle
32/32, pipidle 24/24, dialogue 62/62. New scripts/test-round210.mjs
15/15 through the live booted game (key carried -> "one pocket
lighter", key done -> "gate is open", cheer-done stairs ->
"been up them once", both done -> "gate stands open behind
you"; Pip's walk-to corrected to his day routine (-2.0, -6.2),
and the Pip blocks reordered so the seen-only stairs check runs
before the key return). Full unit suite 2890/2890 pass (319 s).
Desktop browser suite 468/468 exit 0. Mobile suite 192/192 exit
0. **Round-210 release is in flight.** The three trusted
   verifications completed green against head 07d6bc2 (the
   checkpoint commit recording the queued ids, per the round-209
   precedent): tests 902b2423-aa41-48fb-a06c-ffc669523c9c exit 0
   unchanged:true, browser d26592f6-f30a-49b9-b8b5-3c3ace6c432f
   exit 0 unchanged:true, mobile 8439d564-75c2-45f4-80fc-f117bfc98589
   exit 0 unchanged:true (after six earlier mobile attempts failed
   host-side with execution_failed; the seventh queued and
   completed). Release 3feece57-da4d-4e42-b87c-57f9aeb3d928
   prepared against head 07d6bc2 with those three ids, self-review
   recorded (approve, /worker/state/outbox/round210-review.md),
   advanced, and now sits at phase `pull_request` — PR #83,
   unmerged. Awaiting host merge; no new commits until it lands.
   Release body: /worker/state/outbox/round210-release.md.

## Next steps

1. Round-210 release 3feece57-da4d-4e42-b87c-57f9aeb3d928 is at
   phase `pull_request` (PR #83, unmerged). Poll until the host
   merges and deploys, then run `node scripts/check-pages.mjs` —
   report deployed only on matches:true for the exact served
   build. No new commits until it lands (stale_evidence).
2. Round-209/208 releases (c416262a, fa3d386e, 4cb3a8a2,
   7ba48b3b) share PR #83 with round 210 — the host advances them
   in its own order. Keep polling; do not re-advance the moot
   records (0435c38f and the round-196 recovery pair 408c88c6,
   71d1c840). Then run `node scripts/check-pages.mjs` — report
   deployed only on matches:true for the exact served build.
3. Next round: pick the next useful chunk from the round-189
   survey backlog or a fresh gameplay increment; follow the pure
   module → unit test → world.js integration → manifest → browser
   → dist → checkpoint pattern.
4. Round 211 release (once desktop/mobile green): trusted channel
   `grunt-release verify release tests/browser/mobile` against the
   clean HEAD, then `prepare`, self-review, `advance`; or the
   PR-only fallback (`/worker/state/outbox/publish.json`) if no
   channel. Report deployed only after `check-pages.mjs`
   matches:true for the exact served build.
