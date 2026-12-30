// Unit suite for src/lanecanopydrops.js: the market lane's eave drips must
// hang from the canopy's own gutter line, fall and fade on the seeded clock,
// pace themselves off weatherSchedule, stay off the lane's dressing, and never
// produce NaN or throw on junk.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DROPS_SEED, DROPS_COUNT, DROPS_MAX_COUNT,
  DROPS_TOP, DROPS_BIRTH_OFFSET, DROPS_MAX_DEPTH,
  DROPS_MIN_SIZE, DROPS_MAX_SIZE, DROPS_LIFE,
  DROPS_MAX_OPACITY, DROPS_FADE_TAIL, DROPS_PHASE_GLOW,
  DROPS_MIN_INTENSITY,
  dropsGutterY, dropsEaveXs, dropsDefaultKeepOuts,
  dropsSpawns, dropsBead, dropsDensity, dropsGlowLevel,
  dropsIntensity, dropsEnabled
} from '../src/lanecanopydrops.js';
import { weatherSchedule } from '../src/weather.js';
import { laneCeilingSpan, laneEaveHeight } from '../src/laneceiling.js';
import { LANE, LANE_LANTERNS, LANE_PROPS, LANE_BUNTING } from '../src/areas.js';

// A crafted drip with no seeded jitter, so the fall maths can be stated
// plainly: phase 0 means a bead starts at the lip at t = 0.
const craft = (over = {}) => ({ line: 0, x: 5.7, z: -21, phase: 0, speed: 1, size: 0.05, ...over });

test('the authored constants are the ones the world relies on', () => {
  assert.equal(DROPS_SEED, 0x1c2e3a);
  assert.equal(DROPS_COUNT, 96);
  assert.equal(DROPS_MAX_COUNT, 256);
  assert.equal(DROPS_MAX_DEPTH, 0.42);
  assert.equal(DROPS_MIN_SIZE, 0.03);
  assert.equal(DROPS_MAX_SIZE, 0.06);
  assert.equal(DROPS_LIFE, 0.38);
  assert.equal(DROPS_MAX_OPACITY, 0.6);
  assert.equal(DROPS_FADE_TAIL, 0.18);
  assert.equal(DROPS_MIN_INTENSITY, 0.05);
});

test('the constants sit in their documented bands', () => {
  assert.ok(DROPS_BIRTH_OFFSET > 0 && DROPS_BIRTH_OFFSET < DROPS_MAX_DEPTH);
  assert.ok(DROPS_TOP > 0 && DROPS_TOP < DROPS_MAX_DEPTH);
  assert.ok(DROPS_LIFE > 0);
  assert.ok(DROPS_FADE_TAIL > 0 && DROPS_FADE_TAIL < 1);
  assert.ok(DROPS_MAX_SIZE > DROPS_MIN_SIZE);
});

test('the gutter hangs under the drip lip, between the bunting dip and the wall tops', () => {
  const gutter = dropsGutterY();
  assert.ok(Number.isFinite(gutter));
  // The lip arithmetic puts it about 2.82 m: above the tallest bunting dip
  // (2.59) and under the 3.0 m wall tops, so beads born there never touch the
  // lane's dressing.
  assert.ok(gutter >= 2.59 + 0.2, `gutter ${gutter} must clear the bunting dip`);
  assert.ok(gutter <= 3.0 - 0.1, `gutter ${gutter} must ride under the wall tops`);
});

test('the eave gutter x values sit just past the lane walls', () => {
  const [west, east] = dropsEaveXs();
  assert.ok(Number.isFinite(west) && Number.isFinite(east));
  assert.ok(west <= LANE.minX - 0.2, 'the west gutter rides just past the west wall');
  assert.ok(east >= LANE.maxX + 0.2, 'the east gutter rides just past the east wall');
  assert.ok(west < east, 'the gutters are in lane order');
});

