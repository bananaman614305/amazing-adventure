import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MOON_KEYS,
  moonAt,
  moonPoint,
  moonDirection,
  moonElevation,
  moonGlowOpacity,
  moonVisible,
  moonLightIntensity,
  moonLightColor,
  moonLightEnabled
} from '../src/moonpath.js';

import { MOON_DISTANCE, MOON_POSITION } from '../src/moon.js';
import { moonDiscPosition } from '../src/moon.js';
import { MOONLIGHT_COLOR, MOONLIGHT_INTENSITY } from '../src/moonlight.js';
import { wrapClock, phaseAt } from '../src/daynight.js';

test('the key table closes the cycle and holds the authored anchors', () => {
  assert.equal(MOON_KEYS.length, 7);
  assert.equal(MOON_KEYS[0].at, 0);
  assert.equal(MOON_KEYS[6].at, 180);
  // The dusk plateau spans the 80s anchor the browser checks sample.
  assert.equal(MOON_KEYS[2].phase, 'dusk');
  assert.equal(MOON_KEYS[2].elevation, 20);
  // The night plateau spans the 110 and 150 anchors.
  assert.equal(MOON_KEYS[3].phase, 'night');
  assert.equal(MOON_KEYS[4].at, 110);
  assert.equal(MOON_KEYS[5].at, 150);
  // The night elevation is derived from the authored MOON_POSITION, so the
  // full moon never drifts from the point the disc always used.
  const authored = moonDiscPosition(MOON_POSITION, MOON_DISTANCE);
  const authoredLen = Math.hypot(authored.x, authored.y, authored.z);
  const authoredElev = Math.asin(authored.y / authoredLen) * 180 / Math.PI;
  assert.ok(Math.abs(MOON_KEYS[3].elevation - authoredElev) < 1e-6);
  // The wrap key returns to the day floor so the path closes.
  assert.equal(MOON_KEYS[6].elevation, 0);
});

test('moonAt returns a frozen sample with a unit direction', () => {
  const sample = moonAt(120);
  assert.equal(Object.isFrozen(sample), true);
  assert.ok(sample.point);
  assert.ok(sample.direction);
  const norm = Math.hypot(
    sample.direction[0],
    sample.direction[1],
    sample.direction[2]
  );
  assert.ok(Math.abs(norm - 1) < 1e-9);
  assert.equal(sample.phase, 'night');
  assert.ok(sample.keyIndex >= 0 && sample.keyIndex < MOON_KEYS.length - 1);
});

test('the sampled point sits on the dome at MOON_DISTANCE', () => {
  for (const t of [105, 120, 150, 70]) {
    const p = moonPoint(t);
    const len = Math.hypot(p[0], p[1], p[2]);
    assert.ok(Math.abs(len - MOON_DISTANCE) < 1e-6,
      `point at ${t}s has length ${len}`);
  }
});

test('the night anchor at 105s reproduces the authored disc position', () => {
  const sample = moonAt(105);
  const authored = moonDiscPosition(MOON_POSITION, MOON_DISTANCE);
  const authoredLen = Math.hypot(authored.x, authored.y, authored.z);
  const authoredDir = [
    authored.x / authoredLen,
    authored.y / authoredLen,
    authored.z / authoredLen
  ];
  const dot = sample.direction.reduce((a, v, i) => a + v * authoredDir[i], 0);
  assert.ok(Math.abs(dot - 1) < 1e-6,
    `night direction drifts from authored: dot=${dot}`);
});

test('the dusk plateau is exact at the 80s anchor', () => {
  const dusk = moonAt(80);
  assert.equal(dusk.phase, 'dusk');
  assert.equal(dusk.elevation, 20);
});

test('the disc climbs through the night instead of teleporting', () => {
  const at105 = moonAt(105);
  const at120 = moonAt(120);
  const at150 = moonAt(150);
  // 105 is the plateau start, so the eased climb has already settled.
  assert.ok(at105.elevation > 45);
  assert.ok(at120.elevation >= at105.elevation - 1e-6);
  assert.ok(at150.elevation > 45);
});

test('the wrap key returns the moon to the day floor', () => {
  const dawn = moonAt(179.9);
  const wrap = moonAt(180);
  assert.ok(Math.abs(dawn.elevation) < 5);
  assert.equal(wrap.elevation, 0);
});

test('totality: non-finite and out-of-range inputs never throw or NaN', () => {
  for (const bad of [NaN, Infinity, -Infinity, 'nope', null, undefined]) {
    const sample = moonAt(bad);
    for (const v of sample.point) assert.ok(Number.isFinite(v));
    for (const v of sample.direction) assert.ok(Number.isFinite(v));
    assert.ok(Number.isFinite(sample.elevation));
  }
});

test('wrapClock equivalence: 200s behaves like 20s', () => {
  const a = moonAt(200);
  const b = moonAt(wrapClock(200));
  assert.deepEqual(a.point, b.point);
  assert.equal(a.phase, phaseAt(wrapClock(200)).id);
});

test('moonVisible is off before the night plateau and on inside it', () => {
  assert.equal(moonVisible(104.9), false);
  assert.equal(moonVisible(105), true);
  assert.equal(moonVisible(150), true);
  assert.equal(moonVisible(0), false);
  // NaN wraps to 0 (day), so the totality fallback is "not visible".
  assert.equal(moonVisible(NaN), false);
});

test('moonLightEnabled matches the disc visibility', () => {
  assert.equal(moonLightEnabled(104.9), false);
  assert.equal(moonLightEnabled(105), true);
  assert.equal(moonLightEnabled(0), false);
  assert.equal(moonLightEnabled(NaN), false);
});

test('the key light intensity follows the authored phase value eased', () => {
  const night = moonLightIntensity(120);
  const dusk = moonLightIntensity(80);
  assert.ok(night > 0.2);
  assert.ok(dusk < night);
  assert.equal(moonLightIntensity(0), 0);
  // At the 105 anchor the moon sits at its full authored elevation, so the
  // key already holds the authored night value.
  const at105 = moonLightIntensity(105);
  assert.ok(Math.abs(at105 - MOONLIGHT_INTENSITY.night) < 0.02);
});

test('moonLightColor is the authored cool tint', () => {
  assert.equal(moonLightColor(120), MOONLIGHT_COLOR);
  assert.equal(moonLightColor(0), MOONLIGHT_COLOR);
});

test('the glow halo breathes with the climb and vanishes by day', () => {
  assert.ok(moonGlowOpacity(120) > 0);
  assert.equal(moonGlowOpacity(0), 0);
  assert.ok(Number.isFinite(moonGlowOpacity(NaN)));
});

test('the day and dusk anchors stay dark or dim', () => {
  // Day is authored 0 regardless of the eased factor.
  assert.equal(moonLightIntensity(0), 0);
  assert.equal(moonLightIntensity(60), 0);
  // Dusk is authored 0.05, so even a brightened dusk stays well under the
  // night plateau.
  const dusk = moonLightIntensity(80);
  assert.ok(dusk < 0.2);
});
