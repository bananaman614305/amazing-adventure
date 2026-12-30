// Unit suite for src/rainroof.js: the visible rain field must hide a drop once
// it sinks to the lane canopy's top surface inside the covered footprint and
// show every drop over open ground or above the roof, derived from
// laneceiling.js's own planes so the rule follows the roof geometry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rainRoofTopAt, rainDropVisible, RAIN_FIELD_RADIUS, RAIN_FIELD_COUNT } from '../src/rainroof.js';
import { laneCeilingPlanes } from '../src/laneceiling.js';
import { rainCoverBox, rainCoveredPoint } from '../src/raincover.js';
import { LANE } from '../src/areas.js';
import { raindropSpawns, raindropPosition } from '../src/weather.js';

test('the roof top is the ridge at the lane centre and the eave at the overhang edge', () => {
  const planes = laneCeilingPlanes();
  const pitch = Math.abs(planes[0].pitch);
  const depth = planes[0].depth;
  const centreX = (LANE.minX + LANE.maxX) / 2;
  const ridge = planes[0].y + pitch * depth / 2;
  const eave = planes[0].y - pitch * depth / 2;
  assert.ok(Math.abs(rainRoofTopAt(centreX) - ridge) < 1e-9, `ridge ${rainRoofTopAt(centreX)} vs ${ridge}`);
  const box = rainCoverBox();
  assert.ok(Math.abs(rainRoofTopAt(box.minX) - eave) < 1e-9, `west eave ${rainRoofTopAt(box.minX)} vs ${eave}`);
  assert.ok(Math.abs(rainRoofTopAt(box.maxX) - eave) < 1e-9, `east eave ${rainRoofTopAt(box.maxX)} vs ${eave}`);
  assert.ok(ridge > eave, 'the ridge stands above the eaves');
  // Linear between centre and eave: the midpoint of the half-span is the mean.
  const midX = (centreX + box.maxX) / 2;
  assert.ok(Math.abs(rainRoofTopAt(midX) - (ridge + eave) / 2) < 1e-9);
});

test('a drop under the roof is hidden, above it is visible', () => {
  const x = 10, z = -21; // inside the covered lane
  assert.equal(rainCoveredPoint(x, z), true);
  const top = rainRoofTopAt(x);
  assert.equal(rainDropVisible(x, top - 0.01, z), false);
  assert.equal(rainDropVisible(x, 0.2, z), false);
  assert.equal(rainDropVisible(x, top + 0.01, z), true);
  assert.equal(rainDropVisible(x, 12, z), true);
  assert.equal(rainDropVisible(x, top, z), false, 'a drop exactly at the roof top is hidden');
});

test('a drop over open ground is always visible, even at ground level', () => {
  for (const [x, z] of [[0, 0], [0, 12], [-10, -10], [10, -10], [10, -3]]) {
    assert.equal(rainCoveredPoint(x, z), false, `(${x},${z}) should be open`);
    assert.equal(rainDropVisible(x, 0.1, z), true, `open (${x},${z})`);
    assert.equal(rainDropVisible(x, 9, z), true);
  }
});

test('the gate approach and the far dark end of the lane stay visible', () => {
  const box = rainCoverBox();
  assert.equal(rainDropVisible(10, 0.5, box.maxZ + 0.5), true);
  assert.equal(rainDropVisible(10, 0.5, box.minZ - 0.5), true);
});

test('junk coordinates read as visible and never throw', () => {
  for (const bad of [NaN, Infinity, -Infinity, '10', null, undefined, {}, []]) {
    assert.equal(rainDropVisible(bad, 1, -21), true, `x ${String(bad)}`);
    assert.equal(rainDropVisible(10, 1, bad), true, `z ${String(bad)}`);
    assert.equal(rainDropVisible(bad, bad, bad), true);
  }
  // Under the roof with a non-finite height the drop cannot be shown to clear it.
  assert.equal(rainDropVisible(10, NaN, -21), false);
  assert.equal(rainDropVisible(10, 'x', -21), false);
  // rainRoofTopAt on junk x reads as the ridge, never NaN.
  assert.ok(Number.isFinite(rainRoofTopAt(NaN)));
  assert.ok(Number.isFinite(rainRoofTopAt('10')));
});

test('deterministic: repeated calls give identical answers', () => {
  for (const y of [0, 3, 3.8, 4.5, 10]) {
    assert.equal(rainDropVisible(10, y, -21), rainDropVisible(10, y, -21));
    assert.equal(rainRoofTopAt(10), rainRoofTopAt(10));
  }
});

test('the field radius and count reach the canopy and some drops fall onto the roof', () => {
  const box = rainCoverBox();
  for (const [x, z] of [[box.minX, box.minZ], [box.minX, box.maxZ], [box.maxX, box.minZ], [box.maxX, box.maxZ]]) {
    assert.ok(Math.hypot(x, z) < RAIN_FIELD_RADIUS, `corner (${x},${z}) inside the radius ${RAIN_FIELD_RADIUS}`);
  }
  // The area-rescaled count keeps the plaza density and stays within the cap.
  assert.ok(RAIN_FIELD_COUNT >= 150 && RAIN_FIELD_COUNT <= 400, `count ${RAIN_FIELD_COUNT}`);
  const spawns = raindropSpawns({ count: RAIN_FIELD_COUNT, maxRadius: RAIN_FIELD_RADIUS });
  assert.equal(spawns.length, RAIN_FIELD_COUNT);
  // Sweep a fall cycle: some drops pass the roof column and are hidden there.
  let coveredDrops = 0;
  let hiddenSeen = 0;
  for (let t = 0; t <= 6; t += 0.5) {
    for (const sp of spawns) {
      const p = raindropPosition(sp, t);
      if (rainCoveredPoint(p.x, p.z) && rainDropVisible(p.x, p.y, p.z) === false) hiddenSeen += 1;
      if (t === 0) {
        let under = false;
        for (let u = 0; u <= 6; u += 0.25) {
          const q = raindropPosition(sp, u);
          if (rainCoveredPoint(q.x, q.z)) { under = true; break; }
        }
        if (under) coveredDrops += 1;
      }
    }
  }
  assert.ok(coveredDrops >= 1, `drops whose column crosses the roof: ${coveredDrops}`);
  assert.ok(hiddenSeen > 0, 'at least one sampled drop is hidden under the roof');
});
