// The next-move guidance: the tracker's empty sentence and the answer to a
// use key pressed with nothing in reach. Pure, so every branch is reachable
// from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP_OBJECTIVES,
  stepObjective,
  objectiveLine,
  useMissed
} from '../src/objective.js';
import { createInitialState, QUESTS, QUEST_ORDER, CHORE_ORDER } from '../src/state.js';

const ALL_IDS = [...QUEST_ORDER, ...CHORE_ORDER];

test('every quest step in the game has exactly one objective sentence', () => {
  // The guard that makes the table trustworthy: a new step id in state.js with
  // no guidance here would leave the tracker silent at exactly the moment a
  // player needs it most, and nothing else would notice.
  for (const id of ALL_IDS) {
    const quest = QUESTS[id];
    assert.ok(quest, `${id} exists in QUESTS`);
    const goals = STEP_OBJECTIVES[id];
    assert.ok(goals, `${id} has an objective table`);
    for (const step of quest.steps) {
      assert.equal(typeof goals[step.id], 'string', `${id}.${step.id} has a line`);
      assert.ok(goals[step.id].length > 10, `${id}.${step.id} says something real`);
    }
  }
  // And nothing extra: a step table for a quest that does not exist is dead
  // wording that no test of the game would ever reach, and a stray step key
  // under a real quest is a sentence the game can never show.
  for (const id of Object.keys(STEP_OBJECTIVES)) {
    assert.ok(ALL_IDS.includes(id), `${id} is a real quest id`);
    const realSteps = new Set(QUESTS[id].steps.map((step) => step.id));
    for (const stepId of Object.keys(STEP_OBJECTIVES[id])) {
      assert.ok(realSteps.has(stepId), `${id}.${stepId} is a real step`);
    }
  }
});

test('stepObjective returns the exact step line for every live step', () => {
  for (const id of ALL_IDS) {
    for (const step of QUESTS[id].steps) {
      const state = createInitialState();
      state.quests[id] = step.id;
      assert.equal(stepObjective(state, id), STEP_OBJECTIVES[id][step.id],
        `${id}.${step.id} reads its own line`);
    }
  }
});

test('stepObjective is empty for none, done, unknown steps and junk input', () => {
  const state = createInitialState();
  // Every quest starts 'none': no line for any of them.
  for (const id of ALL_IDS) assert.equal(stepObjective(state, id), '');
  for (const id of ALL_IDS) {
    const done = createInitialState();
    done.quests[id] = 'done';
    assert.equal(stepObjective(done, id), '');
    const odd = createInitialState();
    odd.quests[id] = 'halfway-ish';
    assert.equal(stepObjective(odd, id), '');
  }
  // Junk ids, junk states and inherited keys must all read as no guidance.
  for (const id of [null, undefined, '', 'constructor', 'toString', '__proto__', 42, {}]) {
    assert.equal(stepObjective(state, id), '');
  }
  for (const bad of [null, undefined, 0, 'state', [], {}, { quests: null }, { quests: 'x' }]) {
    assert.equal(stepObjective(bad, 'lanterns'), '');
  }
});

test('the fresh-start line names the control the device actually has', () => {
  const state = createInitialState();
  assert.equal(
    objectiveLine(state),
    'Walk up to one of the people in the plaza and press E to talk.'
  );
  assert.equal(
    objectiveLine(state, { device: 'touch' }),
    'Walk up to one of the people in the plaza and tap Use to talk.'
  );
  // The two devices must not be given each other's wording.
  assert.doesNotMatch(objectiveLine(state), /tap Use/);
  assert.doesNotMatch(objectiveLine(state, { device: 'touch' }), /press E/);
});

test('the closed-spine line welcomes free play and does not claim work remains', () => {
  const state = createInitialState();
  for (const id of QUEST_ORDER) state.quests[id] = 'done';
  const line = objectiveLine(state);
  assert.match(line, /Every errand in the plaza is closed/i);
  assert.doesNotMatch(line, /Talk to the people/i);
  // A chore still open means there is work left, so the invitation returns.
  state.quests.wicks = 'started';
  assert.equal(objectiveLine(state), 'Walk up to one of the people in the plaza and press E to talk.');
});

test('an empty tracker with a quest still open still names the next move', () => {
  // journalEntries would normally list an active quest, so the tracker's empty
  // branch should never coincide with open work. If a malformed save gets there
  // anyway, the invitation is still actionable, never a claim that nothing is
  // happening or an empty string.
  const state = createInitialState();
  state.quests.lanterns = 'started';
  assert.match(objectiveLine(state), /Walk up to one of the people in the plaza/);
});

test('objectiveLine is total across hostile states and option shapes', () => {
  const hostileStates = [
    undefined, null, 0, 42, 'state', [], [1, 2], {},
    { quests: 'garbage' }, { quests: null }, { quests: [] },
    { quests: { lanterns: 42 } }, { quests: { lanterns: 'constructor' } },
    { quests: Object.create({ lanterns: 'started' }) },
    { quests: { lanterns: 'started', key: 'done' } }
  ];
  const hostileOptions = [undefined, null, 0, 'x', [], {}, { device: null }, { device: 42 }];
  for (const state of hostileStates) {
    for (const options of hostileOptions) {
      assert.doesNotThrow(() => objectiveLine(state, options));
      const out = objectiveLine(state, options);
      assert.equal(typeof out, 'string');
      assert.ok(out.length > 0, 'always a usable sentence');
      assert.ok(!/NaN|undefined|null/.test(out), `clean: ${out}`);
      assert.ok(!/tap Use/.test(out), 'a junk device reads as keyboard, not touch');
    }
  }
});