test('the default keep-outs cover the hanging lanterns and the lane props', () => {
  const keep = dropsDefaultKeepOuts();
  assert.equal(keep.length, LANE_LANTERNS.length + LANE_PROPS.length);
  for (const k of keep) {
    assert.ok(Number.isFinite(k.x) && Number.isFinite(k.z) && k.half > 0);
    assert.ok(k.half <= 4.5, 'a keep-out must not span the whole lane');
  }
});

test('the spawn field has the authored count and stays on the two gutters', () => {
  const spawns = dropsSpawns();
  assert.equal(spawns.length, DROPS_COUNT);
  const span = laneCeilingSpan();
  const [west, east] = dropsEaveXs();
  const eaveHalf = 0.28;
  for (const s of spawns) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z));
    assert.ok(Number.isFinite(s.phase) && s.phase >= 0 && s.phase < 1);
    assert.ok(Number.isFinite(s.speed) && s.speed > 0);
    assert.ok(Number.isFinite(s.size) && s.size >= DROPS_MIN_SIZE && s.size <= DROPS_MAX_SIZE);
    assert.ok(s.line === 0 || s.line === 1);
    // Every bead stands over its own gutter line, inside the eave band.
    const gutterX = s.line === 0 ? west : east;
    assert.ok(Math.abs(s.x - gutterX) <= eaveHalf + 1e-9,
      `bead x ${s.x} must stand over the ${s.line === 0 ? 'west' : 'east'} gutter`);
    // Every bead falls inside the covered span the canopy covers.
    assert.ok(s.z >= span.minZ - 1e-9 && s.z <= span.maxZ + 1e-9,
      `bead z ${s.z} must fall inside the covered span`);
  }
});

test('no bead falls onto the lane props', () => {
  const keep = dropsDefaultKeepOuts().filter((k) => k.zHalf !== 0.7);
  assert.equal(keep.length, LANE_PROPS.length, 'the props get the prop keep-outs');
  for (const s of dropsSpawns()) {
    for (const k of keep) {
      const zHalf = Number.isFinite(k.zHalf) ? k.zHalf : k.half;
      assert.ok(
        Math.abs(s.z - k.z) >= zHalf || Math.abs(s.x - k.x) >= k.half,
        `bead at (${s.x}, ${s.z}) must not fall on keep-out (${k.x}, ${k.z})`
      );
    }
  }
});

test('no bead falls on the hanging lantern strands', () => {
  const keep = dropsDefaultKeepOuts().filter((k) => k.zHalf === 0.7);
  assert.ok(keep.length === LANE_LANTERNS.length, 'the lanterns get the tight keep-outs');
  for (const s of dropsSpawns()) {
    for (const k of keep) {
      const zHalf = Number.isFinite(k.zHalf) ? k.zHalf : k.half;
      assert.ok(
        Math.abs(s.z - k.z) >= zHalf || Math.abs(s.x - k.x) >= k.half,
        `bead at (${s.x}, ${s.z}) must not fall on lantern strand (${k.x}, ${k.z})`
      );
    }
  }
});

test('the spawn field is deterministic and seed-sensitive', () => {
  const a = dropsSpawns();
  const b = dropsSpawns();
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'identical calls must be bit-identical');
  const other = dropsSpawns({ seed: DROPS_SEED + 1 });
  assert.notEqual(JSON.stringify(a), JSON.stringify(other),
    'a different seed must change the field');
});

test('a count falls back and clamps to [0, DROPS_MAX_COUNT]', () => {
  assert.equal(dropsSpawns({ count: NaN }).length, DROPS_COUNT);
  assert.equal(dropsSpawns({ count: Infinity }).length, DROPS_COUNT);
  assert.equal(dropsSpawns({ count: -5 }).length, 0);
  assert.equal(dropsSpawns({ count: 1e9 }).length, DROPS_MAX_COUNT);
  assert.equal(dropsSpawns({ count: 10 }).length, 10);
});

