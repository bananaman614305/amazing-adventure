// Contract for src/wetstep.js: the wet-step shift is identity when dry, rises
// the cutoff and gain, drops the Q (never below the floor), and stays total on
// junk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WET_STEP_CUTOFF_RISE, WET_STEP_Q_DROP, WET_STEP_GAIN_RISE, WET_STEP_MIN_Q, WET_STEP_DRY_FLOOR,
  wetFootstep, wetStepActive
} from '../src/wetstep.js';

const STONE = { cutoff: 900, q: 1.1, gain: 1 };

test('the constants are sane fractions', () => {
  assert.ok(WET_STEP_CUTOFF_RISE > 0 && WET_STEP_CUTOFF_RISE < 1);
  assert.ok(WET_STEP_Q_DROP > 0 && WET_STEP_Q_DROP < 1);
  assert.ok(WET_STEP_GAIN_RISE > 0 && WET_STEP_GAIN_RISE < 0.5);
  assert.ok(WET_STEP_MIN_Q > 0 && WET_STEP_MIN_Q < 1);
  assert.ok(WET_STEP_DRY_FLOOR >= 0 && WET_STEP_DRY_FLOOR < 0.1);
});

test('dry stone is untouched', () => {
  const dry = wetFootstep(STONE, 0);
  assert.deepEqual(dry, { cutoff: 900, q: 1.1, gain: 1, wet: 0 });
  assert.equal(wetStepActive(0), false);
  assert.equal(wetFootstep(STONE, WET_STEP_DRY_FLOOR).wet, 0, 'the floor itself is dry');
});

test('wet stone is brighter, louder and less resonant, clamped at the floor', () => {
  const wet = wetFootstep(STONE, 1);
  assert.equal(wet.wet, 1);
  assert.ok(Math.abs(wet.cutoff - 900 * (1 + WET_STEP_CUTOFF_RISE)) < 1e-12);
  assert.ok(Math.abs(wet.gain - 1 * (1 + WET_STEP_GAIN_RISE)) < 1e-12);
  assert.ok(Math.abs(wet.q - 1.1 * (1 - WET_STEP_Q_DROP)) < 1e-12);
  assert.equal(wetFootstep({ cutoff: 100, q: 0.1, gain: 1 }, 1).q, WET_STEP_MIN_Q, 'Q is floored');
  assert.equal(wetStepActive(0.5), true);
});

test('wetness is clamped and junk is dry', () => {
  assert.deepEqual(wetFootstep(STONE, 5), wetFootstep(STONE, 1));
  assert.deepEqual(wetFootstep(STONE, -3), wetFootstep(STONE, 0));
  for (const junk of [undefined, null, NaN, Infinity, -Infinity, '1', {}, [], true]) {
    assert.equal(wetFootstep(STONE, junk).wet, 0, `junk wetness ${String(junk)} is dry`);
    assert.equal(wetStepActive(junk), false);
  }
});

test('a hostile or missing base degrades without NaN', () => {
  const out = wetFootstep(null, 1);
  assert.equal(out.wet, 1);
  assert.equal(out.cutoff, undefined);
  const hostile = {};
  Object.defineProperty(hostile, 'cutoff', { get() { throw new Error('boom'); } });
  assert.deepEqual(wetFootstep(hostile, 1), { cutoff: undefined, q: undefined, gain: undefined, wet: 1 }, 'throwing getters degrade to undefined');
  assert.deepEqual(wetFootstep({ cutoff: 'x', q: NaN, gain: Infinity }, 1), { cutoff: 'x', q: NaN, gain: Infinity, wet: 1 });
});

test('the shift is monotonic in wetness and deterministic', () => {
  let prev = wetFootstep(STONE, 0);
  for (let w = 0.1; w <= 1.0001; w += 0.1) {
    const cur = wetFootstep(STONE, Math.min(1, w));
    assert.ok(cur.cutoff >= prev.cutoff && cur.gain >= prev.gain && cur.q <= prev.q);
    prev = cur;
  }
  assert.deepEqual(wetFootstep(STONE, 0.6), wetFootstep(STONE, 0.6));
});

test('the wet multiplier never drops a surface gain below its dry value', () => {
  for (const base of [{ cutoff: 520, q: 0.85, gain: 0.9 }, { cutoff: 680, q: 0.85, gain: 0.95 }, { cutoff: 420, q: 0.75, gain: 0.85 }]) {
    for (let w = 0; w <= 1; w += 0.25) {
      assert.ok(wetFootstep(base, w).gain >= base.gain);
    }
  }
});
