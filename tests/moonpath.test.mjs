import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MOON_KEYS,
  MOON_DISC_BLEND_WINDOW,
  moonDiscOpacityAt,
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

import { MOON_DISTANCE, MOON_POSITION, moonVisibility } from '../src/moon.js';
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

test('the disc blend window is authored and shared with the star fade', () => {
  assert.equal(MOON_DISC_BLEND_WINDOW, 12);
});

test('moonDiscOpacityAt holds the authored anchors at mid-phase', () => {
  // Mid-phase clocks sit outside every fade window, so they read the same
  // anchors the stepped disc used to apply.
  assert.equal(moonDiscOpacityAt(10), 0);
  assert.equal(moonDiscOpacityAt(150), 1);
  // The window edges reproduce the authored anchors exactly: 64 is day, 76 is
  // dusk, 99 is dusk, 111 is night, and the wrap window ends at 6.
  assert.equal(moonDiscOpacityAt(63.9999), moonVisibility('day'));
  assert.equal(moonDiscOpacityAt(76), moonVisibility('dusk'));
  assert.equal(moonDiscOpacityAt(99), moonVisibility('dusk'));
  assert.equal(moonDiscOpacityAt(111), moonVisibility('night'));
  assert.equal(moonDiscOpacityAt(6), moonVisibility('day'));
});

test('moonDiscOpacityAt crosses each boundary continuously', () => {
  // The star-style window is centred on the boundary, so the boundary itself
  // is the eased midpoint rather than either authored anchor. Continuity is
  // what matters: neighbouring reads cannot pop between anchors.
  const at70 = moonDiscOpacityAt(70);
  const at105 = moonDiscOpacityAt(105);
  const at180 = moonDiscOpacityAt(180);
  assert.ok(at70 > 0 && at70 < 0.3, `70s midpoint ${at70}`);
  assert.ok(at105 > 0.3 && at105 < 1, `105s midpoint ${at105}`);
  assert.ok(at180 > 0 && at180 < 1, `wrap midpoint ${at180}`);
  assert.ok(Math.abs(moonDiscOpacityAt(70.0001) - at70) < 0.01);
  assert.ok(Math.abs(moonDiscOpacityAt(104.9999) - at105) < 0.01);
  assert.ok(Math.abs(moonDiscOpacityAt(179.9999) - moonDiscOpacityAt(0.0001)) < 0.01);
});

test('moonDiscOpacityAt stays strictly between anchors inside each fade', () => {
  // 66, 103 and 174.5 all sit inside a window, none at an exact window edge.
  // 174 is the dawn window's edge, where the night anchor is still exact.
  assert.equal(moonDiscOpacityAt(174), moonVisibility('night'));
  const dayToDusk = moonDiscOpacityAt(66);
  const duskToNight = moonDiscOpacityAt(103);
  const nightToDay = moonDiscOpacityAt(174.5);
  assert.ok(dayToDusk > 0 && dayToDusk < 0.3, `66s value ${dayToDusk}`);
  assert.ok(duskToNight > 0.3 && duskToNight < 1, `103s value ${duskToNight}`);
  assert.ok(nightToDay > 0 && nightToDay < 1, `174.5s value ${nightToDay}`);
  // The dawn fade must actually have started moving away from the night value.
  assert.notEqual(nightToDay, moonDiscOpacityAt(150));
});

test('moonDiscOpacityAt wraps the dawn window across the cycle', () => {
  // -7 wraps to 173, which is inside the [174, 180] window by one second: the
  // fade starts at 174, so 173 is still the untouched night anchor.
  assert.equal(moonDiscOpacityAt(-7), moonVisibility('night'));
  // A little later the disc has begun fading toward day and is below night.
  const fading = moonDiscOpacityAt(178.9999);
  assert.ok(fading > 0 && fading < 1, `178.9999s value ${fading}`);
  assert.ok(fading < moonDiscOpacityAt(150));
  // Past the wrap window's end at 6s the day anchor is fully restored.
  assert.equal(moonDiscOpacityAt(10), 0);
});

test('moonDiscOpacityAt is deterministic', () => {
  assert.equal(moonDiscOpacityAt(70.0001), moonDiscOpacityAt(70.0001));
  for (const t of [66, 103, 174, 179.9999]) {
    assert.equal(moonDiscOpacityAt(t), moonDiscOpacityAt(t));
  }
});

test('moonDiscOpacityAt guards junk input and never returns NaN', () => {
  assert.equal(moonDiscOpacityAt(NaN), 0);
  assert.equal(moonDiscOpacityAt(Infinity), 0);
  assert.equal(moonDiscOpacityAt(-Infinity), 0);
  assert.equal(moonDiscOpacityAt('nope'), 0);
  assert.ok(Number.isFinite(moonDiscOpacityAt(-7)));
});

test('moonDiscOpacityAt falls back to the phase anchor outside every window', () => {
  assert.equal(moonDiscOpacityAt(40), moonVisibility('day'));
  assert.equal(moonDiscOpacityAt(80), moonVisibility('dusk'));
  assert.equal(moonDiscOpacityAt(150), moonVisibility('night'));
});
