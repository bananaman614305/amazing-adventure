// Ground-surface classifier tests. Pure logic only: no Three.js, no DOM.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SURFACES, FOUNTAIN_BASIN_RADIUS, WORLD_BOUNDS,
  surfaceAt, pointInRect
} from '../src/ground.js';
import { TERRACE } from '../src/terrain.js';
import { PLAZA, LANE } from '../src/areas.js';

test('the surface list is the frozen, canonical set the audio layer keys on', () => {
  assert.deepEqual(SURFACES, ['water', 'lane', 'terrace', 'plaza', 'grass', 'outside']);
  assert.ok(Object.isFrozen(SURFACES));
  assert.equal(FOUNTAIN_BASIN_RADIUS, 1.3);
  assert.ok(Object.isFrozen(WORLD_BOUNDS));
  assert.deepEqual(WORLD_BOUNDS, { minX: -17, maxX: 17, minZ: -26, maxZ: 17 });
});

test('each surface is classified at a known point', () => {
  // Water first: the fountain basin, including an off-centre point still inside.
  assert.equal(surfaceAt(0, 0), 'water');
  assert.equal(surfaceAt(0.5, 0), 'water');
  // Lane: the market corridor north of the plaza.
  assert.equal(surfaceAt(10, -22), 'lane');
  // Terrace and its ramp.
  assert.equal(surfaceAt(0, -15), 'terrace');
  assert.equal(surfaceAt(0, -11), 'terrace'); // on the ramp
  // Plaza: the courtyard, away from the fountain.
  assert.equal(surfaceAt(5, 5), 'plaza');
  // Grass: inside the world box but not any named surface. (0,-20) is south of
  // the plaza (z min -17.5) and west of the lane (x 6..14), so it is grass.
  assert.equal(surfaceAt(0, -20), 'grass');
  // Outside: beyond the world footprint.
  assert.equal(surfaceAt(0, -40), 'outside');
  assert.equal(surfaceAt(100, 100), 'outside');
});

test('a rect edge counts as inside; just outside is the next surface out', () => {
  // Water edge: exactly on the basin radius is water, a hair beyond is not.
  assert.equal(surfaceAt(FOUNTAIN_BASIN_RADIUS, 0), 'water');
  assert.equal(surfaceAt(FOUNTAIN_BASIN_RADIUS + 0.01, 0), 'plaza');

  // Lane edge: x = LANE.minX is inside the lane.
  assert.equal(surfaceAt(LANE.minX, -22), 'lane');
  // A hair west of the lane, still in the world box, is grass.
  assert.equal(surfaceAt(LANE.minX - 0.01, -22), 'grass');

  // Plaza edge: z = PLAZA.minZ is inside the plaza.
  assert.equal(surfaceAt(5, PLAZA.minZ), 'plaza');
  // A hair south of the plaza (and west of the lane) is grass.
  assert.equal(surfaceAt(0, PLAZA.minZ - 0.01), 'grass');

  // World edge: exactly on WORLD_BOUNDS.maxX inside the box is a surface;
  // a hair beyond is outside.
  assert.equal(surfaceAt(WORLD_BOUNDS.maxX, 5), 'plaza');
  assert.equal(surfaceAt(WORLD_BOUNDS.maxX + 0.01, 5), 'outside');
});

test('pointInRect honours edges and is total against junk', () => {
  const rect = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
  assert.equal(pointInRect(0, 0, rect), true); // corner is inside
  assert.equal(pointInRect(10, 10, rect), true); // far corner is inside
  assert.equal(pointInRect(5, 5, rect), true);
  assert.equal(pointInRect(10.01, 5, rect), false);
  // Guards: non-finite coordinate or junk rect is simply not inside, never throws.
  assert.equal(pointInRect(NaN, 0, rect), false);
  assert.equal(pointInRect(0, Infinity, rect), false);
  assert.equal(pointInRect(0, 0, null), false);
  assert.equal(pointInRect(0, 0, undefined), false);
  assert.equal(pointInRect(0, 0, { minX: 0 }), false); // incomplete rect
});

test('surfaceAt is total: junk coordinates fall back to outside and never throw', () => {
  for (const args of [[NaN, 0], [0, Infinity], [undefined, undefined], ['x', null], [null, 5], [{}, 0]]) {
    let result;
    assert.doesNotThrow(() => { result = surfaceAt(args[0], args[1]); });
    assert.equal(result, 'outside');
  }
});

test('surfaceAt is deterministic for identical arguments', () => {
  for (const [x, z] of [[0, 0], [10, -22], [0, -15], [5, 5], [0, -20], [99, 99]]) {
    assert.equal(surfaceAt(x, z), surfaceAt(x, z));
  }
});

test('surfaceAt always returns a member of SURFACES across a spread of inputs', () => {
  const inputs = [NaN, Infinity, -Infinity, undefined, null, 'x', {}, 0, 0.5, -17, 17, -26, 1.3, 100, -100];
  for (const x of inputs) {
    for (const z of inputs) {
      const s = surfaceAt(x, z);
      assert.ok(SURFACES.includes(s), `non-member ${s} for ${String(x)},${String(z)}`);
    }
  }
});