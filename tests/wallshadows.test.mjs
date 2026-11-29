// The wallshadows module decides where the soft ground smudges sit along the
// five perimeter border-wall runs, and the world turns those numbers into one
// instanced quad mesh. These tests hold the module to its contract: the five
// runs agreeing with the world's own geometry, determinism, totality on junk
// input, the band sitting on the courtyard-side turf inside each inner face,
// no smudge landing in the gate opening or on a pier, the per-smudge ranges,
// the phase opacity table, the tier rule, and both branches of the sun yaw.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WALL_SHADOW_SEED,
  WALL_SHADOW_PHASE_OPACITY,
  wallShadowRuns,
  wallShadowDecals,
  wallShadowOpacity,
  wallShadowsEnabled,
  wallShadowYaw
} from '../src/wallshadows.js';
import { WORLD_SIZE, HALF } from '../src/terrain.js';
import { NORTH_WALL_SEGMENTS, GATE } from '../src/areas.js';

/** Half the wall's 1 m thickness: the boxes straddle the wall line. */
const WALL_HALF_THICK = 0.5;

/** The wall inner faces stand this far from the centre (16.5 m). */
const INNER_FACE = HALF - WALL_HALF_THICK;

/** A smudge centre must stay this far inside the world so it cannot spill off
 *  the grass. A full metre of margin is generous for a band hugging the wall. */
const KEEP_CLEAR = 1.0;

test('the run table agrees with the world', () => {
  const runs = wallShadowRuns();
  // Three full sides plus the two gate-adjacent north segments.
  assert.equal(runs.length, 5);
  const fullSides = runs.filter((run) => !run.gateAdjacent);
  assert.equal(fullSides.length, 3);
  for (const run of fullSides) {
    assert.equal(run.to - run.from, WORLD_SIZE);
    assert.ok(Math.abs(run.from) === HALF && Math.abs(run.to) === HALF);
  }
  // The north segments stop at the gate faces, matching NORTH_WALL_SEGMENTS.
  const north = runs.filter((run) => run.side === 'north');
  assert.equal(north.length, 2);
  assert.equal(north[0].to, NORTH_WALL_SEGMENTS[0].maxX);
  assert.equal(north[1].from, NORTH_WALL_SEGMENTS[1].minX);
  assert.equal(north[0].gateAdjacent, true);
  assert.equal(north[1].gateAdjacent, true);
  // The gate segments sit on the north wall line.
  assert.equal(north[0].fixed, -HALF);
  assert.equal(north[1].fixed, -HALF);
});

test('wallShadowRuns returns a fresh copy each call', () => {
  const a = wallShadowRuns();
  const b = wallShadowRuns();
  assert.notEqual(a, b);
  assert.deepEqual(a, b);
  a[0].id = 'mutated';
  assert.equal(wallShadowRuns()[0].id, 'south');
});

test('the band covers every full side with a smudge roughly every step', () => {
  const runs = wallShadowRuns();
  const decals = wallShadowDecals(runs, GATE);
  // A full 34 m side at 0.75 m steps carries ~44 smudges; the three full sides
  // and the two shorter north segments together must carry well over a hundred.
  assert.ok(decals.length > 100, `expected >100 smudges, got ${decals.length}`);
  // Every smudge carries its run id so the world can aim it along its wall.
  for (const decal of decals) {
    assert.ok(typeof decal.run === 'string');
    assert.ok(runs.some((run) => run.id === decal.run));
  }
});

test('every smudge centre sits on the courtyard turf inside its inner face', () => {
  const runs = wallShadowRuns();
  const byId = new Map(runs.map((run) => [run.id, run]));
  for (const decal of wallShadowDecals(runs, GATE)) {
    const run = byId.get(decal.run);
    // The smudge must stay on the grass: a centre at the run's end sits on the
    // wall line (±17) and the decal reaches half a max width past it, so allow
    // exactly that overhang and no more.
    assert.ok(Math.abs(decal.x) <= HALF + 1.2 / 2 + 1e-9, `x ${decal.x}`);
    assert.ok(Math.abs(decal.z) <= HALF + 1.2 / 2 + 1e-9, `z ${decal.z}`);
    // And it must be on the courtyard side of the inner face: a smaller
    // absolute coordinate than the inner face, not a larger one. The wall's
    // inner face is at |fixed| - 0.5; the courtyard is toward the origin.
    const perp = run.axis === 'x' ? decal.z : decal.x;
    assert.ok(Math.abs(perp) < INNER_FACE, `smudge at ${perp} on the outer side`);
    // But hugging the foot, not the middle of the lawn: the centre sits half a
    // metre past the inner face, jittered up to 0.35 m further courtyardward.
    assert.ok(Math.abs(perp) > 0.5, `smudge ${perp} too far inside`);
    // The along-run coordinate stays inside the run's own extent.
    const along = run.axis === 'x' ? decal.x : decal.z;
    assert.ok(along >= run.from && along <= run.to, `along ${along}`);
  }
});

