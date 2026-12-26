## Current task

**Round 224: released, phase deploying, merge commit d8bfe7b on main.**
Release dfbf3a81-cff1-4376-8629-1fa6e974dcb3 on head 2739010 (clean; contains
origin/main aa8dd96). `compassTargets()` in src/main.js gains a `terrace` point
at the TERRACE centre (spoken compass + guided travel reach the gallery through
the ramp) and `describeState` in src/announce.js gains a guarded `onTerrace`
option (literal boolean true only) appending "You are up on the north terrace,
looking down over the plaza."; wired at the three describeState call sites in
main.js with `onTerrace(x, z)` from src/terrain.js. Evidence: tests/announce
33/33; scripts/test-round224.mjs 7/7 PASS headless (first run failed the C-key
sub-check because the synthetic keydown went to window, not document; test
fixed); three verifications on 2739010 completed exit 0 unchanged (tests
705f0373 (runs the full unit suite), browser b1d308e5, mobile 7aaa1d8f; the
local unit run in /worker/state/round224-unit.log was cut off by the background
limit part way through with 0 failures seen, so the trusted receipt is the
full-suite evidence); review approved
(/worker/state/outbox/round224-review-summary.txt, 1853 chars); release body
/worker/state/outbox/round224-release.md; design note notes/round224-design.md.
Subagents died on pool 503; done directly. check-pages matches:false right
after the merge (served 225 files, local 246) — deployment not confirmed.
Round 223 (91d3f385, head 79ab713, PR #85) released, phase pull_request.

## Round 222 (released, phase pull_request, PR #85)

Release 809c07f0-9881-4372-b199-4aed60071a24 on head a9267d5 (clean; a merge of
origin/main into the branch, tree identical to c0e00f6). The thumb button names
the work: `src/touch.js` `interactLabel` gains `jobboard`→Read and
`wicks`→Trim; `src/helptext.js` TOUCH_LINES[2] names them too;
index.html's hand-copied touch overlay brought in line (helptext.sync caught
it); release-manifest.json regenerated. Evidence: full unit suite 2984/2984 on
c0e00f6; round-222 browser check 5/5 PASS; three verifications on a9267d5
completed exit 0 unchanged (tests 49a864fb, browser 6745e10e, mobile 51feb9b8).
The earlier c0e00f6 verifications (b9afacd0/4390cc1e/d67e07e3) were made
moot by the base merge.

## Round 221 (released, phase deploying, PR #84)

