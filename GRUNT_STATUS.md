## Current task

**Round 202: Oswin's idle small talk — sources, dist and focused check
complete; the desktop suite is next.** Oswin the Trader was the last cast
member without an idle block, and the trader every errand runs through. New
pure module `src/oswinidle.js`: the opening reads live state in order (the
debt Oswin is owed outranks the favour he owes, which outranks the lit lane,
which outranks a remembered topic, else the generic trader line); four
choices (The debt / The favour / The lane / What do you sell?) whose replies
read the live perks, flags and pack. A standing `What do you sell?` choice
already lives on every Oswin node, so the wiring drops the idle block's goods
entry via `idleChoices(..., true)` — the goods topic is never remembered and
its recall line never fires, the documented price of not offering the
question twice on one node. Wired into `src/dialogue.js` at all three
terminal nodes (fresh/default, nightlight-done, lanterns-done); Oswin's own
idleRng salt 0x74c14d9b. Unit tests 28 new, dialogue tests 5 new, manifest
updated. Sources 298db25 + the dedupe follow-up 16ead25, dist rebuilt 7d9d7ad.

Verification so far at 7d9d7ad: unit suite **2791/2791**, focused round-202
browser check **14/14** (module totality, fresh node with the deduped menu,
lane topic remembered across two visits, live-debt choice while the perk is
set, lantern-done node keeps the block, screenshot saved at
output/playwright/round202-oswin-idle.png, no page errors). Two defects the
focused check surfaced, both fixed: the standing sell choice duplicated the
idle goods entry on every Oswin node (now deduped), and the first
walk-to stood 2.8 from Oswin, outside TALK_RANGE 2.6 (10.2, -3.2 is the
passing spot). **Release verifications have not been queued yet; the freeze
invariant applies from the moment the first one lands.**

**Round 201: Mara's idle small talk — RELEASED as PR #81.** (Round 200 was
folded into the same PR; see the release records for details.) Trusted
release 1b961d76-464a-4408-a199-571f56877de9 at head 5826f7a: unit
2758/2758, focused 10/10, desktop 463/463, mobile 191/192 locally (one
software-rasterizer fps flake at 0.9fps on Pixel 7 portrait; the gate stays
at fps > 1) with host mobile c6936faa and the release's own
07d81d8d / edfcf578 / 836ac5a3 all passed exit 0 unchanged. Reviewed and
approved, advanced to pull_request — **PR #81
(https://github.com/bananaman614305/amazing-adventure/pull/81)**, phase
pull_request at last check.

## Next steps

1. **Watch PR #81** (round 201, release 1b961d76, head 5826f7a — the PR also
   carries round 200's work as its ancestor). When the host reports the PR
   merged, run `node scripts/check-pages.mjs` against the exact served
   build before reporting round 201 deployed.
2. **Host-side deployment is still stalled.** gh-pages is at b10bff2a
   (2026-12-04) while remote main is at 1e304ed; no Pages deployments since.
   Recorded in /worker/state/outbox/needs-supervision.json.
3. **Round 196 recovery is queued on the host side**: rebased tip b547d1b
   (byte-identical tree to verified eff5a3d) with verifications 8e0663b3 /
   1c5598f3 / 131e8a74; prepare fresh from b547d1b once those verify.
4. **Next round candidate: Oswin's idle block.** Oswin the Trader is the
   only cast member without one: his talk still ends in a fixed
   "Still browsing?" line and three hand-built choices, and his two standing
   debts (oswin_debt, oswin_favour) are facts no idle line ever mentions.
   The wren/pip/halden/mara pattern fits directly: a new src/oswinidle.js
   (live facts: oswin_debt in perks → oswin_favour → lanterns done → lane
   lit → remembered topic → generic), four choices (the debt / the favour /
   the lane / what he sells), wired into the nightlight-done and lanterns-
   done nodes and the fresh/default node in dialogue.js, unit tests, a
   focused round-202 check, and the usual release sequence.
