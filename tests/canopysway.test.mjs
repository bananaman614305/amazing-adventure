// The canopy module decides how a treeline leans in the shared wind; the world
// turns those numbers into per-frame mesh rotations. These tests hold the
// contract: the authored constants and bounds, seeded determinism, a spread of
// per-tree phases, bounded lean and twist across a long sweep including huge
// and junk inputs, a horizontal unit axis, the quality-tier gate, and total
// junk-safe behaviour from every export.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CANOPYSWAY_SEED, CANOPYSWAY_MAX_LEAN, CANOPYSWAY_MAX_TWIST,
  CANOPYSWAY_LEAN_PERIOD_A, CANOPYSWAY_LEAN_PERIOD_B, CANOPYSWAY_LEAN_PERIOD_C,
  CANOPYSWAY_TWIST_PERIOD_A, CANOPYSWAY_TWIST_PERIOD_B, CANOPYSWAY_TWIST_PERIOD_C,
  CANOPYSWAY_DEFAULT_AXIS,
  mulberry32, canopyswayPhase, canopyswayLean, canopyswayTwist,
  canopyswayAxis, canopyswayEnabled
} from '../src/canopysway.js';

const JUNK = [undefined, null, NaN, Infinity, -Infinity, 'x', {}, [], Symbol('junk')];

test('the authored constants are the documented values', () => {
  assert.equal(CANOPYSWAY_SEED, 0x4c1a7d);
  assert.equal(CANOPYSWAY_MAX_LEAN, 0.05);
  assert.equal(CANOPYSWAY_MAX_TWIST, 0.03);
  assert.ok(Object.isFrozen(CANOPYSWAY_DEFAULT_AXIS));
});

test('the bounds are ordered and small enough for a heavy canopy', () => {
  assert.ok(CANOPYSWAY_MAX_LEAN > CANOPYSWAY_MAX_TWIST);
  assert.ok(CANOPYSWAY_MAX_TWIST > 0 && CANOPYSWAY_MAX_LEAN < 0.1);
});

test('the wave periods are positive, incommensurate and disjoint', () => {
  const lean = [CANOPYSWAY_LEAN_PERIOD_A, CANOPYSWAY_LEAN_PERIOD_B, CANOPYSWAY_LEAN_PERIOD_C];
  const twist = [CANOPYSWAY_TWIST_PERIOD_A, CANOPYSWAY_TWIST_PERIOD_B, CANOPYSWAY_TWIST_PERIOD_C];
  for (const p of [...lean, ...twist]) assert.ok(p > 0 && Number.isFinite(p));
  assert.equal(new Set(lean).size, 3);
  assert.equal(new Set([...lean, ...twist]).size, 6);
  // No lean period is an integer multiple of another: the sum cannot loop fast.
  for (const a of lean) for (const b of lean) {
    if (a !== b) assert.ok(Math.abs(a / b - Math.round(a / b)) > 1e-9);
  }
});

