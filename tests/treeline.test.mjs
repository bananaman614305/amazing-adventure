// The far treeline silhouette. The pure numbers live in src/treeline.js; this
// file holds them to their contract: how many trees, where each one stands,
// the triangles a renderer should build, and what colour and opacity the band
// takes per phase -- plus determinism and junk-safety.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TREELINE_RADIUS, TREELINE_TREE_COUNT, TREELINE_BASE_Y, TREELINE_CROWN_BASE,
  TREELINE_CROWN_VARIATION, TREELINE_CROWN_HALF_WIDTH, TREELINE_SEED,
  TREELINE_MAX_COUNT, TREELINE_TINTS, TREELINE_OPACITY,
  mulberry32, treelineTrees, treelineVertices, treelineArray,
  treelineTint, treelineOpacity, treelineEnabled
} from '../src/treeline.js';

const EPS = 1e-9;

function approx(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < EPS,
    `${message ?? 'value'}: expected ${expected}, got ${actual}`);
}

test('constants are numbers and sensible', () => {
  assert.equal(TREELINE_RADIUS, 108);
  assert.equal(TREELINE_TREE_COUNT, 48);
  assert.equal(TREELINE_BASE_Y, -26);
  assert.equal(TREELINE_CROWN_BASE, 12);
  assert.equal(TREELINE_CROWN_VARIATION, 5);
  assert.equal(TREELINE_CROWN_HALF_WIDTH, 2.2);
  assert.equal(TREELINE_SEED, 0x7a3c1e);
  assert.equal(TREELINE_MAX_COUNT, 200);
  assert.ok(TREELINE_RADIUS > 0);
  assert.ok(TREELINE_RADIUS < 120);
  assert.ok(TREELINE_TREE_COUNT > 0);
  assert.ok(TREELINE_CROWN_BASE > 0);
  assert.ok(TREELINE_CROWN_VARIATION > 0);
  assert.ok(TREELINE_CROWN_HALF_WIDTH > 0);
  assert.ok(TREELINE_BASE_Y < 0);
});

test('mulberry32 is deterministic', () => {
  const a = mulberry32(12345);
  const b = mulberry32(12345);
  for (let i = 0; i < 16; i += 1) assert.equal(a(), b());
});

test('treelineTrees returns the requested count', () => {
  const trees = treelineTrees(12, TREELINE_SEED);
  assert.equal(trees.length, 12);
});

test('treelineTrees clamps count to [0, MAX_COUNT]', () => {
  assert.equal(treelineTrees(-5).length, 0);
  assert.equal(treelineTrees(NaN).length, 0);
  assert.equal(treelineTrees(Infinity).length, 0);
  assert.equal(treelineTrees(TREELINE_MAX_COUNT + 50).length, TREELINE_MAX_COUNT);
});

test('treelineTrees crowns stay in [base - variation, base + variation]', () => {
  const trees = treelineTrees(48, TREELINE_SEED);
  for (const t of trees) {
    assert.ok(t.height >= TREELINE_CROWN_BASE - TREELINE_CROWN_VARIATION);
    assert.ok(t.height <= TREELINE_CROWN_BASE + TREELINE_CROWN_VARIATION);
    assert.ok(t.halfWidth > 0);
    assert.ok(Number.isFinite(t.angle));
  }
});

test('treelineTrees is sorted by angle', () => {
  const trees = treelineTrees(48, TREELINE_SEED);
  for (let i = 1; i < trees.length; i += 1) {
    assert.ok(trees[i].angle >= trees[i - 1].angle);
  }
});

test('treelineTrees is deterministic', () => {
  const a = treelineTrees(24, 999);
  const b = treelineTrees(24, 999);
  assert.deepEqual(a, b);
});

test('treelineTrees junk seed falls back', () => {
  const trees = treelineTrees(4, NaN);
  assert.equal(trees.length, 4);
  for (const t of trees) assert.ok(Number.isFinite(t.angle));
});

test('treelineVertices returns 3 vertices per tree', () => {
  const trees = treelineTrees(6, TREELINE_SEED);
  const verts = treelineVertices(trees);
  assert.equal(verts.length, 6 * 3);
});

test('treelineVertices junk radius/baseY fall back', () => {
  const trees = treelineTrees(3, TREELINE_SEED);
  const verts = treelineVertices(trees, NaN, NaN);
  assert.equal(verts.length, 9);
  for (const v of verts) {
    assert.ok(Number.isFinite(v.x));
    assert.ok(Number.isFinite(v.y));
    assert.ok(Number.isFinite(v.z));
  }
});

test('treelineVertices skips invalid trees', () => {
  const verts = treelineVertices([{ angle: 1, height: 5, halfWidth: 2 }, { angle: NaN, height: 5, halfWidth: 2 }, null]);
  assert.equal(verts.length, 3);
});

test('treelineVertices handles empty input', () => {
  assert.deepEqual(treelineVertices([]), []);
  assert.deepEqual(treelineVertices(null), []);
});

test('treelineArray length matches 9 floats per tree', () => {
  const arr = treelineArray(7, TREELINE_SEED);
  assert.equal(arr.length, 7 * 9);
  assert.ok(arr instanceof Float32Array);
});

test('treelineArray determinism', () => {
  const a = treelineArray(5, 42);
  const b = treelineArray(5, 42);
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i += 1) assert.equal(a[i], b[i]);
});

test('treelineTint falls back to day for unknown', () => {
  assert.equal(treelineTint('day'), TREELINE_TINTS.day);
  assert.equal(treelineTint('dusk'), TREELINE_TINTS.dusk);
  assert.equal(treelineTint('night'), TREELINE_TINTS.night);
  assert.equal(treelineTint('nope'), TREELINE_TINTS.day);
  assert.equal(treelineTint(undefined), TREELINE_TINTS.day);
});

test('treelineOpacity falls back to day for unknown', () => {
  assert.equal(treelineOpacity('day'), TREELINE_OPACITY.day);
  assert.equal(treelineOpacity('night'), TREELINE_OPACITY.night);
  assert.equal(treelineOpacity('nope'), TREELINE_OPACITY.day);
});

test('treelineEnabled is always true', () => {
  assert.equal(treelineEnabled('full'), true);
  assert.equal(treelineEnabled('low'), true);
  assert.equal(treelineEnabled(undefined), true);
});
