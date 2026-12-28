# Round 243 — the terrace railing: the north terrace answers back

## The gap

The north terrace is the game's one landmark viewpoint. Three systems live on
this slab: the first-climb toast (`checkTerraceView`), Pip's dusk watch
(`checkDuskWatch`) and Sable's four readings (`checkMapReadings`). Yet standing
on it and pressing the use key answered *"Nothing close enough to use"* — the
same dead end the plaza fountain had before round 219, in the one place a
player is sent to stand and look. The hint strip hid too, because no
interactable was in reach up there. The survey for this round ruled the other
candidates out first: Halden's toll topic already reads the waived branch
(`tollReply` reads `outcomes.toll`), the notice board is state-aware through
rounds 228/230, the compass names the terrace, and `describeState` names the
terrace area — but none of that makes the slab answer the use key.

## The pure module: src/terracerail.js

The sibling of `src/fountain.js`, same shape and same honesty rules:

- `TERRACE_LOOK = { x: 0, z: -14.85, range: 4.6 }` — the middle of the slab
  (TERRACE runs x −6..6, z −16.5..−13.2). The reach covers the slab middle and
  the ramp top but stops short of the plaza floor at the ramp's foot, so a
  player who has not climbed is not offered a view they do not have.
- `terraceHint(state, phase)` → 'look out over the plaza' (constant, same
  signature as `fountainHint` so callers stay uniform).
- `terraceLook(state, phase)` → `{ label: 'the terrace railing', line }`. Day:
  the fountain and the stalls plain in the daylight — never lamps, never the
  gate. Dusk/night: the four plaza lamps burning (they light by phase alone,
  `src/lamps.js`), with the trimmed-wick wording only when `wickGlow` says the
  flames are bright. The lane clause appears only when
  `laneLanternsShouldGlow(state, phase)` is true (dusk/night and the lamp round
  walked) — a dark lane is never claimed to burn. The gate clause appears at
  any phase once `isGateOpen(state)` — the key quest done — is true. Junk state
  (Proxy with throwing getters, null, numbers) degrades to the unlit, unclaimed
  line; junk phases fall back to day. Total, deterministic, no Three.js, no
  DOM, no clock reads.

## Integration

- `src/main.js`: the fourth look interactable, `kind: 'terrace'`, placed with
  the fountain in `interactables()`, label from `terraceHint`, run toasts and
  announces `terraceLook`'s line through the same path the fountain uses (same
  `cue('look')`, so the terrace is not the one silent interaction). No draw
  call, light or loop, so no quality-tier gating.
- `src/touch.js`: `interactLabel('terrace')` → 'Look' (the phone's use button
  names the work, matching the fountain).
- `src/manifest.js`: `src/terracerail.js` beside the fountain entry;
  `release-manifest.json` regenerated (247 required files).

## Reachability

Nothing new is keyed: the railing reads quests and flags that already exist
and writes nothing. The spine pin (846415) and the chore proof are untouched,
verified by the suites below.

## Tests

- `tests/terracerail.test.mjs` — 10 tests: the spot's geometry (ramp top in
  reach, ramp foot out), the constant hint, the day line's honesty (no lamps,
  no gate), dusk === night, trimmed wording at dusk/night only, the lane
  clause gated on phase and flag, the gate clause gated on the key quest
  (found is not open), junk phases → day, hostile states never throw and never
  invent a lit lane or open gate, determinism.
- `tests/touch.test.mjs` — 'terrace' joins the pinned label list.
- `scripts/test-round243.mjs` — 11 checks through the real booted game: the
  railing is the nearest interactable on the slab (distance finite); E toasts
  and announces the same day sentence; dusk speaks the four lamps untrimmed;
  trimmed wording appears when the wicks are trimmed; the day line is
  unchanged trimmed or not; a lit lane adds the lane clause and a done key
  adds the open gate at dusk; a dark lane loses the clause while the gate
  stays; daylight never mentions the lane; a player at the foot of the ramp
  gets no railing entry; screenshot saved (byte size only); no page errors.
  The script polls the polite live region until the expected sentence lands
  (bounded), because on the terrace the queue is longer than at the fountain
  — the first climb announces its own line ahead of the answer.

## Subagents

Both round-243 subagent launches failed on free-pool capacity (HTTP 503 then
429), so the round was done directly in the main session, as in rounds 231,
241 and 242.
