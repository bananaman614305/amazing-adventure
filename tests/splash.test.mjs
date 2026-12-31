// The splash module decides where rain rings land on the paved plaza, how each
// ring expands, thins and fades over its short life, how many sites show at a
// given rain intensity and which quality tier draws them; the world turns those
// numbers into one InstancedMesh of flat rings. These tests hold the module to
// its contract: the authored constants, determinism, the spawn count and
// clamping, junk input safety, the keep-out circles, the courtyard-square bounds,
// ring radius growth and the exact-zero fade tail, band bounds, density
// monotonicity with exact endpoints, the tier and intensity gate, and a sweep
// proving no returned field is ever NaN or Infinity.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SPLASH_SEED, SPLASH_COUNT, SPLASH_MAX_COUNT,
  SPLASH_PLAZA_HALF, SPLASH_LIFE, SPLASH_RINGS_PER_SITE,
  SPLASH_MAX_RADIUS, SPLASH_BAND_BIRTH, SPLASH_MIN_BAND, SPLASH_THIN,
  SPLASH_MAX_OPACITY, SPLASH_FADE_TAIL, SPLASH_MIN_INTENSITY,
  SPLASH_GROUND_LIFT, SPLASH_SPEED_MIN, SPLASH_SPEED_MAX,
  SPLASH_MIN_SIZE, SPLASH_MAX_SIZE,
  SPLASH_PHASE_GLOW, splashSpawns, splashRing, splashDensity, splashVisible,
  splashGlowLevel,
  SPLASH_LANE_COUNT, SPLASH_LANE_SEED, splashLaneSpawns, splashLaneStrips
} from '../src/splash.js';
import { LANE } from '../src/areas.js';
import { rainCoveredPoint } from '../src/raincover.js';

// A crafted site with no seeded jitter, so the ring maths can be stated
// plainly: phase 0 means a ring is born exactly at t = 0 for slot 0.
const craft = (over = {}) => ({ x: 0, z: 0, phase: 0, speed: 1, size: 1, ...over });

test('the authored constants are the ones the world relies on', () => {
  assert.equal(SPLASH_SEED, 0x5a0c91);
  assert.equal(SPLASH_COUNT, 28);
  assert.equal(SPLASH_MAX_COUNT, 96);
  // The courtyard square is the same 17 the other ground scatterers use.
  assert.equal(SPLASH_PLAZA_HALF, 17);
  assert.ok(SPLASH_LIFE > 0.4 && SPLASH_LIFE < 0.6, `life ${SPLASH_LIFE} not in (0.4, 0.6)`);
  assert.ok(SPLASH_RINGS_PER_SITE >= 2 && SPLASH_RINGS_PER_SITE <= 3);
  assert.ok(SPLASH_MAX_RADIUS > 0 && SPLASH_MAX_RADIUS <= 0.3, `max radius ${SPLASH_MAX_RADIUS}`);
  assert.ok(SPLASH_BAND_BIRTH > SPLASH_MIN_BAND, 'birth band must exceed the floor');
  assert.ok(SPLASH_THIN > 0 && SPLASH_THIN <= 1, `thin ${SPLASH_THIN}`);
  assert.ok(SPLASH_MAX_OPACITY > 0 && SPLASH_MAX_OPACITY <= 0.3, `opacity ${SPLASH_MAX_OPACITY}`);
  assert.ok(SPLASH_FADE_TAIL > 0 && SPLASH_FADE_TAIL < 1, `fade tail ${SPLASH_FADE_TAIL}`);
  assert.ok(SPLASH_MIN_INTENSITY > 0 && SPLASH_MIN_INTENSITY < 1, `min intensity ${SPLASH_MIN_INTENSITY}`);
  assert.ok(SPLASH_GROUND_LIFT > 0.003 && SPLASH_GROUND_LIFT < 0.012,
    `ground lift ${SPLASH_GROUND_LIFT} not between moss (0.003) and puddle (0.012)`);
  assert.ok(SPLASH_COUNT <= SPLASH_MAX_COUNT);
  assert.ok(SPLASH_MIN_SIZE < SPLASH_MAX_SIZE);
  assert.ok(SPLASH_SPEED_MIN < SPLASH_SPEED_MAX);
});

