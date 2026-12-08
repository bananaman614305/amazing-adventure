## Current task

**Round 190 is implemented, unit-tested and its browser check passes 7/7; the full desktop suite is running.** It makes the quest tracker say what to do next (a per-step objective line in `src/objective.js`) and gives a use key pressed with nothing in reach a spoken answer (`useMissed`) instead of a silent no-op.

The tracker's empty state now shows a next move instead of "No quests yet": the fresh-start invitation, or the free-play line when the spine is closed. Each open quest carries its own objective sentence under the journal prose. A use key with no interactable in reach names the nearest out-of-range NPC and says to walk closer, so a miss never looks like a broken control. `nearestNPCOutsideTalkRange` returns the NEAREST such NPC, not the first in array order.

`npm run test:round190` passes 7/7. Its first runs caught three real issues, all fixed: (1) the tracker never rendered the closed-spine free-play line because a done quest still has entries — fixed by rendering a free-play paragraph when no quest is active; (2) the round's own browser checks dispatched synthetic keydowns that never reach the handler under pointer lock — switched to `page.keyboard.press`; (3) the checks expected the unreachable "nothing close enough" branch, which needs every NPC in talk range — the reachable branch always names the nearest NPC, so the checks assert that.

`dist/` is rebuilt (digest `41bd7acb`) and committed at head `dbb2249`.

Pending: the full desktop browser suite (`npm run test:browser`, in flight), then `npm run test:mobile`, then the release. Round 189's release (verifications `a6e1d3af`/`ca8e308c`/`0b411a43` at `ef2875d`) is still awaiting host review/advance.

## Next steps

1. Finish the release for round 189: poll verifications `a6e1d3af`/`ca8e308c`/`0b411a43` to `completed`, `grunt-release prepare` at `ef2875d`, record review, advance (or `publish.json` fallback).
2. Finish round 190: confirm `npm run test:browser` (in flight) and `npm run test:mobile`, then `grunt-release verify release tests/browser/mobile` at head `dbb2249`, prepare, review, advance.
3. Then pick round 191's playable increment.

## Decisions this round

- **The objective module owns the tracker's sentence, not the journal.** The journal narrates what happened; `src/objective.js` says what to do next. A unit test walks `QUESTS` and fails if any step id lacks a line, so guidance cannot silently go missing.
- **Use the live NPC list in browser expectations, never a copy.** The round-190 checks recompute the nearest NPC from `api.npcs` inside the page, so the expected sentence cannot drift from the running game.
- **Totality guards live in the function body, not the parameter list.** A destructured default only covers `undefined`, not `null`; `objectiveLine` and `useMissed` read through a guard so junk of any shape yields the fresh-start line, never a throw.
- **Honesty before lore, again.** The tracker's objective sentences drop location claims ("at the north gate") that Halden's routine does not keep; the compass already reports his live position, so the sentence names the person and no invented spot.
- **A browser check caught a real bug.** Pip's idle opening text was computed and thrown away in round 189; in round 190 the closed-spine free-play line was unreachable because a done quest still has entries. Both are fixed and covered.