test('mulberry32 is deterministic and returns values in [0, 1)', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  for (let i = 0; i < 100; i += 1) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('mulberry32 folds junk seeds to 0 rather than throwing', () => {
  for (const junk of JUNK) {
    const rng = mulberry32(junk);
    assert.ok(Number.isFinite(rng()) && rng() >= 0);
  }
});

test('canopyswayPhase is deterministic for a given index and seed', () => {
  for (let i = 0; i < 50; i += 1) {
    assert.equal(canopyswayPhase(i), canopyswayPhase(i));
    assert.equal(canopyswayPhase(i, CANOPYSWAY_SEED), canopyswayPhase(i, CANOPYSWAY_SEED));
  }
});

test('canopyswayPhase stays in [0, 2π) and spreads a treeline', () => {
  const values = new Set();
  for (let i = 0; i < 100; i += 1) {
    const phase = canopyswayPhase(i);
    assert.ok(phase >= 0 && phase < Math.PI * 2, `phase ${phase} out of range`);
    values.add(phase);
  }
  assert.ok(values.size >= 90, `only ${values.size} distinct phases across 100 trees`);
  assert.notEqual(canopyswayPhase(0), canopyswayPhase(1));
});

test('canopyswayPhase folds a junk index to index 0', () => {
  const zero = canopyswayPhase(0);
  for (const junk of JUNK) assert.equal(canopyswayPhase(junk), zero);
});

test('canopyswayPhase folds a junk seed to the authored seed', () => {
  for (const junk of JUNK) {
    assert.equal(canopyswayPhase(7, junk), canopyswayPhase(7, CANOPYSWAY_SEED));
  }
});

test('lean and twist are exactly still at strength 0', () => {
  for (const time of [0, 1.5, 42, 1000]) {
    for (const phase of [0, 1.2, 5.9]) {
      assert.equal(canopyswayLean(time, phase, 0), 0);
      assert.equal(canopyswayTwist(time, phase, 0), 0);
    }
  }
});

test('lean and twist stay inside their bounds across a long sweep', () => {
  for (const phase of [0, 0.37, 2.4, 5.9]) {
    for (const strength of [0.2, 0.65, 1]) {
      for (let t = 0; t <= 200; t += 0.05) {
        const lean = canopyswayLean(t, phase, strength);
        const twist = canopyswayTwist(t, phase, strength);
        assert.ok(Number.isFinite(lean), `lean ${lean} not finite`);
        assert.ok(Number.isFinite(twist), `twist ${twist} not finite`);
        assert.ok(Math.abs(lean) <= CANOPYSWAY_MAX_LEAN + 1e-12, `lean ${lean} out of bound`);
        assert.ok(Math.abs(twist) <= CANOPYSWAY_MAX_TWIST + 1e-12, `twist ${twist} out of bound`);
      }
    }
  }
});

test('lean and twist are bit-for-bit deterministic', () => {
  for (const time of [0, 2.5, 17.25, 133]) {
    for (const phase of [0, 0.3, 4.8]) {
      assert.equal(canopyswayLean(time, phase, 0.8), canopyswayLean(time, phase, 0.8));
      assert.equal(canopyswayTwist(time, phase, 0.8), canopyswayTwist(time, phase, 0.8));
    }
  }
});

test('lean and twist clamp out-of-range strengths to [0, 1]', () => {
  for (const time of [0, 3.3, 50]) {
    assert.equal(canopyswayLean(time, 0.5, 5), canopyswayLean(time, 0.5, 1));
    assert.equal(canopyswayTwist(time, 0.5, 5), canopyswayTwist(time, 0.5, 1));
    assert.equal(canopyswayLean(time, 0.5, -5), 0);
    assert.equal(canopyswayTwist(time, 0.5, -5), 0);
  }
});

test('lean and twist survive huge, negative and junk inputs', () => {
  const huge = [1e300, -1e300, -13.5, Number.MAX_VALUE];
  for (const value of [...huge, ...JUNK]) {
    const lean = canopyswayLean(value, value, value);
    const twist = canopyswayTwist(value, value, value);
    assert.ok(Number.isFinite(lean), `lean not finite for ${String(value)}`);
    assert.ok(Number.isFinite(twist), `twist not finite for ${String(value)}`);
    assert.ok(Math.abs(lean) <= CANOPYSWAY_MAX_LEAN);
    assert.ok(Math.abs(twist) <= CANOPYSWAY_MAX_TWIST);
  }
});

test('a junk time reads as 0 while a real strength still moves the canopy', () => {
  assert.equal(canopyswayLean(NaN, 0.4, 0.9), canopyswayLean(0, 0.4, 0.9));
  assert.equal(canopyswayTwist(Infinity, 0.4, 0.9), canopyswayTwist(0, 0.4, 0.9));
  assert.notEqual(canopyswayLean(0, 0.4, 0.9), 0);
});

test('an out-of-range phase shifts the wave without breaking continuity', () => {
  for (const phase of [-7, -1, 0, 1, 2.5, 12]) {
    assert.ok(Math.abs(canopyswayLean(12.5, phase, 1)) <= CANOPYSWAY_MAX_LEAN);
  }
  const below = canopyswayLean(12.5, 1 - 1e-6, 1);
  const above = canopyswayLean(12.5, 1 + 1e-6, 1);
  assert.ok(Math.abs(below - above) < 1e-3, 'lean jumped across a phase boundary');
});

test('more wind produces a larger peak lean over a fixed window', () => {
  const peak = (strength) => {
    let p = 0;
    for (let t = 0; t <= 60; t += 0.02) p = Math.max(p, Math.abs(canopyswayLean(t, 0.37, strength)));
    return p;
  };
  assert.equal(peak(0), 0);
  assert.ok(peak(1) > peak(0.25));
  assert.ok(peak(0.25) > 0);
});

test('canopyswayAxis is horizontal, unit length and perpendicular to the wind', () => {
  for (const [dx, dz] of [[1, 0], [0, 1], [0.94, 0.34], [-3, 7.5]]) {
    const axis = canopyswayAxis({ x: dx, y: 0, z: dz });
    assert.equal(axis.y, 0);
    assert.ok(Math.abs(Math.hypot(axis.x, axis.z) - 1) < 1e-12);
    assert.ok(Math.abs(axis.x * dx + axis.z * dz) / Math.hypot(dx, dz) < 1e-12);
  }
  // A unit wind along +x tips the canopy about -z; the non-unit vector above is
  // normalised first, so its axis is the same direction scaled onto the circle.
  assert.deepEqual(canopyswayAxis({ x: 1, z: 0 }), { x: 0, y: 0, z: -1 });
});

test('canopyswayAxis is junk-safe and uses the default for degenerate input', () => {
  assert.deepEqual(canopyswayAxis({ x: 0, z: 0 }), CANOPYSWAY_DEFAULT_AXIS);
  assert.deepEqual(canopyswayAxis(null), CANOPYSWAY_DEFAULT_AXIS);
  // A direction with a junk x but a finite z defaults only x (to +x) and then
  // normalises (1, 0, 4), so the axis is perpendicular to that, not to +x alone.
  const partial = canopyswayAxis({ x: 'x', z: 4 });
  const len = Math.hypot(1, 4);
  assert.ok(Math.abs(partial.x - 4 / len) < 1e-12);
  assert.ok(Math.abs(partial.z + 1 / len) < 1e-12);
  for (const junk of JUNK) {
    const axis = canopyswayAxis(junk);
    assert.ok(Number.isFinite(axis.x) && Number.isFinite(axis.y) && Number.isFinite(axis.z));
    assert.equal(axis.y, 0);
    assert.ok(Math.abs(Math.hypot(axis.x, axis.z) - 1) < 1e-12);
  }
});

test('canopyswayEnabled gates on the full tier only', () => {
  assert.equal(canopyswayEnabled('full'), true);
  for (const tier of ['low', 'medium', 'high', 'FULL', '', 'LOW']) {
    assert.equal(canopyswayEnabled(tier), false);
  }
  for (const junk of JUNK) assert.equal(canopyswayEnabled(junk), false);
});
