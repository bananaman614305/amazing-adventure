## Current task

**Round 206 released: PR #83 opened by the trusted channel.** HEAD is
`2449aac` on `grunt/round205` (round-206 sources `d31dd07`, ambient-key
fix `f43913f`, Cob-aware desktop-suite repair `4465a80`, smoke harness
`e0ba24e`, status checkpoints `1ff55c3`, desktop-suite-green checkpoint
`2449aac`; dist rebuild `35a3dd4` digest 5df76bdf). Round 206 added the
pure cobidle module (13 unit tests), the Cob NPC entry (procedural
fallback only, no CAST_ASSETS), the `['wren','cob']` ambient pair with a
dedicated `shift_change` script, Cob's idle block on his own node and on
Wren's tail node, and the manifest entry.

The first full desktop run after Cob landed failed 11 checks: the suite
assumed a six-NPC cast, and its `talkToNpc` helper stood the player 1.7
m north of the target and pressed E, which raced Cob's crates line
against Wren's arrears offer. Fixed in `4465a80`: the cast-count check
now expects seven and names the two lane residents (cob, wren); the
modelled-rig, joint-space and eye checks assert over the six modelled
NPCs with Cob recorded as the one deliberate `boxes` fallback; and
`talkToNpc` finds the target's own live interactable inside TALK_RANGE
and runs it, so it opens the intended NPC regardless of who else stands
nearby. The smoke harness (`scripts/test-round2-smoke.mjs`, hand-run,
not in npm test) opens wren/mara correctly six times in both orders.

Local suites before release: full desktop `npm run test:browser` 463/463
(exit 0, no abort, no failed screenshot, log `/tmp/desktop-run2.log`);
full mobile `npm run test:mobile` 192/192 (exit 0). Release
`7ba48b3b-1dc9-4894-a6ca-dd8f0f3ed53e` at head `2449aac` advanced
`awaiting_review` -> `ready` -> `pull_request` (PR #83,
https://github.com/bananaman614305/amazing-adventure/pull/83). All three
exact-head verifications completed exitCode 0, unchanged:true: tests
`0e365285-9d95-40b4-8922-c530029eaf27`, browser
`37fd09f5-40e7-4c85-90b6-978f60cadb37`, mobile
`6f05381f-aabf-42a0-a848-0c261751fad2`. Review recorded approve at
`2449aac` with `/worker/state/claude-tmp/round206-review-summary.md`.

Two earlier verifications failed with `inputs_changed` (browser
`8b09ee59-a92c-457b-8ad1-7b7fb9ab0a5d`, mobile
`bf5e23aa-2a22-4895-abae-f2b834737427`): a transient GRUNT_STATUS.md
edit dirtied the tree while the host ran them. The edit was reverted to
the clean `2449aac` tree and both were re-queued; the re-queued checks
completed exitCode 0, unchanged:true.

## Next steps

1. **Round 206 publication (in flight)**: release
   `7ba48b3b-1dc9-4894-a6ca-dd8f0f3ed53e` is at `pull_request` (PR #83);
   poll `grunt-release status 7ba48b3b-1dc9-4894-a6ca-dd8f0f3ed53e` for
   merge/deployment, and run `node scripts/check-pages.mjs` — report a
   round deployed only when it returns matches:true for the exact served
   build (the live site currently serves the 2026-12-04 build digest
   91d566c4 against the local preview digest 5df76bdf, matches:false).
2. **Close out round 205 (blocked host gate)**: release
   `0435c38f-51dd-4fac-b75e-514c098871ba` at head `35c89c11` reads
   `phase:"blocked", reason:"verification_required"`; it cannot be
   reviewed or advanced from the shell. Moot/blocked records, do not
   re-advance: 408c88c6, 71d1c840, 08f1dc8f, c503557f, 9cbfda45,
   f1bde81e.
3. **Next round candidate**: the main.js refusal-surfacing gap (the
   refusal regex misses the wicks/tally/maps/pipnote refusal texts;
   unreachable from rendered nodes because every chore node's guard
   matches its `do()` precondition). The second lane resident (Cob) is
   done, so that candidate is now the only one left.
