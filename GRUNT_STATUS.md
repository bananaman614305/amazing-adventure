## Current task

**Round 191 is committed on branch `grunt/round191-controls` at head `1af966a` (round 190 was reported merged upstream, so the mirror is no longer waiting on it).** The work was folded into the real checkout this cycle: `src/controlwording.js` (new pure module), the device-aware hint strip, spoken refusals for the lamp and wick rounds, the spoken journal's "Next:" objective, the fixed Mara/wick wording, and Sable's three corrected terrace-ramp lines. Unit tests are green (804 + 619 + 261 from the chunked run, `playthrough`/`reachability` rerunning), `npm run release:manifest` regenerated, and sources are committed; `dist/` and the browser/mobile verifications are the remaining steps before the release channel.

Round 190 makes the quest tracker say what to do next (a per-step objective line in `src/objective.js`) and gives a use key pressed with nothing in reach a spoken answer (`useMissed`) instead of a silent no-op. Its release reached `pull_request` with PR #76 after a recorded approve review and three trusted verifications at `6ffdc279…` (tests `8c8bbc2e`, browser `7e4c75c5`, mobile `8f69d14a`; mobile needed four attempts — `execution_failed` three times with no receipt).

The tracker's empty state now shows a next move instead of "No quests yet": the fresh-start invitation, or the free-play line when the spine is closed. Each open quest carries its own objective sentence under the journal prose. A use key with no interactable in reach names the nearest out-of-range NPC and says to walk closer, so a miss never looks like a broken control. `nearestNPCOutsideTalkRange` returns the NEAREST such NPC, not the first in array order.

`npm run test:round190` passes 7/7. Its first runs caught three real issues, all fixed: (1) the tracker never rendered the closed-spine free-play line because a done quest still has entries — fixed by rendering a free-play paragraph when no quest is active; (2) the round's own browser checks dispatched synthetic keydowns that never reach the handler under pointer lock — switched to `page.keyboard.press`; (3) the checks expected the unreachable "nothing close enough" branch, which needs every NPC in talk range — the reachable branch always names the nearest NPC, so the checks assert that.

`dist/` is rebuilt (digest `41bd7acb`) and committed at head `dbb2249`.

Round 190's release checks at head `efc279b`: the trusted `tests` verification `4d56492f` completed exit 0, `unchanged: true` at that exact head; `browser` `38a5672e` and `mobile` `41db95dd` are queued with the host and were still `queued` at the last poll. A local `npm run test:browser` was started earlier but the harness buffered its output and the run was stopped rather than left running blind; the trusted browser/mobile verifications are the release evidence. Round 189's release `701c1eb6` (PR #75 at head `63eb48e`) is **blocked / stale_evidence**: its review could not be recorded (`review_not_recorded`, three attempts) and the last `advance` marked it stale because the working checkout now sits on the round-190 branch (clean, but at a different head). It is not reportable as deployed.

## Next steps

1. Finish round 191: confirm the `/tmp`-based unit re-run of `playthrough`/`reachability`, rebuild `dist/` on the clean committed tree (`node scripts/build-preview.mjs`), commit it, then run `npm run test:round191` plus the desktop browser suite and mobile suite once. Record the screenshots as evidence (byte size only; no visual inspection claimed).
2. Then start round 191's verification/release cycle: `grunt-release verify release tests|browser|mobile` on the exact head, poll the receipts (do not retry `execution_failed` more than needed; `unchanged: true` at the exact head is the receipt to keep), `grunt-release prepare`, record the approve review with `grunt-release review`, and `advance`.
3. Round 191 content recap: new pure `src/controlwording.js` (device-correct use key, hidden E-strip on touch, device-correct guided-travel stop line), refused chore messages now spoken, the false "north side of the fountain" wording fixed, the spoken journal carrying each open step's "Next:" objective, and Sable's three terrace-ramp lines corrected to the real geometry.
4. Do not retry round 189's release; it is superseded and blocked/stale. If the host refuses a review record again, record the exact error in `needs-supervision.json`.
5. The Playwright/browser suite emits no streaming output on this host on a normal (non-error) exit, so a "silent" run is not proof of failure; run it in the background and read the exit code plus its printed PASS/FAIL lines from its log, never interrupt it.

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