test('splashSpawns returns exactly count items with finite fields in band', () => {
  const spawns = splashSpawns();
  assert.equal(spawns.length, SPLASH_COUNT);
  for (const s of spawns) {
    for (const key of ['x', 'z', 'phase', 'speed', 'size']) {
      assert.ok(Number.isFinite(s[key]), `${key} is not finite`);
    }
    assert.ok(s.phase >= 0 && s.phase < 1, `phase ${s.phase} left [0,1)`);
    assert.ok(s.speed >= SPLASH_SPEED_MIN - 1e-9 && s.speed <= SPLASH_SPEED_MAX + 1e-9,
      `speed ${s.speed} out of band`);
    assert.ok(s.size >= SPLASH_MIN_SIZE - 1e-9 && s.size <= SPLASH_MAX_SIZE + 1e-9,
      `size ${s.size} out of band`);
  }
});

test('splashSpawns honours an explicit count', () => {
  assert.equal(splashSpawns({ count: 7 }).length, 7);
  assert.equal(splashSpawns({ count: 1 }).length, 1);
  assert.deepEqual(splashSpawns({ count: 0 }), []);
});

test('splashSpawns is deterministic for identical arguments', () => {
  assert.deepEqual(splashSpawns(), splashSpawns());
  assert.deepEqual(splashSpawns({ count: 6, seed: 99 }), splashSpawns({ count: 6, seed: 99 }));
});

test('a different seed gives a different field', () => {
  assert.notDeepEqual(splashSpawns({ seed: 1 }), splashSpawns({ seed: 2 }));
});

test('every spawn sits inside the courtyard square', () => {
  for (const s of splashSpawns({ count: SPLASH_MAX_COUNT })) {
    assert.ok(Math.abs(s.x) <= SPLASH_PLAZA_HALF + 1e-9, `x ${s.x} outside the courtyard`);
    assert.ok(Math.abs(s.z) <= SPLASH_PLAZA_HALF + 1e-9, `z ${s.z} outside the courtyard`);
  }
});

test('a junk count clamps into [0, SPLASH_MAX_COUNT] and floors', () => {
  for (const junk of [NaN, Infinity, -Infinity, 'x', null, {}, undefined]) {
    const spawns = splashSpawns({ count: junk });
    assert.ok(spawns.length >= 0 && spawns.length <= SPLASH_MAX_COUNT, `junk count gave ${spawns.length}`);
    for (const s of spawns) assert.ok(Number.isFinite(s.x));
  }
  assert.equal(splashSpawns({ count: 1e9 }).length, SPLASH_MAX_COUNT);
  assert.equal(splashSpawns({ count: -5 }).length, 0);
  assert.equal(splashSpawns({ count: 3.9 }).length, 3);
});

test('a junk seed falls back to the authored seed', () => {
  assert.deepEqual(splashSpawns({ count: 4, seed: NaN }), splashSpawns({ count: 4, seed: SPLASH_SEED }));
  assert.deepEqual(splashSpawns({ count: 4, seed: Infinity }), splashSpawns({ count: 4 }));
});

test('a junk options argument falls back to the defaults', () => {
  for (const junk of [undefined, null, 42, 'x', NaN, [], true]) {
    const spawns = splashSpawns(junk);
    assert.equal(spawns.length, SPLASH_COUNT);
    for (const s of spawns) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.size));
  }
});

