## Current task

**Round 206: Wren's lane neighbour (Cob) is fully implemented, committed,
locally verified, dist rebuilt.** HEAD is `f43913f` on
`grunt/round205` (round-206 sources `d31dd07`, ambient-key fix commit
`f43913f`, check fix commits `60860d8`, `193f890`, dist rebuild
`764465f`). The round adds the pure cobidle module (13 unit tests),
the Cob NPC data entry (procedural fallback only), the `['wren','cob']`
ambient pair with a dedicated `shift_change` script, Cob's idle block
on his own dialogue node and on Wren's tail node, the dialogue/faction
wiring and manifest entry (`src/cobidle.js` in REQUIRED_FILES,
release-manifest regenerated). All 15 NPC pair distances were checked
first: no configured pair was ever within AMBIENT_RANGE (4.5 m), and
Wren was 20.8 m from her nearest neighbour, so no exchange could ever
stage.

Local evidence: unit 2853/2853, focused round-206 browser check
8/8 (cob in scene graph, cob within 4.5 m of wren at dusk, ambient
environment handle, chooseAmbientPair selects the wren/cob
shift_change pair via the served src/ambient.js, the wren/cob exchange
builds the shift_change lines, Cob's idle choices reachable through
real dialogue), dist rebuilt (240 files) and committed. A wiring bug
found in self-review was fixed: buildExchange now honours the pair's
key, so the wren/cob exchange uses shift_change instead of the shared
ladder's default lines.

Host verifications at head `f43913f...` are pending: the desktop and
mobile browser suites (run once per round) and the trusted release
flow for this head.

The round-205 close-out stands: release
`0435c38f-51dd-4fac-b75e-514c098871ba` is blocked on host verification;
when it reads `awaiting_review`, record `review` approve at the exact
head `35c89c11efb5b6377a42f5e783a4fbd46ad9638e` with
`/worker/state/claude-tmp/round205-review-summary.md`, then
`advance` and poll `status`.

## Next steps

1. **Round 206 close-out, in flight**: the desktop and mobile browser suites
   have not yet been run for head `f43913f` (a full desktop run is in
   progress now). Run them once, confirm counts, then
   `grunt-release verify release tests|browser|mobile` at the exact head,
   `prepare --head SHA --branch grunt/round205`, `review approve`, and
   `advance`.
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
