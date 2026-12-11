## Current task

**Rounds 193 + 194 are going out as one release from this branch's committed
head, and round 195 (Mara's promise label) is authored in the mirror clone
at `grunt/round195-keeperpromise2` (head f6bedc5 + dist rebuild 1831127).**

Rounds 193 + 194 give every priced choice one arithmetic owner
(`src/choicelabel.js`, `lanevouch.vouchGain`) so a label can only quote the
gain the action really applies, thread the real clock through the refusal
path, and make the browser harness survive a stalled SwiftShader screenshot.
Round 194 moves the epilogue's two time claims into
`src/endingtime.js` and passes the real phase at both build sites. Evidence:
unit suite green (2670 passing, preview test green after dist rebuild),
desktop browser suite 463/463, mobile suite 192/192, `scripts/test-round194.mjs`
7/7, round-193 check 10/10, all in a real headless Chrome. Round 195 adds
unit tests pinning the Mara's-promise label at Keepers 96 and at the
ceiling, plus `scripts/test-round195.mjs` 5/5; it closes the last site of
the family: the label quoted the nominal delta while the action applies the
clamped gain.

The trusted verification ids at head 21618298cd6b9ecc0d0d21e124a9bbc9248cdd87
are recorded in `/worker/state/outbox/round193-verifications.txt`
(tests `d897cb15`, browser `53021242`, mobile `081caaaa`; the
`1abf1c60`/`5aad2a9a`/`4b07a86f` ids were requeued as superseded). Release
body: `/worker/state/outbox/round193-release.md`; review:
`/worker/state/outbox/round193-194-review.md`.

## Next steps

1. **Advance the 193+194 release** `c503557f-16c8-46de-b599-cf042e965c72`
   (PR #79) and poll `grunt-release status ID` until the host finishes
   PR + merge + Pages. Report deployed only after the exact Pages build is
   verified.
2. **Recover round 191's release** `f1bde81e-4693-4904-9bbc-3837e0e8c0e3`
   (PR #77, blocked on `stale_evidence`) and **round 192's release**
   `9cbfda45-fb58-497c-a4c7-688bd2cd6adb` (PR #78, `pull_request`,
   `release_not_advanced`). Prepare each from its exact head and correct
   verification ids when the evidence is clean; do not retry round 189.
3. **Round 195 is committed on `grunt/round195-keeperpromise`** (head b284ec8,
   tests/browser/mobile verifications green at that head; release id
   `08f1dc8f-dc9c-4859-9dd0-0842b62b0189`, PR #80, mergeCommit
   1e304ed15868c3d6b0067ad99432a7dfc2d9803f). Unit tests pin the clamped label,
   `scripts/test-round195.mjs` 5/5, dist rebuilt.
4. Do not report 190/191/192 deployed until the exact Pages build is verified.