Round 221 released as e435f569-8ed1-4663-b651-f5d1832aca35. Head d9b5fb3
(clean). Two parts: (A)
`src/ambient.js` gains a `wicks_trimmed` exchange chosen at dusk/night when
`flags.wicksTrimmed === true` and `laneLanternsLit` is clear (never shadows a
lit lane; day ignores the trim), tests in `tests/ambient.test.mjs` incl. the
real `trimWicks` reachability walk; (B) `src/timeannounce.js` `timeSentence`
gains guarded `plazaTrimmed` ('It is <clock> and the trimmed plaza lamps are
burning steady.', combined sentence when laneLit too) and `src/announce.js`
`describeState` reads `flags.wicksTrimmed === true` under try/catch; tests in
`tests/timeannounce.test.mjs` + `tests/announce.test.mjs`. Evidence: focused
suites 78 pass; preview+manifest pass; `scripts/test-round221.mjs` 8/8 PASS in
real headless Chrome (describe before/after real performWicksTrim, in-page
ambient key, day ignores, screenshot 706652 B by size only, no page errors).
No new src/ file, manifest unchanged. First verification ids
(3b60aa03/ed1f3ade/1b8646ab) failed `inputs_changed` because the checkpoint
commit d9b5fb3 moved the head after queueing; re-queued on d9b5fb3 and all
three completed exit 0 unchanged: tests 17888554, browser d52784c3, mobile
9efd4c0c. Release e435f569-8ed1-4663-b651-f5d1832aca35: prepared, approved with
/worker/state/outbox/round221-review-summary.txt (1638 chars), advanced to
phase `pull_request`, PR #84. Body: /worker/state/outbox/round221-release.md.
Both round-221 subagents died on pool errors (503, 429); the ambient agent's
edit was complete and tested before dying (reviewed and kept); the describe
part was done directly. check-pages still matches:false (deployment stale until
the host merges).

## Round 216 (committed, suites green, release filing)

Round 216 closes the last standing-greeting gap on Oswin's talk: six
hand-built openings (oil trade, oil carried, night order lit, night
order dark, night round walked, lanterns done) appended no greeting
while the fresh, nightlight-done and sell nodes already did. Each now
appends `standingGreeting(state, 'oswin')` after its opening text,
which stays a strict prefix; at neutral the suffix is empty. Oswin
refuses below neutral (refusal.js) except while the lantern quest is
open, so the night and done branches append only at warm/trusted;
the oil branches append at all four tiers. Committed at 9d1a294
(design note, notes/round216-design.md), d47c8cf (scripts/test-round216.mjs),
c927247 (src/dialogue.js + tests/dialogue.test.mjs) and 3b8274b
(dist rebuild). Unit focus: dialogue 73/73 (one new test across
warm/cold/trusted/hostile plus neutral, with the served tiers split
per the refusal rule). Full unit suite 2940/2940 pass (was 2940; the
preview check needed the dist rebuild). New `scripts/test-round216.mjs`
7/7 through the live booted game (neutral keeps `Paid in full.`, warm
appends `The Market are saying good things about you.`, no page
errors, screenshot saved by byte size). Desktop browser suite
468/468 exit 0. Mobile browser suite 192/192 exit 0 (4 profiles).
dist/src/dialogue.js matches src byte-for-byte.


## Round 215 (released, phase pull_request, PR #84)

Round 215 closes the last Mara opening that lacked the standing
greeting: the done node (oil delivered) opened on the plain line
"The north lantern burns steady now. You did that." while offering
the idle block. It now appends `standingGreeting(state, 'mara')`
after the line, which stays a strict prefix; at neutral standing
the suffix is the empty string, so a fresh player sees no change.
Committed at d84a1e8 (design note, sources), 459dbca (dist rebuild)
and 4056d3e (checkpoint). Unit focus: dialogue 72/72 (one new
test; the cold delta is offset for the +20 keepers that deliverOil
grants). Full unit suite 2940/2940 pass (was 2939). New
`scripts/test-round215.mjs` 7/7 through the live booted game.
Desktop browser suite 468/468 exit 0. Mobile browser suite
192/192 exit 0 (4 phone profiles).
Trusted verification verified against the clean HEAD 7e4558d
(plan id `release`), receipts aca2c133 (tests), 4b4dad6a (browser)
and 05cd390c (mobile), all exit 0, unchanged. Release id
1d9409c6-1802-49e6-9dba-9d9364d1fe3d, approved (summary at
/worker/state/outbox/round215-review.md) and at phase
`pull_request` (PR #84).


## Round 214 (released, phase pull_request, PR #84)

Round 214 closes the last Sable standing-greeting gap: the
pre-terrace opening (lantern/key quest started, terrace not yet seen)
is the one Sable opening that appended no greeting. It now reads
`You have been busy. ${notes[0]}${standingGreeting(state, 'sable')}` —
the keepers suffix rides on the opening after the note, the note stays
a strict prefix, and at neutral standing the suffix is the empty
string, so a fresh player sees no change. Committed at 514d53b
(design note, sources), a02dff2 (dist rebuild) and bdc54c2 (browser
check). Unit focus: dialogue 71/71 (one new test across
warm/cold/trusted/hostile plus neutral). Full unit suite 2939/2939.
New `scripts/test-round214.mjs` 6/6 through the live booted game
(no page errors; screenshot saved by byte size). Desktop browser suite
285/285 exit 0. Mobile browser suite 192/192 exit 0 (4 profiles).
Trusted verification verified against the clean HEAD 83b2a43 (plan
id `release`), receipts 5750cdf0 (tests), bc1159ca (browser) and
cbc7c376 (mobile), all exit 0, unchanged. Release id
3e93402c-ea0e-4dc6-9a76-2599a1404bf9, approved (summary at
/worker/state/outbox/round214-review.md) and at phase `pull_request`
(PR #84).


## Round 213 (released, pending merge)

Round 213 closes the remaining gap in the standing-greeting pattern.
The idle modules are pure data and deliberately know nothing about
factions; `src/dialogue.js` wires the standing greeting (the one-line
suffix that says how the NPC's faction sees you) onto every node that
opens on an idle block's text. Three nodes broke that pattern and
opened on the idle text bare: Cob's node (his whole `talk()`), Wren's
tail node (the one that opens once both the ledger and arrears quests
are done), and Pip's done node (the cheer-errand `done` branch). Those
are precisely the nodes a returning player meets most. At neutral
standing the greeting is the empty string, so a fresh player sees no
change; at any moved standing the faction's words now ride on the
opening. The greeting is appended after the idle text, not in place of
it: the idle line stays a strict prefix and the moved text adds
exactly one suffix sentence. All three NPCs belong to the Market
(trade) faction, so the suffix is the market one at each tier. Committed
at d35603f (design note, sources), 6708e23 (dist rebuild) and
8785341 (browser check). Unit focus checks: dialogue 70/70 (two new
tests: the lane nodes open on the idle text and append the Market
standing greeting across warm/cold/trusted/hostile; Pip's done node
keeps the idle opening and appends the Market greeting). New
`scripts/test-round213.mjs` 14/14 through the live booted game
(Cob neutral plus warm/cold/trusted/hostile, each appending the exact
faction suffix; Wren tail neutral and warm; Pip done neutral and
warm; no page errors; screenshot saved by byte size). Full unit suite
2938/2938 pass (was 2936). Desktop browser suite 468/468 exit 0.
Mobile browser suite 192/192 exit 0. **Round-213 release body:
/worker/state/outbox/round213-release.md. Trusted verification
verified against the clean HEAD 6596dbe (plan id `release`), receipts
a93c599a-1863-4dc7-88cf-c436139c56f1 (tests), 7919a077-4164-4d59-aab2-28ddc728e139
(browser), 050e169e-68b2-4e54-b0a6-889a0ebe4c29 (mobile), all exit 0,
unchanged. Release id 5b2fbe61-c0a4-40c7-b840-103619afdeae,
approved (summary at /worker/state/outbox/round213-review.md) and at
phase `pull_request` (PR #84, shared with round 211).


## Next steps

1. Round 225: pick the next playable chunk from the repo. Split it into 2-4
   independent parts and launch subagents in one message; do it directly if
   the pool refuses (503/429). Start from a fresh branch off origin/main
   (d8bfe7b = round 224 merged) or rebase this branch onto it.
2. Poll the open release records until the host merges and deploys — round
   224 dfbf3a81 (deploying, merge d8bfe7b), round 223 91d3f385 (pull_request),
   round 222 809c07f0 (pull_request), round 221 e435f569 (deploying, merge
   aa8dd96), round 220 cc5ac611, round 219 ee84420b, round 218 53d4c07f,
   round 216 17e97761, round 212 9f55f3ad, round 215 1d9409c6, round 211
   0ba6a1fe, rounds 208-210 fa3d386e/c416262a/3feece57. Do not re-advance the
   moot records (0435c38f, 408c88c6, 71d1c840). check-pages.mjs still
   reports matches:false (served 225 files vs local 246) right after the
   round 224 merge — the Pages build has not caught up yet; report deployed
   only on matches:true for the exact served build.
3. Lesson recorded: `grunt-release prepare` refuses a head that does not
   contain the current origin/main; fetch and merge origin/main first, then
   re-queue the three verifications on the merge commit. Do not commit
   between queueing verifications and collecting receipts; park
   GRUNT_STATUS.md edits in /worker/state and restore them after the release
   record is filed.
