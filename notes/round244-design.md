# Round 244 — the overheard conversation marks itself on screen

## The gap

Two NPCs strike up an exchange and the words appear in the overheard panel.
But the panel only renders inside earshot (`canOverhear`, range 5 m in
`src/ambient.js`), and a player standing a few metres away — at the stall, on
the terrace ramp, by the fountain — has no reason to know a conversation is
running. The soundscape already gives a nearby player a soft ambient cue
(`ambientcue.js`); the screen gave no equivalent. Nothing in the world marked
a running exchange, so the overheard panel stayed an encounter you only find
by chance.

## The pure module: src/ambientplay.js

Same earshot rule as the panel, so the marker can never promise words the
panel does not show:

- `EARSHOT_RANGE = 5` — mirrors `canOverhear`'s radius in `src/ambient.js`.
- `speakerDistance(speaker, player)` — the world distance between a plain
  `{ x, z }` record and the player; anything unusable is `Infinity`, so a
  broken position never reads as "standing right next to you".
- `exchangeSpeakers(lines, cast)` — the cast members (first-appearance order,
  deduped) that the running exchange's `speakerId`s name, resolved to a
  readable world position. A member without one is dropped: a marker above a
  voice that cannot be placed is worse than none.
- `ambientAudible(payload)` — true when the exchange has at least one
  placeable speaker inside earshot (default `EARSHOT_RANGE`, refused when
  non-finite or ≤ 0). A stalled, finished exchange keeps its marker because
  the last line is still owed to a player who has not heard it all.

Total by construction: junk lines, junk positions, `null`, and a proxy with
throwing getters degrade to "not audible" and never throw or emit NaN. No
Three.js, no DOM, no clock reads, no `Math.random`.

## Integration

- `src/world.js` builds `ambient-marker`, a sphere named for the tests, with a
  soft self-lit material (basic material, so scene fog cannot hide it) parked
  at `y = 0.85`; hidden at start; exposed as `environment.ambientMarker`.
  `setQuality('low')` hides it — one draw call the low tier drops.
- `src/main.js`: `updateAmbientMarker()` runs each frame after
  `advanceAmbient(dt)` and derives visibility from
  `player.enabled && ambientAudible(...)`, the same rule the panel uses. The
  sphere moves above the nearer in-earshot speaker, positions clamped to
  ±24 m. `resetAmbient()` hides it. The API gains
  `api.ambientPlay = { audible(), EARSHOT_RANGE }` for the browser test.
- `src/manifest.js` lists the new module; `release-manifest.json` regenerated.

## Tests

- `tests/ambientplay.test.mjs` — 12 cases: radius pin, 3-4-5 distance,
  junk→Infinity, speaker order/resolution, hostile/partial input (including a
  throwing proxy), exactly-on-radius counts as inside, beyond-earshot false,
  stalled exchange keeps the marker, empty/null/castless false, hostile
  payload never throws, unplaceable speaker never marks, determinism.
- `scripts/test-round244.mjs` — boots the real game and stages a
  mara/halden exchange: marker shows above the nearer speaker inside earshot
  with the panel visible; walking beyond earshot hides both; walking back
  brings both back; an empty exchange never marks; the low tier hides the
  marker while the exchange stays audible, and full restores it; a malformed
  exchange whose speaker resolves to nobody never throws or marks; no page
  errors; screenshot saved by byte size only.

## Limitations

- The marker is a plain sphere, not an icon; it marks "someone is talking
  here", not which speaker line is current.
- Both panel and marker stop at the 5 m earshot rule; the round deliberately
  does not widen the discoverability radius without changing the panel too.
