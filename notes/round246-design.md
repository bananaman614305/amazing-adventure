# Round 246 — the describe key follows the key errand

## The gap

Round 245 taught the gate label, the spoken gate answer, Halden's idle
reply, the notice board and the ambient exchanges about the key errand
while it is in flight. One gate surface was left out: the screen-reader
describe key (`describeState` in `src/announce.js`). It read
`questStatus(state, 'key') === 'done'` and therefore told a blind player
only "The north gate is locked." — whether Halden had just admitted he
lost the key or the player was carrying it in their pack. The label on
screen, the spoken answer and the describe key disagreed.

## The change

`src/announce.js` gains an exported `GATE_SENTENCES` table and a total
`gateSentence(keyStep)` helper, and `describeState` reads the key step
through a guarded `try/catch` around `questStatus`. `questStatus` itself
is unguarded (`state.quests[questId] || 'none'`), so a state with no
`quests` table or a throwing getter would escape the keypress without
the guard; any unreadable step reads as `none` and keeps the plain
sentence.

The four sentences, in the same voice as the gate hint (`gateHint` in
`src/areas.js`) rather than the spoken gate reply, because the describe
key is a description of the world:

- none: `The north gate is locked.`
- started: `The north gate is locked. Halden has lost the brass key.`
- found: `The north gate is locked. You have the brass key to return to Halden.`
- done: `The north gate is open.`

No new state, quest, mesh, light or per-frame loop; no manifest change.

## Tests

`tests/announce.test.mjs`: the new step-by-step test drives the real
`startKey`/`pickUpKey`/`returnKey` actions and pins each sentence, the
three distinct shut sentences, `gateSentence` on every step and a set of
junk steps; the junk/hostile test holds a missing, throwing or non-string
`quests.key` to the neutral sentence with no `NaN`/`undefined` leak.

`scripts/test-round246.mjs` boots the game and reads `api.describe()`
after each real key action (fresh, started, found, done), checks the pure
module agrees and stays total on junk, saves a screenshot by byte size
only, and checks for page errors.

## Split

Split into: (a) the announce change plus unit tests, (b) the browser
check, (c) review. Subagents failed on free-pool capacity (503) during
round 245 and the earlier scout call failed the same way, so the work was
done directly in the main session and reviewed from the diff.

## Limitations

The sentences are pinned exactly in the tests; rewording them means
updating `tests/announce.test.mjs` and `scripts/test-round246.mjs`
together. The describe key names the step but not the crates where the
key fell — the gate hint and Halden's reply carry that detail.
