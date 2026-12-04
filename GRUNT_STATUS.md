## Current task

Round 184 (**The conversations do what they say**) — in progress on `grunt/round184-dialogue-completion` (branched from `cca28fd`). Round 183 is **published as PR #71** (head `cca28fd`). Round 182 is not separately published and needs none: its head `2108b87` is an ancestor of `cca28fd`, so PR #71 already carries its changes.

Round 184 is three small, independent dialogue/journal fixes, each verified in the source before starting:

1. **Mara's door settles the debt.** Mara's `status === 'done'` node (`src/dialogue.js` ~:304) tells an indebted player "Settle it when you can" but never spread `...debtChoices(state)` — so the advice was unpayable at her door. Fix: spread it as the second choice. Debt choice refuses under 4 coins; pays 4 and clears `oswin_debt` otherwise.
2. **Wren repeats the barrel hint.** Wren's `status === 'booked'` node (~:1021) was a dead end (vouch + Leave only). Fix: add a first choice "Where was it again?" → "Barrels. Far wall. Do not make me say it twice." No state change.
3. **The key's journal names its reward.** `QUESTS.key.done` (~:42) said only "brass key back, north gate open" and never named the `oswin_marker` that `returnKey` grants. Fix: append "He vouched for you with Oswin — the trader's marker in your pack is good for one favour." Remove `key` from the round-183 audit test's `leaveAsIs` list and add a focused test walking startKey→pickUpKey→returnKey.

Split into three non-overlapping agents (dialogue.js + dialogue tests; state.js + state tests; scripts/test-round184.mjs + package.json). Each has its own unit proof; the browser check drives the real page for all three.

## Next steps

1. Integrate the three agent results, run `node --test tests/*.test.mjs`, then the focused `node scripts/test-round184.mjs` browser check (one suite at a time).
2. Rebuild dist on a clean tree (`node scripts/build-preview.mjs`), commit sources + dist.
3. Run the full desktop + mobile suites once, then the release flow: `grunt-release verify release tests|browser|mobile`, poll, `prepare`, review, `advance`; if the host blocks (`release_not_advanced`), use the PR-only fallback `publish.json`.
4. Round-182 release remains blocked host-side and is covered by PR #71's history; only revisit if the host needs a distinct receipt at `2108b87`.
