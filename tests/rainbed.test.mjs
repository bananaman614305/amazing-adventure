// Contract for src/rainbed.js: the rain bed gain rides the weather pulse and
// stays total on junk. The clock moments used are worked out from the weather
// module's own table: the pulse is sin(2πt/60)², peaking at t = 15 (day base
// 0.25), t = 75 (dusk base 0.55) and again every 60 s; t = 0 and t = 30 are the
// pulse's zero crossings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RAIN_BED_MAX_GAIN, RAIN_BED_COVERED_FACTOR,
  rainCoverFactor, rainBedGain, rainBedAudible
} from '../src/rainbed.js';
import { rainIntensityAt } from '../src/weather.js';

test('the constants keep the rain under the ambience ceiling', () => {
  assert.ok(RAIN_BED_MAX_GAIN > 0 && RAIN_BED_MAX_GAIN <= 0.05, 'a quiet bed, at or below 0.05');
  assert.ok(RAIN_BED_COVERED_FACTOR > 0 && RAIN_BED_COVERED_FACTOR < 1, 'the lane is muffled, not silent');
});

test('the rain is silent in the dry spells and loudest at the pulse peak', () => {
  assert.equal(rainIntensityAt(0), 0, 'sanity: t=0 is a dry moment');
  assert.equal(rainBedGain(0), 0);
  assert.equal(rainBedGain(30), 0);
  // t = 75: dusk peak, intensity 0.55 -> 0.55 * MAX.
  const peak = rainBedGain(75);
  assert.ok(Math.abs(peak - 0.55 * RAIN_BED_MAX_GAIN) < 1e-12, `dusk peak: ${peak}`);
  // And it equals the module's own formula with the same inputs.
  assert.equal(rainBedGain(75, { muted: false, volume: 1, area: 'plaza' }), peak);
  // Day peak (t=15) is lower than the dusk peak.
  assert.ok(rainBedGain(15) > 0 && rainBedGain(15) < peak);
});

test('muting silences the bed and only the literal true counts', () => {
  assert.equal(rainBedGain(75, { muted: true }), 0);
  assert.equal(rainBedGain(75, { muted: 1 }), rainBedGain(75), 'truthy junk is not muted');
  assert.equal(rainBedGain(75, { muted: 'yes' }), rainBedGain(75));
});

test('the lane hears the shower through its roof, at the covered factor', () => {
  const plaza = rainBedGain(75, { area: 'plaza' });
  const lane = rainBedGain(75, { area: 'lane' });
  assert.ok(Math.abs(lane - plaza * RAIN_BED_COVERED_FACTOR) < 1e-12);
  assert.equal(rainCoverFactor('plaza'), 1);
  assert.equal(rainCoverFactor('outside'), 1);
  assert.equal(rainCoverFactor('lane'), RAIN_BED_COVERED_FACTOR);
  assert.equal(rainCoverFactor('Lane'), 1, 'area names are exact');
  for (const junk of [undefined, null, 7, {}, [], 'constructor', '__proto__', 'toString']) {
    assert.equal(rainCoverFactor(junk), 1, `junk area ${String(junk)} is open ground`);
  }
});

test('volume scales linearly, clamps above 1, and a broken volume is silence', () => {
  const full = rainBedGain(75);
  assert.equal(rainBedGain(75, { volume: 0 }), 0);
  assert.ok(Math.abs(rainBedGain(75, { volume: 0.5 }) - full * 0.5) < 1e-12);
  assert.equal(rainBedGain(75, { volume: 9 }), full, 'volume above one clamps');
  assert.equal(rainBedGain(75, { volume: -3 }), 0);
  for (const junk of [NaN, Infinity, -Infinity, '1', null, {}, true]) {
    assert.equal(rainBedGain(75, { volume: junk }), 0, `junk volume ${String(junk)} is silence`);
  }
});

test('junk clocks are silent and never throw', () => {
  for (const junk of [undefined, null, NaN, Infinity, -Infinity, '75', {}, [], true]) {
    assert.equal(rainBedGain(junk), 0, `junk clock ${String(junk)} is silence`);
    assert.equal(rainBedAudible(junk), false);
  }
  assert.equal(rainBedAudible(75), true);
  assert.equal(rainBedAudible(0), false);
  // Negative and huge clocks wrap through the cycle rather than blowing up.
  assert.ok(rainBedGain(-45) > 0 && rainBedGain(-45) <= RAIN_BED_MAX_GAIN);
  assert.ok(rainBedGain(180 * 1000 + 75) <= RAIN_BED_MAX_GAIN);
});

test('a hostile options object degrades to the defaults without throwing', () => {
  const base = rainBedGain(75);
  const hostile = {};
  for (const key of ['muted', 'volume', 'area']) {
    Object.defineProperty(hostile, key, { get() { throw new Error(`boom ${key}`); } });
  }
  assert.equal(rainBedGain(75, hostile), base, 'every option falls back');
  // The throwing getter for muted alone must not swallow the real volume.
  const partial = { volume: 0.5 };
  Object.defineProperty(partial, 'muted', { get() { throw new Error('boom'); } });
  assert.ok(Math.abs(rainBedGain(75, partial) - base * 0.5) < 1e-12);
  for (const junk of [null, undefined, 7, 'x', [], true]) {
    assert.equal(rainBedGain(75, junk), base, `options ${String(junk)} are the defaults`);
  }
});

test('the gain never leaves its bounds and never produces NaN over the cycle', () => {
  for (let t = -180; t <= 360; t += 0.25) {
    for (const area of ['plaza', 'lane', undefined]) {
      for (const volume of [0, 0.3, 1, 1.5, NaN]) {
        const g = rainBedGain(t, { area, volume });
        assert.ok(Number.isFinite(g), `finite at ${t}`);
        assert.ok(g >= 0 && g <= RAIN_BED_MAX_GAIN, `in bounds at ${t}: ${g}`);
      }
    }
  }
});

test('determinism: the same inputs give the identical number', () => {
  for (const t of [0, 7.5, 15, 31.25, 75, 123.5, 179.9]) {
    assert.equal(rainBedGain(t, { area: 'lane', volume: 0.8 }), rainBedGain(t, { area: 'lane', volume: 0.8 }));
  }
});

// Round 263: the muffled factor follows the player's spot in the lane -- the
// open gate approach and far dark end hear the open-sky bed -- and a junk
// point keeps the area rule.
test('round 263: the cover factor follows the covered spot', () => {
  const covered = { x: 10, z: -21 };
  for (const point of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }]) {
    assert.equal(rainCoverFactor('lane', point), 1, `z=${point.z}`);
    assert.equal(rainBedGain(75, { area: 'lane', point }), rainBedGain(75, { area: 'plaza' }), `z=${point.z}`);
  }
  assert.equal(rainCoverFactor('lane', covered), RAIN_BED_COVERED_FACTOR);
  assert.equal(rainBedGain(75, { area: 'lane', point: covered }),
    0.55 * RAIN_BED_MAX_GAIN * RAIN_BED_COVERED_FACTOR);
  // A junk point (or none) keeps the old area-only answer.
  for (const point of [undefined, null, { x: NaN, z: -25 }, { x: 10, z: 'x' }, 5]) {
    assert.equal(rainCoverFactor('lane', point), RAIN_BED_COVERED_FACTOR);
  }
  const hostile = { get x() { throw new Error('boom'); } };
  assert.equal(rainCoverFactor('lane', hostile), RAIN_BED_COVERED_FACTOR);
  assert.equal(rainCoverFactor('plaza', { x: 10, z: -21 }), 1);
});
