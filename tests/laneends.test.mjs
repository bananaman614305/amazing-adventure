// Unit tests for src/laneends.js: the lane's covered readings stop at the
// canopy's open ends, and a missing or junk position keeps the old area rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lanePoint, laneCovered, laneOpen } from '../src/laneends.js';
import { rainCoverBox } from '../src/raincover.js';

test('a spot under the canopy is covered and not open', () => {
  const p = { x: 10, z: -21 };
  assert.equal(laneCovered('lane', p), true);
  assert.equal(laneOpen('lane', p), false);
});

test('the open gate approach and the far dark end are open, not covered', () => {
  for (const p of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }, { x: 10, z: -17.5 }, { x: 10, z: -26 }]) {
    assert.equal(laneCovered('lane', p), false, `covered at z=${p.z}`);
    assert.equal(laneOpen('lane', p), true, `open at z=${p.z}`);
  }
});

test('the box edge is closed: a point on the eave line is covered', () => {
  const box = rainCoverBox();
  assert.equal(laneCovered('lane', { x: 10, z: box.minZ }), true);
  assert.equal(laneCovered('lane', { x: box.maxX, z: -21 }), true);
  assert.equal(laneOpen('lane', { x: 10, z: box.minZ }), false);
});

test('outside the lane every point is neither covered nor open', () => {
  for (const area of ['plaza', 'outside', 'gate']) {
    assert.equal(laneCovered(area, { x: 10, z: -21 }), false, area);
    assert.equal(laneOpen(area, { x: 10, z: -25 }), false, area);
  }
});

test('no point keeps the area-only answer', () => {
  assert.equal(laneCovered('lane'), true);
  assert.equal(laneCovered('lane', undefined), true);
  assert.equal(laneCovered('lane', null), true);
  assert.equal(laneOpen('lane'), false);
  assert.equal(laneOpen('lane', undefined), false);
});

test('a junk point degrades to the area-only answer and never throws', () => {
  const hostile = {};
  Object.defineProperty(hostile, 'x', { get() { throw new Error('boom'); } });
  for (const point of [{}, { x: NaN, z: -21 }, { x: 10, z: Infinity }, { x: '10', z: -21 }, { x: 10 }, hostile, 42, 'lane']) {
    assert.equal(lanePoint(point), null);
    assert.equal(laneCovered('lane', point), true);
    assert.equal(laneOpen('lane', point), false);
  }
});

test('a junk area is never covered or open and never throws', () => {
  const hostileArea = { toString() { throw new Error('boom'); } };
  for (const area of [undefined, null, 42, new String('lane'), 'LANE', 'toString', '__proto__', hostileArea, {}]) {
    assert.equal(laneCovered(area, { x: 10, z: -21 }), false);
    assert.equal(laneOpen(area, { x: 10, z: -25 }), false);
  }
});

test('lanePoint returns a fresh plain copy and is deterministic', () => {
  const p = { x: 10, z: -21 };
  const a = lanePoint(p);
  assert.deepEqual(a, { x: 10, z: -21 });
  assert.notEqual(a, p);
  assert.deepEqual(lanePoint(p), lanePoint(p));
  assert.equal(laneCovered('lane', { x: 10, z: -21 }), laneCovered('lane', { x: 10, z: -21 }));
});
