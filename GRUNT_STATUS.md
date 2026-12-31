**Round 264 is committed at d0a2462 (sources) / 907de5d (dist rebuild, 262 files, digest a5334879), pending release verification: rain splash rings reach the lane's open ends.** splash.js gains splashLaneStrips (the two open-sky strips, from areas.js LANE and laneceiling.js laneCeilingSpan) and splashLaneSpawns (SPLASH_LANE_COUNT 10, same descriptor shape, never under the canopy via rainCoveredPoint, keep-out circles, deterministic grid-scan fallback); world.js adds a second instanced field 'rain-splash-lane' (count 20, shared RainSplash material, same intensity/tier gate) beside the unchanged plaza 'rain-splash' (56). Evidence: splash suite 36/36, splash+raincover+laneends+rainroof 63/63, scripts/test-round264.mjs 6/6 PASS (screenshot round264-lane-splash.png 883432 B size-only, no page errors); full unit suite interrupted twice by session end after ~2148 passing tests (0 failures), remainder re-run per file. Previous: round 263 released to PR #90 (release bc934b5b).


**Round 262 is released to PR #90 (release ffb8861c-57c7-493e-b353-0b141571c93a, phase pull_request, head d897f1e780820982c2140e934f10100ed24e1a61, receipts on d897f1e: tests d33acaa6-00aa-4d2d-9bbf-9c3788e77bbc, browser b07c4075-2e3e-4094-a09d-7fb8063b0096, mobile 5f64d1c9-83a7-46a5-b158-89e620c690b2 all exit 0 unchanged; review approve /worker/state/outbox/round262-review-summary.txt, body /worker/state/outbox/round262-release.md).** the lane's covered readings (describe weather/damp/eave/paving sentences and the HUD pill phrase) now follow the player's spot under the canopy instead of the whole lane rectangle; the open gate approach and far dark end read as open sky and soaked paving.** New pure module src/laneends.js (lanePoint, laneCovered, laneOpen reading rainCoveredPoint's box; no point or junk point keeps the old area-only answer, total). weatherSentence/groundDamp/eaveDrips/pavingSoaked/weatherHUDPhrase/weatherHUDText take an optional point; describeState takes options.spot; main.js passes player.position for Key C, touch describe, api.describe, refreshHUD and api.weatherHUD. Evidence: tests/laneends 8/8, affected announce suites 101/101, scripts/test-round262.mjs 8/8 PASS (112-sample sweep, 0 mismatches, screenshot round262-lane-ends.png 881062 B size-only, no page errors). Rain bed cover factor / audio setArea stay area-only (next candidate).

**Round 262 is released to PR #90 (release ffb8861c-57c7-493e-b353-0b141571c93a, phase pull_request, head d897f1e780820982c2140e934f10100ed24e1a61, receipts on d897f1e: tests d33acaa6-00aa-4d2d-9bbf-9c3788e77bbc, browser b07c4075-2e3e-4094-a09d-7fb8063b0096, mobile 5f64d1c9-83a7-46a5-b158-89e620c690b2 all exit 0 unchanged; review approve /worker/state/outbox/round262-review-summary.txt, body /worker/state/outbox/round262-release.md).** The lane's covered readings (describe weather/damp/eave/paving sentences and the HUD pill phrase) follow the player's spot under the canopy (src/laneends.js lanePoint/laneCovered/laneOpen reading rainCoveredPoint's box; sentences and describeState options.spot; main.js passes player.position); the open gate approach and far dark end read as open sky and soaked paving. Evidence: tests/laneends 8/8, affected announce suites 101/101, scripts/test-round262.mjs 8/8 PASS (112-sample sweep 0 mismatches, screenshot round262-lane-ends.png 881062 B size-only, no page errors). Previous: round 261 released to PR #90 (release ac4dacc6, head 5807a11).

## Current task

