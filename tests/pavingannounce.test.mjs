// Unit suite for src/pavingannounce.js: the describe key must say the plaza's
// open paving is soaked exactly when the open-sky floor finish reads wet
// (surfaceWetness >= WETNESS_THRESHOLD), stay silent on the lane, on outside
// ground and on a dry clock, and never throw or leak NaN on junk input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pavingSoaked, pavingSentence, PAVING_SOAKED, PAVING_SOAKED_AREAS } from '../src/pavingannounce.js';
import { surfaceWetness, WETNESS_THRESHOLD } from '../src/wetness.js';

test('the sentence wording is pinned exactly', () => {
  assert.equal(PAVING_SOAKED, 'The paving is soaked with rain.');
  assert.equal(PAVING_SOAKED_AREAS.plaza, true);
  assert.equal(Object.isFrozen(PAVING_SOAKED_AREAS), true);
});

test('a dry clock gives no sentence on the plaza', () => {
  for (const t of [0, 45, 60, 120]) {
    assert.equal(pavingSentence(t, 'plaza'), '', `t=${t} should be dry`);
    assert.equal(pavingSoaked(t, 'plaza'), false, `t=${t} should not be soaked`);
  }
});

test('the plaza is soaked at the dusk, day and night peaks', () => {
  for (const t of [75, 15, 135]) {
    assert.ok(surfaceWetness(t) >= WETNESS_THRESHOLD, `t=${t} should be wet`);
    assert.equal(pavingSoaked(t, 'plaza'), true);
    assert.equal(pavingSentence(t, 'plaza'), PAVING_SOAKED);
  }
});

test('the lane and outside ground give no plaza sentence', () => {
  for (const area of ['lane', 'outside', undefined]) {
    assert.equal(pavingSentence(75, area), '', `area ${String(area)}`);
    assert.equal(pavingSoaked(75, area), false);
  }
});

test('the sentence agrees with surfaceWetness >= WETNESS_THRESHOLD across the cycle', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const want = surfaceWetness(t) >= WETNESS_THRESHOLD;
    assert.equal(pavingSoaked(t, 'plaza'), want, `plaza t=${t}`);
    assert.equal(pavingSentence(t, 'plaza'), want ? PAVING_SOAKED : '', `sentence t=${t}`);
    assert.equal(pavingSoaked(t, 'lane'), false, `lane t=${t}`);
  }
});

test('the clock wraps on the weather cycle', () => {
  assert.equal(pavingSoaked(180 + 75, 'plaza'), pavingSoaked(75, 'plaza'));
  assert.equal(pavingSoaked(-180 + 75, 'plaza'), pavingSoaked(75, 'plaza'));
  assert.equal(pavingSoaked(360 + 45, 'plaza'), false);
});

test('junk clocks read dry and never throw', () => {
  for (const t of [NaN, Infinity, -Infinity, '75', null, undefined, {}, [], true]) {
    assert.equal(pavingSoaked(t, 'plaza'), false, `clock ${String(t)}`);
    assert.equal(pavingSentence(t, 'plaza'), '');
  }
});

test('junk or hostile areas read as not-paved and never throw', () => {
  const areas = ['Plaza', 'plaza ', '', 'road', 7, null, undefined, {}, ['plaza'], true, new String('plaza'),
    { toString() { throw new Error('boom'); } }];
  areas.forEach((area, i) => {
    // Not String(area) in the message: the hostile object's toString throws.
    assert.equal(pavingSoaked(75, area), false, `area #${i}`);
    assert.equal(pavingSentence(75, area), '', `area #${i}`);
  });
});

test('deterministic: repeated calls give identical answers', () => {
  for (const t of [0, 15, 45, 75, 105, 135]) {
    assert.equal(pavingSoaked(t, 'plaza'), pavingSoaked(t, 'plaza'));
    assert.equal(pavingSentence(t, 'plaza'), pavingSentence(t, 'plaza'));
  }
});

// Round 262: the lane's open ends are open-sky paving, so the soaked sentence
// follows the player's spot there; the covered stretch and junk keep the old rule.
test('round 262: the soaked paving sentence follows the open lane ends', () => {
  for (const point of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }]) {
    assert.equal(pavingSentence(75, 'lane', point), PAVING_SOAKED, `z=${point.z}`);
    assert.equal(pavingSoaked(15, 'lane', point), pavingSoaked(15, 'plaza'), `t=15 z=${point.z}`);
    assert.equal(pavingSentence(0, 'lane', point), '', `dry z=${point.z}`);
  }
  assert.equal(pavingSoaked(75, 'lane', { x: 10, z: -21 }), false);
  assert.equal(pavingSentence(75, 'lane', { x: 10, z: -21 }), '');
  // A junk point keeps the lane's old answer (not soaked).
  assert.equal(pavingSoaked(75, 'lane', { x: NaN, z: -25 }), false);
  // Other areas are untouched.
  assert.equal(pavingSoaked(75, 'plaza', { x: 0, z: 0 }), true);
  assert.equal(pavingSoaked(75, 'outside', { x: 10, z: -25 }), false);
});
