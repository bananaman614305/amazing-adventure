## Current task

Round 184 (**The conversations do what they say**) — implemented and committed on `grunt/round184-dialogue-completion`; sources at `73c53cf`, dist rebuilt and committed at `925be02`. Round 183 is **published as PR #71** (head `cca28fd`). Round 182 needs no separate publish: its head `2108b87` is an ancestor of `cca28fd`, so PR #71 already carries it.

Three small dialogue/journal fixes, each a place where the UI told the player something it would not let them act on:

1. **Mara's door settles the debt.** Her done node now spreads `...debtChoices(state, 'mara')`; `settleDebtChoice` takes a `via` so the light-purse refusal is spoken by whoever holds the conversation (Mara: "Four coins. He can wait a while yet — but not forever." / Oswin keeps his own line). No new keyed state, so the reachability pin stays 275386.
2. **Wren repeats the barrel hint.** The `booked` node leads with "Where was it again?" → the exact barrel reply, no state change.
3. **The key's journal names its reward.** `QUESTS.key.done` now names the `oswin_marker` and the one favour; `key` left the round-183 audit's `leaveAsIs`, with a focused quest-walk test replacing it.

Evidence: unit suite **2517/2517 pass**; focused `scripts/test-round184.mjs` **16/16 pass** in the real booted page (Mara 9→5 coins, Mara-voice and Oswin-voice refusals, Wren labels + exact reply, key clause in both the module view and the post-reload DOM, screenshot 737353 bytes, no page errors); reachability 9/9 at explored 275386, 0 dead ends; **desktop browser 463/463**; **mobile 184/184** (4 phone profiles). dist rebuilt on a clean tree at `73c53cf` and committed at `925be02`.

## Next steps

1. Release round 184 through the trusted channel at the checkpoint head: `grunt-release verify release tests|browser|mobile`, poll each id, `prepare`, review, `advance`. Any post-prepare commit invalidates the receipts.
2. If the host blocks the release (`release_not_advanced` or no channel), write the PR-only fallback `/worker/state/outbox/publish.json` and end the turn for the supervisor to push.
3. Round 185 candidate (already surveyed, evidence in the round-184 survey results): the journal still hides granted favours — `ledger` cover branch grants `oswin_favour` and names no perk; `toll` collected branch sets the `dues_paid` unlock without saying so; `cheer` grants `pip_ribbon` while the done text never names it. Name each in the done text, drop them from `leaveAsIs`, and add a quest-walk test per branch.
