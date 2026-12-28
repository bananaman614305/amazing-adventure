# Round 228 — the notice board and the ending say what was actually done

## The gap

Two pure-text places stopped reading the late errands:

- The lane notice board (`noticeText` in `src/areas.js`) listed standing and
  the toll, then fell through to "Stalls open at dawn". A player who recovered
  the ledger, settled the arrears and walked Oswin's lamp round still read
  yesterday's board.
- The epilogue opening (`buildEpilogue` in `src/epilogue.js`) claimed the
  lane's books "are as straight as they have been in a month" for every
  finished game, including the `arrears: 'forgive'` outcome whose own branch
  line says the Watch will have questions about the shortfall — the opening and
  the branch contradicted each other.

## The chunk

- `noticeText` gains late lines after the standing notices and before the toll
  lines: arrears paid / forgiven, ledger named / covered, night round walked.
  Each reads only a recorded outcome or finished quest, so old saves keep the
  old notice.
- `booksClause(state)` is exported from `epilogue.js`: 'pay' keeps the straight
  wording, 'forgive' says the books are closed with a shortfall written off
  and noted for the Watch, anything else says closed for the season.
- Unit tests in `tests/areas.test.mjs` and `tests/epilogue.test.mjs`;
  browser check `scripts/test-round228.mjs` loads the real modules in the page.

## Rejected

- Adding nightlight to the epilogue's `sidework` list: tests pin that list to
  the four CHORE_ORDER chores.
- A new module: both changes are string selectors on existing pure exports.

## Evidence

See the round commit: unit suites and the round-228 browser check (output
`output/playwright/round228-notice-ending.png`, byte size only).

## Process note

The two Agent subagents launched for the split both failed immediately with
HTTP 503 from the free pool, so the two parts were done directly.
