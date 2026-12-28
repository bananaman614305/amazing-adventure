// Round 172: the terrace view. The game never recorded that the player
// reached the terrace; these tests hold the module's totality contract and
// the Sable reaction lines: first visit is the only visit, the flag reads
// total on junk, and reactions appear only for active quests at a seen
// terrace, in quest order.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialState, setQuestStep
} from '../src/state.js';
import {
  visitTerrace, seenTerrace, terraceReaction, terraceReactions,
  REACTIONS, REACTION_LABELS, KEY_FOUND_LINE, KEY_DONE_LINE
} from '../src/terrace.js';

const JUNK = [undefined, null, 0, 'x', {}, [], () => {}, Symbol('s')];

test('visitTerrace is total: false on every junk input, never throws', () => {
  for (const j of JUNK) {
    assert.equal(visitTerrace(j), false);
  }
});

test('seenTerrace is total: false on every junk input, never throws', () => {
  for (const j of JUNK) {
    assert.equal(seenTerrace(j), false);
  }
});

test('a state without flags or quests tables is unusable', () => {
  assert.equal(visitTerrace({}), false);
  assert.equal(seenTerrace({}), false);
  assert.deepEqual(terraceReactions({}), []);
  assert.equal(terraceReaction({}, 'toll'), '');
});

test('first visit is the only visit', () => {
  const state = createInitialState();
  assert.equal(visitTerrace(state), true);
  assert.equal(seenTerrace(state), true);
  assert.equal(visitTerrace(state), false);
  assert.equal(visitTerrace(state), false);
});

test('reactions are empty before the terrace is seen', () => {
  const state = createInitialState();
  setQuestStep(state, 'toll', 'started');
  assert.equal(terraceReactions(state).length, 0);
  for (const id of Object.keys(REACTIONS)) {
    assert.equal(terraceReaction(state, id), '');
  }
});

test('at a seen terrace, only active quests get a reaction, in quest order', () => {
  const state = createInitialState();
  // Only quests that have a reaction line can appear. toll is quest 4,
  // wicks is a late chore; set their steps directly (startToll needs the
  // gate open, so go through state instead of the guards).
  setQuestStep(state, 'toll', 'started');
  setQuestStep(state, 'wicks', 'started');
  assert.equal(visitTerrace(state), true);
  const reactions = terraceReactions(state);
  assert.deepEqual(reactions.map((r) => r.quest), ['toll', 'wicks']);
  for (const r of reactions) {
    assert.equal(typeof r.line, 'string');
    assert.ok(r.line.length > 0);
    assert.ok(REACTIONS[r.quest] === r.line);
    // The choice is a button, so its label must be a short menu line, not the
    // whole spoken sentence.
    assert.equal(r.label, REACTION_LABELS[r.quest]);
    assert.ok(r.label.length <= 40, `label for ${r.quest} is a menu line`);
    assert.ok(r.label.length < r.line.length, `label for ${r.quest} is shorter than the reply`);
  }
});

test('every reaction has a short label, and every label a reaction', () => {
  assert.deepEqual(Object.keys(REACTION_LABELS).sort(), Object.keys(REACTIONS).sort());
  for (const [questId, label] of Object.entries(REACTION_LABELS)) {
    assert.equal(typeof label, 'string');
    assert.ok(label.length > 0 && label.length <= 40, `${questId} label is short`);
  }
});

test('terraceReaction is total on unknown quest ids and junk state', () => {
  const state = createInitialState();
  assert.equal(terraceReaction(state, 'nope'), '');
  assert.equal(terraceReaction(state, 42), '');
  assert.equal(terraceReaction(state, undefined), '');
  assert.equal(terraceReaction(null, 'toll'), '');
  // seen but the toll quest is not active => ''
  const state2 = createInitialState();
  visitTerrace(state2);
  assert.equal(terraceReaction(state2, 'toll'), '');
});

