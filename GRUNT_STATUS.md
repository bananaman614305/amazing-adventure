## Current task

**Round 209 implemented and committed; browser/mobile suites next.**
Round 209 closes the round-189 dead hook: Pip's fixed
"What do you do around here?" line in dialogue.js is gone; the
question is now a fifth idle choice built by the pure module
(src/pipidle.js) whose reply reads the two live facts Pip keeps
score of — cheer done (lanterns watched) and key done (gate open)
— in all four combinations, so no fixed line ever claims a gate or
lantern state that isn't true. applyChoice stays the single
remember site, so the topic writes memory.pip.lastTopic and the
next visit recalls it. Committed at `89a186d` (sources) and
`b7c2b95` (dist rebuild, digest c40b1212). Unit suite
2883/2883 pass; pipidle 21/21, dialogue 62/62, and the
round189 browser script 6/6. Round 208 remains the last released
state: release `fa3d386e-61a5-4c4a-a373-f668a5587202` (head
`81a4248`) passed all three trusted verifications (tests
453a6e26, browser 3efa25f0, mobile 23b68ce3: exit 0,
unchanged:true) and was approved; it and the two earlier PR #83
releases (7ba48b3b, 4cb3a8a2) sit at phase `pull_request`,
waiting for the host to merge PR #83 (open, unmerged).
Pages still serves the stale 91d566c4 build.

## Next steps

1. Run the full browser suite (`npm run test:browser`) and the
   mobile suite (`npm run test:mobile`) once each for round 209,
   one at a time (no GPU on this host).
2. Release round 209 through the trusted channel:
   `grunt-release verify release tests|browser|mobile`, poll the
   three ids, then `prepare` with the round-209 head `b7c2b95`,
   record the release id here, then `review`/`approve` once the
   evidence is in.
3. Keep polling the PR #83 releases (7ba48b3b, 4cb3a8a2,
   fa3d386e) until merge/deploy; then run
   `node scripts/check-pages.mjs` — report deployed only on
   matches:true for the exact served build. Do not re-advance the
   moot records (0435c38f and the round-196 recovery pair).
