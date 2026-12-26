# Round 221 — the trimmed plaza lamps reach the cast and the describe key

Rounds 219-220 made the wick trim visible (the fountain reflects the lit
lamps) and audible through Mara. Two other places still know nothing about it,
and they are independent (different pure modules, no shared state):

## Part A — an ambient exchange for the trimmed lamps (`src/ambient.js`)

`scriptKeyFor(state, phase)` has no entry for `flags.wicksTrimmed`: the cast
overheard around the plaza never remark on the plaza lamps at dusk or night,
whether trimmed or not. Add a `wicks_trimmed` script keyed off the same flag
`wickGlow` reads, chosen at dusk and night (the only phases where the trim
shows — `wickGlow` scales nothing in day), sitting just above the lane lines
so it is reached when the lane flag is clear and nothing higher (outcomes,
toll, favours) applies. Truthfulness: the trimmed lines may say the plaza lamps
are burning steady; they must never claim the lane is lit unless
`laneLanternsLit` is set, so the script key must not shadow `lane_lit`/`lane_dark`
when the lane flag is set. Say so in a comment and pin it with tests in
`tests/ambient.test.mjs`: key on fresh save vs trimmed at dusk/night; day
ignores it; a lit lane still wins; the text differs from the untrimmed text;
the existing "every script is reachable" guard stays true (add the walk that
trims the wicks — `trimWicks` refuses in day, so use a dusk phase).

## Part B — the describe key names the trimmed plaza lamps (`src/timeannounce.js`, `src/announce.js`)

`timeSentence(seconds, { laneLit })` says only the lane lanterns or the phase.
Add an optional `plazaTrimmed` boolean option: when it is true and the phase is
dusk or night, the sentence names the trimmed plaza lamps as well (or instead),
truthfully and only with the flag. Guard the option like `laneLitOf` (only the
literal true counts; junk reads false; day ignores it because the lamps are
never trimmed to glow by day). `describeState` in `src/announce.js` reads
`flags.wicksTrimmed` (guarded, same shape as the `laneLit` try/catch) and
passes it through. Keep the existing sentences byte-identical when the new
option is absent. Tests: `tests/timeannounce.test.mjs` for the new sentences
and guard cases; `tests/announce.test.mjs` for describeState with and without
the flag (and a hostile state not throwing).