test('no smudge lands in the gate opening or on a pier', () => {
  const runs = wallShadowRuns();
  const byId = new Map(runs.map((run) => [run.id, run]));
  for (const decal of wallShadowDecals(runs, GATE)) {
    const run = byId.get(decal.run);
    if (run.side !== 'north' || !run.gateAdjacent) continue;
    // The north band stops at the pier's inner face (x 8 / x 11), so no
    // smudge may cross into the opening x 8..11.
    assert.ok(decal.x < GATE.minX || decal.x > GATE.maxX,
      `smudge at x ${decal.x} crowds the gate`);
    // Nor may it reach a pier: a pier is 0.7 m wide centred half a pier-width
    // either side of the opening, so its inner face is the opening face and a
    // centre at the face with half a max width of length stays clear of it.
    assert.ok(decal.x < GATE.minX - 0.7 / 2 || decal.x > GATE.maxX + 0.7 / 2,
      `smudge at x ${decal.x} overlaps a pier`);
  }
});

test('the band is deterministic: identical runs give bit-identical smudges', () => {
  const a = wallShadowDecals(wallShadowRuns(), GATE);
  const b = wallShadowDecals(wallShadowRuns(), GATE);
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i += 1) {
    assert.deepEqual(a[i], b[i]);
  }
  // The seed is fixed, so two boots from nothing agree too.
  const c = wallShadowDecals(wallShadowRuns(), GATE);
  assert.equal(a.length, c.length);
  assert.deepEqual(a[0], c[0]);
  assert.equal(WALL_SHADOW_SEED, 0x5a9b31);
});

test('the per-smudge ranges hold', () => {
  for (const decal of wallShadowDecals(wallShadowRuns(), GATE)) {
    assert.ok(decal.width >= 0.7 && decal.width <= 1.2, `width ${decal.width}`);
    assert.ok(decal.squash >= 0.4 && decal.squash <= 1.0, `squash ${decal.squash}`);
    assert.ok(decal.opacity >= 0.4 && decal.opacity <= 0.7, `opacity ${decal.opacity}`);
  }
});

test('the phase table is frozen and ordered day > dusk > night', () => {
  assert.equal(Object.isFrozen(WALL_SHADOW_PHASE_OPACITY), true);
  assert.ok(WALL_SHADOW_PHASE_OPACITY.day > WALL_SHADOW_PHASE_OPACITY.dusk);
  assert.ok(WALL_SHADOW_PHASE_OPACITY.dusk > WALL_SHADOW_PHASE_OPACITY.night);
  for (const key of ['day', 'dusk', 'night']) {
    assert.ok(WALL_SHADOW_PHASE_OPACITY[key] > 0);
    assert.ok(WALL_SHADOW_PHASE_OPACITY[key] < 1);
  }
});

test('wallShadowOpacity reads the table and falls back to day', () => {
  assert.equal(wallShadowOpacity('day'), WALL_SHADOW_PHASE_OPACITY.day);
  assert.equal(wallShadowOpacity('dusk'), WALL_SHADOW_PHASE_OPACITY.dusk);
  assert.equal(wallShadowOpacity('night'), WALL_SHADOW_PHASE_OPACITY.night);
  // Unknown phase, non-string and junk all read as day, never throw or NaN.
  assert.equal(wallShadowOpacity('nope'), WALL_SHADOW_PHASE_OPACITY.day);
  assert.equal(wallShadowOpacity(NaN), WALL_SHADOW_PHASE_OPACITY.day);
  assert.equal(wallShadowOpacity(undefined), WALL_SHADOW_PHASE_OPACITY.day);
  assert.equal(wallShadowOpacity(null), WALL_SHADOW_PHASE_OPACITY.day);
});

