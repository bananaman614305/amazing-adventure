# Round 223 design — the journal names the trimmed-lamp night

## The gap

Round 221 made the plaza lanterns burn steady through dusk and night after the
wick round is trimmed. The cast talk about it (`wicks_trimmed` in
src/ambient.js) and the describe key names it (src/timeannounce.js), but the
written journal showed the same text all night. A player who trimmed the lamps
and opened the journal could not tell whether tonight's trim was burning.

## The chunk

`src/wicksnight.js`, a pure module with two exports:

- `wicksNightLine(state, phase)` → the sentence, or `''`. Only the literal
  boolean `true` for `flags.wicksTrimmed` counts, and only the two open phases
  count, read through `wickWindowOpen` in src/wickwindow.js (the one owner of
  the lit window). The per-night flag is cleared at dawn by `wicksAtDawn` in
  src/state.js; the phase guard is the second belt so a stale flag after a
  missed dawn edge cannot claim a lit night by day.
- `appendWicksNight(entries, state, phase)` → the entries with the sentence
  appended to the wick round's own entry (id `wicks`), or a fresh copy of the
  input when the trim is not burning. Total on hostile arrays, junk phases and
  throwing getters; idempotent; never mutates the caller's array or objects.

Wiring: `src/main.js` `refreshHUD` calls it after `appendMapsProgress`;
`src/screenannounce.js` `journalAnnouncement(state, phase)` uses the same path,
and `screenAnnouncement('journal', { state, phase })` passes the phase so the
spoken and written journals say the same sentence. `src/manifest.js` lists the
file in `REQUIRED_FILES`.

## Rejected

- A new standalone journal entry ("Tonight"): the tracker would gain a row that
  is not a quest, and the spoken journal's counts would disagree with the rows.
- A `lane_dark` trimmed variant in src/ambient.js: the round-221 ordering
  returns `wicks_trimmed` for (dusk, trimmed, lane unlit) before `lane_dark`, so
  a `lane_dark_trimmed` key would be unreachable dead dialogue unless the
  round-221 ordering were changed first.
- Adding `wicksTrimmed` to `ANNOUNCED_FLAGS` in src/statechanges.js: the trim
  already speaks through the toast and the wick entry; tests pin "only the
  three named flags speak".

## Evidence

- `tests/wicksnight.test.mjs` — 6 tests: window/flag guards, literal-true
  flag, junk/hostile totality, decorator scope, fresh copy, idempotence.
- `tests/screenannounce.test.mjs` — spoken journal carries the line at dusk/night
  only.
- `scripts/test-round223.mjs` — 6/6 PASS in headless Chrome (journal list at
  night, spoken toggle, stale flag by day shows nothing, in-page module total,
  screenshot 728763 B by size only, no page errors).
