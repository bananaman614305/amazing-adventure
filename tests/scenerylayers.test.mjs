// The scenery-layer module decides which third-generation ground maps a surface
// wears, the per-instance tone table scenery dressing draws from, and how much
// of that dressing each quality tier may keep. These tests hold the contract:
// the authored URLs and constants, total junk-safe behaviour from every export,
// seeded determinism, bounded tones, the tier budget and per-feature visibility.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SCENERYLAYERS_SEED, SCENERYLAYERS_TONE_VARIANTS, SCENERYLAYERS_TERRAIN_V3_FILES,
  SCENERYLAYERS_SURFACES,
  mulberry32, sceneryLayerRepeat, sceneryLayerFor, sceneryLayerTones,
  sceneryLayerBudget, sceneryLayerVisible
} from '../src/scenerylayers.js';

const JUNK = [undefined, null, NaN, Infinity, -Infinity, 'x', {}, [], Symbol('junk'),
  () => {}, true, false];

/** Walk a value and fail if any reachable number is NaN/Infinity. */
function assertFiniteDeep(value, path = 'root') {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `${path} is not finite: ${value}`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertFiniteDeep(v, `${path}[${i}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) assertFiniteDeep(v, `${path}.${k}`);
  }
}

test('the authored constants are the documented values', () => {
  assert.equal(SCENERYLAYERS_SEED, 0x5c3e7a19);
  assert.equal(SCENERYLAYERS_TONE_VARIANTS, 8);
  assert.ok(Object.isFrozen(SCENERYLAYERS_TERRAIN_V3_FILES));
  assert.ok(Object.isFrozen(SCENERYLAYERS_SURFACES));
});

test('the terrain v3 family points at its own albedo, normal and rough files', () => {
  assert.deepEqual(SCENERYLAYERS_TERRAIN_V3_FILES, {
    map: 'assets/textures/terrain_v3_albedo.webp',
    normalMap: 'assets/textures/terrain_v3_normal.webp',
    roughnessMap: 'assets/textures/terrain_v3_rough.webp'
  });
});

test('the v3 URLs are distinct from the shipped plaza and cobble families', () => {
  const urls = Object.values(SCENERYLAYERS_TERRAIN_V3_FILES);
  for (const url of urls) {
    assert.ok(url.startsWith('assets/textures/terrain_v3_'));
    assert.ok(!url.includes('plaza_floor'));
    assert.ok(!url.includes('cobble'));
  }
  // Three different files, not one repeated under three keys.
  assert.equal(new Set(urls).size, 3);
});

test('sceneryLayerRepeat defaults to the plaza 18 m / 3 m split', () => {
  const repeat = sceneryLayerRepeat();
  assert.equal(repeat.repeatX, 6);
  assert.equal(repeat.repeatY, 6);
  assert.ok(Object.isFrozen(repeat));
});

test('sceneryLayerRepeat scales with the span and clamps to sane counts', () => {
  assert.equal(sceneryLayerRepeat(24, 3).repeatX, 8);
  assert.equal(sceneryLayerRepeat(4, 2).repeatX, 2);
  // A sub-tile span never yields zero repeats.
  assert.equal(sceneryLayerRepeat(1, 100).repeatX, 1);
  // A huge span is capped rather than asking for thousands of tiles.
  assert.equal(sceneryLayerRepeat(1e9, 1).repeatX, 64);
});

test('sceneryLayerRepeat is total and finite for junk input', () => {
  for (const span of JUNK) {
    for (const tile of JUNK) {
      const repeat = sceneryLayerRepeat(span, tile);
      assertFiniteDeep(repeat, `repeat(${String(span)},${String(tile)})`);
      assert.ok(Number.isInteger(repeat.repeatX) && repeat.repeatX >= 1);
      assert.ok(Number.isInteger(repeat.repeatY) && repeat.repeatY >= 1);
    }
  }
});

test('every known surface carries a complete, finite descriptor', () => {
  const ids = Object.keys(SCENERYLAYERS_SURFACES);
  assert.ok(ids.includes('plaza-v3'));
  assert.ok(ids.includes('ground'));
  for (const id of ids) {
    const layer = SCENERYLAYERS_SURFACES[id];
    assert.equal(layer.id, id);
    assert.ok(Object.isFrozen(layer));
    assert.deepEqual(
      { map: layer.map, normalMap: layer.normalMap, roughnessMap: layer.roughnessMap },
      SCENERYLAYERS_TERRAIN_V3_FILES
    );
    assertFiniteDeep({ spanMeters: layer.spanMeters, tileMeters: layer.tileMeters,
      repeatX: layer.repeatX, repeatY: layer.repeatY }, id);
    assert.ok(layer.spanMeters > 0 && layer.tileMeters > 0);
    assert.equal(layer.repeatX, sceneryLayerRepeat(layer.spanMeters, layer.tileMeters).repeatX);
    assert.equal(layer.repeatY, sceneryLayerRepeat(layer.spanMeters, layer.tileMeters).repeatY);
  }
});

test('the plaza and ground surfaces differ in span so they do not read as one sheet', () => {
  const plaza = sceneryLayerFor('plaza-v3');
  const ground = sceneryLayerFor('ground');
  assert.notEqual(plaza.spanMeters, ground.spanMeters);
  assert.notEqual(plaza.repeatX, ground.repeatX);
});

test('sceneryLayerFor resolves known ids and documented aliases', () => {
  assert.equal(sceneryLayerFor('plaza-v3').id, 'plaza-v3');
  assert.equal(sceneryLayerFor('ground').id, 'ground');
  assert.equal(sceneryLayerFor('  PLAZA-V3  ').id, 'plaza-v3');
  assert.equal(sceneryLayerFor('plaza').id, 'plaza-v3');
  assert.equal(sceneryLayerFor('plaza_floor_v3').id, 'plaza-v3');
  assert.equal(sceneryLayerFor('lawn').id, 'ground');
});

test('sceneryLayerFor is total: junk ids fall back to a usable descriptor', () => {
  for (const id of JUNK) {
    const layer = sceneryLayerFor(id);
    assert.equal(layer.id, 'plaza-v3');
    assert.ok(typeof layer.map === 'string' && layer.map.length > 0);
    assertFiniteDeep({ spanMeters: layer.spanMeters, repeatX: layer.repeatX,
      repeatY: layer.repeatY }, String(id));
  }
});

test('mulberry32 is deterministic and stays in [0, 1)', () => {
  const a = mulberry32(SCENERYLAYERS_SEED);
  const b = mulberry32(SCENERYLAYERS_SEED);
  for (let i = 0; i < 50; i += 1) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
  }
  // A junk seed is total and still yields a usable stream.
  const junk = mulberry32('not a seed');
  const value = junk();
  assert.ok(Number.isFinite(value) && value >= 0 && value < 1);
});

test('the tone table is deterministic for a given seed and count', () => {
  const a = sceneryLayerTones();
  const b = sceneryLayerTones();
  assert.deepEqual(a, b);
  assert.equal(a.length, SCENERYLAYERS_TONE_VARIANTS);
  assert.notDeepEqual(sceneryLayerTones(4, SCENERYLAYERS_SEED + 1),
    sceneryLayerTones(4, SCENERYLAYERS_SEED));
});

test('every tone row is frozen and inside its documented range', () => {
  for (const row of sceneryLayerTones()) {
    assert.ok(Object.isFrozen(row));
    assert.ok(row.tint >= 0.9 && row.tint <= 1.1);
    assert.ok(row.warmth >= -1 && row.warmth <= 1);
    assert.ok(row.phase >= 0 && row.phase <= Math.PI * 2);
    assertFiniteDeep(row);
  }
});

test('the tone table is total for junk count and seed', () => {
  for (const count of JUNK) {
    for (const seed of JUNK) {
      const rows = sceneryLayerTones(count, seed);
      assert.ok(Array.isArray(rows));
      assert.ok(rows.length <= 32);
      assertFiniteDeep(rows, `tones(${String(count)},${String(seed)})`);
      for (const row of rows) {
        assert.ok(row.tint >= 0.9 && row.tint <= 1.1);
        assert.ok(row.warmth >= -1 && row.warmth <= 1);
      }
    }
  }
  // Counts are floored and bounded, so a huge or negative count cannot run away.
  assert.equal(sceneryLayerTones(0).length, 0);
  assert.equal(sceneryLayerTones(-5).length, 0);
  assert.equal(sceneryLayerTones(1e9).length, 32);
});

test('the full tier keeps the whole layer and the low tier sheds it', () => {
  const full = sceneryLayerBudget('full');
  const low = sceneryLayerBudget('low');
  assert.equal(full.tier, 'full');
  assert.equal(low.tier, 'low');
  assert.ok(full.dressingVisible && !low.dressingVisible);
  assert.ok(full.maxDressingInstances > 0);
  assert.equal(low.maxDressingInstances, 0);
  assert.ok(full.toneVariants > low.toneVariants);
  assert.ok(full.textureLayers > low.textureLayers);
  assert.ok(Object.isFrozen(full) && Object.isFrozen(low));
});

test('an unrecognised tier gets the conservative low budget', () => {
  for (const tier of JUNK) {
    if (tier === 'full') continue;
    assert.equal(sceneryLayerBudget(tier).tier, 'low');
  }
});

test('feature visibility follows the tier and unknown features are dropped', () => {
  assert.equal(sceneryLayerVisible('full', 'dressing'), true);
  assert.equal(sceneryLayerVisible('low', 'dressing'), false);
  assert.equal(sceneryLayerVisible('full', 'canopy-tone'), true);
  assert.equal(sceneryLayerVisible('low', 'canopy-tone'), false);
  assert.equal(sceneryLayerVisible('full', 'tuft-dressing'), true);
  assert.equal(sceneryLayerVisible('low', 'tuft-dressing'), false);
  // The ground maps are the one thing both tiers keep.
  assert.equal(sceneryLayerVisible('full', 'terrain-v3'), true);
  assert.equal(sceneryLayerVisible('low', 'terrain-v3'), true);
  // Unknown or junk features are never built.
  for (const feature of JUNK) {
    if (typeof feature === 'string' && feature !== '') continue;
    assert.equal(sceneryLayerVisible('full', feature), false);
  }
  assert.equal(sceneryLayerVisible('full', 'no-such-feature'), false);
  assert.equal(sceneryLayerVisible('low', 'no-such-feature'), false);
});