test('supplied keep-out circles are honoured for every spawn', () => {
  const circles = [
    { x: 0, z: 0, radius: 4.2 },   // the fountain apron
    { x: 10, z: -5, radius: 1.5 }, // a lane prop
    { x: -8, z: 6, r: 2 }          // r alias
  ];
  const spawns = splashSpawns({ count: SPLASH_MAX_COUNT, circles });
  assert.equal(spawns.length, SPLASH_MAX_COUNT);
  for (const s of spawns) {
    for (const c of circles) {
      const r = c.radius != null ? c.radius : c.r;
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      assert.ok(d >= r - 1e-9, `spawn (${s.x}, ${s.z}) landed inside keep-out at distance ${d} < ${r}`);
    }
  }
});

test('keep-out circles accept r or radius and skip malformed entries', () => {
  const small = [{ x: 10, z: 0, r: 1.5 }];
  const aliased = [{ x: 10, z: 0, radius: 1.5 }];
  assert.deepEqual(
    splashSpawns({ count: 60, circles: aliased }),
    splashSpawns({ count: 60, circles: small })
  );

  const junky = [null, 42, 'x', { x: NaN, z: 0, r: 2 }, { x: 0, z: 0, r: -1 }, {}, small[0]];
  const withJunk = splashSpawns({ count: 60, circles: junky });
  assert.equal(withJunk.length, 60);
  for (const s of withJunk) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z));
});

test('a non-array circles option is ignored', () => {
  const base = splashSpawns({ count: 30 });
  for (const junk of [undefined, null, 42, 'x', {}, { x: 0, z: 0, r: 5 }]) {
    assert.deepEqual(splashSpawns({ count: 30, circles: junk }), base);
  }
});

test('a fully blocked square falls back to safe points rather than hanging', () => {
  // A circle covering the whole square: no candidate can pass, so every site
  // falls back to the centre. The call still returns exactly count items.
  const everywhere = [{ x: 0, z: 0, r: 100 }];
  const blocked = splashSpawns({ count: 10, circles: everywhere });
  assert.equal(blocked.length, 10);
  for (const s of blocked) {
    assert.equal(s.x, 0);
    assert.equal(s.z, 0);
    assert.ok(Number.isFinite(s.phase) && Number.isFinite(s.speed) && Number.isFinite(s.size));
  }
});

test('splashRing returns finite, bounded values across a long sweep', () => {
  const spawns = splashSpawns();
  for (const s of spawns) {
    for (let i = 0; i < SPLASH_RINGS_PER_SITE; i += 1) {
      for (let t = 0; t < 2; t += 0.01) {
        const r = splashRing(s, i, t);
        for (const key of ['x', 'y', 'z', 'radius', 'band', 'alpha']) {
          assert.ok(Number.isFinite(r[key]), `${key} not finite at i=${i}, t=${t}`);
        }
        assert.ok(r.radius >= 0 && r.radius <= SPLASH_MAX_RADIUS + 1e-9, `radius ${r.radius} out of band`);
        assert.ok(r.alpha >= 0 && r.alpha <= SPLASH_MAX_OPACITY + 1e-9, `alpha ${r.alpha} out of band`);
        assert.ok(r.band >= SPLASH_MIN_BAND - 1e-12, `band ${r.band} below floor`);
      }
    }
  }
});

test('a ring is born at radius 0 and reaches near the rim by the end of its life', () => {
  const s = craft();
  assert.equal(splashRing(s, 0, 0).radius, 0);
  const nearEnd = splashRing(s, 0, SPLASH_LIFE * 0.99).radius;
  assert.ok(nearEnd > SPLASH_MAX_RADIUS * 0.98, `ring only reached ${nearEnd}`);
  assert.ok(nearEnd <= SPLASH_MAX_RADIUS + 1e-9);
});

test('radius grows monotonically within one life', () => {
  const s = craft();
  let previous = -Infinity;
  for (let t = 0; t < SPLASH_LIFE * 0.98; t += 0.005) {
    const radius = splashRing(s, 0, t).radius;
    assert.ok(radius >= previous, `radius ${radius} shrank at t=${t}`);
    previous = radius;
  }
});