test('junk inputs degrade rather than throw or NaN', () => {
  const junk = dropsSpawns({ count: 'many', seed: null, keepOuts: [null, 5, { x: 9 }] });
  assert.equal(junk.length, DROPS_COUNT);
  for (const s of junk) {
    for (const v of [s.x, s.z, s.phase, s.speed, s.size]) {
      assert.ok(Number.isFinite(v), `spawn field must stay finite, got ${v}`);
    }
  }
  // Every junk guard: each export against hostile input.
  assert.ok(Number.isFinite(dropsGutterY(null)));
  assert.ok(Number.isFinite(dropsGutterY({ nonsense: true })));
  assert.deepEqual(dropsEaveXs({}), dropsEaveXs());
  const junkSpawn = dropsSpawns({ count: -1 })[0];
  assert.ok(Number.isFinite(dropsBead(null, 0).x));
  assert.equal(dropsBead(null, 0).opacity, 0);
  assert.equal(dropsBead(null, 0).size, DROPS_MIN_SIZE);
  assert.equal(dropsDensity(NaN, 10), 0);
  assert.equal(dropsDensity(0, 10), 0);
  assert.equal(dropsDensity(0.5, 10), 5);
  assert.equal(dropsDensity(2, 10), 10);
  assert.equal(dropsDensity(0.5, NaN), Math.min(DROPS_MAX_COUNT, Math.floor(0.5 * DROPS_COUNT)));
  assert.equal(dropsGlowLevel(null), DROPS_PHASE_GLOW.day);
  assert.equal(dropsGlowLevel(42), DROPS_PHASE_GLOW.day);
  assert.equal(dropsIntensity(NaN), 0);
  assert.ok(dropsEnabled(0.5, 'full'));
  assert.ok(!dropsEnabled(0.5, 'low'));
  assert.ok(!dropsEnabled(0, 'full'));
  assert.ok(!dropsEnabled(NaN, 'full'));
  assert.ok(!dropsEnabled(null, 'low'));
});

test('the bead falls from the lip, accelerates, and fades over its life', () => {
  const birth = dropsBead(craft(), 0);
  assert.ok(Number.isFinite(birth.y));
  assert.ok(Math.abs(birth.y - DROPS_BIRTH_OFFSET) < 1e-9,
    'a newborn bead hangs just under the lip');
  assert.ok(birth.y <= DROPS_MAX_DEPTH, 'a bead never falls past the max depth');
  assert.ok(birth.opacity > 0.9 * DROPS_MAX_OPACITY, 'a newborn bead is near-full strength');
  // p = 0.5: halfway through the life the bead has covered a quarter of the
  // fall (birth offset plus p^2 of the remaining depth).
  const mid = dropsBead(craft(), DROPS_LIFE / 2);
  const expect = DROPS_BIRTH_OFFSET + 0.25 * (DROPS_MAX_DEPTH - DROPS_BIRTH_OFFSET);
  assert.ok(Math.abs(mid.y - expect) < 1e-9, `half-life depth ${mid.y} must be ${expect}`);
  // p = 1 - DROPS_FADE_TAIL: the bead is exactly at the fade boundary, still at
  // full opacity -- the fade runs over the final DROPS_FADE_TAIL of the life.
  const tail = dropsBead(craft(), DROPS_LIFE * (1 - DROPS_FADE_TAIL));
  assert.ok(Math.abs(tail.opacity - DROPS_MAX_OPACITY) < 1e-9, 'the fade starts at its boundary');
  // p = 1 - DROPS_FADE_TAIL / 2: the bead is halfway through the fade.
  const halfFade = dropsBead(craft(), DROPS_LIFE * (1 - DROPS_FADE_TAIL / 2));
  assert.ok(Math.abs(halfFade.opacity - DROPS_MAX_OPACITY / 2) < 1e-9);
  // p just shy of 1: the bead is gone before it wraps back to birth.
  const gone = dropsBead(craft(), DROPS_LIFE * (1 - 1e-12));
  assert.ok(gone.opacity <= 1e-9, 'the bead is gone before it wraps back to birth');
});

test("the bead's plan position never drifts", () => {
  for (const s of dropsSpawns({ count: 8 })) {
    const at0 = dropsBead(s, 0);
    const atT = dropsBead(s, DROPS_LIFE);
    assert.equal(at0.x, atT.x);
    assert.equal(at0.z, atT.z);
  }
});

