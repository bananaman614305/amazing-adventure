# Round 245 — the key errand in flight, honestly told

## The gap

A survey of the five text surfaces that mention the north gate and the toll
found the same lie of omission in each: they only know two states, "shut"
and "done". While the key errand is *in flight* — Halden has admitted he
lost the key, or the player is holding it — every one of them still said
"Halden keeps the key", as though the errand had never started:

1. `src/ambient.js` had a `key_done` exchange and nothing for `started` or
   `found`: two villagers could talk about the errand only after it was over.
2. `src/areas.js` `gateHint` (the interactable's own label) said "Halden
   keeps the key" at `started` and at `found` alike.
3. `src/interactannounce.js` `gateAnnouncement` (the sentence spoken when
   you use the gate) likewise answered "Halden keeps the brass key" while
   the player was holding the brass key.
4. `src/haldenidle.js` `gateReply` — Halden himself saying "I will not say
   where. Find it" after he had already told you where it fell, and after
   you had it in your hand.
5. Two finishers lied by *stasis*: `src/areas.js` `noticeText` kept the
   "toll waived/collected in flight" notice pinned on the board after
   `finishToll` collapsed the quest row to `done` (the branch lives on in
   `state.outcomes.toll`, which it never read); `src/terrace.js`
   `terraceReaction` likewise kept Sable's "the lane is still counting" line
   standing after the toll had been handed in.

No new state, no new quest, no new mechanic: the facts were already in
`state.quests.key` (`none → started → found → done`) and
`state.outcomes.toll` (`collected | waived`, recorded by `finishToll`).
The five surfaces just never read them.

## The changes (all in existing pure modules)

- `src/ambient.js`: two SCRIPTS entries, `key_started` (the lane knows he
  lost it; finding it is not returning it) and `key_found` (found is not
  returned; it is only half done), slotted into `scriptKeyFor` *below* the
  lit lane and dusk/night lines so the lane's own news still outranks them,
  with `found` above `started` because the newer fact is the more talkable
  one.
- `src/areas.js` `gateHint`: at `found` it says to return the key to Halden,
  at `started` that Halden lost it, and only at `none` the old "keeps the
  key". `noticeText` reads `state.outcomes.toll` first: a settled toll keeps
  its outcome on the board ("Toll waived by the Watch. Thank you." / "Market
  toll collected in full.") instead of falling back to the in-flight notice,
  and a done row with the record lost falls through to the stalls notice
  rather than guessing.
- `src/interactannounce.js` `gateAnnouncement(open, keyStatus)`: the shut
  gate now says which step it is in. `interactAnnouncement` passes
  `keyStatus` through, and `src/main.js` calls it with
  `questStatus(state, 'key')` — the gate's spoken answer and its label can
  no longer disagree.
- `src/haldenidle.js` `gateReply`: `done` → the open line, `found` → hand it
  here, `started` → it fell by the crates south-east, `none` → the original
  "will not say where". Halden stops denying knowledge he has already given.
- `src/terrace.js`: three exported lines (`TOLL_DONE_COLLECTED_LINE`,
  `TOLL_DONE_WAIVED_LINE`, `TOLL_SETTLED_LINE`) chosen from
  `state.outcomes.toll` once the toll row reads `done`, mirroring the
  arrears shape that was already there; `visitTerrace` still gates the
  whole reaction, so the terrace never comments on an errand the player has
  not climbed up to look at.

All guards follow the house shape: a junk or throwing `quests`/`outcomes`
row reads as `none`/`null` and falls through to the neutral sentence. No
new lights, meshes, draw calls or per-frame loops, so no quality-tier
change and no manifest change (`REQUIRED_FILES` untouched).

## Tests

- `tests/ambient.test.mjs`: the two new exchanges are reachable through the
  real `startKey`/`pickUpKey` actions, ladder-positioned below the lane
  lines, distinct in their openings, and free of premature "open"/"turned
  up" claims; the reachability walk now includes both rungs.
- `tests/areas.test.mjs`: `gateHint` pinned at all four steps plus a junk
  row; the notice board held to the recorded outcome after real
  `collectToll`/`waiveToll` + `finishToll` actions, with the lost-record
  and junk-record fall-throughs.
- `tests/interactannounce.test.mjs`: `gateAnnouncement` at `started`/`found`
  distinct from both ends, junk falling back to the original sentence, and
  the open gate ignoring the step.
- `tests/haldenidle.test.mjs`: the gate reply pinned step by step through
  the real actions, plus the junk-row neutrality.
- `tests/terrace.test.mjs`: the settled toll pinned to its recorded branch
  after real actions, the lost record, and the four toll sentences distinct;
  the in-flight row keeps the original line.

Focused suites: ambient 25/25, areas+interactannounce 30/30, haldenidle+
terrace+dialogue 129/129.

## Browser check

`scripts/test-round245.mjs` drives the booted game through the real
interactable list: the gate label and spoken answer at `started` and
`found` (via the same `run()` the keypress calls, read back through
`#sr-live`), the notice board after a real `collectToll` + `finishToll`,
and the ambient key the game itself picks for a `started`/`found` state.
Screenshot saved by byte size only; no visual inspection claimed or
performed.

## Split and its failure

Per the standing brief the round was split for subagents, but all three
(ambient, areas/interact, terrace/halden) died on pool capacity errors
(429 "No tool-capable adapter", 503 "already running") before producing
anything, so the implementation was done directly in the main session —
recorded here rather than pretending a split that did not happen.

## Limitations

- The gate hint/announcement strings are pinned exactly in the tests, so
  rewording them means updating `tests/areas.test.mjs` and
  `tests/interactannounce.test.mjs` in the same commit.
- The ambient `key_found` exchange can be shadowed by the lit-lane and
  dusk/night lines, by design: the lane's own news outranks retelling the
  errand, exactly as `key_done` already was.
- The board keeps no timestamp: a settled toll notice reads as freshly
  pinned forever, like every other notice on it.
