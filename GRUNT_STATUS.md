## Current task

**Round 253 is released to PR #89 (release bac1df4e-e7e0-45fd-bf58-b9348b3a3189, phase pull_request, head 2b8c817cbb1a9a5951523468b132416b6ef06a32, approved after my direct review).** The lane canopy's eave drips now have a sound: src/eavedripsound.js (new pure module: 12 seeded voices on both eave lines, 6/6 via an odd stride, periods 1.6–4.2 s, pitch 900–1700 Hz, gain ≤0.06 falling linearly 1.2→10 m, muffled by murmurOcclusion behind the north wall, phase {day .6, dusk 1, night .75} × volume, gated by dropsIntensity, pan via stepPan, half-open event window capped at 3 and rejecting spans >0.5 s), audio.js DRIP table + drip()/dripLog()/clearDripLog() (ring cap 32, gain ≤ MAX_CUE_GAIN), main.js reportDripTicks() after reportRain() plus api.audio.drip/dripLog/clearDripLog/eaveDrip debug hook. Evidence: tests/eavedripsound.test.mjs + tests/audio.test.mjs 94/94, scripts/test-round253.mjs 8/8 (ticks scheduled in the lane during rain, gain 0 far, muffled behind wall, muted 0, clock jump quiet; screenshot round253-eave-drip-sound.png 470696 B). Commits: 41476b7 sources, 2b8c817 dist (255 files, digest 2f3fcb47). Receipts on 2b8c817 all completed exit 0 unchanged: tests 21b1a498-5bcc-4f89-959f-b3623d2bb82d, browser 3344672a-a8e5-4f53-bb39-96a4463b7c14, mobile aad59795-403e-4c4f-a119-8610a03f914d (first mobile attempt 57dfd1dc failed execution_failed with no receipt). Subagent reviews hit 503 twice; review done directly. Release body /worker/state/outbox/round253-release.md, review summary /worker/state/outbox/round253-review-summary.txt.

**Round 252 is released to PR #89 (release 4bac1448-a20e-483d-8e7c-d4f82a364ec9, phase pull_request, head dbe00e8a41f20236c42ac93ad1203d45cf9854a5, approved after my review).** The canopy's rainy-day read — eave drips: src/lanecanopydrops.js (new pure module) seeds 96 beads on the two gutter lines (y 2.806150168756118, x 5.7/14.3, span z -24.4..-18.4, 8 keep-outs, 0 violations); world.js adds one lane-canopy-drips InstancedMesh (per-instance colour hides by density), main.js runs updateDrips(dt), low tier omits it. Evidence on dbe00e8: unit 3152/3152, scripts/test-round252.mjs 10/10 (screenshot round252-lane-canopy-drips.png 527520 B), desktop 468/468, mobile 192/192 (idle-host rerun; probed drip cost ~0.3fps of ~4fps). Receipts all completed exit 0 unchanged, before.head === after.head === dbe00e8: tests c5f675b7-d70d-4256-9f94-58fd6bb47f61, browser ef0efa5b-f89d-4d3b-8b8a-5d39b721c5c8, mobile b9efbec7-aed8-48b9-af2e-ac9f30a346b2. Commits: 8bd15e7 sources, dbe00e8 dist (254 files). Subagent reviews hit 503; review done directly.

**Round 251 is released to PR #89 (release 44789cb7-7d48-404b-9934-d3b26762124d, phase pull_request, head 6b1635c3b6f915ea8cef6d3ab316b26e71b03c51, approved after my review; Pages still serves the 251-file preview, check-pages matches:false).** The market lane gets the visible roof its rain bed (round 247) and HUD pill (round 250) already claim: src/laneceiling.js (new pure module) derives the eave from the tallest fixed thing in the span (bunting dip 2.59 m + 0.3 = 2.89 m underside), lays out two pitched canopy half-planes in the shingle/roofedge frame (yaw ∓π/2, pitch 0.22, eave at x 5.7/14.3, ridge x 10, top-face centre y 3.46915, ridge top 3.93110), a ridge beam, and laneCeilingClear() guard; slab helpers laneCeilingSlabDrop = H·cos(tilt) and laneCeilingEdgeRise = sin(tilt) put the tilted boxes' underside exactly on the eave. world.js: group lane-canopy (lane-canopy-deck-west/east, lane-canopy-ridge, LaneCanopyRoof via propGroups), planes appended to roofPlanes so the existing shingle/trim passes dress it (500 shingles, 12 boards, 4 drips). Evidence: tests/laneceiling 8/8; scripts/test-round251.mjs 8/8 (minY 2.89, maxY 3.931); scripts/test-round2.mjs 468/468 after the fix commit; notes/round251-design.md. Commits: 763cfb0 sources, 60b8cc2 dist, 0d3d39c slab-underside fix + dist b324710, 6b1635c desktop roof-check fix (dist unchanged, digest 7d5446ee). First browser verification on b324710 failed (cc8db735-763b-434f-83e2-8886812f2907, exit 1, unchanged) because round-103/104 desktop checks hard-coded the four z-sloping plaza roofs and had no canopy entry; 6b1635c makes both roof lists axis-aware and re-pins counts (500 shingles, boards 12, drips 4, fascias 4, barges 8). Receipts on 6b1635c all completed exit 0 unchanged, before.head === after.head === head: tests 1746a099-d96e-4a1b-8f76-d742d2cc460f, browser 6d70fc8e-0ab2-49f9-bf3a-8ec864166ac4, mobile a8234433-8a45-449e-9511-56860b416b3e. Subagents 503/429 on the free pool again this round; work done directly. Round 250 released to PR #88 (658822d8). Round 249 released to PR #88 (a8e7ef82).

## Next steps

1. Round 254: pick the next useful chunk (a sound/text gap; split it, launch 2-4 subagents, fall back to direct work if the pool gives 503/429), implement, test, rebuild dist, release via grunt-release.
2. Watch PR #89 for rounds 252/253; run `node scripts/check-pages.mjs` and report deployed only on matches:true (last run: stale, served digest differs from local preview).
3. Never edit any repo file while verifications are queued on the head they must match (even GRUNT_STATUS.md: it invalidates the receipt as unchanged:false).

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

