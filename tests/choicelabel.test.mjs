import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appliedGain,
  gainLabel,
  standingLabel,
  restCostPhrase,
  restTargetPhase,
  jobCostLabel,
  signed,
  REPUTATION_BOUNDS
} from '../src/choicelabel.js';
import { REPUTATION_MAX, REPUTATION_MIN } from '../src/factions.js';
import { nextPhaseStart, phaseAt } from '../src/daynight.js';

// choicelabel owns the arithmetic that priced choices promise. The game's
// actions clamp reputation to [REPUTATION_MIN, REPUTATION_MAX] and round to a
// whole number; the lane vouch additionally raises the target to its Warm
// floor before the cap. Every test here pins a number the sentence will say
// against the number the action will apply, so the two can never drift apart
// without a test failing.

// A state table with hostile getters, for the totality cases.
const hostileTable = new Proxy({}, { get: () => { throw new Error('no'); } });
const hostileState = { reputation: hostileTable };

test('appliedGain applies the full delta inside the bounds', () => {
  assert.equal(appliedGain(0, 5), 5);
  assert.equal(appliedGain(50, 5), 5);
  assert.equal(appliedGain(-50, 5), 5);
});

test('appliedGain clamps at the reputation ceiling', () => {
  assert.equal(appliedGain(98, 5), 2);
  assert.equal(appliedGain(99, 8), 1);
  assert.equal(appliedGain(100, 10), 0);
  assert.equal(appliedGain(150, 10), 0); // junk above the cap reads as the cap
});

test('appliedGain clamps at the floor', () => {
  assert.equal(appliedGain(-98, -5), -2);
  assert.equal(appliedGain(-100, -1), 0);
  assert.equal(appliedGain(-150, -10), 0);
});

test('appliedGain applies negative deltas the same way', () => {
  assert.equal(appliedGain(100, -10), -10);
  // Reputation runs to -100, so a -10 request from 5 applies in full.
  assert.equal(appliedGain(5, -10), -10);
});

test('appliedGain rounds fractional input', () => {
  assert.equal(appliedGain(50.4, 5.6), 6); // 50.4 rounds to 50, 5.6 to 6
  assert.equal(appliedGain(49.5, 0.5), 1); // 49.5 to 50, then a rounded +1
});

test('appliedGain applies the warm floor before the cap', () => {
  assert.equal(appliedGain(0, 5, 25), 25); // floor dominates the flat gain
  assert.equal(appliedGain(24, 5, 25), 5); // 24+5 clears the floor, so the flat gain stands
  assert.equal(appliedGain(25, 5, 25), 5); // at the floor the flat gain shows
  assert.equal(appliedGain(26, 5, 25), 5); // floor below the target changes nothing
  assert.equal(appliedGain(98, 5, 25), 2); // cap still wins above the floor
  assert.equal(appliedGain(100, 5, 25), 0);
});

test('appliedGain is total: junk never throws, never NaN', () => {
  for (const v of [null, undefined, 'x', {}, [], NaN, Infinity, -Infinity, hostileState]) {
    const gain = appliedGain(v, v);
    assert.ok(Number.isInteger(gain), `appliedGain(${String(v)}) returned ${gain}`);
  }
  assert.doesNotThrow(() => appliedGain(hostileState, hostileState));
});

test('gainLabel states the gain the action will apply', () => {
  assert.equal(gainLabel(50, 5).label, '+5');
  assert.equal(gainLabel(50, 5).gain, 5);
  assert.equal(gainLabel(98, 5).gain, 2); // the action pays 2, not 5
  assert.equal(gainLabel(100, 5).gain, 0);
});

test('gainLabel flags the clip and keeps the game’s refusal voice', () => {
  const atCeiling = gainLabel(98, 5, 'The Market');
  assert.equal(atCeiling.clipped, true);
  assert.equal(atCeiling.label, '+2 (The Market cannot think better of you -- you are already as highly thought of as can be)');
  // At the cap the request is clipped to nothing, so the clip is still true even
  // though the label says "no change"; the choice itself is not offered at all.
  assert.equal(gainLabel(100, 5).clipped, true);
  const noChange = gainLabel(100, 5);
  assert.equal(noChange.label, 'no change');
});

test('gainLabel with no faction name uses the neutral fallback', () => {
  const clipped = gainLabel(99, 8);
  assert.ok(clipped.label.includes('They cannot think better of you'));
});

test('signed renders deltas as the game writes them', () => {
  assert.equal(signed(5), '+5');
  assert.equal(signed(-10), '-10');
  assert.equal(signed(0), '0');
  assert.equal(signed(2.7), '+3');
  assert.equal(signed('x'), '0');
  assert.equal(signed(NaN), '0');
});

