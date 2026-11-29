// The tree layout module decides where canopy lobes, branches and trunk rings
// go before any mesh is built. These tests hold its contract: the authored
// constants and ranges, frozen results, bit-for-bit seeded determinism, total
// junk-safe behaviour from every export, the trunk taper and the tier budget.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TREE_LAYOUT_SEED, TREE_CANOPY_CLUSTER_COUNT, TREE_BRANCH_COUNT,
  TREE_TRUNK_SEGMENTS, TREE_CANOPY_RING_COUNT, TREE_LAYOUT_CANOPY_RADIUS,
  mulberry32, treeCanopyClusters, treeBranches, treeTrunkTaper,
  treeDetailBudget, treeCanopyRadius
} from '../src/treelayout.js';

const JUNK = [undefined, null, NaN, Infinity, -Infinity, 'x', {}, [], Symbol('junk'),
  () => {}, true, false];

/** Walk a value and fail if any reachable number is NaN or infinite. */
function assertFiniteDeep(value, path = 'root') {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `${path} is not finite: ${String(value)}`);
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
  assert.equal(TREE_LAYOUT_SEED, 0x7a3c91d2);
  assert.equal(TREE_CANOPY_CLUSTER_COUNT, 7);
  assert.equal(TREE_BRANCH_COUNT, 4);
  assert.equal(TREE_TRUNK_SEGMENTS, 8);
  assert.equal(treeCanopyRadius(), 1.35);
  assert.equal(TREE_LAYOUT_CANOPY_RADIUS, 1.35);
});

test('mulberry32 is deterministic and stays in [0, 1)', () => {
  const a = mulberry32(TREE_LAYOUT_SEED);
  const b = mulberry32(TREE_LAYOUT_SEED);
  for (let i = 0; i < 100; i += 1) {
    const value = a();
    assert.equal(value, b());
    assert.ok(value >= 0 && value < 1);
  }
});

test('mulberry32 folds junk seeds to 0 without throwing', () => {
  for (const junk of JUNK) {
    const rng = mulberry32(junk);
    const value = rng();
    assert.ok(Number.isFinite(value) && value >= 0 && value < 1);
    assert.equal(value, mulberry32(0)());
  }
});

test('canopy clusters default to seven frozen rows with the documented ranges', () => {
  const clusters = treeCanopyClusters();
  assert.equal(clusters.length, TREE_CANOPY_CLUSTER_COUNT);
  assert.ok(Object.isFrozen(clusters));
  for (const cluster of clusters) {
    assert.ok(Object.isFrozen(cluster));
    assert.deepEqual(Object.keys(cluster).sort(), ['radius', 'x', 'y', 'z']);
    assert.ok(cluster.radius >= 0.45 && cluster.radius <= 0.85);
    assert.ok(cluster.y >= 0.3 && cluster.y <= 1.1);
    assert.ok(Math.hypot(cluster.x, cluster.z) <= TREE_LAYOUT_CANOPY_RADIUS - cluster.radius + 1e-12);
    assertFiniteDeep(cluster);
  }
});

test('canopy clusters are bit-for-bit deterministic for a given seed and count', () => {
  const a = treeCanopyClusters();
  const b = treeCanopyClusters();
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notDeepEqual(treeCanopyClusters(7, TREE_LAYOUT_SEED + 1), a);
  assert.notDeepEqual(treeCanopyClusters(3), a.slice(0, 3));
});

test('canopy clusters are total and in range for junk count and seed', () => {
  for (const count of JUNK) {
    for (const seed of JUNK) {
      const clusters = treeCanopyClusters(count, seed);
      assert.equal(clusters.length, TREE_CANOPY_CLUSTER_COUNT,
        `count ${String(count)} did not fall back`);
      for (const cluster of clusters) {
        assert.ok(cluster.radius >= 0.45 && cluster.radius <= 0.85);
        assert.ok(cluster.y >= 0.3 && cluster.y <= 1.1);
        assert.ok(Math.hypot(cluster.x, cluster.z) <= TREE_LAYOUT_CANOPY_RADIUS - cluster.radius + 1e-12);
        assertFiniteDeep(cluster, `clusters(${String(count)},${String(seed)})`);
      }
    }
  }
  // Negative and non-finite counts fall back; an explicit zero is honoured; a
  // huge count is capped so a typo cannot allocate a huge table.
  assert.equal(treeCanopyClusters(-3).length, TREE_CANOPY_CLUSTER_COUNT);
  assert.equal(treeCanopyClusters(0).length, 0);
  assert.ok(treeCanopyClusters(1e9).length <= 64);
});

