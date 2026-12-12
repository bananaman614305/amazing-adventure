## Current task

**Round 197: the north wall answers at night, and tells the truth when it
does.** Round 196's wick-window audit left one dusk-only surface — Pip's
favour — and looking at it closely found two defects: `watchLanterns`' night
refusal said "The lanterns are not lit yet" at a phase where the lanterns burn
all night, and `checkDuskWatch` returned early for any phase but dusk, so a
player who climbed the wall late met pure silence and concluded the place was
broken. The refusal is now truthful ("The lanterns are lit already. Pip wanted
the moment they light up, and that was at dusk."), and the wall speaks it once
per night then goes quiet. The dusk acceptance is unchanged.

Committed on `grunt/round195-keeperpromise`: sources 654b3fd, dist f63cc64.
Unit suite green (only the pre-rebuild dist-stale check failed before the
rebuild; after it, 58/58 focused). Focused browser check test-round197
**11/11 green**: the module's night refusal never says "not lit", the live
night visit to the terrace speaks the refusal (toast + live region) and
leaves the favour at `started`, a second stand-still visit is silent, a day
visit is silent, and the dusk visit still accepts. Desktop and mobile suites
run once this round; release verification follows.

**Round 196 is released to PR #81** (release 6cd83d8d, phase pull_request,
host-owned merge). **Publication is still stalled host-side.** The live Pages
site serves the pre-round-193 build; `node scripts/check-pages.mjs` reports a
different served sourceDigest. Releases 08f1dc8f (PR #80) and c503557f (PR #79)
are blocked/stale_evidence after a re-advance, 9cbfda45 (PR #78) is
release_not_advanced, f1bde81e (PR #77) is stale_evidence. Recorded in
`/worker/state/outbox/needs-supervision.json`. Report deployed only after the
exact-pages check passes.

## Next steps

1. **Finish round 197's full browser verification** — collect the desktop
   suite (running), then `npm run test:mobile`. Both must pass before release.
2. **Release round 197** once green: `grunt-release verify release
   tests/browser/mobile` at head f63cc64 (dist commit), poll the ids,
   `prepare` on `grunt/round195-keeperpromise`, self-review, record, advance.
3. **Recover the host-side deployment stall.** `node scripts/check-pages.mjs`
   is the exact check for whether the live site serves the committed `dist/`
   (it reports stale: the site serves the 2026-12-04 build). The host must
   re-run Pages publication for main and the blocked release records must
   return to deploying. Recover round 191 (`f1bde81e`, PR #77) and round 192
   (`9cbfda45`, PR #78) from their exact heads with correct verification ids;
   do not re-advance the already-merged 08f1dc8f/c503557f, and do not retry
   round 189.
4. Only report deployed after the exact Pages build is verified via
   `node scripts/check-pages.mjs`. Keep retrying parallel subagents for
   splittable work (the free pool is serving 429s intermittently; capacity,
   not a stop).