test('standingLabel clamps each faction independently, like the action', () => {
  const { parts, label } = standingLabel(
    [{ factionId: 'watch', delta: 20 }, { factionId: 'trade', delta: -10 }],
    { watch: 'Watch', trade: 'Market' },
    { reputation: { watch: 98, trade: -95 } }
  );
  assert.equal(parts[0].gain, 2); // cap clips the Watch side
  assert.equal(parts[1].gain, -5); // floor clips the Market side
  assert.equal(label, 'Watch +2, Market -5');
});

test('standingLabel keeps the order and words the caller passes in', () => {
  const { label } = standingLabel(
    [{ factionId: 'trade', delta: 10 }],
    { trade: 'Market' },
    { trade: 0 }
  );
  assert.equal(label, 'Market +10');
});

test('standingLabel is total on junk', () => {
  assert.equal(standingLabel(null, null, null).label, 'nothing changes');
  assert.equal(standingLabel([null], {}, {}).label, 'They 0');
  assert.doesNotThrow(() => standingLabel(hostileState, hostileState, hostileState));
});

test('restCostPhrase names the phase the rest lands in', () => {
  assert.equal(restCostPhrase(0), 'the rest until dusk');
  assert.equal(restCostPhrase(70), 'the rest until night'); // dusk jumps to night start 105
  assert.equal(restCostPhrase(105), 'the rest until day'); // night wraps to day start 0
});

test('restCostPhrase agrees with the bench on every phase and every boundary', () => {
  for (let t = 0; t <= 180; t++) {
    const target = phaseAt(nextPhaseStart(t)).label.toLowerCase();
    assert.equal(restCostPhrase(t), `the rest until ${target}`, `clock ${t}`);
  }
  // Wrapping values land on the same phase as their wrapped clock.
  assert.equal(restCostPhrase(180), restCostPhrase(0));
  assert.equal(restCostPhrase(190), restCostPhrase(10));
});

test('restTargetPhase names the phase alone and is null on junk', () => {
  assert.equal(restTargetPhase(0), 'dusk');
  assert.equal(restTargetPhase(70), 'night');
  assert.equal(restTargetPhase(105), 'day');
  assert.equal(restTargetPhase('x'), null);
  assert.equal(restTargetPhase(null), null);
  assert.equal(restTargetPhase(hostileState), null);
});

test('restCostPhrase is total on junk clocks', () => {
  assert.equal(restCostPhrase(null), 'the rest of this time');
  assert.equal(restCostPhrase(undefined), 'the rest of this time');
  assert.equal(restCostPhrase('x'), 'the rest of this time');
  assert.equal(restCostPhrase(NaN), 'the rest of this time');
  assert.equal(restCostPhrase(Infinity), 'the rest of this time');
  assert.doesNotThrow(() => restCostPhrase(hostileState));
});

test('jobCostLabel names coins exactly and time by phase', () => {
  assert.equal(jobCostLabel({ cost: { coins: 2 } }, 0), 'costs 2 coins');
  assert.equal(jobCostLabel({ cost: { time: true } }, 80), 'costs the rest until night');
  assert.equal(jobCostLabel({ cost: { coins: 1, time: true } }, 120), 'costs 1 coin and the rest until day');
  assert.equal(jobCostLabel({ cost: { coins: 1 } }), 'costs 1 coin'); // no clock, no time part
});

test('jobCostLabel with no cost still says the truth: every job costs time', () => {
  assert.equal(jobCostLabel({}, 0), 'costs nothing but time');
  assert.equal(jobCostLabel({}, 200), 'costs nothing but time');
});

test('jobCostLabel is total on junk jobs and clocks', () => {
  assert.equal(jobCostLabel(null), 'costs nothing but time');
  assert.equal(jobCostLabel(undefined, 'x'), 'costs nothing but time');
  assert.equal(jobCostLabel(hostileState, hostileState), 'costs nothing but time');
  assert.doesNotThrow(() => jobCostLabel({ cost: null }));
});

test('the bounds re-exported here are the factions table’s bounds', () => {
  assert.equal(REPUTATION_BOUNDS.min, REPUTATION_MIN);
  assert.equal(REPUTATION_BOUNDS.max, REPUTATION_MAX);
});

test('determinism: identical calls return identical values', () => {
  const a = appliedGain(98, 5, 25);
  const b = appliedGain(98, 5, 25);
  assert.equal(a, b);
  assert.deepEqual(gainLabel(99, 8), gainLabel(99, 8));
  assert.deepEqual(standingLabel([{ factionId: 'trade', delta: 10 }], { trade: 'Market' }, { trade: 50 }),
    standingLabel([{ factionId: 'trade', delta: 10 }], { trade: 'Market' }, { trade: 50 }));
});
