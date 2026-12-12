## Current task

**Round 198: Wren tells a dark lane the truth.** The keeper-promise opener
claimed "the lane lanterns are burning steady tonight" to anyone holding
Mara's plaza promise, but the lane is lit by a separate errand that sets
`laneEverLit` — a player who never walked it was told the opposite of the
scene. `src/wrenidle.js` now splits the keeper opener into a lit bank and a
dark bank chosen by `laneEverLit` (one rng draw either way, so determinism and
the pinned draw order hold). A new unit test pins the dark promise opener.

Committed on `grunt/round195-keeperpromise`: sources 07c1357, dist 29282ce.
Focused browser check test-round198 **8/8 green**: the live module contract
(lit bank claims a light, dark bank mentions the lane without claiming one,
same seed differs, the lane reply still reads the flag) and the live wiring
through `DIALOGUE.wren.talk` for both states, with the probed save restored.
Desktop suite **463/463 green**; mobile suite **192/192 green** (second
attempt — the first crashed ~30 min in on a TargetClosedError touch event, a
browser/client instability, not a check failure). Unit suite 2687/2687.
Release verification at head 0d484d9: tests ab76b67b, browser 3edec6fb,
mobile b95730b5 — all completed exitCode 0 unchanged. Release
d2c46782 **awaiting_review → ready → pull_request (PR #81)**, self-review
approve recorded. (Two earlier prepare attempts failed inputs_changed because
the GRUNT_STATUS.md edit was uncommitted at prepare time — the release
verifier requires an exactly-clean tree; always commit the checkpoint file
before prepare.)

**Round 197 is released to PR #81** (release 11a3a738, phase pull_request,
host-owned merge). **Publication is still stalled host-side.** The live Pages
site serves the 2026-12-04 build; `node scripts/check-pages.mjs` reports a
different served sourceDigest. Releases 08f1dc8f (PR #80) and c503557f
(PR #79) are blocked/stale_evidence after a re-advance, 9cbfda45 (PR #78) is
release_not_advanced, f1bde81e (PR #77) is stale_evidence. Recorded in
`/worker/state/outbox/needs-supervision.json`. Report deployed only after the
exact-pages check passes.

## Next steps

1. **Collect the mobile suite** (running), then release round 198: run
   `grunt-release verify release tests/browser/mobile` at head 29282ce,
   poll the ids, `prepare` on `grunt/round195-keeperpromise`, self-review,
   record, advance.
2. **Recover the host-side deployment stall.** `node scripts/check-pages.mjs`
   is the exact check (it reports stale: the site serves the 2026-12-04
   build). The host must re-run Pages publication for main and the blocked
   release records must return to deploying. Recover round 191 (`f1bde81e`,
   PR #77) and round 192 (`9cbfda45`, PR #78) from their exact heads with
   correct verification ids; do not re-advance the already-merged
   08f1dc8f/c503557f, and do not retry round 189.
3. **Decide the areas.js:482 "gate closes at dusk" notice** — the cold-standing
   flavour line quotes a rule the lane's dusk-lantern logic does not enforce
   (lanterns burn all night once lit). Truthfulness audit of the other
   burning/light lines (ambient bunting, pipidle wall replies, dusk
   phase announcement) is queued; all the others are either literal banners or
   already flag-guarded.
4. Only report deployed after the exact Pages build is verified via
   `node scripts/check-pages.mjs`. Keep retrying parallel subagents for
   splittable work (the free pool is serving 429s intermittently; capacity,
   not a stop).
