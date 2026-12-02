// The lantern-pool module decides where a warm disc of light falls on the
// market-lane floor under each bunting lantern, how big it is, how bright, and
// how slowly it breathes; the world turns those numbers into translucent quads.
// These tests hold the module to its contract: the authored constants are the
// ones the integration relies on, the per-phase and per-lantern helpers are
// deterministic and bounded, the field is zero by day and dark on an unlit
// lane, the shimmer only ever dims and never poisons with NaN, junk input is
// dropped rather than thrown, the list is capped and frozen, and inserting a
// lantern does not reshuffle the pools already placed.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  LANTERN_POOL_SEED,
  LANTERN_POOL_MAX_COUNT,
  LANTERN_POOL_MIN_RADIUS,
  LANTERN_POOL_MAX_RADIUS,
  LANTERN_POOL_MAX_OPACITY,
  LANTERN_POOL_MIN_OPACITY,
  LANTERN_POOL_JITTER,
  LANTERN_POOL_PERIOD_A,
  LANTERN_POOL_PERIOD_B,
  LANTERN_POOL_PERIOD_C,
  LANTERN_POOL_SHIMMER_DEPTH,
  LANTERN_POOL_PHASE_AMOUNT,
  LANTERN_POOL_DECAL_LIFT,
  lanternPoolAmount,
  lanternPoolEnabled,
  lanternPoolStrength,
  lanternPoolShimmer,
  lanternPools,
  lanternPoolLit
} from '../src/lanternpool.js';

// The three real lane lanterns, as src/areas.js places them: same x/z the world
// passes in, with the lantern body's drop from the strand as `height`.
const LANE_LAMPS = [
  { x: 9.1, z: -19.4, height: 2.5 },
  { x: 8.3, z: -21.6, height: 2.4 },
  { x: 9.9, z: -23.8, height: 2.3 }
];

const TAU = Math.PI * 2;

// --- constants --------------------------------------------------------------

test('the authored constants are the documented values', () => {
  assert.equal(LANTERN_POOL_SEED, 0x2b94d7);
  assert.equal(LANTERN_POOL_MAX_COUNT, 8);
  assert.equal(LANTERN_POOL_MIN_RADIUS, 0.85);
  assert.equal(LANTERN_POOL_MAX_RADIUS, 2.2);
  assert.equal(LANTERN_POOL_MAX_OPACITY, 0.7);
  assert.equal(LANTERN_POOL_MIN_OPACITY, 0.34);
  assert.equal(LANTERN_POOL_JITTER, 0.22);
  assert.equal(LANTERN_POOL_PERIOD_A, 5.3);
  assert.equal(LANTERN_POOL_PERIOD_B, 8.7);
  assert.equal(LANTERN_POOL_PERIOD_C, 13.1);
  assert.equal(LANTERN_POOL_SHIMMER_DEPTH, 0.18);
});

test('the phase table is frozen and the decal lift sits above the paving', () => {
  assert.ok(Object.isFrozen(LANTERN_POOL_PHASE_AMOUNT));
  assert.deepEqual({ ...LANTERN_POOL_PHASE_AMOUNT }, { day: 0, dusk: 0.55, night: 1 });
  // Big enough to beat z-fighting, small enough never to read as a raised disc.
  assert.ok(LANTERN_POOL_DECAL_LIFT > 0);
  assert.ok(LANTERN_POOL_DECAL_LIFT < 0.02);
  // The bands must be ordered, or the clamps have nothing to clamp between.
  assert.ok(LANTERN_POOL_MIN_RADIUS < LANTERN_POOL_MAX_RADIUS);
  assert.ok(LANTERN_POOL_MIN_OPACITY < LANTERN_POOL_MAX_OPACITY);
  assert.ok(LANTERN_POOL_SHIMMER_DEPTH > 0 && LANTERN_POOL_SHIMMER_DEPTH < 1);
});

// --- amount -----------------------------------------------------------------

test('lanternPoolAmount is per phase with day exactly dark', () => {
  assert.equal(lanternPoolAmount('day'), 0);
  assert.equal(lanternPoolAmount('dusk'), 0.55);
  assert.equal(lanternPoolAmount('night'), 1);
  assert.ok(lanternPoolAmount('day') < lanternPoolAmount('dusk'));
  assert.ok(lanternPoolAmount('dusk') < lanternPoolAmount('night'));
});

test('lanternPoolAmount falls back to zero for junk and unknown phases', () => {
  for (const junk of [undefined, null, NaN, 42, {}, [], 'dawn', 'DAY', 'Night', '']) {
    assert.equal(lanternPoolAmount(junk), 0, `phase ${String(junk)} did not read as day`);
  }
});

// --- enabled ----------------------------------------------------------------

