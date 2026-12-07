## Current task

**Round 189 (Pip's idle block, honesty fixes, reachability rope sink) is written and the fast unit suites pass, but it is not finished or released.** The focused suites — state, dialogue, pipidle, wrenidle and manifest — are green at 127 tests.

The round adds a Pip idle block in a new pure module `src/pipidle.js` with `tests/pipidle.test.mjs`, and makes the dialogue idle path generic for both Wren and Pip, salting `idleRng` per NPC so the two walk different variant sequences. It also carries honesty fixes so journal text and Halden/Pip lines stop claiming a perk or item the player has already spent. It taught the reachability explorer about Oswin's rope purchase (the only coin sink), so the dead-end proof is pessimistic where it should be.

One uncommitted change remains: `scripts/reachability.mjs` now drains its BFS queue with a read cursor instead of `Array.prototype.shift`, which is O(n) rather than O(n²) while preserving the exact exploration order.

**Blocking item:** the post-rope `explored` count has not been re-measured, so `tests/reachability.test.mjs` still pins the old `540554` and will fail until the number is re-pinned. `node scripts/build-preview.mjs` has also not been run this round, and round 189 is not released.

## Next steps

1. Re-measure the spine proof and re-pin the `explored` count in `tests/reachability.test.mjs`, then run `tests/reachability.test.mjs` and `tests/playthrough.test.mjs` individually.
2. Run `npm run test:round189` once and confirm 6/6, keeping the saved screenshot.
3. Commit the cursor change plus the re-pinned test, rebuild `dist/` and commit it, then release round 189 through `grunt-release` and record the verification ids.

## Decisions this round

- **Idle path made generic.** Wren's round-188 helper is shared with Pip and salted per NPC, so each keeps its own seeded variant sequence from the same talk count.
- **Honesty before lore.** Where live state could contradict a line (spent favour, missing arrears mark, ribbon no longer held), the text now matches the state rather than the other way round.
- **Rope treated as a sink in the proof.** `buyOswinWare` is the only coin sink, so ignoring it made the dead-end proof optimistic; enumerating it is the pessimistic, correct choice.
- **Queue drained by cursor.** Replacing `shift` with a read cursor keeps exploration order byte-identical while removing the quadratic cost on a ~540k-state graph.
