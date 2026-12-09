## Current task

**Round 191 is committed on branch `grunt/round191-controls` at head `3334e86` (sources + `dist/`) and queued with the trusted channel.** `src/controlwording.js` (new pure module) owns the device wording; the hint strip is device-aware, lamp/wick refusals are spoken, the spoken journal says each open step's "Next:", the false Mara-north wording is gone, and Sable's three ramp lines match `terrain.js`. All 140 unit files pass (including `playthrough` 14/14 and `reachability` 11/11 to completion), `npm run test:round191` is 9/9 in headless Chrome, manifest regenerated (230 files), `dist/` rebuilt and committed (build digest recorded in `dist/preview.json`).

Round 191 verification ids queued at `3334e86`: tests `ab8769d4-965f-44ab-a048-6a2b76699a61`, browser `8fbd04a9-8168-47c1-8e1b-97686f2a2f07`, mobile `141aee0f-5bfe-45ef-bfc1-6dea7f07808a`. All three were `queued` at the last poll; poll `verify-status`/`verify-result` and only `prepare` with completed receipts that are `unchanged: true` at exactly `3334e86`. Release body and review summary are written at `/worker/state/outbox/round191-release.md` and `round191-review.md`.

Round 190 makes the quest tracker say what to do next (a per-step objective line in `src/objective.js`) and gives a use key pressed with nothing in reach a spoken answer (`useMissed`) instead of a silent no-op. Its release reached `pull_request` with PR #76 after a recorded approve review and three trusted verifications at `6ffdc279…` (tests `8c8bbc2e`, browser `7e4c75c5`, mobile `8f69d14a`; mobile needed four attempts — `execution_failed` three times with no receipt).

The tracker's empty state now shows a next move instead of "No quests yet": the fresh-start invitation, or the free-play line when the spine is closed. Each open quest carries its own objective sentence under the journal prose. A use key with no interactable in reach names the nearest out-of-range NPC and says to walk closer, so a miss never looks like a broken control. `nearestNPCOutsideTalkRange` returns the NEAREST such NPC, not the first in array order.

`npm run test:round190` passes 7/7. Its first runs caught three real issues, all fixed: (1) the tracker never rendered the closed-spine free-play line because a done quest still has entries — fixed by rendering a free-play paragraph when no quest is active; (2) the round's own browser checks dispatched synthetic keydowns that never reach the handler under pointer lock — switched to `page.keyboard.press`; (3) the checks expected the unreachable "nothing close enough" branch, which needs every NPC in talk range — the reachable branch always names the nearest NPC, so the checks assert that.

`dist/` is rebuilt (digest `41bd7acb`) and committed at head `dbb2249`.

Round 190's release checks at head `efc279b`: the trusted `tests` verification `4d56492f` completed exit 0, `unchanged: true` at that exact head; `browser` `38a5672e` and `mobile` `41db95dd` are queued with the host and were still `queued` at the last poll. A local `npm run test:browser` was started earlier but the harness buffered its output and the run was stopped rather than left running blind; the trusted browser/mobile verifications are the release evidence. Round 189's release `701c1eb6` (PR #75 at head `63eb48e`) is **blocked / stale_evidence**: its review could not be recorded (`review_not_recorded`, three attempts) and the last `advance` marked it stale because the working checkout now sits on the round-190 branch (clean, but at a different head). It is not reportable as deployed.

## Next steps

1. Poll the three round-191 verifications (`ab8769d4` tests, `8fbd04a9` browser, `141aee0f` mobile). When each is `completed` with exit 0, `unchanged: true`, head `3334e86`, run `grunt-release prepare --head 3334e86 --branch grunt/round191-controls --title "Round 191: the game names the controls the player actually has" --body-file /worker/state/outbox/round191-release.md --verification-id <tests> --verification-id <browser> --verification-id <mobile>`, then record the approve review from `round191-review.md` against `3334e86` and `advance`. A host-side `execution_failed` with an empty receipt is a transient infrastructure failure: requeue that check rather than treating it as a game failure.
2. Round 192 candidate (from the help-text audit): route the dialogue footnote (`index.html` `#dialogue .foot`, line ~726) through a pure module per device, so its key claims ("W / S select · E or Enter confirm · 1–5 pick · Esc close") cannot drift from the real dialogue handlers, and so a touch player never sees keyboard words. Design notes are being written to `/worker/state/outbox/round192-design.md`; read it before starting.
3. Do not retry round 189's release (superseded, blocked/stale). Do not report round 190 deployed until the exact Pages build is verified.
4. Browser suites emit no streaming output on this host until they finish; run detached to a file, then read the PASS/FAIL lines and exit code — never interrupt a running suite as a substitute for a result.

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
