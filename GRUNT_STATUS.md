## Current task

**Round 210 implemented and committed; all local evidence green.**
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
0. Trusted release verifications against head 567632d:
   tests c97b68f4-09bf-477b-935f-ae73bed0f9ee COMPLETED
   exit 0 unchanged:true; browser
   ec24e43d-d55e-4d0c-c652-2d919dd37987 queued; mobile
   e6ea530b-bd0f-4e6c-b2c3-8cacb487e61d queued. Channel
   recovered after intermittent refusal; browser/mobile still
   running on the host. This checkpoint commit is the release
   head (round-209 precedent: the commit recording the queued
   ids was itself the prepare head). Release body + self-review
   staged in /worker/state/outbox/round210-release.md and
   /worker/state/outbox/round210-review.md.

## Next steps

1. Round-210 release: the three trusted verifications are queued
   against head 567632d (tests done: exit 0 unchanged:true;
   browser and mobile still running). `grunt-release prepare`
   --head <the checkpoint commit recording these ids>
   --branch grunt/round205, then record my own review (approve,
   summary staged at /worker/state/outbox/round210-review.md),
   then advance. Release body staged at
   /worker/state/outbox/round210-release.md.
2. Round-209/208 releases (c416262a, fa3d386e, 4cb3a8a2,
   7ba48b3b) sit at phase `pull_request` (PR #83, unmerged). Keep
   polling until merge/deploy; do not re-advance the moot records
   (0435c38f and the round-196 recovery pair 408c88c6, 71d1c840).
   Then run `node scripts/check-pages.mjs` — report deployed only
   on matches:true for the exact served build.
3. Next round: pick the next useful chunk from the round-189
   survey backlog or a fresh gameplay increment; follow the pure
   module → unit test → world.js integration → manifest → browser
   → dist → checkpoint pattern.
