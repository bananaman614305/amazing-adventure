## Current task

**Round 200: Halden's idle small talk — RELEASED as PR #81.** New pure module
`src/haldenidle.js` returns `{ changed, node }` with `node = { speaker, text,
choices }`; the opening reads live quest state in order (key in the pack with
quest 'found'/'none' → open gate 'done' → remembered topic other than 'gate'
→ generic guard line); four choices (The gate / The tally / The toll / The
walls) whose replies read live quest rows. Self-review found and fixed two
defects (toll reply read the collapsed status instead of
state.outcomes.toll; 'found' without the key in the pack was a pack witness)
plus a wiring gap (idle block now on the done node too). Source commit 72681ed.
Trusted release e40dca73-0fd4-49a2-a20f-05db0e505df8: unit 2722/2722, focused
browser check 9/9, desktop 463/463, mobile 192/192; reviewed and approved,
advanced to phase pull_request — **PR #81
(https://github.com/bananaman614305/amazing-adventure/pull/81)**, phase
pull_request at last check. Mobile verification history: d170b7cd failed with
host `execution_failed` (queued while my own mobile run was in flight — two
headless Chromes on one host, no receipt) and was re-queued as 2c9b804d,
which completed exit 0 unchanged.

**Round 201: Mara's idle small talk — RELEASED as PR #81.** Mara the Keeper
is the NPC most players come back to (the wick round, the promise, the
arrears all pass through her door) and the last cast member whose every line
was the current errand. New pure module `src/maraidle.js`: an opening that
reads live state in order (keeper_promise in the pack → settled arrears read
from state.outcomes.arrears → lit lanterns → remembered topic no live fact
covers → generic/back-again line), plus four choices (The lanterns / The
arrears / The wicks / The fountain) whose replies read the live quest rows.
Total: malformed quests/memory/outcomes read as no fact, hostile getters and
a null/throwing rng fall back to deterministic lines, an inherited lastTopic
key is not a remembered topic. Wired into `src/dialogue.js` on every
terminal node: the fresh/default node (which now owns its opening text, with
standingGreeting appended), the done node, and the arrears-delivered node;
mid-errand steer nodes (lanterns started, oil in hand) keep the block out of
the way. Mara gets her own idleRng salt (0x1b873593). Sources committed
bd1e141 (amended to drop a mistaken trailer), dist rebuilt and committed
9b69d9f. **One real defect found by the mobile suite, fixed in
scripts/test-mobile.mjs (committed e6ff430): at 200% text Mara's fresh node
has seven choices, so the dialogue overflows and the check's own "scroll to
bottom before measuring" made the first option unreachable-by-scroll. The
check now measures the first option at the top and the last after scrolling,
and requires the overflow path to be scrollable — a stronger proof, not a
weaker one.** Trusted release 1b961d76-464a-4408-a199-571f56877de9 at head
5826f7a: unit 2758/2758, focused 10/10, desktop 463/463, mobile 191/192
(the one local mobile failure is a software-rasterizer fps flake at 0.9fps
on Pixel 7 portrait; the gate stays at fps > 1). Host mobile verification
c6936faa passed exit 0 unchanged; the release's own tests/browser/mobile
verifications (07d81d8d / edfcf578 / 836ac5a3) all passed exit 0 unchanged.
Reviewed and approved, advanced to pull_request — **PR #81
(https://github.com/bananaman614305/amazing-adventure/pull/81)**, phase
pull_request at last check. The host maps one PR per branch, so PR #81
carries the full round-201 tree (head 5826f7a, a descendant of round 200's
72681ed); round 200's release e40dca73 points at the same PR number. Mobile
verification history for this round: 96ff2b69 inputs_changed (my amend
mid-queue), 39380e4c execution_failed (host runner never ran), 7f8e9095
inputs_changed on a provably clean tree (host runner clock ahead of this
host's), 785eb06a inputs_changed on a genuine mid-queue commit (my
mistake, freeze invariant broken), c6936faa clean pass.

**Mobile re-run at e6ff430: 191/192.** The reachability check now passes on
all four profiles, and the single failure is `Pixel 7 (portrait): renders
above 1fps — 0.9fps`, a software-rasterizer speed flake on this no-GPU host,
unrelated to the change (the round-200 mobile verification passed the same
gate at this head). The gate stays at `fps > 1`; not re-running locally.

**Host mobile re-queue history for round 201:** three failures, all host-side,
none a test failure. 96ff2b69 `inputs_changed` (my amend moved the head mid-
queue at 910c01a; artifacts identical), 39380e4c `execution_failed` (host
runner never executed; no before/after captured), 7f8e9095 `inputs_changed`
again — this time with the tree provably clean and unmoved: its before/after
captures bracket commit ec96b19 (18:44:44) and it verified while HEAD was
ec96b19 with nothing local running; its completedAt (18:37:58) is eight
minutes *before* HEAD's own timestamp, which no local clock can produce, so
the host runner's clock is ahead of this host's by more than the verification
runtime. The round-200 pattern says this class of failure clears when the
host runner's clock is back in step; until then each re-queue is a fresh roll
of the same dice. Current re-queue: **785eb06a-c0f9-4b2c-8f09-
8ecfd2de04b5** at head ec96b19 — failed `inputs_changed` for the *genuine*
reason: I committed 6de6bbd (18:46:28) after queueing it, breaking my own
freeze invariant, and its completedAt (18:59:38) sits after both heads with
nothing local running. That one is on me. Current re-queue:
**b2b40b3d-0f57-4e1c-9c30-3b76b8912d41** at head 6de6bbd, tree frozen.

**Queue state for round 201:** host `tests` 6631fe2f-7d35-403f-9827-178ea75c7efc
completed exit 0 unchanged; host `browser` 6fbb7924-f7fd-45b1-a8b6-d5de2f3964ed
completed exit 0 unchanged. Host `mobile` 96ff2b69-bfaf-4dab-adf3-89cb918e563e
**FAILED with code inputs_changed, exit 0**: the verification captured
"before" at head 5ba3b7e and "after" at 910c01a — one of my checkpoint amend
commits landed while it was queued. Artifacts and the tree are byte-identical
(artifactDigest and every artifact path match; only GRUNT_STATUS.md text
changed), so this is the same host-side race as round 200's d170b7cd, not a
test failure. **Mobile is re-queued at the restored head 5ba3b7e; the monitor
polls for any `completed` mobile verification and no commit or amend may land
while one is in flight.** Subagent capacity: both round-201 subagents (round
check drafter, code review) failed with HTTP 429 again; the review and the
check were done inline instead. Self-review of the round-201 diff was done
inline too: nothing else found; the old default text survives as the block's
generic line, so the fresh-game greeting and the /lanterns look low/ hook are
unchanged.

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
