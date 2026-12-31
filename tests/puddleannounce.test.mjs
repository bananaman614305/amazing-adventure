// Unit suite for src/puddleannounce.js: the describe key must say rainwater
// stands in the plaza's hollows exactly when the open-sky surface wetness is
// at or above WETNESS_THRESHOLD (the same rule the puddle field reads), stay
// silent on the lane, on outside ground and on a dry clock, and never throw or
// leak NaN on junk input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { puddleStanding, puddleSentence, PUDDLE_STANDING, PUDDLE_STANDING_AREAS } from '../src/puddleannounce.js';
import { surfaceWetness, WETNESS_THRESHOLD } from '../src/wetness.js';

test('the sentence wording is pinned exactly', () => {
  assert.equal(PUDDLE_STANDING, 'Rainwater stands in the hollows of the paving.');
  assert.equal(PUDDLE_STANDING_AREAS.plaza, true);
  assert.equal(Object.isFrozen(PUDDLE_STANDING_AREAS), true);
});

test('a dry clock gives no sentence on the plaza', () => {
  for (const t of [0, 45, 60, 120]) {
    assert.equal(puddleSentence(t, 'plaza'), '', `t=${t} should be dry`);
    assert.equal(puddleStanding(t, 'plaza'), false, `t=${t} should not stand`);
  }
});

test('the plaza holds water at the dusk, day and night peaks', () => {
  for (const t of [75, 15, 135]) {
    assert.ok(surfaceWetness(t) >= WETNESS_THRESHOLD, `t=${t} should be wet`);
    assert.equal(puddleStanding(t, 'plaza'), true);
    assert.equal(puddleSentence(t, 'plaza'), PUDDLE_STANDING);
  }
});

test('the lane and outside ground give no plaza sentence', () => {
  for (const area of ['lane', 'outside', undefined]) {
    assert.equal(puddleSentence(75, area), '', `area ${String(area)}`);
    assert.equal(puddleStanding(75, area), false);
  }
});

test('the sentence agrees with surfaceWetness >= WETNESS_THRESHOLD across the cycle', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const want = surfaceWetness(t) >= WETNESS_THRESHOLD;
    assert.equal(puddleStanding(t, 'plaza'), want, `plaza t=${t}`);
    assert.equal(puddleSentence(t, 'plaza'), want ? PUDDLE_STANDING : '', `sentence t=${t}`);
    assert.equal(puddleStanding(t, 'lane'), false, `lane t=${t}`);
  }
});

test('the clock wraps on the weather cycle', () => {
  assert.equal(puddleStanding(180 + 75, 'plaza'), puddleStanding(75, 'plaza'));
  assert.equal(puddleStanding(-180 + 75, 'plaza'), puddleStanding(75, 'plaza'));
  assert.equal(puddleStanding(360 + 45, 'plaza'), false);
});

test('junk clocks read dry and never throw', () => {
  for (const t of [NaN, Infinity, -Infinity, '75', null, undefined, {}, [], true]) {
    assert.equal(puddleStanding(t, 'plaza'), false, `clock ${String(t)}`);
    assert.equal(puddleSentence(t, 'plaza'), '');
  }
});

test('junk or hostile areas read as not-paved and never throw', () => {
  const areas = ['Plaza', 'plaza ', '', 'road', 7, null, undefined, {}, ['plaza'], true, new String('plaza'),
    'toString', '__proto__', { toString() { throw new Error('boom'); } }];
  areas.forEach((area, i) => {
    // Not String(area) in the message: the hostile object's toString throws.
    assert.equal(puddleStanding(75, area), false, `area #${i}`);
    assert.equal(puddleSentence(75, area), '', `area #${i}`);
  });
});

test('deterministic: repeated calls give identical answers', () => {
  for (const t of [0, 15, 45, 75, 105, 135]) {
    assert.equal(puddleStanding(t, 'plaza'), puddleStanding(t, 'plaza'));
    assert.equal(puddleSentence(t, 'plaza'), puddleSentence(t, 'plaza'));
  }
});

// --- Round 265: the lane's open ends hold the same standing water ---------

test('the lane speaks the puddle sentence only at its open ends', () => {
  assert.equal(puddleStanding(75, 'lane', { x: 10, z: -17.8 }), true, 'gate approach');
  assert.equal(puddleSentence(75, 'lane', { x: 10, z: -17.8 }), PUDDLE_STANDING);
  assert.equal(puddleStanding(75, 'lane', { x: 10, z: -25.2 }), true, 'far dark end');
  assert.equal(puddleStanding(75, 'lane', { x: 10, z: -21 }), false, 'under the canopy');
  assert.equal(puddleSentence(75, 'lane', { x: 10, z: -21 }), '');
  assert.equal(puddleStanding(75, 'lane'), false, 'no point keeps the old answer');
  assert.equal(puddleStanding(0, 'lane', { x: 10, z: -17.8 }), false, 'dry clock');
  assert.equal(puddleStanding(75, 'plaza', { x: 10, z: -21 }), true, 'plaza unaffected');
});

test('lane points follow the wetness cycle and hostile points never throw', () => {
  for (let t = 0; t <= 180; t += 5) {
    assert.equal(puddleStanding(t, 'lane', { x: 10, z: -25.2 }), surfaceWetness(t) >= WETNESS_THRESHOLD, `t=${t}`);
  }
  const hostile = { get x() { throw new Error('boom'); }, z: 0 };
  for (const point of [hostile, 'lane', 7, [], { x: NaN, z: -18 }]) {
    assert.equal(puddleStanding(75, 'lane', point), false);
    assert.equal(puddleSentence(75, 'lane', point), '');
  }
});