test('lanternPoolEnabled is false only for the low tier', () => {
  assert.equal(lanternPoolEnabled('full'), true);
  assert.equal(lanternPoolEnabled('low'), false);
  for (const tier of ['high', 'medium', '', 'LOW', 'Low']) {
    assert.equal(lanternPoolEnabled(tier), true, `tier ${tier} should run`);
  }
});

test('lanternPoolEnabled treats junk as the full tier', () => {
  for (const junk of [undefined, null, 17, NaN, {}, []]) {
    assert.equal(lanternPoolEnabled(junk), true, `junk tier ${String(junk)} should run`);
  }
});

// --- strength ---------------------------------------------------------------

test('lanternPoolStrength is full on a lit night, a little over half at dusk, dark by day', () => {
  assert.equal(lanternPoolStrength('night', 1, true), 1);
  assert.ok(Math.abs(lanternPoolStrength('dusk', 1, true) - 0.55) < 1e-12);
  assert.equal(lanternPoolStrength('day', 1, true), 0);
});

test('lanternPoolStrength is exactly zero on an unlit lane', () => {
  for (const phase of ['day', 'dusk', 'night']) {
    assert.equal(lanternPoolStrength(phase, 1, false), 0, `phase ${phase} on a dark lane`);
    assert.equal(lanternPoolStrength(phase, 0.7, false), 0);
  }
});

test('lanternPoolStrength halves with the night ramp and defaults night to full', () => {
  assert.ok(Math.abs(lanternPoolStrength('night', 0.5, true) - 0.5) < 1e-12);
  // An undefined night is the documented default of 1, not zero.
  assert.equal(lanternPoolStrength('night', undefined, true), 1);
  assert.equal(lanternPoolStrength('night'), 1);
});

test('lanternPoolStrength reads a non-finite night as zero', () => {
  for (const junk of [NaN, Infinity, -Infinity, 'x', null, {}]) {
    assert.equal(lanternPoolStrength('night', junk, true), 0, `night ${String(junk)}`);
    assert.equal(lanternPoolStrength('dusk', junk, true), 0);
  }
});

test('lanternPoolStrength always lands in [0, 1] over a sweep of junk', () => {
  const phases = ['day', 'dusk', 'night', 'dawn', undefined, null, 42];
  const nights = [-1, 0, 0.5, 1, 2, NaN, Infinity, undefined];
  const litFlags = [true, false, 0, 1, 'x'];
  for (const phase of phases) {
    for (const night of nights) {
      for (const laneLit of litFlags) {
        const value = lanternPoolStrength(phase, night, laneLit);
        assert.ok(Number.isFinite(value), `strength ${value} not finite`);
        assert.ok(value >= 0 && value <= 1, `strength ${value} out of [0,1]`);
      }
    }
  }
});

// --- shimmer ----------------------------------------------------------------

test('lanternPoolShimmer stays inside its authored bounds across a long sweep', () => {
  const floor = 1 - LANTERN_POOL_SHIMMER_DEPTH;
  for (let i = 0; i < 500; i += 1) {
    const t = i * 1.37;
    const value = lanternPoolShimmer(t, (i * 0.61) % TAU);
    assert.ok(Number.isFinite(value), `shimmer at ${t} not finite`);
    assert.ok(value >= floor - 1e-12, `shimmer ${value} at ${t} below ${floor}`);
    assert.ok(value <= 1 + 1e-12, `shimmer ${value} at ${t} above 1`);
  }
});

test('lanternPoolShimmer treats a non-finite time as exactly neutral', () => {
  for (const junk of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    assert.equal(lanternPoolShimmer(junk, 1.2), 1, `time ${String(junk)} should be neutral`);
  }
});

test('lanternPoolShimmer folds a non-finite phase to phase zero', () => {
  for (const time of [0, 3.3, 47.5]) {
    for (const junk of [NaN, Infinity, -Infinity, undefined, null, 'x', {}]) {
      assert.equal(
        lanternPoolShimmer(time, junk),
        lanternPoolShimmer(time, 0),
        `phase ${String(junk)} at ${time} should read as 0`
      );
    }
  }
});

test('two pools a quarter turn apart breathe out of step at the same instant', () => {
  // At t=0 each sine reduces to sin(phase); phase 0 and a quarter turn land on
  // opposite sides of the midpoint, so the two multipliers must differ.
  const a = lanternPoolShimmer(0, 0);
  const b = lanternPoolShimmer(0, Math.PI / 2);
  assert.notEqual(a, b, `phases 0 and PI/2 both gave ${a}`);
  assert.ok(Math.abs(a - 1) < 1 && Math.abs(b - 1) < 1);
});

