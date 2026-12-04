## Current task

Round 181 (**One wording for every fourth-map owed list**) is complete at head `d07ad36d172db457f335dd02e6e9645c69f19946` on `grunt/round181-shared-wording`, and is **deployed**. Round 180's release was already deployed at the same URL.

- **The drift fixed.** Sable's spoken reminder and the `drawMaps` refusal now name the owed readings with `joinList`, like the terrace hint, the recording toast and the journal. Every owed-list surface in the game is worded identically.
- **The regression test.** A cross-surface unit test fails on the old comma-only wording (stash-checked: 2 dialogue + 1 fourthmap failures), so the drift cannot silently return.
- **Round-181 browser check 8/8** (`scripts/test-round181.mjs`): takes the errand through Sable's menu in the shipped page, records night then day through the frame loop, and checks Sable's reminder, the journal line and the `drawMaps` refusal all say "the dusk and dawn readings", none "dusk, dawn".
- **Checks**: full unit suite 2503/2503; round-181 browser check 8/8; release verifications (tests/browser/mobile) all completed exit 0 unchanged on head d07ad36. Release id 55ea49a5-79db-4b49-9024-8b35cf029922, PR #70, mergeCommit 3eff158, pagesCommit b10bff2, deployed at https://bananaman614305.github.io/amazing-adventure/.

## Next steps

1. Round 182 candidate: a fourth-map end-to-end browser check that takes the errand from accepted to paid across a reload, covering the reward path no browser suite reaches yet; also draft (outbox only) the design for a journal "map finished" line that reports the reward once.
2. While the host processes the deployed release, no repo edits are allowed (the release head is frozen); any new work starts a new grunt/* branch after confirming the tree is clean at the deployed head.