test('branches default to four frozen rows with the documented ranges', () => {
  const branches = treeBranches();
  assert.equal(branches.length, TREE_BRANCH_COUNT);
  assert.ok(Object.isFrozen(branches));
  for (const branch of branches) {
    assert.ok(Object.isFrozen(branch));
    assert.deepEqual(Object.keys(branch).sort(), ['length', 'pitch', 'radius', 'yaw']);
    assert.ok(branch.yaw >= 0 && branch.yaw < Math.PI * 2);
    assert.ok(branch.pitch >= 0.15 && branch.pitch <= 0.55);
    assert.ok(branch.length >= 0.6 && branch.length <= 1.1);
    assert.ok(branch.radius >= 0.04 && branch.radius <= 0.08);
    assertFiniteDeep(branch);
  }
});

test('branches are bit-for-bit deterministic and change with the seed', () => {
  const a = treeBranches();
  const b = treeBranches();
  assert.deepEqual(a, b);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.notDeepEqual(treeBranches(4, TREE_LAYOUT_SEED + 2), a);
  assert.ok(new Set(a.map((branch) => branch.yaw)).size === TREE_BRANCH_COUNT);
});

test('branches are total and in range for junk count and seed', () => {
  for (const count of JUNK) {
    for (const seed of JUNK) {
      const branches = treeBranches(count, seed);
      assert.equal(branches.length, TREE_BRANCH_COUNT,
        `count ${String(count)} did not fall back`);
      for (const branch of branches) {
        assert.ok(branch.yaw >= 0 && branch.yaw < Math.PI * 2);
        assert.ok(branch.pitch >= 0.15 && branch.pitch <= 0.55);
        assert.ok(branch.length >= 0.6 && branch.length <= 1.1);
        assert.ok(branch.radius >= 0.04 && branch.radius <= 0.08);
        assertFiniteDeep(branch, `branches(${String(count)},${String(seed)})`);
      }
    }
  }
  assert.equal(treeBranches(-3).length, TREE_BRANCH_COUNT);
  assert.equal(treeBranches(0).length, 0);
  assert.ok(treeBranches(1e9).length <= 64);
});

test('the trunk taper is total and frozen', () => {
  const first = treeTrunkTaper();
  assert.deepEqual(first, {
    bottomRadius: 0.26,
    topRadius: 0.16,
    height: 2.6,
    segments: TREE_TRUNK_SEGMENTS
  });
  assert.deepEqual(treeTrunkTaper('junk'), first);
  assert.ok(Object.isFrozen(first));
  assert.notEqual(treeTrunkTaper(), first, 'each call returns its own row');
  assert.ok(first.bottomRadius > first.topRadius && first.topRadius > 0);
  assertFiniteDeep(first);
});

test('the full budget keeps the whole tree and the low budget is cheap', () => {
  const full = treeDetailBudget('full');
  const low = treeDetailBudget('low');
  assert.deepEqual(full, {
    clusters: TREE_CANOPY_CLUSTER_COUNT,
    branches: TREE_BRANCH_COUNT,
    segments: TREE_TRUNK_SEGMENTS,
    canopyRings: TREE_CANOPY_RING_COUNT
  });
  assert.deepEqual(low, { clusters: 1, branches: 0, segments: 4, canopyRings: 3 });
  assert.ok(Object.isFrozen(full) && Object.isFrozen(low));
  assert.ok(full.clusters > low.clusters && full.branches > low.branches);
  assert.ok(full.segments > low.segments && full.canopyRings > low.canopyRings);
  assertFiniteDeep(full);
  assertFiniteDeep(low);
});

