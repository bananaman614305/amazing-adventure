import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PUDDLE_EDGE_SEED, PUDDLE_EDGE_SIZE, PUDDLE_EDGE_CORE,
  PUDDLE_EDGE_FEATHER, PUDDLE_EDGE_RAGGED, PUDDLE_EDGE_LOBES,
  puddleEdgeRimRadius, puddleEdgeAlpha, puddleEdgeTexture,
  puddleEdgeEnabled, puddleEdgeCoreRadius
} from '../src/puddleedge.js';

test('authored constants are stable', () => {
  assert.equal(PUDDLE_EDGE_SEED, 0x3c9e1f);
  assert.equal(PUDDLE_EDGE_SIZE, 64);
  assert.ok(PUDDLE_EDGE_CORE > 0 && PUDDLE_EDGE_CORE < 1);
  assert.ok(PUDDLE_EDGE_FEATHER > 0);
  assert.ok(PUDDLE_EDGE_RAGGED >= 0);
  assert.ok(PUDDLE_EDGE_LOBES > 1);
  assert.equal(puddleEdgeCoreRadius(), PUDDLE_EDGE_CORE);
});

test('core is fully opaque', () => {
  assert.equal(puddleEdgeAlpha(0, 0), 1);
  assert.equal(puddleEdgeAlpha(0.1, 0), 1);
  assert.equal(puddleEdgeAlpha(0, -0.3), 1);
});

test('rim radius stays within [core, 1]', () => {
  for (let i = 0; i < 32; i += 1) {
    const theta = (i / 32) * Math.PI * 2;
    const r = puddleEdgeRimRadius(theta);
    assert.ok(Number.isFinite(r));
    assert.ok(r >= PUDDLE_EDGE_CORE - 1e-12);
    assert.ok(r <= 1 + 1e-12);
  }
});

test('alpha is exactly 0 beyond the rim', () => {
  assert.equal(puddleEdgeAlpha(0.99, 0), 0);
  assert.equal(puddleEdgeAlpha(0, -0.99), 0);
});

test('alpha feathers between core and rim', () => {
  const a = puddleEdgeAlpha(0.7, 0);
  assert.ok(a > 0 && a < 1, `expected feather, got ${a}`);
});

test('alpha monotonic along a radius', () => {
  let prev = 2;
  for (let r = 0; r <= 0.95; r += 0.01) {
    const a = puddleEdgeAlpha(r, 0);
    assert.ok(a <= prev + 1e-12, `alpha rose at r=${r}: ${a} > ${prev}`);
    prev = a;
  }
});

test('junk inputs are safe', () => {
  for (const junk of [NaN, Infinity, -Infinity, undefined, null, 'x', {}, []]) {
    assert.equal(puddleEdgeAlpha(junk, 0), 1);
    const r = puddleEdgeRimRadius(junk);
    assert.ok(Number.isFinite(r));
  }
  assert.equal(puddleEdgeAlpha(NaN, NaN), 1);
  // An overflowed hypot must be treated as far outside, like any large finite r.
  assert.equal(puddleEdgeAlpha(Number.MAX_VALUE, Number.MAX_VALUE), 0);
  assert.equal(puddleEdgeAlpha(1e308, 1e308), 0);
  assert.equal(puddleEdgeRimRadius(1e308), PUDDLE_EDGE_CORE + PUDDLE_EDGE_FEATHER);
});

test('texture has size*size finite entries in [0,1]', () => {
  const t = puddleEdgeTexture(8);
  assert.equal(t.length, 64);
  for (const v of t) {
    assert.ok(Number.isFinite(v));
    assert.ok(v >= 0 && v <= 1);
  }
});

test('texture size junk falls back', () => {
  assert.equal(puddleEdgeTexture(NaN).length, PUDDLE_EDGE_SIZE * PUDDLE_EDGE_SIZE);
  assert.equal(puddleEdgeTexture(0).length, 1);
  assert.equal(puddleEdgeTexture(1000).length, 256 * 256);
  assert.equal(puddleEdgeTexture(3.9).length, 3 * 3);
});

test('texture is deterministic', () => {
  assert.deepEqual(puddleEdgeTexture(16), puddleEdgeTexture(16));
});

test('centre pixel is opaque, corner pixel is zero', () => {
  const t = puddleEdgeTexture(8);
  assert.equal(t[4 * 8 + 4], 1);
  assert.equal(t[0], 0);
});

test('enabled is on except off', () => {
  assert.equal(puddleEdgeEnabled('full'), true);
  assert.equal(puddleEdgeEnabled('low'), true);
  assert.equal(puddleEdgeEnabled('off'), false);
  assert.equal(puddleEdgeEnabled(undefined), true);
});
