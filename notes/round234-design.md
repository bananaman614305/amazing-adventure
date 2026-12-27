# Round 234 — the road beyond the gate is the day-time fallback

## The gap

When no quest outcome, quest step, perk, map state, dusk/night lane line or
late-errand done script applies, the shared ambient ladder returns `default`:
"Cold evening. / Warmer than last week. / Everything is warmer than last week."
The cast never says anything about the world past the gate — not even after the
player has walked the lane and lit its lanterns, the one thing the plaza has
seen them do. The last rung before `default` was round 226's done scripts, and
every one of those is a quest.

## The chunk

- `src/ambient.js`: one new script `beyond_gate` — a three-line a/b/a exchange
  from the shared ladder (rumour, dry answer, shrug that treats the road as
  weather). It is chosen in `scriptKeyFor` for the daytime fallback when
  `state.flags?.laneEverLit === true`, placed above `key_done` (a lit lane is
  fresher news than the returned key) and below every errand rung, the perk
  rungs, and the dusk/night lane lines. An unwalked lane keeps `default`.
  The flag is the ever-lit memory, not the live `laneLanternsLit`, because the
  fallback is day-time talk about a place the pair have seen lit — at dusk the
  lane lines still win.
- `tests/ambient.test.mjs`: the reachability walk now includes the real lamp
  round (`lightLaneLanterns` at dusk) so `beyond_gate` is reachable through an
  action, and a new test covers: fresh state stays `default`; a live lamp alone
  (no memory) stays `default`; the walked lane gives `beyond_gate` by day and
  `lane_lit` at dusk/night; after dawn (`laneEverLit` true, lamp out) dusk is
  `lane_dark` and night is `night`; errands/perks outrank the fallback; the
  returned key does not; malformed flags (`undefined`, `null`, `{}`, false, a
  number, a string, missing `flags`, a throwing `flags` getter) never throw and
  never pick it; the script
  is three a/b/a non-empty lines, distinct from `default`, deterministic
  through `buildExchange`, and chosen by `chooseAmbientPair` for mara|halden.
  `node --test tests/ambient.test.mjs` → 24/24 pass.
- `scripts/test-round234.mjs`: browser check booting the game and importing
  the real modules in the page: fresh `default`, the live state's day key is a
  real key, walking the lamp round moves the day key to `beyond_gate`, a
  collected toll still wins, junk/throwing flags fall to `default`, the exchange
  is the three lines twice, screenshot `round234-beyond-gate.png` (byte size
  only), no page errors.

## Rejected

- **A Cob-only "knows the road" script (`beyond_gate_knows`).** The shared
  ladder is per-state, not per-pair; only the wren|cob pair gets an explicit
  key (`shift_change`). A script that could never be selected would be dead
  content — the reachability test exists to catch exactly that — and a Cob
  branch in `chooseAmbientPair` would break round 206's pin that wren/cob
  always use `shift_change`.
- **Keying the fallback on the live `laneLanternsLit`.** It is false every
  dawn, so the lines would vanish before the day they belong to; `laneEverLit`
  is the ever-lit memory other idle modules already read.
- **Placing it below `key_done`.** A player who walked the lane and then
  returned the key would hear about the key rather than the lane; the lane
  round is the later, fresher thing.
- **Turning an unwalked fresh state to `beyond_gate`.** Seven existing pins
  hold a fresh/unrelated state's day key at `default`; gating on the flag is
  both truthful and keeps those pins.

## Evidence

- `node --test tests/ambient.test.mjs` → 24/24 pass.
- `node scripts/test-round234.mjs` → 8/8 PASS (first run caught a throwing `flags`
  getter wedging `scriptKeyFor`; fixed with a `laneEverLit(state)` guard + test).
- Screenshot saved at `output/playwright/round234-beyond-gate.png` (731098 B,
  size only).
- `node --test tests/ambient.test.mjs` → 24/24 pass.

## Process note

The chunk was meant to split as a pure-module+unit-test part and a
browser-script+note part, but the two Agent launches had already been refused
by the free pool (503 "a request is already running") earlier in this round, so
both parts were done directly and verified here. The ladder rung and the
reachability walk were made after re-reading every pinned ambient test.