test('alpha starts at the maximum and is exactly 0 over the fade tail', () => {
  const s = craft();
  assert.equal(splashRing(s, 0, 0).alpha, SPLASH_MAX_OPACITY);
  // The fade tail guarantees an exact zero before the wrap, not a small alpha.
  // (At exactly SPLASH_LIFE the ring has wrapped and been reborn, so the probes
  // stop just short of the wrap.)
  for (const t of [SPLASH_LIFE * 0.99, SPLASH_LIFE * 0.999, SPLASH_LIFE * (1 - 1e-9)]) {
    assert.equal(splashRing(s, 0, t).alpha, 0, `alpha not exactly 0 at t=${t}`);
  }
});

test('alpha falls monotonically within one life', () => {
  const s = craft();
  let previous = Infinity;
  for (let t = 0; t < SPLASH_LIFE * 0.98; t += 0.005) {
    const alpha = splashRing(s, 0, t).alpha;
    assert.ok(alpha <= previous + 1e-12, `alpha ${alpha} rose at t=${t}`);
    previous = alpha;
  }
});

test('band thins as the ring expands but never drops below SPLASH_MIN_BAND', () => {
  const s = craft();
  const birthBand = SPLASH_BAND_BIRTH * s.size;
  let previous = Infinity;
  for (let t = 0; t < SPLASH_LIFE * 0.98; t += 0.005) {
    const band = splashRing(s, 0, t).band;
    assert.ok(Number.isFinite(band));
    assert.ok(band <= birthBand + 1e-12, `band ${band} grew above birth at t=${t}`);
    assert.ok(band >= SPLASH_MIN_BAND - 1e-12, `band ${band} below floor at t=${t}`);
    assert.ok(band <= previous + 1e-12, `band ${band} grew at t=${t}`);
    previous = band;
  }
});

test('every ring lies at a constant height just above the paving', () => {
  const s = craft();
  for (let t = 0; t < 2; t += 0.07) {
    assert.equal(splashRing(s, 0, t).y, SPLASH_GROUND_LIFT);
  }
});

test('the slot index selects staggered rings at one instant', () => {
  const s = craft();
  const radii = new Set();
  for (let i = 0; i < SPLASH_RINGS_PER_SITE; i += 1) {
    radii.add(splashRing(s, i, 0).radius);
  }
  assert.equal(radii.size, SPLASH_RINGS_PER_SITE, 'the slots of one site coincide');
});

test('a finite out-of-range index clamps into the slots', () => {
  const s = craft();
  assert.deepEqual(splashRing(s, -3, 0.1), splashRing(s, 0, 0.1));
  assert.deepEqual(splashRing(s, 99, 0.1), splashRing(s, SPLASH_RINGS_PER_SITE - 1, 0.1));
});

test('a junk spawn yields a finite, invisible ring rather than throwing', () => {
  for (const junk of [undefined, null, 42, 'x', NaN, []]) {
    const r = splashRing(junk, 0, 1);
    for (const key of ['x', 'y', 'z', 'radius', 'band', 'alpha']) {
      assert.ok(Number.isFinite(r[key]), `${key} not finite for junk spawn`);
    }
    assert.equal(r.alpha, 0);
    assert.equal(r.y, SPLASH_GROUND_LIFT);
  }
});

test('a spawn with non-finite fields still yields finite rings', () => {
  const broken = { x: NaN, z: Infinity, phase: 'x', speed: -Infinity, size: undefined };
  for (let i = 0; i < SPLASH_RINGS_PER_SITE; i += 1) {
    const r = splashRing(broken, i, 0.2);
    for (const key of ['x', 'y', 'z', 'radius', 'band', 'alpha']) {
      assert.ok(Number.isFinite(r[key]), `${key} not finite for broken spawn`);
    }
    assert.ok(r.radius >= 0 && r.radius <= SPLASH_MAX_RADIUS + 1e-9);
    assert.ok(r.alpha >= 0 && r.alpha <= SPLASH_MAX_OPACITY + 1e-9);
    assert.ok(r.band >= SPLASH_MIN_BAND - 1e-12);
  }
});

