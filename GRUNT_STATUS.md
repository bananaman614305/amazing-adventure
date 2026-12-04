## Current task

Round 182 (**The fourth map's pay, visible and proven**) is complete at head `f599dd8` on `grunt/round182-map-paid`. Round 181 and 180 are deployed at the same URL.

- **The journal now names the pay.** The maps quest's `done` entry ends with a pay clause — "Two coins and the Keepers' thanks is not a lot of money, but it is a promise kept." — matching the voice ledger ("collected the reward") and nightlight ("He paid, and he remembers.") already use. The two original sentences are untouched (append, not rewrite). This lives in `src/state.js`, not `mapjournal.js`: the counter is deliberately 'started'-only, so the pay is a closing fact in the quest's own done text, like the other paid quests.
- **The paid path is browser-proven across a reload.** `scripts/test-round182.mjs` (17/17): round 177 hands in and pays but never reloads after paying; round 179 reloads mid-errand but never pays. This drives terrace → accept → all four readings through the real frame loop (including the night→dawn edge) → hand in via Sable's menu → save → reload → continue, asserting the paid state (coins, standing, mapsPaid, done, all four readings) survives.
- **The pay-once guard is structural.** Once done, Sable's menu drops the hand-in choice, so a second payment is unreachable through dialogue; `finishMaps`' `mapsPaid` flag refusing direct calls is pinned by round 177.
- **Design note** at `/worker/state/outbox/round182-design.md`; includes the reminder that the payoff sentence is static text that must change if MAPS_REWARD ever does.

Checks: full unit suite **2504/2504** (incl. preview digest match after dist rebuild); round-182 browser **17/17**; dist rebuilt and committed on a clean tree. Release verifications (tests/browser/mobile) are being queued at `f599dd8`.

## Next steps

1. Drive the round-182 release: queue `grunt-release verify release tests|browser|mobile` on the frozen clean tree at `f599dd8`, poll to completed/exit 0/unchanged, `prepare`, self-review, `advance` (one stage per call) until deployed, checking the exact Pages build.
2. While the host processes the release, no repo edits (the release head is frozen).
3. Next round candidate: the design note's "remaining surfaces" audit — wicks and tally chores also have pay that no journal surface names, and the seventh spine quest (which one?) may have the same gap; sweep all ten quests for done-texts that never mention their reward and decide which deserve a pay clause in the same voice.
