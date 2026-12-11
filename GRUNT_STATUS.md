## Current task

**Rounds 193 + 194 are verified and going out as one release from this
branch's committed head.** Round 193 gives every priced choice one arithmetic
owner (`src/choicelabel.js`, `lanevouch.vouchGain`) so a label can only quote
the gain the action really applies, and its follow-up threads the real clock
through the refusal path and makes the browser harness survive a stalled
SwiftShader screenshot. Round 194 moves the epilogue's two time claims into
`src/endingtime.js` and passes the real phase at both build sites, so a day
finish no longer says the lanterns are lit. Evidence: unit suite green,
desktop browser suite 463/463, mobile suite 192/192, `scripts/test-round194.mjs`
7/7, round-193 check 10/10, all in a real headless Chrome. Trusted
verifications at the current head: tests `1abf1c60`, browser `5aad2a9a`, mobile
`4b07a86f` (the ids in `/worker/state/outbox/round193-verifications.txt`).
Release body: `/worker/state/outbox/round193-release.md`; review:
`/worker/state/outbox/round193-194-review.md`.

## Next steps

1. **Prepare, review and advance the 193+194 release** from the exact head this
   status commit creates, using `round193-release.md` and the three ids above;
   record the approve verdict in `round193-194-review.md`, then advance and
   poll `grunt-release status ID` until the host finishes PR + merge + Pages.
   Report deployed only after the exact Pages build is verified.
2. **Poll round-192's release** `9cbfda45-fb58-497c-a4c7-688bd2cd6adb` (PR #78,
   still `pull_request`) and **round-191's verifications**
   `c6e30379`/`e49f8e10`/`d7b6f2f4`; prepare round 191 from
   `round191-release.md` at its own head when all three are clean.
3. **Round 195 (next playable increment, authored in the mirror clone so this
   checkout stays at the verified head until the release is prepared):** pick
   the strongest dead-end or dishonest-text gap the game still has, give its
   arithmetic or wording a pure owner plus unit tests, wire it, add a focused
   browser check, rebuild dist, and release as its own round.
4. Do not retry round 189 (superseded). Do not report 190/191/192 deployed
   until the exact Pages build is verified.