test('a non-finite time reads as time 0 and a junk index reads as slot 0', () => {
  const s = craft();
  const zero = splashRing(s, 0, 0);
  for (const junk of [NaN, Infinity, -Infinity, undefined, null, 'x', {}]) {
    assert.deepEqual(splashRing(s, 0, junk), zero);
    assert.deepEqual(splashRing(s, junk, 0.1), splashRing(s, 0, 0.1));
  }
});

test('splashDensity is 0 below the threshold, full at 1, and monotonic between', () => {
  assert.equal(splashDensity(SPLASH_MIN_INTENSITY - 0.01, 28), 0);
  assert.equal(splashDensity(0, 28), 0);
  // The threshold is inclusive, so at exactly 0.12 a few sites already draw;
  // the count is floored rather than rounded up to the next whole ring.
  assert.equal(splashDensity(SPLASH_MIN_INTENSITY, 28), 3);
  assert.equal(splashDensity(1, 28), 28);
  assert.equal(splashDensity(1, SPLASH_MAX_COUNT), SPLASH_MAX_COUNT);

  let previous = -1;
  for (let intensity = 0; intensity <= 1.0001; intensity += 0.01) {
    const d = splashDensity(intensity, 28);
    assert.ok(Number.isInteger(d), `density ${d} not an integer at intensity ${intensity}`);
    assert.ok(d >= previous, `density ${d} decreased at intensity ${intensity}`);
    assert.ok(d >= 0 && d <= 28, `density ${d} out of [0, 28]`);
    previous = d;
  }
});

test('splashDensity is junk-safe and clamped', () => {
  for (const junk of [NaN, Infinity, -Infinity, undefined, null, 'x', {}]) {
    assert.equal(splashDensity(junk, 28), 0, `intensity ${String(junk)} did not read as hidden`);
  }
  assert.equal(splashDensity(1, NaN), SPLASH_COUNT);
  assert.equal(splashDensity(1, -5), 0);
  assert.equal(splashDensity(1, 1e9), SPLASH_MAX_COUNT);
  assert.equal(splashDensity(1, 3.9), 3);
  // Intensity above 1 clamps to full.
  assert.equal(splashDensity(5, 28), 28);
});

test('splashVisible is gated by tier and intensity', () => {
  assert.equal(splashVisible(1, 'full'), true);
  assert.equal(splashVisible(1, 'low'), false);
  assert.equal(splashVisible(SPLASH_MIN_INTENSITY, 'full'), true);
  assert.equal(splashVisible(SPLASH_MIN_INTENSITY - 0.01, 'full'), false);
  assert.equal(splashVisible(0, 'full'), false);
  // Junk reads as hidden.
  for (const junk of [undefined, null, NaN, 'x', {}, []]) {
    assert.equal(splashVisible(junk, 'full'), false, `intensity ${String(junk)} not hidden`);
  }
  for (const junk of [undefined, null, 'LOW', 'high', 42, {}, []]) {
    // A junk tier is not 'low', so visibility falls back to the intensity test.
    assert.equal(splashVisible(1, junk), true, `tier ${String(junk)} should not hide a full shower`);
  }
});

test('no call produces NaN or Infinity across a sweep of times including negative and huge', () => {
  const spawns = splashSpawns({ count: SPLASH_MAX_COUNT });
  const times = [-1e308, -1000, -1, 0, 0.001, 0.25, 0.5, 1, 1000, 1e308, Number.MAX_VALUE, -Number.MAX_VALUE];
  for (const s of spawns) {
    for (let i = -1; i <= SPLASH_RINGS_PER_SITE; i += 1) {
      for (const t of times) {
        const r = splashRing(s, i, t);
        for (const key of ['x', 'y', 'z', 'radius', 'band', 'alpha']) {
          assert.ok(Number.isFinite(r[key]), `${key} not finite at i=${i}, t=${t}`);
        }
        assert.ok(r.radius >= 0 && r.radius <= SPLASH_MAX_RADIUS + 1e-9, `radius ${r.radius} out of band at t=${t}`);
        assert.ok(r.alpha >= 0 && r.alpha <= SPLASH_MAX_OPACITY + 1e-9, `alpha ${r.alpha} out of band at t=${t}`);
        assert.ok(r.band >= SPLASH_MIN_BAND - 1e-12 && r.band <= SPLASH_BAND_BIRTH * SPLASH_MAX_SIZE + 1e-12,
          `band ${r.band} out of band at t=${t}`);
      }
    }
  }
});