test('lanternPoolShimmer actually moves over time and stays bounded at a huge time', () => {
  const values = new Set();
  for (let t = 0; t <= 600; t += 1.2) values.add(lanternPoolShimmer(t, 0.9));
  assert.ok(values.size > 5, `only ${values.size} distinct shimmer values across the sweep`);
  // A far-future time is still inside the bounds; the angle may overflow, but
  // the wave reads it as zero rather than emitting NaN.
  for (const t of [1e6, 1e9, 1e300]) {
    const value = lanternPoolShimmer(t, 0.4);
    assert.ok(Number.isFinite(value), `shimmer at ${t} not finite`);
    assert.ok(value >= 1 - LANTERN_POOL_SHIMMER_DEPTH - 1e-12 && value <= 1 + 1e-12);
  }
});

// --- pools ------------------------------------------------------------------

test('lanternPools returns one pool per real lane lantern, in caller order', () => {
  const pools = lanternPools(LANE_LAMPS);
  assert.equal(pools.length, LANE_LAMPS.length);
  for (let i = 0; i < pools.length; i += 1) {
    assert.ok(Math.abs(pools[i].x - LANE_LAMPS[i].x) <= LANTERN_POOL_JITTER * pools[i].radius + 1e-12);
    assert.ok(Math.abs(pools[i].z - LANE_LAMPS[i].z) <= LANTERN_POOL_JITTER * pools[i].radius + 1e-12);
  }
});

test('every pool field stays inside its documented range', () => {
  for (const p of lanternPools(LANE_LAMPS)) {
    for (const key of ['x', 'z', 'radius', 'opacity', 'yaw', 'phase']) {
      assert.ok(Number.isFinite(p[key]), `${key} is not finite`);
    }
    assert.ok(p.radius >= LANTERN_POOL_MIN_RADIUS - 1e-12 && p.radius <= LANTERN_POOL_MAX_RADIUS + 1e-12,
      `radius ${p.radius} out of band`);
    assert.ok(p.opacity >= LANTERN_POOL_MIN_OPACITY - 1e-12 && p.opacity <= LANTERN_POOL_MAX_OPACITY + 1e-12,
      `opacity ${p.opacity} out of band`);
    assert.ok(p.yaw >= 0 && p.yaw < TAU, `yaw ${p.yaw} left [0, 2PI)`);
    assert.ok(p.phase >= 0 && p.phase < TAU, `phase ${p.phase} left [0, 2PI)`);
  }
});

test('the pool centre wanders no further than JITTER of its own radius', () => {
  for (const p of lanternPools(LANE_LAMPS)) {
    const anchor = LANE_LAMPS.find((l) => Math.abs(l.x - p.x) <= LANTERN_POOL_JITTER * p.radius + 1e-9
      && Math.abs(l.z - p.z) <= LANTERN_POOL_JITTER * p.radius + 1e-9);
    assert.ok(anchor, `pool at (${p.x}, ${p.z}) has no matching anchor`);
    assert.ok(Math.abs(p.x - anchor.x) <= LANTERN_POOL_JITTER * p.radius + 1e-12);
    assert.ok(Math.abs(p.z - anchor.z) <= LANTERN_POOL_JITTER * p.radius + 1e-12);
  }
});

test('identical lamps produce bit-identical pools', () => {
  assert.deepEqual(lanternPools(LANE_LAMPS), lanternPools(LANE_LAMPS));
});

test('junk lamps are dropped rather than throwing', () => {
  const mixed = [
    null, undefined, 'x', 42, [], [1, 2], {},
    { x: 1 }, { z: 1 },
    { x: NaN, z: 0 }, { x: 0, z: Infinity },
    { x: 1, z: 1, height: NaN }, { x: 1, z: 1, radius: NaN },
    { x: 3, z: 4, height: 2 }
  ];
  const pools = lanternPools(mixed);
  assert.equal(pools.length, 1);
  assert.ok(Math.abs(pools[0].x - 3) <= LANTERN_POOL_JITTER * pools[0].radius + 1e-12);
});

test('a non-array argument returns an empty list', () => {
  for (const junk of [undefined, null, 0, 'lamps', {}, { length: 3 }]) {
    assert.deepEqual(lanternPools(junk), []);
  }
});

test('the list is capped at LANTERN_POOL_MAX_COUNT from a longer run', () => {
  const many = [];
  for (let i = 0; i < 20; i += 1) many.push({ x: i * 3, z: -i, height: 2 });
  assert.equal(lanternPools(many).length, LANTERN_POOL_MAX_COUNT);
});

test('every descriptor is frozen so a caller cannot mutate the field', () => {
  for (const p of lanternPools(LANE_LAMPS)) {
    assert.ok(Object.isFrozen(p), 'descriptor should be frozen');
    assert.throws(() => { p.x = 999; }, TypeError, 'writing a frozen descriptor should throw');
    assert.throws(() => { p.opacity = 999; }, TypeError);
  }
});

