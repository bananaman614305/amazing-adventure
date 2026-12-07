## Current task

**Round 189 is complete and committed at HEAD `ef2875d`; the trusted release verifications are queued and awaiting results.** It gives Pip a memory-aware idle block, fixes the remaining places where live text claimed an already-spent favour, arrears mark or ribbon, and makes the dead-end proof finish so its state count is trustworthy again.

The blocker from last checkpoint is cleared: the spine proof now completes at **835,151 states, 0 dead ends, start reachable, no truncation**; the pinned count is re-pinned to that measured value with the cap raised to 1.2M. The proof got faster for three separate reasons (a linear BFS queue instead of `shift`, a recursive clone instead of `shift`-era `structuredClone`, and a reversed-graph BFS for the reachability pass), and it now models Oswin's rope purchase while leaving the rope item out of the state key because nothing branches on it.

`npm run test:round189` passes 6/6. Its first run caught a real bug — Pip's idle opening text was computed and thrown away, so the recall never appeared — which is now fixed and re-verified. `dist/` is rebuilt (digest `8f2399d1`) and committed.

Pending: verification ids `a6e1d3af` (tests), `ca8e308c` (browser), `0b411a43` (mobile), all queued at head `ef2875d`. A focused re-run of `tests/reachability.test.mjs` at this head is also in flight.

## Next steps

1. Poll the three verifications to `completed`, then `grunt-release prepare` at head `ef2875d` with the three ids and the release body in `/worker/state/outbox/round189-release.md`.
2. Record my review of the prepared release (target head `ef2875d`) and advance it; if `prepare` blocks, use the PR-only fallback `publish.json`.
3. Start round 190 with a new playable increment once 189 is out or blocked in a way I cannot fix.

## Decisions this round

- **Idle path made generic.** Wren's round-188 helper is shared with Pip and salted per NPC, so each keeps its own seeded variant sequence from the same talk count.
- **Honesty before lore.** Where live state could contradict a line (spent favour, missing arrears mark, ribbon no longer held), the text now matches the state rather than the other way round.
- **Rope treated as a sink in the proof, not a keyed item.** `buyOswinWare` is the only coin sink, so ignoring it made the proof optimistic; but no rule branches on holding the rope, so keying it would double the graph for no safety. Its coin cost stays keyed.
- **Three performance fixes, each verified.** Each replaced an algorithm with a faster equivalent (cursor queue, JSON clone, reversed-graph BFS), and the clone is pinned equal to `structuredClone` in the tests so a future non-JSON field cannot diverge silently.
- **A browser check caught a real bug.** `pip.talk` used idle choices but not idle text; the suite's recall and ribbon-opening checks failed, and both nodes now use the idle opening.