# Round 227 design — the three endgame errands reach the people they ran through

## The gap

The idle small-talk blocks (`src/oswinidle.js`, `src/maraidle.js`,
`src/wrenidle.js`) let the player ask each keeper about their standing
subjects, but three errands introduced later never made it into the questions
the player can ask:

- Oswin hands out the night round (the night-light order) and pays for it, and
  his idle block has no question about it — only the lane lines that existed
  before the order did.
- Mara receives Pip's note by the fountain and reads it twice, and her idle
  block never mentions it; a player who just delivered it has nothing to ask
  her about it.
- Wren sends the arrears pouch south with the player and closes the books when
  the mark comes back, and her idle block has no question about the arrears.

Each question must read live quest state, the same way the existing replies do:
a reply is never allowed to claim an errand step the save is not in.

## The chunk

Three independent parts, one per idle module, pure data and text only (no new
module, so `REQUIRED_FILES` is unchanged):

1. **Oswin (`src/oswinidle.js`).** A new choice "The night round" (topic
   `night`), offered always, whose reply reads `state.quests.nightlight`:
   `none` says the lane has to be lit before he talks night trade; `started` /
   `walked` says the round is carried and unpaid; `done` says it was walked and
   paid. `TOPIC_LABELS.night = 'the night round'` so the recall line can name
   it.

2. **Mara (`src/maraidle.js`).** A new choice "Pip’s note" (topic `note`),
   whose reply reads `state.quests.pipnote`: `none` says Pip's notes have not
   reached her; `note_carried` says the note is still in the player's pack;
   `delivered` says she has read it and still smiles; `done` says she laughed
   and the two coins were well spent. `TOPIC_LABELS.note = 'Pip’s note'`.

3. **Wren (`src/wrenidle.js`).** A new choice "The arrears" (topic `arrears`),
   whose reply reads `state.quests.arrears`: `none` says she has not sent the
   pouch yet; `started` says the pouch is with Mara; `delivered` says the mark
   is being carried back; `done` says the books balance. `RECALL.arrears`
   names the subject.

Each module stays total: malformed quest tables fall back to the `none`
wording, never throw.

## Evidence

- Unit suites for the three idle modules plus `tests/dialogue.test.mjs`
  (new labels offered and remembered on the wired nodes).
- `scripts/test-round227.mjs` drives the booted game through the public
  dialogue entry points: each new label is offered, the reply reads the live
  state, and the topic is remembered. Wren's idle block sits on her terminal
  node (ledger closed and arrears done), so the check builds that state.

## Deviation from the subagent split

The three parts were meant to go to three subagents; the pool refused all
three immediately (503 "a request for this task is already running" then 429
"no tool-capable adapter"), so the three module edits, their tests and the
browser check were done directly in one pass.