// Round 226: cheer and pipnote were the last two errands with no terrace line.
test('cheer and pipnote get a terrace reaction once the terrace is seen and they are active', () => {
  const state = createInitialState();
  setQuestStep(state, 'cheer', 'started');
  setQuestStep(state, 'pipnote', 'note_carried');
  assert.equal(terraceReaction(state, 'cheer'), '', 'not before the terrace is seen');
  assert.equal(terraceReaction(state, 'pipnote'), '');
  visitTerrace(state);
  assert.equal(terraceReaction(state, 'cheer'), REACTIONS.cheer);
  assert.equal(terraceReaction(state, 'pipnote'), REACTIONS.pipnote);
  const order = terraceReactions(state).map((r) => r.quest);
  // QUEST_ORDER puts cheer before the chores; CHORE_ORDER puts pipnote last.
  assert.deepEqual(order, ['cheer', 'pipnote']);
  assert.notEqual(REACTIONS.cheer, REACTIONS.pipnote);
  assert.ok(REACTION_LABELS.cheer.length <= 40 && REACTION_LABELS.pipnote.length <= 40);
  // Neither is offered once the quest is still untouched.
  const fresh = createInitialState();
  visitTerrace(fresh);
  assert.equal(terraceReaction(fresh, 'cheer'), '');
  assert.equal(terraceReaction(fresh, 'pipnote'), '');
});

// Round 240: Sable's terrace line for the key is the one reaction about a live
// errand with its own steps. The fresh and started states keep REACTIONS.key
// (Halden's hint names the crates south-east), while 'found' and 'done' move
// to lines that no longer send the player back to the grass.
test('the key reaction follows the key errand through found and done', () => {
  const lineFor = (status) => {
    const state = createInitialState();
    visitTerrace(state);
    state.quests.key = status;
    return { state, line: terraceReaction(state, 'key') };
  };
  const started = lineFor('started');
  const found = lineFor('found');
  const done = lineFor('done');

  assert.equal(started.line, REACTIONS.key);
  assert.match(started.line, /south-east|crates|grass/);

  assert.equal(found.line, KEY_FOUND_LINE);
  assert.notEqual(found.line, REACTIONS.key);
  assert.match(found.line, /grass/);
  assert.match(found.line, /east wall/);
  assert.match(found.line, /Halden/);
  assert.doesNotMatch(found.line, /pack|pocket|carrying/i);
  assert.doesNotMatch(found.line, /gate (is|stands) open|stands open/i);

  assert.equal(done.line, KEY_DONE_LINE);
  assert.notEqual(done.line, REACTIONS.key);
  assert.notEqual(done.line, KEY_FOUND_LINE);
  assert.match(done.line, /key back|key is back/i);
  assert.match(done.line, /gate stands open|gate is open/i);
  assert.doesNotMatch(done.line, /look (down|for)|go looking/i);

  assert.equal(new Set([REACTIONS.key, KEY_FOUND_LINE, KEY_DONE_LINE]).size, 3);

  // terraceReactions picks the same state-aware line and keeps the label.
  const list = terraceReactions(found.state);
  const entry = list.find((r) => r.quest === 'key');
  assert.ok(entry, 'key reaction is offered when active');
  assert.equal(entry.line, KEY_FOUND_LINE);
  assert.equal(entry.label, REACTION_LABELS.key);
  assert.ok(entry.label.length > 0 && entry.label.length <= 40);
  assert.ok(entry.label.length < entry.line.length);

  const doneList = terraceReactions(done.state).find((r) => r.quest === 'key');
  assert.equal(doneList.line, KEY_DONE_LINE);
});

test('the key reaction is total on junk and throwing quest tables', () => {
  const hostile = [
    // A junk key value falls back to the original line.
    { quests: { key: 9 }, expect: REACTIONS.key },
    { quests: { key: 'DONE' }, expect: REACTIONS.key },
    { quests: { key: 'exploded' }, expect: REACTIONS.key },
    // A null or missing row is no key errand at all, so Sable has no line.
    { quests: { key: null }, expect: '' },
    { quests: {}, expect: '' },
    // A throwing getter on the quests table must not throw; the state reads
    // as having no usable quests table at all, so the reaction is refused.
    { quests: { get key() { throw new Error('boom'); } }, expect: '' }
  ];
  for (const { quests, expect } of hostile) {
    const base = createInitialState();
    const state = { ...base, flags: { ...base.flags, seen_terrace: true }, quests };
    let got;
    try {
      got = terraceReaction(state, 'key');
    } catch (e) {
      assert.fail(`threw: ${e && e.message}`);
    }
    assert.equal(typeof got, 'string');
    assert.ok(!/NaN|undefined/.test(got));
    assert.equal(got, expect);
  }
  const throwing = createInitialState();
  visitTerrace(throwing);
  Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(terraceReaction(throwing, 'key'), '');
});