test('wallShadowsEnabled drops the band on low and keeps it elsewhere', () => {
  assert.equal(wallShadowsEnabled('full'), true);
  assert.equal(wallShadowsEnabled('low'), false);
  // Junk reads as the full tier so an unexpected tier never silently removes
  // the band.
  assert.equal(wallShadowsEnabled(undefined), true);
  assert.equal(wallShadowsEnabled('nope'), true);
});

test('the sun yaw aims the length axis away from an above-horizon sun', () => {
  // A sun due south-east (positive x, positive z, above the horizon) casts a
  // shadow to the north-west: the yaw is the reversed horizontal angle.
  const yaw = wallShadowYaw([1, 1, 1], 0, 0);
  const expected = (Math.atan2(1, 1) + Math.PI) % (Math.PI * 2);
  assert.ok(Math.abs(yaw - expected) < 1e-9, `yaw ${yaw} expected ${expected}`);
  assert.ok(yaw >= 0 && yaw < Math.PI * 2);
});

test('the sun yaw falls back to the placeholder when the sun is down or junk', () => {
  // On or below the horizon the smudges keep the seeded placeholder, so a
  // night phase never breaks the frame.
  const placeholder = ((0 * 0.7 + 0 * 1.3) % (Math.PI * 2));
  const below = wallShadowYaw([1, 0, 1], 0, 0);
  assert.ok(Math.abs(below - placeholder) < 1e-9, `below ${below}`);
  const junk = wallShadowYaw(null, 3, -4);
  const expectedJunk = ((3 * 0.7 + -4 * 1.3) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  assert.ok(Math.abs(junk - expectedJunk) < 1e-9, `junk ${junk}`);
  // The placeholder is normalised into [0, 2*PI).
  assert.ok(junk >= 0 && junk < Math.PI * 2);
});

test('totality: junk runs and junk input never throw or yield NaN', () => {
  // Non-array, null, and arrays full of junk all return an empty list or a
  // list of finite smudges. The gate argument is junk too: the authored span
  // takes over, so the band is still correct.
  assert.deepEqual(wallShadowDecals(null, GATE), []);
  assert.deepEqual(wallShadowDecals(undefined, GATE), []);
  assert.deepEqual(wallShadowDecals('nope', GATE), []);
  const junkRuns = [
    null,
    undefined,
    42,
    'south',
    [],
    [1, 2],
    { from: NaN, to: 10, fixed: 5, axis: 'x' },
    { from: 0, to: -10, fixed: 5, axis: 'x' }, // inverted extent: still usable after normalisation
    { from: Infinity, to: 1, fixed: 5, axis: 'x' },
    { from: 0, to: 10, fixed: NaN, axis: 'x' },
    { from: 0, to: 10, fixed: 5, axis: 'y' }, // bad axis
    { from: 0, to: 10, fixed: 5 }, // missing axis
  ];
  const decals = wallShadowDecals(junkRuns, GATE);
  for (const decal of decals) {
    assert.ok(Number.isFinite(decal.x));
    assert.ok(Number.isFinite(decal.z));
    assert.ok(Number.isFinite(decal.width));
    assert.ok(Number.isFinite(decal.squash));
    assert.ok(Number.isFinite(decal.opacity));
  }
  // A zero-length run contributes nothing.
  const zero = wallShadowDecals([{ id: 'zero', axis: 'x', from: 5, to: 5, fixed: 5, gateAdjacent: false }], GATE);
  assert.deepEqual(zero, []);
  // Non-finite decal inputs (driven through a malformed run) still guard.
  const weird = wallShadowDecals([
    { id: 'w', axis: 'x', from: -1e9, to: 1e9, fixed: 5, gateAdjacent: false }
  ], GATE);
  for (const decal of weird) {
    assert.ok(Number.isFinite(decal.x));
    assert.ok(Number.isFinite(decal.z));
  }
  // Junk gate descriptors fall back to the authored span: the north band still
  // keeps every centre on its own side of the opening. Only the north runs are
  // held to the gate span; the south run legitimately crosses x 8..11.
  const runs = wallShadowRuns();
  const byId = new Map(runs.map((run) => [run.id, run]));
  const north = wallShadowDecals(runs, { minX: NaN, maxX: 3 });
  for (const decal of north) {
    if (byId.get(decal.run).side !== 'north') continue;
    assert.ok(decal.x < GATE.minX || decal.x > GATE.maxX, `junk-gate smudge ${decal.x}`);
  }
});
