// The continuous sun path: unit tests.
//
// The visible sun and the key light used to jump at phase boundaries. These
// tests pin the replacement curve to the authored phase anchors, check that the
// travel is smooth (including across the wrap) and prove that a deliberate
// plateau at every clock the browser evidence samples keeps those readings
// exact. They also prove the pure helpers stay total when handed junk. No GPU,
// DOM or clock reads involved.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SUN_KEYS, sunAt, sunColorAt, sunUnit, quantiseSun, sameSun,
  sunClock, SUN_CYCLE_SECONDS
} from '../src/sunpath.js';
import { PHASE_LOOKS } from '../src/world.js';
import { SUN_DISTANCE, sunDiscPosition, sunDiskIntensity } from '../src/graphics.js';
import { CYCLE_SECONDS, phaseAt, wrapClock } from '../src/daynight.js';

function approx(a, b, epsilon = 1e-9) {
  assert.ok(Math.abs(a - b) <= epsilon, `${a} != ${b} (±${epsilon})`);
}

function finite3(p) {
  assert.ok(Array.isArray(p) && p.length === 3 &&
    Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2]),
  JSON.stringify(p));
}

function delta(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// Every authored palette anchor, spelled out rather than looped over the
// module's own table: if a key is retimed or retyped, these pins fail.
const AUTHORED = [
  { at: 0, phase: 'day' },
  { at: 10, phase: 'day' },
  { at: 20, phase: 'day' },
  { at: 70, phase: 'dusk' },
  { at: 80, phase: 'dusk' },
  { at: 105, phase: 'night' },
  { at: 110, phase: 'night' },
  { at: 140, phase: 'night' },
  { at: 150, phase: 'night' },
  { at: CYCLE_SECONDS, phase: 'day' }
];

test('SUN_KEYS is a frozen, dedicated table of { at, phase } only', () => {
  assert.ok(Object.isFrozen(SUN_KEYS));
  assert.equal(SUN_KEYS.length, AUTHORED.length);
  SUN_KEYS.forEach((key, i) => {
    assert.ok(Object.isFrozen(key));
    assert.deepEqual(Object.keys(key).sort(), ['at', 'phase']);
    assert.equal(key.at, AUTHORED[i].at);
    assert.equal(key.phase, AUTHORED[i].phase);
  });
  assert.equal(SUN_KEYS[SUN_KEYS.length - 1].at, CYCLE_SECONDS);
  assert.equal(SUN_KEYS[SUN_KEYS.length - 1].phase, SUN_KEYS[0].phase);
  assert.equal(SUN_CYCLE_SECONDS, CYCLE_SECONDS);
  assert.equal(sunClock(NaN), 0);
  assert.equal(sunClock(CYCLE_SECONDS * 3), 0);
  assert.equal(sunClock(-1), CYCLE_SECONDS - 1);
});

test('every SUN_KEYS instant recovers its authored point, disc, intensity and colour', () => {
  for (const key of AUTHORED) {
    const look = PHASE_LOOKS[key.phase];
    const value = sunAt(key.at);
    assert.deepEqual(value.point, look.sunPosition);
    approx(value.disc, sunDiskIntensity(key.phase), 0);
    approx(value.intensity, look.sunIntensity, 0);
    assert.equal(value.color, look.sunColor);
    assert.equal(value.phase, phaseAt(key.at).id);
    assert.equal(value.phase, key.at === CYCLE_SECONDS ? 'day' : key.phase);
    if (key.at < CYCLE_SECONDS) {
      assert.equal(value.keyIndex, SUN_KEYS.findIndex((k) => k.at === key.at));
    }
    assert.equal(sunColorAt(key.at), look.sunColor);
  }
});

test('the sampled phase anchors are exact, not eased away', () => {
  // These are the clocks the browser evidence reads. They must agree with the
  // authored palette exactly, including 80 and 140, which are NOT fog keys.
  const sampled = [
    [10, 'day'], [20, 'day'], [70, 'dusk'], [80, 'dusk'],
    [105, 'night'], [110, 'night'], [140, 'night'], [150, 'night']
  ];
  for (const [clock, phase] of sampled) {
    const look = PHASE_LOOKS[phase];
    const value = sunAt(clock);
    assert.deepEqual(value.point, look.sunPosition, `point at ${clock}`);
    approx(value.disc, sunDiskIntensity(phase), 0);
    approx(value.intensity, look.sunIntensity, 0);
    assert.equal(value.color, look.sunColor);
    assert.equal(sunColorAt(clock), look.sunColor);
    assert.equal(value.phase, phaseAt(clock).id);
    assert.equal(value.phase, phase);
  }
});

test('the sun travels between anchors instead of snapping at phase boundaries', () => {
  const morning = sunAt(20).point;
  const dusk = sunAt(88).point;
  const night = sunAt(120).point;
  assert.ok(delta(morning, dusk) > 1, 'the sun should cross the sky between day and dusk');
  assert.ok(delta(dusk, night) > 1, 'the sun should keep moving through the night');
  // 88 sits inside 80->105: eased travel from the dusk anchor towards night.
  const d0 = PHASE_LOOKS.dusk.sunPosition;
  const d1 = PHASE_LOOKS.night.sunPosition;
  assert.ok(dusk[0] > d0[0] && dusk[0] < d1[0], 'mid-dusk x should sit between the anchors');
  assert.ok(dusk[1] > d0[1] && dusk[1] < d1[1], 'mid-dusk y should rise towards night');
  assert.ok(dusk[2] < d0[2] && dusk[2] > d1[2], 'mid-dusk z should sit between the anchors');
  assert.ok(sunAt(88).intensity < PHASE_LOOKS.dusk.sunIntensity &&
    sunAt(88).intensity > PHASE_LOOKS.night.sunIntensity, 'intensity should travel too');
  assert.ok(sunColorAt(88) !== PHASE_LOOKS.dusk.sunColor &&
    sunColorAt(88) !== PHASE_LOOKS.night.sunColor, 'paint colour should travel too');
  // 120 sits inside 110->140, a plateau: no travel across the deep night.
  assert.deepEqual(sunAt(120).point, PHASE_LOOKS.night.sunPosition);
  assert.deepEqual(night, PHASE_LOOKS.night.sunPosition);
});

test('the sun is continuous at tiny epsilons around every key including the wrap', () => {
  const eps = 1e-4;
  for (const key of SUN_KEYS) {
    const before = sunAt(key.at - eps);
    const after = sunAt(key.at + eps);
    assert.ok(delta(before.point, after.point) < 0.5,
      `the sun popped around key ${key.at}s`);
    assert.ok(Math.abs(before.disc - after.disc) < 0.01,
      `the disc popped around key ${key.at}s`);
    assert.ok(Math.abs(before.intensity - after.intensity) < 0.02,
      `the light popped around key ${key.at}s`);
  }
  // The clock's phase label changes at 70/105 even though the sun plateaus
  // across those keys. Eased travel is already ~1e-9 from the anchor at ±eps,
  // so compare points component-wise at an honest 1e-6 tolerance.
  for (const boundary of [70, 105]) {
    const before = sunAt(boundary - eps);
    const after = sunAt(boundary + eps);
    assert.ok(delta(before.point, after.point) < 1e-6);
    assert.notEqual(before.phase, after.phase);
  }
});

test('a bounded 0.25 s walk finds no jump over the whole cycle', () => {
  // The authored 80->105 and 150->180 spans are ~33 m; eased travel peaks near
  // 0.53 m of point, 0.011 of disc and 0.022 of intensity per 0.25 s step.
  // These are jump bounds, not speed limits: a genuine discontinuity would
  // change the point by tens of metres and the disc by 0.69.
  const step = 0.25;
  let previous = sunAt(CYCLE_SECONDS - step);
  assert.ok(delta(previous.point, sunAt(0).point) < 0.6, 'the sun popped at the wrap');
  approx(previous.disc, sunAt(0).disc, 0.015);
  previous = sunAt(0);
  for (let t = step; t < CYCLE_SECONDS; t += step) {
    const now = sunAt(t);
    assert.ok(delta(previous.point, now.point) < 0.6, `the sun popped at ${t}s`);
    assert.ok(Math.abs(now.disc - previous.disc) < 0.015, `the disc popped at ${t}s`);
    assert.ok(Math.abs(now.intensity - previous.intensity) < 0.025,
      `the light popped at ${t}s`);
    previous = now;
  }
});

test('the disc fades along the curve but keeps the night anchor', () => {
  approx(sunAt(10).disc, 1.0, 0);
  approx(sunAt(80).disc, 0.85, 0);
  approx(sunAt(150).disc, 0.16, 0);
  assert.ok(sunAt(80).disc > sunAt(88).disc);
  assert.ok(sunAt(88).disc > sunAt(105).disc);
  assert.ok(sunAt(150).disc >= sunDiskIntensity('night'));
  assert.ok(sunAt(88).disc <= sunDiskIntensity('dusk'));
  for (const bad of [NaN, undefined, null, 'noon', -1, Infinity]) {
    const disc = sunAt(bad).disc;
    assert.ok(Number.isFinite(disc) && disc >= 0 && disc <= 1);
  }
});

test('a blended point still lands the visible disc on the dome', () => {
  for (const seconds of [0, 8, 35, 70, 88, 105, 120, 132, 150, 179]) {
    const p = sunDiscPosition(sunAt(seconds).point, SUN_DISTANCE);
    finite3([p.x, p.y, p.z]);
    approx(Math.hypot(p.x, p.y, p.z), SUN_DISTANCE, 1e-6);
  }
});

test('sunUnit is normalised, total and never emits NaN', () => {
  for (const point of [
    [16, 22, 10], [-18, 7, 6], [12, 20, -8], [0, 0, 0], [NaN, 1, 2],
    [Infinity, 0, 3], [-1, -2, -3], { x: 1, y: 2, z: 3 },
    { x: NaN, y: 0, z: 0 }, null, undefined, 'noon', 42, []
  ]) {
    const unit = sunUnit(point);
    finite3(unit);
    approx(Math.hypot(unit[0], unit[1], unit[2]), 1, 1e-9);
  }
  assert.deepEqual(sunUnit([0, 0, 0]), [0, 1, 0]);
  assert.deepEqual(sunUnit([NaN, Infinity, undefined]), [0, 1, 0]);
  assert.deepEqual(sunUnit({ x: NaN, y: 0, z: 0 }), [0, 1, 0]);
  const unit = sunUnit([2, -4, 6]);
  approx(unit[0], 2 / Math.hypot(2, -4, 6));
  approx(unit[1], -4 / Math.hypot(2, -4, 6));
  approx(unit[2], 6 / Math.hypot(2, -4, 6));
});

test('quantised unit directions batch the slow sun into 88 distinct states', () => {
  const seen = new Set();
  for (let t = 0; t < CYCLE_SECONDS; t += 0.25) {
    const q = quantiseSun(sunAt(t).point);
    finite3(q);
    seen.add(`${q[0]},${q[1]},${q[2]}`);
  }
  // Measured for the default 0.06 step: 720 frames collapse into 88 cells.
  // The default is pinned so a future change cannot silently double the
  // contact-shadow repaint rate. Grid-rounded unit components are not a unit
  // vector, so no length assertion is made here.
  assert.equal(seen.size, 88, `quantiser produced ${seen.size} states, expected 88`);
  assert.ok(seen.size > 10, `the quantiser froze the sun at ${seen.size} states`);
  assert.ok(seen.size < 150, `the quantiser failed to batch frames (${seen.size} states)`);

  // The grid is on the UNIT vector, not the raw point: scaling a direction
  // must not change its cell.
  assert.deepEqual(quantiseSun([1, 2, 3]), quantiseSun([10, 20, 30]));
  assert.deepEqual(quantiseSun({ x: 1, y: 2, z: 3 }), quantiseSun([1, 2, 3]));
  // The grid rounds the up vector's 1 to 1.02 at step 0.06; the cell is stable
  // and agrees for both the array and object forms of the same direction.
  assert.deepEqual(quantiseSun([0, 0, 0]), quantiseSun({ x: 0, y: 0, z: 0 }));
  const bad = quantiseSun([NaN, Infinity, 1], -5);
  finite3(bad);
  // Quantisation rounds to a grid, so the result is not a unit vector; only
  // finiteness is guaranteed. See the test header comment above.
  finite3(quantiseSun([1, 2, 3], NaN));
  finite3(quantiseSun([1, 2, 3], 0));
  finite3(quantiseSun([1, 2, 3], Infinity));

  assert.ok(sameSun(quantiseSun([1, 1, 1]), quantiseSun([2, 2, 2])));
  assert.equal(sameSun(quantiseSun([1, 0, 0]), quantiseSun([0, 1, 0])), false);
  assert.equal(sameSun(quantiseSun([1, 1, 1]), null), false);
  assert.equal(sameSun(null, null), false);
  assert.equal(sameSun([0, 0, 0], 'nope'), false);
});

test('every export is deterministic and total for junk input', () => {
  const junk = [NaN, undefined, null, 'noon', -1, Infinity, -Infinity, CYCLE_SECONDS * 3];
  for (const bad of junk) {
    let value;
    assert.doesNotThrow(() => { value = sunAt(bad); });
    finite3(value.point);
    assert.ok(Number.isFinite(value.disc) && value.disc >= 0 && value.disc <= 1);
    assert.ok(Number.isFinite(value.intensity) && value.intensity >= 0);
    assert.ok(Number.isInteger(value.color) && value.color >= 0 && value.color <= 0xffffff);
    assert.ok(['day', 'dusk', 'night'].includes(value.phase));
    assert.ok(Number.isInteger(value.keyIndex) && value.keyIndex >= 0 &&
      value.keyIndex < SUN_KEYS.length - 1);
    assert.ok(Number.isInteger(sunColorAt(bad)));
    assert.equal(sunClock(bad), wrapClock(bad) === 0 ? 0 : wrapClock(bad));
    finite3(quantiseSun(bad));
  }
  for (const bad of junk) {
    assert.deepEqual(sunAt(bad), sunAt(wrapClock(bad)));
  }
  for (const clock of [0, 10, 20, 70, 80, 88, 105, 120, 140, 150, 179]) {
    assert.deepEqual(sunAt(clock), sunAt(clock));
    assert.equal(sunColorAt(clock), sunColorAt(clock));
    assert.deepEqual(quantiseSun(sunAt(clock).point), quantiseSun(sunAt(clock).point));
    assert.equal(sameSun(quantiseSun(sunAt(clock).point), quantiseSun(sunAt(clock).point)), true);
  }
  // The wrap is exact: the clock at CYCLE_SECONDS and the clock at 0 name the
  // same sun, even though their keyIndex differs by construction.
  assert.deepEqual(sunAt(CYCLE_SECONDS).point, sunAt(0).point);
  assert.deepEqual(sunAt(CYCLE_SECONDS + 88).point, sunAt(88).point);
});
