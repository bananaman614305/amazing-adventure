## Current task

**Round 206 close-out: desktop-suite repair done, full desktop suite
re-running.** HEAD is `1ff55c3` on `grunt/round205` (round-206
sources `d31dd07`, ambient-key fix `f43913f`, Cob-aware desktop-suite
repair `4465a80`, smoke harness `e0ba24e`, status checkpoints
`1ff55c3`; dist rebuild `35a3dd4` digest 5df76bdf). Round 206 added the pure cobidle module (13 unit
tests), the Cob NPC entry (procedural fallback only, no
CAST_ASSETS), the `['wren','cob']` ambient pair with a dedicated
`shift_change` script, Cob's idle block on his own node and on Wren's
tail node, and the manifest entry.

The first full desktop run after Cob landed failed 11 checks: the suite
assumed a six-NPC cast, and its `talkToNpc` helper stood the player 1.7
m north of the target and pressed E, which raced Cob's crates line
against Wren's arrears offer. Fixed in `4465a80`: the cast-count check
now expects seven and names the two lane residents (cob, wren); the
modelled-rig, joint-space and eye checks assert over the six modelled
NPCs with Cob recorded as the one deliberate `boxes` fallback; and
`talkToNpc` finds the target's own live interactable inside
TALK_RANGE and runs it, so it opens the intended NPC regardless of who
else stands nearby. Focused round-206 check still 8/8; the new smoke
harness (`scripts/test-round2-smoke.mjs`, hand-run, not in npm test)
opens wren/mara correctly six times in both orders.

The full desktop suite (`npm run test:browser`) passed: 463/463
checks, exit 0, no abort, no failed screenshot (log
`/tmp/desktop-run2.log`). All Cob-aware checks pass: seven NPCs in
the cast with cob and wren the two lane residents, the modelled-rig
count pinning the six modelled plus the one deliberate `boxes`
fallback, and the joint/eye guarantees asserted over the modelled
NPCs only.

Next: run the mobile suite once, then the release flow for the
exact head (the tree must be clean and committed).

## Next steps

1. **Round 206 close-out (in flight)**: the full desktop suite passed
   463/463 (exit 0, no abort). Next: run the mobile suite once
   (`npm run test:mobile`, ~15-20 min), confirm counts, then
   `grunt-release verify release tests|browser|mobile` at the exact
   HEAD (tree must be clean and committed — GRUNT_STATUS.md must be
   committed before the release verify), `prepare --head <HEAD>
   --branch grunt/round205`, `review approve`, and `advance`.
2. **Close out round 205 (in flight)**: release
   `0435c38f-51dd-4fac-b75e-514c098871ba` is queued for
   host verification; when it reads `awaiting_review`, record
   `review` approve at the exact head
   `35c89c11efb5b6377a42f5e783a4fbd46ad9638e` with
   `/worker/state/claude-tmp/round205-review-summary.md`, then
   `advance` and poll `status`. All three exact-head verifications already
   completed (unit tests `481bba4f`, desktop browser
   `cb319482`, mobile `4787e52a` — each exitCode 0, unchanged=true).
3. **Watch the Pages publication**: the live site still serves the
   2026-12-04 build (digest 91d566c4) against the local digest of the
   current main; run `node scripts/check-pages.mjs` and report a round
   deployed only when it returns matches:true for the exact served
   build. Moot/blocked records, do not re-advance: 408c88c6,
   71d1c840, 08f1dc8f, c503557f, 9cbfda45, f1bde81e.
4. **The main.js refusal-surfacing gap** (the refusal regex misses the
   wicks/tally/maps/pipnote refusal texts; unreachable from rendered
   nodes because every chore node's guard matches its `do()`
   precondition) remains a later round's candidate; the second lane
   resident (Cob) is done, so that candidate is now the only one left.
