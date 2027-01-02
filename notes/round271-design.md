# Round 271 — the lane's notice board names the fourth-map errand

Why: after round 270 the survey of `noticeText` noted the board never read the
maps quest. The board tells the lane's late news (toll, ledger, arrears, the
night lamps, Oswin's round) but a player who took Sable's fourth-map errand —
or finished it — still read yesterday's stall notice. `flags.mapsPaid`, set by
`finishMaps`, was also written and never read by any surface.

One change, in `src/areas.js` `noticeText`: three lines in a cartographer's
hand, after the in-flight arrears steps and before the toll/ledger lines,
because the maps errand is the newer news. The done line is keyed on the
`mapsPaid` flag (read behind a guard) or a `done` row; `drawn` says the map is
drawn and not yet paid for; `started` names the four readings without claiming
any were seen. None of the in-flight lines claims an outcome. The `questStep`
helper already reads the quest row behind a guard, so a junk row or a throwing
`quests` table still yields a notice.

Tests: `tests/areas.test.mjs` gains one test pinning the four lines, that the
started/drawn lines stay off outcome words, that `mapsPaid` and a done row are
the same finished line, that a maps line sits above the toll lines, that
hostile standing still outranks it, and that junk rows/throwing tables do not
throw.