test('useMissed names the nearest person when one is out of reach', () => {
  assert.equal(
    useMissed({ nearbyName: 'Mara the Keeper' }),
    'Too far from Mara the Keeper. Walk closer, then press E.'
  );
  assert.equal(
    useMissed({ nearbyName: 'Mara the Keeper', device: 'touch' }),
    'Too far from Mara the Keeper. Walk closer, then tap Use.'
  );
  // Whitespace around a name is trimmed, and a blank name is no name at all.
  assert.equal(useMissed({ nearbyName: '  Pip  ' }),
    'Too far from Pip. Walk closer, then press E.');
  assert.equal(
    useMissed({ nearbyName: '   ' }),
    'Nothing close enough to use. Walk up to someone or something, then press E.'
  );
});

test('useMissed without a name still says what to do, on both devices', () => {
  assert.equal(
    useMissed(),
    'Nothing close enough to use. Walk up to someone or something, then press E.'
  );
  assert.equal(
    useMissed({ device: 'touch' }),
    'Nothing close enough to use. Walk up to someone or something, then tap Use.'
  );
});

test('useMissed is total on null, junk options and junk names', () => {
  for (const options of [undefined, null, 0, 'x', [], {}, { nearbyName: null },
    { nearbyName: 42 }, { nearbyName: {} }, { nearbyName: 'constructor' },
    { device: 'touch', nearbyName: null }]) {
    assert.doesNotThrow(() => useMissed(options));
    const out = useMissed(options);
    assert.equal(typeof out, 'string');
    assert.ok(!/NaN|undefined|null|\[object Object\]/.test(out), `clean: ${out}`);
  }
});

test('totality holds against throwing getters and revoked proxies', () => {
  // The header promises totality for every argument shape, and an object with a
  // getter that throws is a shape. The live save is sanitised on load, but the
  // promise is about the function, not about the caller's care.
  const getterState = {};
  Object.defineProperty(getterState, 'quests', { get() { throw new Error('boom'); } });
  const getterOptions = {};
  Object.defineProperty(getterOptions, 'device', { get() { throw new Error('boom'); } });
  const getterName = {};
  Object.defineProperty(getterName, 'nearbyName', { get() { throw new Error('boom'); } });
  const getterQuests = { quests: {} };
  Object.defineProperty(getterQuests.quests, 'lanterns', { get() { throw new Error('boom'); } });
  const revoked = Proxy.revocable({}, {});
  revoked.revoke();
  const cases = [
    () => objectiveLine(getterState),
    () => stepObjective(getterState, 'lanterns'),
    () => stepObjective(getterQuests, 'lanterns'),
    () => objectiveLine({}, getterOptions),
    () => useMissed(getterOptions),
    () => useMissed(getterName),
    () => objectiveLine(revoked.proxy),
    () => stepObjective(revoked.proxy, 'lanterns'),
    () => useMissed(revoked.proxy)
  ];
  for (const call of cases) {
    let out;
    assert.doesNotThrow(() => { out = call(); }, call.toString());
    assert.equal(typeof out, 'string');
    assert.ok(!/NaN|undefined|null|\[object Object\]/.test(out), `clean: ${out}`);
  }
});

test('inherited quest statuses are not recorded statuses', () => {
  // A status on the prototype is not a step the save wrote down. Reading it
  // would let a junk save look finished (or in progress) with none of the
  // game's own records behind it, so own-property reads only.
  const inherited = { lanterns: 'started', key: 'started' };
  const closedByPrototype = { quests: Object.create(inherited) };
  assert.equal(stepObjective(closedByPrototype, 'lanterns'), '');
  assert.match(objectiveLine(closedByPrototype), /Walk up to one of the people/);

  const doneByPrototype = { quests: Object.create(Object.fromEntries(QUEST_ORDER.map((id) => [id, 'done']))) };
  // Every spine quest "done" on the prototype is not a closed spine.
  assert.match(objectiveLine(doneByPrototype), /Walk up to one of the people/);
});

test('determinism: the same inputs give byte-identical sentences', () => {
  const state = createInitialState();
  state.quests.ledger = 'booked';
  assert.equal(stepObjective(state, 'ledger'), stepObjective(state, 'ledger'));
  assert.equal(objectiveLine(state), objectiveLine(state));
  assert.equal(useMissed({ nearbyName: 'Wren' }), useMissed({ nearbyName: 'Wren' }));
  // The module consumes no randomness and reads no clock, so a second call
  // after unrelated state changes reads the same while the step is unchanged.
  state.flags = { coins: 3 };
  assert.equal(stepObjective(state, 'ledger'), STEP_OBJECTIVES.ledger.booked);
});