Round 268 (the repaired bunting becomes talk) is committed at sources 4d63fbe /
dist aa9a90d (clean; head aa9a90de562143b18c01674e61db4971f36ebd35). A small
text fix after review: the ambient bunting_taut echo line no longer claims the
pennants stop flapping (the flutter pass still moves them), it says they hang
straight over the heads. Re-queued receipts fb31140b/38bcb623/ce7e77d4 failed
inputs_changed because that fix moved the head; new receipts are queued on
aa9a90d (see /worker/state/outbox/round268-pending.json). Release body at
/worker/state/outbox/round268-release.md (update the dist digest to 08542685
and the line's wording before prepare). Evidence so far: ambient 26/26 +
oswinidle 44/44 (70/70), scripts/test-round268.mjs 7/7 PASS on the previous
head, full unit suite detached to /worker/state/outbox/round268-units.log.
Round 267 release 427e15f3 is at phase deploying (merge 529646b2) but
scripts/check-pages.mjs still matches:false (remote 251 files old digest).

## Next steps

1. After the detached unit suite finishes green on aa9a90d, `grunt-release
   verify release tests|browser|mobile` on the clean head, poll
   `grunt-release verify-status ID`, then prepare --head aa9a90de... --branch
   grunt/round211 --title "Round 268: the repaired bunting becomes talk"
   --body-file ... --verification-id ...; review approve, advance. Do not
   commit while receipts are queued.
2. Recheck `node scripts/check-pages.mjs` for the round 267/268 Pages build;
   report deployed only on matches:true.
3. Still flagged: tests/playthrough.test.mjs can exceed the ~2-minute window.
   Next round candidate: Sable idle toll choice (pinned 4-label arrays) or a
   Halden waived-branch line.

## Round 234 (released, phase pull_request, PR #86)

## Current task

**Round 234 is released to PR #86 (release d41e0c74-74e5-4dfe-ba5c-632261abd48e,
phase pull_request, head 746fd48).** Ambient `beyond_gate` script: the shared
daytime fallback talks about the road beyond the gate once `laneEverLit` (the
ever-lit lamp-round memory) is set, instead of the generic weather lines;
errands, perks, the returned key and the dusk/night lane lines all outrank it,
and a throwing/malformed `flags` reads as unlit (`laneEverLit(state)` guard).
Evidence: tests/ambient 24/24, ambient+preview 35/35, scripts/test-round234.mjs
8/8 PASS (screenshot round234-beyond-gate.png 731098 B size-only). Verified on
746fd48 (tests c1d3f3e8, browser 04125591, mobile cbae951b — all exit 0,
unchanged), reviewed approve (summary at
/worker/state/outbox/round234-review-summary.txt), advanced to PR #86.

## Next steps

1. Round 234 done: released to PR #86 (release d41e0c74, phase pull_request,
   head 746fd48). PR #86 now holds rounds 231–233 (plus 234). origin/main is
   still d8bfe7b (no merge yet). After any merge run
   `node scripts/check-pages.mjs` and report deployed only on matches:true.
2. Poll the remaining open release ids (round 231 94365523, 230 cc37f538,
   229 96bdbc51, 228 e48f9a10, 226 519fe945, 225 3e7c43d0, 224 dfbf3a81, 223
   91d3f385, 222 809c07f0, 221 e435f569, 220 cc5ac611, 219 ee84420b, 218
   53d4c07f, 216 17e97761, 212 9f55f3ad, 215 1d9409c6, 211 0ba6a1fe,
   208-210 fa3d386e/c416262a/3feece57; 227 966f0ee5 is moot; 232 7a23ffa7 and
   233 0c0b6294 are pull_request). Round 234 release id:
   d41e0c74-74e5-4dfe-ba5c-632261abd48e. Short 8-hex ids need the full UUID
   for `grunt-release status`.
