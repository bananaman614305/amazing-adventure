// The plaza work board's pure decision layer: slips, costs, pay and availability.
import test from 'node:test';
import assert from 'node:assert/strict';
import { WORK_BOARD_ORDER, workCostLabel, workFaction, workSlip, workBoard, WORK_BOARD_INTRO } from '../src/workboard.js';
import { JOBS } from '../src/repair.js';
import { FACTIONS, changeReputation } from '../src/factions.js';
import { createInitialState } from '../src/state.js';

test('WORK_BOARD_ORDER is frozen and equals the documented order', () => {
  assert.ok(Object.isFrozen(WORK_BOARD_ORDER));
  assert.deepEqual([...WORK_BOARD_ORDER], ['sweep', 'carry', 'drill']);
});

test('workBoard sanitizes malformed state and still posts three slips', () => {
  for (const s of [null, undefined, {}, { flags: {} }]) {
    assert.doesNotThrow(() => workBoard(s));
    const slips = workBoard(s);
    assert.equal(slips.length, 3);
  }
});

test('workBoard returns slips in order with the required fields', () => {
  const state = createInitialState();
  state.flags.coins = 30;
  const slips = workBoard(state);
  assert.deepEqual(slips.map((s) => s.id), ['sweep', 'carry', 'drill']);
  for (const slip of slips) {
    for (const key of ['title', 'cost', 'pay', 'factionId', 'factionName', 'available', 'reason', 'label']) {
      assert.ok(Object.prototype.hasOwnProperty.call(slip, key), key);
    }
  }
});

test('workCostLabel names the phase a time cost really spends', () => {
  // A rest jumps the clock to the next phase start (main.js restOnBench), so
  // with a clock the sentence names where it lands; "the rest of the hour" was
  // up to seven in-world hours wrong.
  assert.equal(workCostLabel(JOBS.sweep, 0), 'costs the rest until dusk');
  assert.equal(workCostLabel(JOBS.carry, 0), 'costs 2 coins');
  assert.equal(workCostLabel(JOBS.drill, 0), 'costs 1 coin and the rest until dusk');
  assert.equal(workCostLabel(JOBS.sweep, 80), 'costs the rest until night'); // dusk jumps to night start 105
  // Without a clock it makes no duration claim at all rather than guessing.
  assert.equal(workCostLabel(JOBS.sweep), 'costs the rest of this time');
});

test('workCostLabel is total on junk unlike the old export', () => {
  for (const v of [null, undefined, 5, 'x', {}, { cost: null }, { cost: {} }]) {
    assert.equal(workCostLabel(v, 0), 'costs nothing but time');
    assert.equal(workCostLabel(v), 'costs nothing but time');
  }
  assert.equal(workCostLabel(JOBS.sweep, 'x'), 'costs the rest of this time');
});

test('workFaction returns the FACTIONS entry or null', () => {
  assert.strictEqual(workFaction(JOBS.sweep), FACTIONS.keepers);
  assert.strictEqual(workFaction(JOBS.carry), FACTIONS.trade);
  assert.strictEqual(workFaction(JOBS.drill), FACTIONS.watch);
  for (const v of [null, undefined, {}, { factionId: 'nope' }, { factionId: 5 }]) {
    assert.equal(workFaction(v), null);
  }
});

test('labels at neutral standing with 30 coins and a clock', () => {
  const state = createInitialState();
  state.flags.coins = 30;
  const slips = workBoard(state, 0);
  assert.equal(slips[0].label, 'Sweep the fountain steps (costs the rest until dusk) — The Keepers +8');
  assert.equal(slips[1].label, 'Carry crates for the stallholders (costs 2 coins) — The Market +8');
  assert.equal(slips[2].label, 'Drill with the gate watch (costs 1 coin and the rest until dusk) — The Watch +8');
});

test('a slip at the ceiling promises the applied gain, not the full pay', () => {
  // The defect this round exists for: payFor still says 8, but
  // changeReputation can only add 1 at 99, so the slip must say +1.
  const state = createInitialState();
  state.flags.coins = 30;
  changeReputation(state, 'keepers', 99);
  const sweep = workBoard(state)[0];
  assert.equal(sweep.available, true);
  assert.equal(sweep.pay, 1);
  assert.ok(sweep.label.endsWith('— The Keepers +1'), sweep.label);

  // A real work() call at that score must apply exactly what the slip said.
  const before = state.reputation.keepers;
  changeReputation(state, 'keepers', sweep.pay);
  assert.equal(state.reputation.keepers - before, sweep.pay);
});

test('availability follows canWork', () => {
  const broke = createInitialState();
  broke.flags.coins = 0;
  const carry = workBoard(broke)[1];
  assert.equal(carry.available, false);
  assert.equal(carry.label, 'Carry crates for the stallholders — You need 2 coins for this.');
  const funded = createInitialState();
  funded.flags.coins = 30;
  assert.equal(workBoard(funded)[1].available, true);

  const revered = createInitialState();
  revered.flags.coins = 30;
  changeReputation(revered, 'keepers', 100);
  const sweep = workBoard(revered)[0];
  assert.equal(sweep.available, false);
  assert.equal(sweep.reason, 'They could not think better of you than they already do.');
});

test('pay follows payFor across tiers', () => {
  const hostile = createInitialState();
  hostile.flags.coins = 30;
  changeReputation(hostile, 'keepers', -80);
  assert.equal(workBoard(hostile)[0].pay, 4);

  const cold = createInitialState();
  cold.flags.coins = 30;
  changeReputation(cold, 'keepers', -40);
  assert.equal(workBoard(cold)[0].pay, 6);

  const neutral = createInitialState();
  neutral.flags.coins = 30;
  assert.equal(workBoard(neutral)[0].pay, 8);
});

test('workSlip returns null for junk jobs and a slip for a valid state', () => {
  assert.equal(workSlip(null, createInitialState()), null);
  assert.equal(workSlip({}, createInitialState()), null);
  const state = createInitialState();
  state.flags.coins = 30;
  const slip = workSlip(JOBS.sweep, state);
  assert.ok(slip !== null && slip.id === 'sweep');
});

test('workBoard is deterministic and returns a fresh array each call', () => {
  const state = createInitialState();
  state.flags.coins = 30;
  const a = workBoard(state);
  const b = workBoard(state);
  assert.deepEqual(a, b);
  assert.notEqual(a, b);
});

test('WORK_BOARD_INTRO is a non-empty string mentioning three slips', () => {
  assert.equal(typeof WORK_BOARD_INTRO, 'string');
  assert.ok(WORK_BOARD_INTRO.length > 0);
  assert.ok(WORK_BOARD_INTRO.includes('three slips'));
});
