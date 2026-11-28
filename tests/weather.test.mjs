// The weather module decides where the raindrops fall, how fast and how long
// each one is, how the shower breathes over the cycle, and how strongly it
// reads at each phase. These tests hold it to that contract.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WEATHER_SEED, WEATHER_COUNT, WEATHER_MAX_COUNT,
  WEATHER_MIN_RADIUS, WEATHER_MAX_RADIUS,
  WEATHER_MIN_Y, WEATHER_MAX_Y,
  WEATHER_MIN_SPEED, WEATHER_MAX_SPEED,
  WEATHER_MIN_LENGTH, WEATHER_MAX_LENGTH,
  WEATHER_DRIFT,
  WEATHER_PHASE_INTENSITY,
  WEATHER_RAIN_THRESHOLD,
  CYCLE_SECONDS,
  rainIntensityAt, weatherSchedule, raindropSpawns, raindropPosition, rainEnabled
} from '../src/weather.js';

test('the authored constants are the ones the world relies on', () => {
  assert.equal(WEATHER_SEED, 0x5a1b3c);
  assert.equal(WEATHER_COUNT, 80);
  assert.equal(WEATHER_MAX_COUNT, 400);
  assert.equal(WEATHER_MIN_RADIUS, 0);
  assert.equal(WEATHER_MAX_RADIUS, 18);
  assert.equal(WEATHER_MIN_Y, 6);
  assert.equal(WEATHER_MAX_Y, 18);
  assert.equal(WEATHER_MIN_SPEED, 5);
  assert.equal(WEATHER_MAX_SPEED, 13);
  assert.equal(WEATHER_MIN_LENGTH, 0.3);
  assert.equal(WEATHER_MAX_LENGTH, 0.9);
  assert.equal(WEATHER_DRIFT, 2.5);
  assert.equal(CYCLE_SECONDS, 180);
  assert.equal(WEATHER_RAIN_THRESHOLD, 0.05);
});

test('the bands are ordered and stay inside their stated limits', () => {
  assert.ok(WEATHER_MIN_Y < WEATHER_MAX_Y);
  assert.ok(WEATHER_MIN_SPEED < WEATHER_MAX_SPEED);
  assert.ok(WEATHER_MIN_LENGTH < WEATHER_MAX_LENGTH);
  assert.ok(WEATHER_COUNT <= WEATHER_MAX_COUNT);
  assert.ok(WEATHER_MAX_RADIUS > 0);
});

test('the phase intensity table is frozen and has the authored values', () => {
  assert.ok(Object.isFrozen(WEATHER_PHASE_INTENSITY));
  assert.equal(WEATHER_PHASE_INTENSITY.day, 0.25);
  assert.equal(WEATHER_PHASE_INTENSITY.dusk, 0.55);
  assert.equal(WEATHER_PHASE_INTENSITY.night, 0.35);
});

test('rainIntensityAt is bounded and junk-safe', () => {
  for (let t = -400; t <= 400; t += 0.5) {
    const v = rainIntensityAt(t);
    assert.ok(Number.isFinite(v));
    assert.ok(v >= 0 && v <= 1);
  }
  assert.equal(rainIntensityAt(NaN), 0);
  assert.equal(rainIntensityAt(Infinity), 0);
  assert.equal(rainIntensityAt('x'), 0);
  assert.equal(rainIntensityAt(null), 0);
  // at t=0 the pulse is zero
  assert.equal(rainIntensityAt(0), 0);
  // at t=15 the pulse peaks in day: sin(2pi*15/60)=sin(pi/2)=1
  assert.equal(rainIntensityAt(15), 0.25);
});

test('rainIntensityAt wraps the cycle', () => {
  for (let t = 0; t < 180; t += 7) {
    assert.equal(rainIntensityAt(t), rainIntensityAt(t + 180));
  }
});

test('weatherSchedule returns the right shape and threshold', () => {
  const s = weatherSchedule(15);
  assert.equal(typeof s.intensity, 'number');
  assert.equal(typeof s.raining, 'boolean');
  assert.equal(typeof s.phaseId, 'string');
  assert.equal(s.intensity, 0.25);
  assert.equal(s.raining, true);
  const j = weatherSchedule(NaN);
  assert.deepEqual(j, { intensity: 0, raining: false, phaseId: 'day' });
  // phase ids
  assert.equal(weatherSchedule(10).phaseId, 'day');
  assert.equal(weatherSchedule(80).phaseId, 'dusk');
  assert.equal(weatherSchedule(120).phaseId, 'night');
});