test('a higher lantern throws a wider pool at the same spot', () => {
  const low = lanternPools([{ x: 5, z: 5, height: 0.5 }])[0];
  const high = lanternPools([{ x: 5, z: 5, height: 4 }])[0];
  assert.ok(high.radius > low.radius, `higher lantern gave ${high.radius} <= low ${low.radius}`);
});

test('caller order is preserved and inserting a lamp does not reshuffle the rest', () => {
  // Anchors far enough apart that the <=JITTER*radius wander cannot reorder.
  const anchors = [
    { x: -4, z: 1, height: 2 },
    { x: 0, z: 0, height: 2 },
    { x: 4, z: -1, height: 2 }
  ];
  const forward = lanternPools(anchors);
  for (let i = 1; i < forward.length; i += 1) {
    assert.ok(forward[i].x > forward[i - 1].x, 'pools should follow the anchors ascending in x');
  }
  // A junk entry at the front shifts indices but leaves each descriptor alone.
  const withJunk = lanternPools([null, ...anchors]);
  assert.equal(withJunk.length, anchors.length + 0);
  for (let i = 0; i < forward.length; i += 1) {
    assert.deepEqual(withJunk[i], forward[i], `junk-prepended pool ${i} changed`);
  }
  // A real fourth lamp at the front likewise leaves the originals untouched.
  const withExtra = lanternPools([{ x: 40, z: 40, height: 2 }, ...anchors]);
  assert.equal(withExtra.length, anchors.length + 1);
  for (let i = 0; i < forward.length; i += 1) {
    assert.deepEqual(withExtra[i + 1], forward[i], `fourth-lamp-prepended pool ${i} changed`);
  }
});

// --- lit --------------------------------------------------------------------

test('lanternPoolLit is the product of opacity, strength and shimmer', () => {
  const pool = lanternPools(LANE_LAMPS)[0];
  for (const strength of [0, 0.25, 0.55, 1]) {
    for (const time of [0, 1.7, 42, 500.25]) {
      const expected = pool.opacity * strength * lanternPoolShimmer(time, pool.phase);
      const actual = lanternPoolLit(pool, strength, time);
      assert.ok(Math.abs(actual - expected) <= 1e-12,
        `lit ${actual} != ${expected} at strength ${strength}, t ${time}`);
    }
  }
});

test('lanternPoolLit clamps strength and opacity into range', () => {
  const pool = { opacity: 0.5, phase: 0 };
  const atOne = lanternPoolLit(pool, 1, 3);
  assert.equal(lanternPoolLit(pool, 5, 3), atOne, 'strength above 1 behaves like 1');
  assert.equal(lanternPoolLit(pool, -2, 3), 0, 'a negative strength is no light');
  // An opacity above the cap clamps to the cap, and a negative one to zero.
  const over = { opacity: 5, phase: 0 };
  const capped = lanternPoolLit(over, 1, 3);
  assert.ok(capped <= LANTERN_POOL_MAX_OPACITY + 1e-12);
  assert.ok(Math.abs(capped - LANTERN_POOL_MAX_OPACITY * lanternPoolShimmer(3, 0)) < 1e-12);
  assert.equal(lanternPoolLit({ opacity: -3, phase: 0 }, 1, 3), 0);
});

test('lanternPoolLit reads junk strength and junk pools as zero', () => {
  const pool = lanternPools(LANE_LAMPS)[0];
  for (const junk of [NaN, Infinity, -Infinity, undefined, null, 'x', {}]) {
    assert.equal(lanternPoolLit(pool, junk, 3), 0, `strength ${String(junk)} should be dark`);
  }
  for (const junk of [null, undefined, 42, 'x', [], {}, { opacity: NaN, phase: 0 },
    { opacity: 0.5, phase: NaN }]) {
    assert.equal(lanternPoolLit(junk, 1, 3), 0, `pool ${String(junk)} should be dark`);
  }
});

test('lanternPoolLit is deterministic and never NaN or out of range', () => {
  const pools = lanternPools(LANE_LAMPS);
  for (const pool of pools) {
    for (const strength of [0, 0.3, 0.55, 1, NaN]) {
      for (const time of [0, 4.2, 100, Infinity]) {
        const first = lanternPoolLit(pool, strength, time);
        const second = lanternPoolLit(pool, strength, time);
        assert.equal(first, second, 'the same call must give the same number');
        assert.ok(Number.isFinite(first), `lit ${first} not finite`);
        assert.ok(first >= 0 && first <= LANTERN_POOL_MAX_OPACITY + 1e-12,
          `lit ${first} out of [0, ${LANTERN_POOL_MAX_OPACITY}]`);
      }
    }
  }
});