test('an unknown or junk tier gets the conservative low budget', () => {
  for (const tier of JUNK) {
    assert.deepEqual(treeDetailBudget(tier), treeDetailBudget('low'));
  }
  for (const tier of ['low', 'FULL', 'medium', '', 'unknown']) {
    assert.deepEqual(treeDetailBudget(tier), treeDetailBudget('low'));
  }
});

test('the canopy radius is total for any argument', () => {
  for (const value of JUNK) assert.equal(treeCanopyRadius(value), 1.35);
});

// The Blender model copies these numbers rather than importing the module, so
// the copy is the one place they can drift. This test reads the script and
// holds it to the pure module, so a change here that is not re-exported there
// fails the suite instead of silently shipping a model whose lobes sit where
// the module no longer says they do.
test('the Blender tree script mirrors the pure layout constants', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(
    new URL('../art/blender/make_tree_v2.py', import.meta.url), 'utf8');
  const rows = (name) => {
    const match = source.match(new RegExp(`${name} = \\[([\\s\\S]*?)\\]`));
    assert.ok(match, `${name} not found in make_tree_v2.py`);
    return match[1].trim().split('\n').map((line) => {
      const numbers = line.replace(/#.*/, '').match(/-?\d+\.\d+(?:e-?\d+)?/g);
      return numbers ? numbers.map(Number) : null;
    }).filter(Boolean);
  };
  const TRUNK = (key) => {
    const match = source.match(new RegExp(`${key} = ([0-9.]+)`));
    assert.ok(match, `${key} not found in make_tree_v2.py`);
    return Number(match[1]);
  };

  const clusters = rows('CANOPY_CLUSTERS');
  assert.equal(clusters.length, TREE_CANOPY_CLUSTER_COUNT);
  const expectedClusters = treeCanopyClusters();
  for (let i = 0; i < clusters.length; i += 1) {
    assert.equal(clusters[i].length, 4);
    const [x, y, z, radius] = clusters[i];
    assert.ok(Math.abs(x - expectedClusters[i].x) < 1e-9, `cluster ${i} x drifted`);
    assert.ok(Math.abs(y - expectedClusters[i].y) < 1e-9, `cluster ${i} y drifted`);
    assert.ok(Math.abs(z - expectedClusters[i].z) < 1e-9, `cluster ${i} z drifted`);
    assert.ok(Math.abs(radius - expectedClusters[i].radius) < 1e-9,
      `cluster ${i} radius drifted`);
  }

  const branches = rows('BRANCHES');
  assert.equal(branches.length, TREE_BRANCH_COUNT);
  const expectedBranches = treeBranches();
  for (let i = 0; i < branches.length; i += 1) {
    assert.equal(branches[i].length, 4);
    const [yaw, pitch, length, radius] = branches[i];
    assert.ok(Math.abs(yaw - expectedBranches[i].yaw) < 1e-9, `branch ${i} yaw drifted`);
    assert.ok(Math.abs(pitch - expectedBranches[i].pitch) < 1e-9, `branch ${i} pitch drifted`);
    assert.ok(Math.abs(length - expectedBranches[i].length) < 1e-9,
      `branch ${i} length drifted`);
    assert.ok(Math.abs(radius - expectedBranches[i].radius) < 1e-9,
      `branch ${i} radius drifted`);
  }

  const taper = treeTrunkTaper();
  assert.ok(Math.abs(TRUNK('TRUNK_BOTTOM_R') - taper.bottomRadius) < 1e-9);
  assert.ok(Math.abs(TRUNK('TRUNK_TOP_R') - taper.topRadius) < 1e-9);
  assert.ok(Math.abs(TRUNK('TRUNK_HEIGHT') - taper.height) < 1e-9);
  assert.equal(TRUNK('TRUNK_SEGMENTS'), taper.segments);
  assert.ok(Math.abs(TRUNK('CANOPY_FOOTPRINT_LIMIT') - TREE_LAYOUT_CANOPY_RADIUS) < 1e-9);
});
