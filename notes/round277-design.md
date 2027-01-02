# Round 277 — Halden's and Sable's reply banks

## Why

Round 276 moved Pip's errand replies and Oswin's sell node onto seeded banks.
The same survey left the two longest hand-built conversations: Halden (the key
errand, the gate tally and the market toll) and Sable (the fourth-map errand
and her small talk). Their wording sat as literals in `dialogue.js`, where
only a booted browser can read it and the unit suite could not hold it to a
contract. A player who talked to them twice saw the same sentences each time.

## What changed

- `src/haldenidle.js`: nineteen two-entry banks drawn with the existing seeded
  `pick(bank, rng)` — `haldenKeyFoundOpening`, `haldenKeyReturnedReply`,
  `haldenKeyWorthReply`, `haldenKeyStartedOpening`, `haldenWhyNotSearchReply`,
  `haldenKeyLostReply`, `haldenKeyCratesReply`, `haldenPlazaReply`,
  `haldenNoOtherKeyReply`, `haldenTallyOfferReply`, `haldenTallyStartedReply`,
  `haldenTallyWalkedDoneReply`, `haldenTallyWalkedNotYetReply`,
  `haldenTollPitch`, `haldenTollCollectedReply`, `haldenTollWaivedFavourReply`,
  `haldenTollWaivedNoFavourReply`, `haldenTollSettledReply`,
  `haldenTollWaiveReply`. The first variant is the original line verbatim, so
  the dialogue tests that match on it still hold; the second is a small
  alternate phrasing with the same facts in it.
- `src/sableidle.js`: thirteen exports — `sableMapsOfferOpening`,
  `sableMapsStartedReply`, `sableMapsDoneReply`, `sableMapsNotYetReply`,
  `sableMapsOwedReply(owed, rng)` (a hostile owed list reads as none and falls
  back to the all-in line; the joined list comes from `joinList` so it reads
  the way the journal and terrace hint do), `sableMapsAllInReply`,
  `sableMapsProgressReply`, `sableTerraceReply`, `sableDrawingReply`,
  `sableWhyFourMapsReply`, `sableWhereSeeAllReply`, `sableFavouriteHourReply`,
  `sablePeopleReply`.
- `src/dialogue.js`: Halden's `talk` and `tollChoice` draw from a per-visit
  `idleRng(state, 'halden')` thunk, Sable's `talk` from `idleRng(state,
  'sable')`; every literal these branches returned is now a bank call. The
  unused `joinList` import was dropped from the `fourthmap.js` import.
- `tests/haldenidle.test.mjs`, `tests/sableidle.test.mjs`: the first variant
  equals the original, the alternate is reachable at rng 0.9, contract regexes
  hold, hostile rng is total, determinism, and the owed-list reply names the
  owed readings (and is total on hostile input).
- `scripts/test-round277.mjs`: pure-bank checks plus live conversations for
  Halden (fresh: lost line, crates answer, plaza line; started; found with the
  key: opening and worth reply; done: tally offer and toll pitch) and Sable
  (fresh: four-maps, where-to-see-all, people; with the key known: terrace and
  drawing; after the terrace: offer and started line; started: owed readings).

## Notes

Because the variant depends on the save's per-NPC talk count, the live checks
match a leading phrase shared by both variants instead of one full line.