3. Next round candidate: Sable's idle block has four fixed topics and no toll
   question (Halden, Oswin and Wren already answer the toll); adding a fifth
   choice would change the pinned four-label array in tests/sableidle.test.mjs
   and dialogue.test.mjs, so pick a different text gap or update the pins
   deliberately. Other candidates: a Mara idle line about the lane arrears or a
   Halden reaction to the waived branch.

## Round 232 (release filing)

Branch grunt/round211, origin/main d8bfe7b (ancestor of HEAD, no merge needed).
Commits: 2497c99 sources, eebf881 dist (246 files, digest 18a0f45f...).
Checks run this round: node --test tests/oswinidle.test.mjs tests/dialogue.test.mjs
tests/ambient.test.mjs → 139/139 pass; node --test tests/preview.test.mjs → 11/11;
node scripts/test-round232.mjs → 9/9 PASS.
Verification ids on 19ad0aa: tests 8b7c41f4-14b9-4806-8ab6-c5b8318cc946, browser
892dcbc5-4f08-45a2-be29-500f48536c4e, mobile 7db32875-e7be-414b-a1ad-7045483208bf
(all exit 0, unchanged). Release id 7a23ffa7-5017-42b8-ae90-c6690f9018b3: reviewed
approve, advanced, phase pull_request (PR #86, same PR as round 231 — the host
groups the stacked branch).

## Round 231 (released, phase pull_request, PR #86)

Release 94365523-d6b8-4c2a-a66d-55e848e807f8 on head d41d1c9.
Wren's "How are the accounts?" idle reply (src/wrenidle.js accountsReply) reads
the ledger errand: recorded outcome first (named / covered), then the in-flight
step (started / booked / recovered), then the old "Balanced." line, via
safeLedgerStatus/ledgerOutcome guards so junk or throwing tables still answer;
label and topic unchanged. src/ambient.js gained two SCRIPTS entries
(arrears_started, arrears_delivered) and two scriptKeyFor rungs between the
settled arrears outcomes and the ledger keys (delivered above started).
Evidence: wrenidle+dialogue 99/99, ambient 22/22, preview 11/11 (dist digest
1ec2b7d5, 246 files); scripts/test-round231.mjs 10/10 PASS (screenshot
round231-accounts-and-arrears-talk.png, size only); note
notes/round231-design.md; body /worker/state/outbox/round231-release.md;
review /worker/state/outbox/round231-review-summary.txt. Verifications on
d41d1c9 all completed exit 0 unchanged (tests fc7a5dda, browser 16947cd0,
mobile 5c296fdd). Approved and advanced; now pull_request PR #86. Both
subagents for the split died on pool 429/503; the round was done directly
(recorded in the design note).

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

1. Round 226: pick the next playable chunk. Split into 2-4 independent parts
   and launch subagents in one message; do it directly if the pool refuses
   (503/429). Start from origin/main once round 225 (PR #86) merges, or
   continue on grunt/round211 and merge origin/main before preparing.
2. Poll the open release records — round 225 3e7c43d0 (pull_request, PR #86),
   round 224 dfbf3a81 (deploying, merge d8bfe7b; deployment verified via
   check-pages matches:true on 246 files digest 4419e142), round 223 91d3f385,
   round 222 809c07f0, round 221 e435f569 (deploying, merge aa8dd96), round 220
   cc5ac611, round 219 ee84420b, round 218 53d4c07f, round 216 17e97761, round
   212 9f55f3ad, round 215 1d9409c6, round 211 0ba6a1fe, rounds 208-210
   fa3d386e/c416262a/3feece57. Do not re-advance the moot records (0435c38f,
   408c88c6, 71d1c840). After each merge or new release, run
   `node scripts/check-pages.mjs` and report deployed only on matches:true for
   the exact served build.
3. Lesson recorded again this round: `grunt-release prepare` refuses a head
   that does not contain the current origin/main (release_not_advanced);
   merge origin/main first (git fetch origin; git merge origin/main), then
   re-queue the three verifications on the merge commit. Do not commit
   between queueing verifications and collecting receipts.