test('a finite-but-enormous time cannot leak NaN', () => {
  const huge = 1e308;
  const bead = dropsBead(craft(), huge);
  for (const v of [bead.x, bead.y, bead.z, bead.size, bead.opacity]) {
    assert.ok(Number.isFinite(v), `enormous time must stay finite, got ${v}`);
  }
});

test('negative times wrap the same way as positive ones', () => {
  const a = dropsBead(craft(), -DROPS_LIFE / 2);
  const b = dropsBead(craft(), DROPS_LIFE / 2);
  assert.equal(a.y, b.y);
  assert.equal(a.opacity, b.opacity);
});

test('the density paces the field off the shower', () => {
  assert.equal(dropsDensity(0, 96), 0);
  assert.equal(dropsDensity(0.04, 96), 0, 'below the threshold nothing shows');
  assert.equal(dropsDensity(0.05, 96), Math.floor(96 * 0.05));
  assert.equal(dropsDensity(0.5, 96), Math.floor(96 * 0.5));
  assert.equal(dropsDensity(1, 96), 96);
});

test('the phase glow peaks at dusk and falls back to day for unknown phases', () => {
  assert.equal(dropsGlowLevel('dusk'), 1);
  assert.ok(dropsGlowLevel('day') < dropsGlowLevel('dusk'));
  assert.ok(dropsGlowLevel('night') < dropsGlowLevel('dusk'));
  assert.equal(dropsGlowLevel('never-heard-of-it'), DROPS_PHASE_GLOW.day);
  assert.equal(dropsGlowLevel(''), DROPS_PHASE_GLOW.day);
});

test('the intensity follows the shower, then the wetness residue', () => {
  // A dry clock shows nothing: the chosen second is dry in the schedule and
  // in the lookback, so the residue reads as the threshold fraction of a
  // near-zero wetness -- below the visible threshold.
  assert.ok(dropsIntensity(114) < DROPS_MIN_INTENSITY, 'a dry clock shows nothing');
  // A raining clock shows the shower's own intensity.
  const wet = 138;
  const schedule = weatherSchedule(wet);
  assert.ok(schedule.raining);
  assert.equal(dropsIntensity(wet), schedule.intensity);
  // After the shower passes, the wetness lookback keeps a residue: the
  // intensity drops below the shower's own but stays positive while the
  // canopy dries.
  const drying = dropsIntensity(150);
  assert.ok(drying > 0, 'a drying clock keeps a faint residue');
  assert.ok(drying < DROPS_MIN_INTENSITY, 'the residue never claims a shower');
  // A junk clock is dry.
  assert.equal(dropsIntensity(null), 0);
  assert.equal(dropsIntensity(undefined), 0);
});

test('the gutter sits a shade above the tallest bunting dip, so beads never stain the bunting', () => {
  const gutter = dropsGutterY();
  const span = laneCeilingSpan();
  const tallestDip = Math.max(...LANE_BUNTING
    .filter((s) => s.z >= span.minZ - 0.25 && s.z <= span.maxZ + 0.25)
    .map((s) => s.y - s.sag));
  // The bead's birth line: the gutter minus the birth offset. The beads hang
  // at the gutters (x 5.7/14.3) while the strands sit mid-lane (x 8.3-9.9),
  // so the real guarantee is plan-position separation; the vertical check is
  // the belt to that suspender: the birth line must clear the dip.
  const birth = gutter - DROPS_BIRTH_OFFSET;
  assert.ok(birth >= tallestDip, `the bead's birth (${birth}) must clear the dip (${tallestDip})`);
});

test('the drips are invisible at zero intensity and on the low tier', () => {
  assert.ok(!dropsEnabled(0, 'full'));
  assert.ok(!dropsEnabled(0.049, 'full'));
  assert.ok(dropsEnabled(0.05, 'full'));
  assert.ok(dropsEnabled(0.9, 'full'));
  assert.ok(!dropsEnabled(0.9, 'low'));
  assert.ok(!dropsEnabled(null, null));
});