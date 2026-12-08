## Current task

**Round 190 is released to the trusted channel and awaiting the host's PR/Pages step; round 191 is built, unit- and browser-tested in a mirror checkout and waiting for round 190 to land.** Round 190 makes the quest tracker say what to do next (a per-step objective line in `src/objective.js`) and gives a use key pressed with nothing in reach a spoken answer (`useMissed`) instead of a silent no-op.

Round 190 release `96c99071-cd98-4b66-b785-77cb4094c388` at head `6ffdc279…` (branch `grunt/round190-objective`) reached `ready` after a recorded approve review. Its three trusted verifications all completed exit 0, `unchanged: true`, at that exact head: tests `8c8bbc2e`, browser `7e4c75c5`, mobile `8f69d14a`. Mobile needed four attempts (`execution_failed` three times, a host-side failure with no receipt) before a real run landed; the earlier ids `41db95dd`/`ee55c215`/`9b4c245c`/`ef5ae9f3` record those failures. Deployment is not yet confirmed; check the release's next phase and the exact Pages build before calling it deployed.

The tracker's empty state now shows a next move instead of "No quests yet": the fresh-start invitation, or the free-play line when the spine is closed. Each open quest carries its own objective sentence under the journal prose. A use key with no interactable in reach names the nearest out-of-range NPC and says to walk closer, so a miss never looks like a broken control. `nearestNPCOutsideTalkRange` returns the NEAREST such NPC, not the first in array order.

`npm run test:round190` passes 7/7. Its first runs caught three real issues, all fixed: (1) the tracker never rendered the closed-spine free-play line because a done quest still has entries — fixed by rendering a free-play paragraph when no quest is active; (2) the round's own browser checks dispatched synthetic keydowns that never reach the handler under pointer lock — switched to `page.keyboard.press`; (3) the checks expected the unreachable "nothing close enough" branch, which needs every NPC in talk range — the reachable branch always names the nearest NPC, so the checks assert that.

`dist/` is rebuilt (digest `41bd7acb`) and committed at head `dbb2249`.

Round 190's release checks at head `efc279b`: the trusted `tests` verification `4d56492f` completed exit 0, `unchanged: true` at that exact head; `browser` `38a5672e` and `mobile` `41db95dd` are queued with the host and were still `queued` at the last poll. A local `npm run test:browser` was started earlier but the harness buffered its output and the run was stopped rather than left running blind; the trusted browser/mobile verifications are the release evidence. Round 189's release `701c1eb6` (PR #75 at head `63eb48e`) is **blocked / stale_evidence**: its review could not be recorded (`review_not_recorded`, three attempts) and the last `advance` marked it stale because the working checkout now sits on the round-190 branch (clean, but at a different head). It is not reportable as deployed.

## Next steps

1. Poll release `96c99071` until the host reports the PR/merge/Pages step; verify the exact Pages build before calling round 190 deployed. Keep the checkout at `6ffdc27` until then.
2. Round 191 is complete and tested in the mirror checkout `/worker/state/game-r191` (a full copy of the `6ffdc27` tree plus the round-191 patch, git-initialised; its unit and browser runs are the evidence). Once round 190's release no longer needs `6ffdc27`, copy its changed files into the real checkout, rebuild `dist/`, commit, and run its own verification round.
3. Round 191 content: new pure `src/controlwording.js` (device-correct use key, hidden E-strip on touch, device-correct guided-travel stop line), refused chore messages now spoken, the false "north side of the fountain" wording fixed, and the spoken journal carrying each open step's "Next:" objective.
4. Do not retry round 189's release; it is superseded and blocked/stale. If the host refuses a review record again, record the exact error in `needs-supervision.json`.

## Decisions this round

- **The objective module owns the tracker's sentence, not the journal.** The journal narrates what happened; `src/objective.js` says what to do next. A unit test walks `QUESTS` and fails if any step id lacks a line, so guidance cannot silently go missing.
- **Use the live NPC list in browser expectations, never a copy.** The round-190 checks recompute the nearest NPC from `api.npcs` inside the page, so the expected sentence cannot drift from the running game.
- **Totality guards live in the function body, not the parameter list.** A destructured default only covers `undefined`, not `null`; `objectiveLine` and `useMissed` read through a guard so junk of any shape yields the fresh-start line, never a throw.
- **Honesty before lore, again.** The tracker's objective sentences drop location claims ("at the north gate") that Halden's routine does not keep; the compass already reports his live position, so the sentence names the person and no invented spot.
- **A browser check caught a real bug.** Pip's idle opening text was computed and thrown away in round 189; in round 190 the closed-spine free-play line was unreachable because a done quest still has entries. Both are fixed and covered.
## Round 191 decisions (parked in the mirror until round 190 deploys)

- **One module decides the device wording.** `src/controlwording.js` is the single copy of "press E vs tap Use" and of the travel stop line; `objective.js` imports `useAction` from it rather than keeping a second copy that can drift.
- **Touch hides the strip every frame, not once.** `refreshHint` now asks the device rather than only being hidden at touch entry, which is what let round 170's one-time hide be undone on the next frame.
- **A refused chore is announced, not only toasted.** `toast` alone is invisible to a screen reader; the two chore paths now announce the message whether or not the state changed.
- **Wording fixes are asserted by exact sentence.** The tests check "by the fountain" and reject "north" rather than only checking that a line exists.
