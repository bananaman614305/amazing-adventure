## Current task

**Round 216 RELEASED (PR #84); round 217 committed, browser check green — desktop/mobile suites next.**
Round 216 (Oswin's six standing greetings) is filed: verification
receipts completed exit 0, unchanged, against clean HEAD 12cb8c7 —
tests 6c34cf21-0bdd-41e2-8802-952b012edee7,
browser b9e2fc57-64cd-498b-9c16-7d2543afe8f1, mobile
e883aef4-f6da-4031-9b07-9084bc4b628d. Release 17e97761-2acd-4755-8633-2072ef0a7c7c
approved, phase pull_request (PR #84, unmerged). Local evidence:
unit 2940/2940, desktop 468/468, mobile 192/192, round-216 browser
check 7/7. Release body
/worker/state/outbox/round216-release.md; review summary
/worker/state/outbox/round216-review-summary.txt.
**Round 217 committed (7ad876f sources, f0b957d dist).** The C /
touch-Describe summary reports area, gate, interactable, coins, pack,
favours and standing and now the hour and phase. New pure module
src/timeannounce.js exporting timeSentence(seconds, { laneLit }) —
"It is 18:40 and the plaza is in Dusk." / laneLit at dusk/night:
"It is 18:40 and the lane lanterns are burning." / day plain — total
on junk; describeState(state, areaId, interactable, clockSeconds?)
appends it before standingSummary; the three main.js call sites
pass clockSeconds and api.timeSentence() is added for the browser
check. Full unit suite 2959/2959 pass. Round-217 browser check
rewritten to read the clock and call describe() in one synchronous turn
(modules loaded once into window.__r217) and to dispatch KeyC on
document, reading srAlertText(): PASS 9/9 (log /tmp/browser-round217d.log).
Sources unchanged since f0b957d and dist/src verified byte-identical;
dist/preview.json is committed-clean (workingTreeClean true). Next:
commit the fixed check + checkpoint, run desktop + mobile suites once
each, then file the release. Rejected: Sable/Wren refusal rule
(all-or-nothing refusalNode would strand quest-critical NPCs); ledger
clues (already wired via ledgerclues.js recoverViaDeduction).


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

1. Round 217 (in flight): time-aware describe key. Sources (7ad876f),
   dist (f0b957d), unit 2959/2959 and round-217 browser check 9/9 are
   green; commit the fixed scripts/test-round217.mjs + this checkpoint,
   then run desktop (`npm run test:browser`, ~5-10 min) and mobile
   (`npm run test:mobile`, ~15-20 min) once each with a long timeout,
   one at a time. Then queue `grunt-release verify release
   tests/browser/mobile` on the clean HEAD, poll receipts, prepare
   with the three ids (body /worker/state/outbox/round217-release.md,
   review summary /worker/state/outbox/round217-review-summary.txt),
   review, advance.
2. Poll the open pull_request records — round-216 17e97761
   (PR #84), round-212 9f55f3ad, round-215 1d9409c6, round-211
   0ba6a1fe, rounds 208-210 fa3d386e/c416262a/3feece57 (PR #83) —
   until the host merges and deploys. Do not re-advance the moot
   records (0435c38f, 408c88c6, 71d1c840). After each merge run
   `node scripts/check-pages.mjs` — report deployed only on
   matches:true for the exact served build.
3. needs-supervision.json is stale (2026-12-15): Pages deployment
   is the host's item; the local side is to keep filing clean,
   fully-verified releases so the host has something mergeable.
