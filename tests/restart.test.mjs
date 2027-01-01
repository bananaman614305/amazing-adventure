// "Begin again". The properties that matter: a fresh game shows no offer, every
// kind of progress flips it on, the armed confirmation only applies when there
// is something to clear, and hostile input is answered rather than thrown at.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/state.js';
import {
  RESTART_LABEL, RESTART_ARMED_LABEL, RESTART_TOAST, RESTART_SPOKEN,
  RESTART_WORLD, hasProgress, restartOffer
} from '../src/restart.js';

test('the wording constants are the agreed strings', () => {
  assert.equal(RESTART_LABEL, 'Begin again');
  assert.equal(RESTART_ARMED_LABEL, 'Begin again? Press again to clear your progress');
  assert.equal(RESTART_TOAST, 'You begin again. The plaza is as you first found it.');
  assert.equal(RESTART_SPOKEN, 'You begin again. Everything you did here has been cleared.');
  assert.notEqual(RESTART_TOAST, RESTART_SPOKEN, 'the spoken form is its own line');
});

test('the restart world is frozen and holds the first morning', () => {
  assert.deepEqual({ ...RESTART_WORLD }, { x: 0, z: 13, yaw: 0, clock: 8 });
  assert.equal(Object.isFrozen(RESTART_WORLD), true);
  assert.throws(() => { RESTART_WORLD.x = 99; }, TypeError);
  assert.equal(RESTART_WORLD.x, 0);
});

test('a fresh state has no progress and no offer', () => {
  const fresh = createInitialState();
  assert.equal(hasProgress(fresh), false);
  assert.deepEqual(restartOffer(fresh), { show: false, armed: false, label: RESTART_LABEL });
  assert.deepEqual(restartOffer(fresh, true), { show: false, armed: false, label: RESTART_LABEL },
    'arming a state with nothing to clear is ignored');
});

test('each kind of progress flips the offer on', () => {
  const ways = {
    'quest step': () => { const s = createInitialState(); s.quests.lanterns = 'started'; return s; },
    'quest done': () => { const s = createInitialState(); s.quests.key = 'done'; return s; },
    'chore step': () => { const s = createInitialState(); s.quests.wicks = 'trimmed'; return s; },
    item: () => { const s = createInitialState(); s.inventory.push('lantern_oil'); return s; },
    perk: () => { const s = createInitialState(); s.perks.oswin_debt = true; return s; },
    outcome: () => { const s = createInitialState(); s.outcomes.toll = 'waived'; return s; },
    memory: () => { const s = createInitialState(); s.memory.mara = { talks: 1, lastTopic: 'lanterns', opinion: 0 }; return s; },
    'coins spent': () => { const s = createInitialState(); s.flags.coins = 2; return s; },
    'coins earned': () => { const s = createInitialState(); s.flags.coins = 9; return s; }
  };
  for (const [label, build] of Object.entries(ways)) {
    const state = build();
    assert.equal(hasProgress(state), true, `${label} counts as progress`);
    assert.equal(restartOffer(state).show, true, `${label} shows the offer`);
  }
});

test('a quest value of none and the fresh coins are not progress', () => {
  const state = createInitialState();
  state.quests.lanterns = 'none';
  state.flags.coins = 6;
  assert.equal(hasProgress(state), false);
});

test('restartOffer gives the idle and armed labels', () => {
  const state = createInitialState();
  state.quests.lanterns = 'started';

  const idle = restartOffer(state);
  assert.deepEqual(idle, { show: true, armed: false, label: RESTART_LABEL });

  const armed = restartOffer(state, true);
  assert.deepEqual(armed, { show: true, armed: true, label: RESTART_ARMED_LABEL });

  const notArmed = restartOffer(state, false);
  assert.deepEqual(notArmed, { show: true, armed: false, label: RESTART_LABEL });

  // Truthiness of the armed flag is all that matters.
  assert.equal(restartOffer(state, 1).armed, true);
  assert.equal(restartOffer(state, 'yes').armed, true);
  assert.equal(restartOffer(state, 0).armed, false);
});

test('hostile inputs return total results and never throw', () => {
  const hostile = [undefined, null, 42, 'x', {}, { quests: null, inventory: 'nope', flags: null }];
  for (const junk of hostile) {
    assert.equal(hasProgress(junk), false, `${String(junk)} has no progress`);
    const offer = restartOffer(junk);
    assert.deepEqual(offer, { show: false, armed: false, label: RESTART_LABEL });
    const armedOffer = restartOffer(junk, true);
    assert.deepEqual(armedOffer, { show: false, armed: false, label: RESTART_LABEL });
  }
});

test('a throwing getter is treated as no progress', () => {
  const trap = {};
  Object.defineProperty(trap, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(hasProgress(trap), false);
});

test('non-finite and non-numeric coins do not count as progress', () => {
  for (const coins of [NaN, Infinity, -Infinity, '6', null, undefined]) {
    const state = createInitialState();
    state.flags.coins = coins;
    assert.equal(hasProgress(state), false, `${String(coins)} coins is not progress`);
  }
});

test('results are deterministic', () => {
  const state = createInitialState();
  state.quests.lanterns = 'started';
  assert.deepEqual(restartOffer(state, true), restartOffer(state, true));
  assert.deepEqual(restartOffer(state), restartOffer(state));
  const fresh = createInitialState();
  assert.equal(hasProgress(fresh), hasProgress(createInitialState()));
});
