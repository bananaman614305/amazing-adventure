## Current task

Round 184 (**The conversations do what they say**) — complete, verified, committed at `6f82dbc` on `grunt/round184-dialogue-completion`. Trusted release `7c02941e-65dd-4cbf-b45e-90fc229c7dee` came back `blocked / release_not_advanced` ("Publication requires a clean, fully committed project containing the current base") even though the tree is clean and `origin/main` (`9ac0a43`) is an ancestor of HEAD — the same host-side gate that blocked round 182. Falling back to the PR-only channel, stacked on round 183's open PR branch.

Three fixes, each a place where the UI told the player something it would not let them act on:

1. **Mara's door settles the debt.** Her done node spreads `...debtChoices(state, 'mara')`; `settleDebtChoice` takes a `via` so the light-purse refusal is spoken by whoever holds the conversation (Mara has her own line, Oswin keeps his). No new keyed state: reachability stays 275386, 0 dead ends.
2. **Wren repeats the barrel hint.** The `booked` node leads with "Where was it again?" → the exact barrel reply, no state change.
3. **The key's journal names its reward.** `QUESTS.key.done` names the trader's marker and its one favour; `key` left the round-183 audit's `leaveAsIs`, replaced by a start → pick up → return test.

Verified: unit **2517/2517**; focused round-184 browser check **16/16**; desktop **463/463**; mobile **184/184**; trusted receipts tests `4afd8bf3`, browser `b27d8504`, mobile `102c6fc8` all completed exit 0, unchanged at `6f82dbc`. dist rebuilt on a clean tree and committed.

## Next steps

1. **Pending publish:** `/worker/state/outbox/publish.json` is written for head `49fd5cd` on `grunt/round184-dialogue-completion`, based on `grunt/round183-quest-pay-voice` (PR #71, head `cca28fd`). The turn ended with that commit checked out and clean so the supervisor can push and open the PR. Read `/worker/state/outbox/publish-result.json` next cycle; if it reports a conflict, rebase onto `main` and re-run the checks.
2. **Round 185 — the journal names the favours it grants.** Surveys confirmed three done texts still hide a real consequence: `ledger` cover grants `oswin_favour` and names no perk (and the perk is invisible in every HUD surface — only ambient chatter reads it); `toll` collected sets `dues_paid`, which unlocks Wren's ledger quest regardless of standing, without saying so; `cheer` grants `pip_ribbon` while the done text never names it. Fix: name each in the done text, remove all three from `leaveAsIs`, add a quest-walk test per branch, and keep the round-183 audit enforcing them.
3. Round 186 candidate: `oswin_favour` has no spend action anywhere — either give it one (a small Oswin choice) or stop describing it as a debt ("owes you a favour he will not enjoy repaying") in `epilogue.js:40` and `state.js:72/76`, so the player is not promised a token they can never use.
