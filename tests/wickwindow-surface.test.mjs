// Round 196: every surface that tells the player when the wick round may be
// walked must quote the one shared phrase. The round found the guard accepting
// dusk OR night while eleven player-facing sentences said only "at dusk", so a
// night-phase player believed the round had closed when it had not. This test
// is the drift guard: the phrase has one owner (src/wickwindow.js), and every
// surface below must carry it. If a future round re-typed a sentence by hand,
// the test names the surface.
import test from 'node:test';
import assert from 'node:assert/strict';

import { WICK_WINDOW_PHRASE, WICK_WINDOW_PHASES } from '../src/wickwindow.js';
import { trimWicks, startWicks, setQuestStep, createInitialState, questStatus, journalEntries, QUEST_ORDER, CHORE_ORDER } from '../src/state.js';
import { QUESTS } from '../src/state.js';
import { startConversation, applyChoice, DIALOGUE } from '../src/dialogue.js';
import { stepObjective } from '../src/objective.js';
import { REACTIONS } from '../src/terrace.js';
import { buildEpilogue } from '../src/epilogue.js';
import { wicksHint } from '../src/areas.js';

function afterLanterns() {
  const state = createInitialState();
  setQuestStep(state, 'lanterns', 'done');
  return state;
}

test('the open phases and the acceptance are the same set', () => {
  const state = afterLanterns();
  startWicks(state);
  for (const phase of WICK_WINDOW_PHASES) {
    const s = afterLanterns();
    startWicks(s);
    assert.equal(trimWicks(s, phase).changed, true, `${phase} is open`);
  }
  const s = afterLanterns();
  startWicks(s);
  for (const phase of ['day', 'dawn', undefined, null, 0]) {
    const t = afterLanterns();
    startWicks(t);
    assert.equal(trimWicks(t, phase).changed, false, `${phase} is shut`);
  }
});

test('Mara’s three wicks lines quote the shared phrase', () => {
  // The offer and not-yet lines are the choice's `next` nodes: the not-yet
  // branch reads the quest status when next() runs, so capture it before
  // applyChoice moves the state. The reminder choice has no action at all.
  const state = afterLanterns();
  const offer = startConversation(state, 'mara');
  const offerChoice = offer.choices.find((c) => /else need doing/.test(c.label));
  assert.ok(offerChoice.next().text.includes(WICK_WINDOW_PHRASE), 'the offer line');
  applyChoice(state, 'mara', offerChoice);

  const reminder = startConversation(state, 'mara');
  const about = reminder.choices.find((c) => /About the wick round/.test(c.label));
  const aboutNode = about.next();
  assert.ok(aboutNode.text.includes(WICK_WINDOW_PHRASE), 'the reminder line');
  assert.ok(aboutNode.text.includes('when the lanterns are lit'), 'the reminder names the lit lanterns');

  trimWicks(state, 'dusk');
  const walked = startConversation(state, 'mara');
  const close = walked.choices.find((c) => /wick round is walked/.test(c.label));
  assert.ok(close.next().text.includes(WICK_WINDOW_PHRASE), 'the not-yet line');
  applyChoice(state, 'mara', close);
});

test('the objective names the same window', () => {
  const state = afterLanterns();
  startWicks(state);
  assert.ok(stepObjective(state, 'wicks').includes(WICK_WINDOW_PHRASE));
});

test('the journal entries and the done text carry the phrase', () => {
  const state = afterLanterns();
  startWicks(state);
  const started = journalEntries(state).find((e) => e.id === 'wicks');
  assert.ok(started.text.includes(WICK_WINDOW_PHRASE));
  trimWicks(state, 'dusk');
  const trimmed = journalEntries(state).find((e) => e.id === 'wicks');
  assert.ok(trimmed.text.includes(WICK_WINDOW_PHRASE));
  assert.ok(QUESTS.wicks.done.includes(WICK_WINDOW_PHRASE));
});

test('the terrace reaction and the epilogue carry the phrase', () => {
  assert.ok(REACTIONS.wicks.includes(WICK_WINDOW_PHRASE));
  // buildEpilogue only speaks for a finished story: every spine quest done,
  // with the outcome and standing tables the epilogue reads, and the chores
  // themselves marked done so the wicks side-work line is included.
  const state = createInitialState();
  for (const questId of QUEST_ORDER) state.quests[questId] = 'done';
  for (const choreId of CHORE_ORDER) state.quests[choreId] = 'done';
  state.outcomes = {};
  state.reputation = { keepers: 0, trade: 0, watch: 0 };
  const epilogue = buildEpilogue(state);
  const line = epilogue.sidework.find((l) => l.choreId === 'wicks');
  assert.ok(line, 'the wicks side-work line exists');
  assert.ok(line.text.includes(WICK_WINDOW_PHRASE));
});

test('the hotspot hint agrees with the guard', () => {
  const state = afterLanterns();
  startWicks(state);
  assert.equal(wicksHint(state, 'dusk'), 'trim the plaza lanterns');
  assert.equal(wicksHint(state, 'night'), 'trim the plaza lanterns', 'the night hint must offer the trim too');
  assert.equal(wicksHint(state, 'day'), 'the plaza lanterns');
});