test('raindropSpawns returns the authored count and respects junk', () => {
  const spawns = raindropSpawns();
  assert.equal(spawns.length, WEATHER_COUNT);
  assert.equal(raindropSpawns({ count: 5 }).length, 5);
  assert.equal(raindropSpawns({ count: 10000 }).length, WEATHER_MAX_COUNT);
  assert.equal(raindropSpawns({ count: 0 }).length, 0);
  assert.equal(raindropSpawns({ count: NaN }).length, WEATHER_COUNT);
  assert.equal(raindropSpawns({ count: 'x' }).length, WEATHER_COUNT);
  assert.equal(raindropSpawns(null).length, WEATHER_COUNT);
  assert.equal(raindropSpawns('nope').length, WEATHER_COUNT);
  assert.equal(raindropSpawns({ count: 3.7 }).length, 3);
});

test('raindropSpawns keeps every field in band', () => {
  const spawns = raindropSpawns({ count: 200 });
  for (const s of spawns) {
    const r = Math.hypot(s.x, s.z);
    assert.ok(r >= WEATHER_MIN_RADIUS - 1e-9 && r <= WEATHER_MAX_RADIUS + 1e-9);
    assert.ok(s.y >= WEATHER_MIN_Y - 1e-9 && s.y <= WEATHER_MAX_Y + 1e-9);
    assert.ok(s.speed >= WEATHER_MIN_SPEED - 1e-9 && s.speed <= WEATHER_MAX_SPEED + 1e-9);
    assert.ok(s.size >= WEATHER_MIN_LENGTH - 1e-9 && s.size <= WEATHER_MAX_LENGTH + 1e-9);
    assert.ok(s.phase >= 0 && s.phase < 1);
    assert.ok(s.driftX >= 0 && s.driftX < Math.PI * 2 + 1e-9);
    assert.ok(s.driftZ >= 0 && s.driftZ < Math.PI * 2 + 1e-9);
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z));
  }
});

test('raindropSpawns is deterministic', () => {
  const a = JSON.stringify(raindropSpawns({ count: 20, seed: 9 }));
  const b = JSON.stringify(raindropSpawns({ count: 20, seed: 9 }));
  assert.equal(a, b);
});

test('raindropSpawns area-uniform spread favours the outer half', () => {
  const spawns = raindropSpawns({ count: 800 });
  const outer = spawns.filter((s) => Math.hypot(s.x, s.z) > WEATHER_MAX_RADIUS / Math.sqrt(2)).length;
  assert.ok(outer > spawns.length * 0.4, `outer=${outer}/${spawns.length}`);
});

test('raindropSpawns swaps inverted radii', () => {
  const a = raindropSpawns({ count: 10, minRadius: 18, maxRadius: 0 });
  for (const s of a) {
    const r = Math.hypot(s.x, s.z);
    assert.ok(r <= 18 + 1e-9);
  }
});

test('raindropPosition falls and wraps', () => {
  const spawns = raindropSpawns({ count: 1 });
  const s = spawns[0];
  const p0 = raindropPosition(s, 0);
  const p1 = raindropPosition(s, 0.5);
  assert.ok(p1.y <= p0.y + 1e-9, 'drop should fall');
  // horizontal drift bounded
  for (let t = 0; t < 100; t += 1) {
    const p = raindropPosition(s, t);
    assert.ok(Math.abs(p.x - s.x) <= WEATHER_DRIFT * 0.15 + 1e-9);
    assert.ok(Math.abs(p.z - s.z) <= WEATHER_DRIFT * 0.15 + 1e-9);
    assert.ok(p.y >= 0);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  }
});

test('raindropPosition is junk-safe', () => {
  assert.deepEqual(raindropPosition(null, 5), { x: 0, y: 0, z: 0 });
  assert.deepEqual(raindropPosition('x', 5), { x: 0, y: 0, z: 0 });
  assert.deepEqual(raindropPosition({}, 5), { x: 0, y: 0, z: 0 });
  const p = raindropPosition(raindropSpawns({ count: 1 })[0], NaN);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
  const big = raindropPosition(raindropSpawns({ count: 1 })[0], 1e12);
  assert.ok(Number.isFinite(big.x) && Number.isFinite(big.y) && Number.isFinite(big.z));
});

test('rainEnabled gates on tier', () => {
  assert.equal(rainEnabled('low'), false);
  assert.equal(rainEnabled('full'), true);
  assert.equal(rainEnabled('anything'), true);
});