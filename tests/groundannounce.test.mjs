// Unit suite for src/groundannounce.js: the describe key must say the lane's
// roofed floor is damp exactly when the covered floor finish reads wet, stay
// silent on open ground and on a dry clock, and never throw or leak NaN on
// junk input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { groundDamp, groundSentence, GROUND_DAMP, GROUND_DAMP_AREAS } from '../src/groundannounce.js';
import { coveredFloorWetness } from '../src/raincover.js';
import { WETNESS_THRESHOLD, floorFinishForWetness } from '../src/wetness.js';

test('the sentence wording is pinned exactly', () => {
  assert.equal(GROUND_DAMP, 'The cobbles are damp under the roof.');
  assert.equal(GROUND_DAMP_AREAS.lane, true);
  assert.equal(Object.isFrozen(GROUND_DAMP_AREAS), true);
});

test('a dry clock gives no sentence in the lane', () => {
  for (const t of [0, 50, 60]) {
    assert.equal(groundSentence(t, 'lane'), '', `t=${t} should be dry`);
    assert.equal(groundDamp(t, 'lane'), false, `t=${t} should not be damp`);
  }
});

test('the lane is damp at the dusk and day peaks', () => {
  assert.ok(coveredFloorWetness(75) >= WETNESS_THRESHOLD);
  assert.equal(groundDamp(75, 'lane'), true);
  assert.equal(groundSentence(75, 'lane'), GROUND_DAMP);
  // Day peak t=15: a still-damp residue after the day shower.
  assert.ok(coveredFloorWetness(15) >= WETNESS_THRESHOLD);
  assert.equal(groundSentence(15, 'lane'), GROUND_DAMP);
  assert.equal(groundDamp(30, 'lane'), true);
  assert.equal(groundSentence(30, 'lane'), GROUND_DAMP);
});

test('open ground gives no sentence even at the dusk peak', () => {
  for (const area of ['plaza', 'outside', undefined]) {
    assert.equal(groundSentence(75, area), '', `area ${String(area)} is open`);
    assert.equal(groundDamp(75, area), false);
  }
});

test('the sentence appears exactly when the covered floor is above the threshold', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const wet = coveredFloorWetness(t) >= WETNESS_THRESHOLD;
    assert.equal(groundDamp(t, 'lane'), wet, `groundDamp disagrees at t=${t}`);
    assert.equal(groundSentence(t, 'lane'), wet ? GROUND_DAMP : '', `groundSentence disagrees at t=${t}`);
  }
});

test('the cycle wraps in either direction', () => {
  assert.equal(groundSentence(180 + 75, 'lane'), GROUND_DAMP);
  assert.equal(groundSentence(-180 + 75, 'lane'), GROUND_DAMP);
});

test('junk clocks are dry and never throw', () => {
  for (const junk of [NaN, Infinity, -Infinity, '75', null, undefined, {}, [], true]) {
    assert.equal(groundSentence(junk, 'lane'), '');
    assert.equal(groundDamp(junk, 'lane'), false);
  }
});

test('junk and hostile areas are open ground and never throw', () => {
  for (const junk of ['Lane', 'lane ', '', 'road', 7, null, undefined, {}, ['lane'], true]) {
    assert.equal(groundSentence(75, junk), '');
    assert.equal(groundDamp(75, junk), false);
  }
  assert.equal(groundSentence(75, new String('lane')), '', 'boxed string is not the literal');
  assert.equal(groundDamp(75, new String('lane')), false);
  const hostile = { toString() { throw new Error('boom'); } };
  assert.equal(groundSentence(75, hostile), '');
  assert.equal(groundDamp(75, hostile), false);
});

test('the module is deterministic', () => {
  for (const t of [0, 7.5, 15, 45, 75, 135]) {
    assert.equal(groundSentence(t, 'lane'), groundSentence(t, 'lane'));
    assert.equal(groundDamp(t, 'lane'), groundDamp(t, 'lane'));
  }
});

test('the sentence agrees with the lane wet finish rule', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const finish = floorFinishForWetness(coveredFloorWetness(t), 0.93);
    const dampByFinish = finish.wetness >= WETNESS_THRESHOLD;
    assert.equal(groundSentence(t, 'lane') !== '', dampByFinish, `finish disagrees at t=${t}`);
  }
});

// Round 262: the damp-under-the-roof sentence belongs to the covered stretch;
// at the lane's open ends the cobbles stand in the open rain.
test('round 262: the damp sentence follows the covered spot', () => {
  assert.equal(groundSentence(75, 'lane', { x: 10, z: -21 }), GROUND_DAMP);
  assert.equal(groundDamp(75, 'lane', { x: 10, z: -21 }), true);
  for (const point of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }]) {
    assert.equal(groundDamp(75, 'lane', point), false, `z=${point.z}`);
    assert.equal(groundSentence(75, 'lane', point), '', `z=${point.z}`);
  }
  // A junk point falls back to the area-only answer.
  assert.equal(groundDamp(75, 'lane', { x: NaN, z: -21 }), groundDamp(75, 'lane'));
  assert.equal(groundDamp(75, 'lane', { x: 10, z: 'x' }), groundDamp(75, 'lane'));
});
