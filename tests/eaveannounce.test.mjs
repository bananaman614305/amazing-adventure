// Unit suite for src/eaveannounce.js: the describe key must say the lane
// canopy's eaves are dripping exactly when the visible drip field is drawing
// beads (dropsIntensity >= DROPS_MIN_INTENSITY), stay silent on open ground
// and on a dry or residue-only clock, and never throw or leak NaN on junk.
import test from 'node:test';
import assert from 'node:assert/strict';
import { eaveDrips, eaveSentence, EAVE_DRIP, EAVE_DRIP_AREAS } from '../src/eaveannounce.js';
import { dropsIntensity, dropsEnabled, DROPS_MIN_INTENSITY } from '../src/lanecanopydrops.js';

test('the sentence wording is pinned exactly', () => {
  assert.equal(EAVE_DRIP, 'Water drips from the eaves of the roof.');
  assert.equal(EAVE_DRIP_AREAS.lane, true);
  assert.equal(Object.isFrozen(EAVE_DRIP_AREAS), true);
});

test('a dry clock gives no sentence in the lane', () => {
  for (const t of [0, 50, 60]) {
    assert.equal(eaveSentence(t, 'lane'), '', `t=${t} should be dry`);
    assert.equal(eaveDrips(t, 'lane'), false, `t=${t} should not drip`);
  }
});

test('the lane eaves drip at the dusk, day and night peaks', () => {
  for (const t of [75, 15, 135]) {
    assert.ok(dropsIntensity(t) >= DROPS_MIN_INTENSITY, `t=${t} should drip visibly`);
    assert.equal(eaveDrips(t, 'lane'), true);
    assert.equal(eaveSentence(t, 'lane'), EAVE_DRIP);
  }
});

test('the sentence stops where the visible drip field stops', () => {
  // t=90 sits in the dusk shower's residue: the sky has stopped but the
  // canopy is still drying, and dropsIntensity is below the drip threshold.
  for (const t of [30, 90, 150]) {
    assert.ok(dropsIntensity(t) < DROPS_MIN_INTENSITY, `t=${t} should be residue only`);
    assert.equal(eaveDrips(t, 'lane'), false);
    assert.equal(eaveSentence(t, 'lane'), '');
  }
});

test('open ground gives no sentence even at the dusk peak', () => {
  for (const area of ['plaza', 'outside', undefined]) {
    assert.equal(eaveSentence(75, area), '', `area ${String(area)} is open`);
    assert.equal(eaveDrips(75, area), false);
  }
});

test('the sentence agrees with dropsEnabled across the whole cycle', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const want = dropsEnabled(dropsIntensity(t), 'full');
    assert.equal(eaveDrips(t, 'lane'), want, `lane t=${t}`);
    assert.equal(eaveSentence(t, 'lane'), want ? EAVE_DRIP : '', `lane sentence t=${t}`);
    assert.equal(eaveDrips(t, 'plaza'), false, `plaza t=${t}`);
  }
});

test('the clock wraps on the weather cycle', () => {
  assert.equal(eaveDrips(180 + 75, 'lane'), eaveDrips(75, 'lane'));
  assert.equal(eaveDrips(-180 + 75, 'lane'), eaveDrips(75, 'lane'));
  assert.equal(eaveDrips(360 + 90, 'lane'), false);
});

test('junk clocks read silent and never throw', () => {
  for (const t of [NaN, Infinity, -Infinity, '75', null, undefined, {}, [], true]) {
    assert.equal(eaveDrips(t, 'lane'), false, `clock ${String(t)}`);
    assert.equal(eaveSentence(t, 'lane'), '');
  }
});

test('junk or hostile areas read as open ground and never throw', () => {
  const areas = ['Lane', 'lane ', '', 'road', 7, null, undefined, {}, ['lane'], true, new String('lane'),
    { toString() { throw new Error('boom'); } }];
  areas.forEach((area, i) => {
    // Not String(area) in the message: the hostile object's toString throws.
    assert.equal(eaveDrips(75, area), false, `area #${i}`);
    assert.equal(eaveSentence(75, area), '', `area #${i}`);
  });
});

test('deterministic: repeated calls give identical answers', () => {
  for (const t of [0, 15, 30, 75, 90, 135]) {
    assert.equal(eaveDrips(t, 'lane'), eaveDrips(t, 'lane'));
    assert.equal(eaveSentence(t, 'lane'), eaveSentence(t, 'lane'));
  }
});

// Round 262: the eaves drip over the covered stretch; at the open ends the
// player is out from under them.
test('round 262: the eave sentence follows the covered spot', () => {
  const t = 75;
  assert.equal(eaveDrips(t, 'lane', { x: 10, z: -21 }), eaveDrips(t, 'lane'));
  for (const point of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }]) {
    assert.equal(eaveDrips(t, 'lane', point), false, `z=${point.z}`);
    assert.equal(eaveSentence(t, 'lane', point), '', `z=${point.z}`);
  }
  assert.equal(eaveDrips(t, 'lane', { x: 10, z: Infinity }), eaveDrips(t, 'lane'));
});