test('a finite-but-enormous time still yields a finite ring', () => {
  // time * speed can overflow to Infinity near Number.MAX_VALUE; the module must
  // not let that turn into NaN.
  const s = craft();
  for (const t of [Number.MAX_VALUE, 1e308, -1e308]) {
    const r = splashRing(s, 0, t);
    for (const key of ['x', 'y', 'z', 'radius', 'band', 'alpha']) {
      assert.ok(Number.isFinite(r[key]), `${key} not finite at t=${t}`);
    }
  }
});
test('splashGlowLevel names every phase and falls back safely', () => {
  for (const phase of ['day', 'dusk', 'night']) {
    assert.equal(splashGlowLevel(phase), SPLASH_PHASE_GLOW[phase]);
    assert.ok(Number.isFinite(splashGlowLevel(phase)));
    assert.ok(splashGlowLevel(phase) > 0);
  }
  assert.equal(splashGlowLevel('dawn'), SPLASH_PHASE_GLOW.day);
  for (const junk of [undefined, null, 42, {}, [], NaN, true]) {
    assert.equal(splashGlowLevel(junk), SPLASH_PHASE_GLOW.day);
  }
  assert.ok(SPLASH_PHASE_GLOW.dusk >= SPLASH_PHASE_GLOW.day);
  assert.ok(SPLASH_PHASE_GLOW.dusk >= SPLASH_PHASE_GLOW.night);
});


test('round 264: the lane strips are the two open ends, not the covered span', () => {
  const strips = splashLaneStrips();
  assert.equal(strips.length, 2);
  const gate = strips.find((s) => s.maxZ === LANE.maxZ);
  const far = strips.find((s) => s.minZ === LANE.minZ);
  assert.ok(gate && far);
  // The gate approach runs from the canopy's south edge (-18.4) to the gate.
  assert.ok(Math.abs(gate.minZ - (-18.4)) < 1e-9 && Math.abs(gate.maxZ - (-17.5)) < 1e-9);
  // The far dark end runs from the lane's deep end to the canopy's north edge (-24.4).
  assert.ok(Math.abs(far.minZ - (-26)) < 1e-9 && Math.abs(far.maxZ - (-24.4)) < 1e-9);
  for (const s of [...strips, ...splashLaneStrips()]) {
    assert.equal(s.minX, LANE.minX);
    assert.equal(s.maxX, LANE.maxX);
  }
});

test('round 264: splashLaneSpawns lands only in the open-sky strips, never under the canopy', () => {
  assert.equal(SPLASH_LANE_COUNT, 10);
  assert.ok(Number.isFinite(SPLASH_LANE_SEED));
  const strips = splashLaneStrips();
  const spawns = splashLaneSpawns();
  assert.equal(spawns.length, SPLASH_LANE_COUNT);
  for (const s of spawns) {
    for (const key of ['x', 'z', 'phase', 'speed', 'size']) assert.ok(Number.isFinite(s[key]), `${key} not finite`);
    assert.ok(s.phase >= 0 && s.phase < 1);
    assert.ok(s.speed >= SPLASH_SPEED_MIN - 1e-9 && s.speed <= SPLASH_SPEED_MAX + 1e-9);
    assert.ok(s.size >= SPLASH_MIN_SIZE - 1e-9 && s.size <= SPLASH_MAX_SIZE + 1e-9);
    assert.ok(s.x >= LANE.minX && s.x <= LANE.maxX, `x ${s.x} outside the lane`);
    const inStrip = strips.some((r) => s.z >= r.minZ && s.z <= r.maxZ);
    assert.ok(inStrip, `z ${s.z} not in an open strip`);
    assert.equal(rainCoveredPoint(s.x, s.z), false, `spawn (${s.x}, ${s.z}) is under the canopy`);
  }
  // Both ends get sites across a large count (not just the gate approach).
  const big = splashLaneSpawns({ count: SPLASH_MAX_COUNT });
  const gate = strips[0];
  const far = strips[1];
  const inGate = big.filter((s) => s.z >= gate.minZ && s.z <= gate.maxZ).length;
  const inFar = big.filter((s) => s.z >= far.minZ && s.z <= far.maxZ).length;
  assert.ok(inGate > 10 && inFar > 10, `gate ${inGate}, far ${inFar}`);
});

