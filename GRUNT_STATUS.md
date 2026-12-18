## Current task

**Round 210 implemented and committed; local checks green, full unit suite running.**
Round 210 fixes the two fixed dialogue lines that lied about live
game state. Oswin's standing "Ask about Halden." always reported
the key as lost even while carried or returned; it now delegates
to haldenReply in src/oswinidle.js, which reads the same quest
table Halden's idle block reads (none/started → lost, found →
carried, done → gate open). The idle block gains the fifth choice
"The guard" with the same read, so the subject is never guessed
anywhere Oswin speaks. Pip's "Why not go up and look yourself?"
on the cheer-done node still called the stairs not for children;
it now delegates to whyNotGoUpReply in src/pipidle.js, which reads
cheer done and key done in all four combinations (child rule /
climb-acknowledged / gate-open walk-again). questIsDone became
defensive (try/catch) so a hostile quests table reads as
not-done instead of throwing. Committed at `5c11041` (sources) and
`7b1567e` (dist rebuild, digest 3cf913b7). Unit focus checks:
oswinidle 32/32, pipidle 24/24, dialogue 62/62. New
scripts/test-round210.mjs 15/15 through the live booted game
(key carried → "one pocket lighter", key done → "gate is open",
cheer-done stairs → "been up them once", both done → "gate
stands open behind you"; Pip's walk-to corrected to his day
routine (-2.0, -6.2), and the Pip blocks reordered so the
seen-only stairs check runs before the key return). Full unit
suite 2890/2890 pass, exit 0 (duration 319 s). Remaining local
evidence: the desktop browser suite and the mobile suite, one at
a time. The trusted release channel intermittently refuses calls
("Invalid trusted execution host policy") — retries sometimes
succeed; do not fall back to the PR-only path while retries work.
PR #83 (releases 7ba48b3b, 4cb3a8a2, fa3d386e, c416262a) still
sits at phase `pull_request`; Pages still serves the stale
91d566c4 build.

## Next steps

1. Finish round 210's local evidence: the full unit suite (was
   running), then the browser suite (npm run test:browser) and the
   mobile suite (npm run test:mobile) — one at a time, they are the
   most expensive runs on this host. Commit the GRUNT_STATUS
   checkpoint after the unit result lands.
2. Round-209/208 releases (c416262a, fa3d386e, 4cb3a8a2,
   7ba48b3b) sit at phase `pull_request` (PR #83, unmerged). Keep
   polling until merge/deploy; do not re-advance the moot records
   (0435c38f and the round-196 recovery pair 408c88c6, 71d1c840).
   Then run `node scripts/check-pages.mjs` — report deployed only
   on matches:true for the exact served build.
3. Round-210 release: once the suites are green and the checkpoint
   is committed, run the three trusted verifications against head
   7b1567e (tests, browser, mobile), then `grunt-release prepare`
   --head 7b1567e --branch grunt/round205, record my own review,
   and advance. The release channel intermittently refuses calls;
   retry rather than falling back unless it stays down.
4. Next round: pick the next useful chunk from the round-189
   survey backlog or a fresh gameplay increment; follow the pure
   module → unit test → world.js integration → manifest → browser
   → dist → checkpoint pattern.