test('round 264: splashLaneSpawns is deterministic and falls back to the defaults on junk', () => {
  assert.deepEqual(splashLaneSpawns(), splashLaneSpawns());
  assert.deepEqual(splashLaneSpawns({ count: 5, seed: 7 }), splashLaneSpawns({ count: 5, seed: 7 }));
  assert.notDeepEqual(splashLaneSpawns({ seed: 1 }), splashLaneSpawns({ seed: 2 }));
  for (const junk of [undefined, null, 7, 'x', [], NaN]) {
    assert.deepEqual(splashLaneSpawns(junk), splashLaneSpawns());
  }
  assert.equal(splashLaneSpawns({ count: 0 }).length, 0);
  assert.equal(splashLaneSpawns({ count: -3 }).length, 0);
  assert.equal(splashLaneSpawns({ count: 1e9 }).length, SPLASH_MAX_COUNT);
  assert.equal(splashLaneSpawns({ count: 3.9 }).length, 3);
  assert.deepEqual(splashLaneSpawns({ count: 4, seed: NaN }), splashLaneSpawns({ count: 4 }));
});

test('round 264: lane keep-out circles are honoured, and a fully blocked lane still stays in the open', () => {
  // Circles that cover part of each strip but leave room to place sites.
  const circles = [{ x: 8, z: -25.5, radius: 2.2 }, { x: 11, z: -18, radius: 2 }];
  for (const s of splashLaneSpawns({ count: 60, circles })) {
    for (const c of circles) {
      assert.ok(Math.hypot(s.x - c.x, s.z - c.z) >= c.radius - 1e-9, `site (${s.x}, ${s.z}) inside a keep-out`);
    }
    assert.equal(rainCoveredPoint(s.x, s.z), false);
    assert.ok(s.z >= -26 && s.z <= -17.5);
  }
  // Blocking everything falls back to the gate-approach midpoint, which is
  // open sky, never to the plaza centre or under the roof.
  const everywhere = [{ x: 10, z: -21, radius: 100 }];
  const blocked = splashLaneSpawns({ count: 6, circles: everywhere });
  assert.equal(blocked.length, 6);
  for (const s of blocked) {
    assert.equal(rainCoveredPoint(s.x, s.z), false);
    assert.ok(s.z <= -17.5 && s.z >= -18.4);
  }
  // Junk circles are skipped, matching splashSpawns.
  assert.deepEqual(splashLaneSpawns({ count: 6, circles: [null, {}, { x: NaN, z: 0, r: 2 }] }),
    splashLaneSpawns({ count: 6 }));
});

test('round 264: the lane field rings through splashRing with finite values', () => {
  for (const s of splashLaneSpawns()) {
    for (let i = 0; i < SPLASH_RINGS_PER_SITE; i += 1) {
      for (const t of [-1, 0, 0.125, 0.5, 3.3, 1e9]) {
        const r = splashRing(s, i, t);
        for (const key of ['x', 'y', 'z', 'radius', 'band', 'alpha']) assert.ok(Number.isFinite(r[key]));
      }
    }
  }
});
