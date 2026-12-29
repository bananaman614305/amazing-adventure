// Unit suite for src/laneceiling.js: the lane's canopy planes must clear
// everything already in the lane, sit in the shingles/roofedge plane frame
// with the eaves on the wall side and the ridge at the lane centre, and never
// produce NaN or throw on junk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANE_CEILING_FLOOR, LANE_CEILING_WALL_TOP, LANE_CEILING_PITCH,
  LANE_CEILING_CLEARANCE, LANE_EAVE_OVERHANG, LANE_CEILING_THICKNESS,
  laneEaveHeight, laneTallestFixed, laneCeilingSpan, laneCeilingPlanes,
  laneRidgeBeam, laneCeilingClear, laneCeilingSlabDrop, laneCeilingEdgeRise
} from '../src/laneceiling.js';
import { LANE, LANE_BUNTING, LANE_LANTERNS, LANE_PROPS, laneBuntingOverhead, laneLanternsHang } from '../src/areas.js';

test('the eave clears the tallest fixed thing in the covered span', () => {
  const tallest = laneTallestFixed();
  const eave = laneEaveHeight();
  assert.ok(Number.isFinite(tallest.y));
  assert.ok(eave >= tallest.y + LANE_CEILING_CLEARANCE - 1e-9,
    `eave ${eave} must clear ${tallest.what} at ${tallest.y}`);
  assert.ok(eave <= LANE_CEILING_WALL_TOP + 1e-9, 'the eave rides under the wall tops');
  const clear = laneCeilingClear();
  assert.equal(clear.ok, true, JSON.stringify(clear));
});

test('the tallest fixed thing is the highest strand dip, not the lamp post', () => {
  const tallest = laneTallestFixed();
  // The strands' centre dips: 2.72-0.18, 2.64-0.22, 2.75-0.16. The last is the
  // tallest and lies in the covered span.
  assert.equal(tallest.what, 'the bunting strands');
  const expected = Math.max(...LANE_BUNTING.map((s) => s.y - s.sag));
  assert.ok(Math.abs(tallest.y - expected) < 1e-9, `${tallest.y} vs ${expected}`);
  // The lamp post stands in the open far end, outside the span.
  const span = laneCeilingSpan();
  const post = LANE_PROPS.find((p) => p.kind === 'post');
  assert.ok(post.z < span.minZ, 'the lamp post is outside the covered span');
  // Every lantern hangs below the tallest strand dip, so it is under the eave.
  const tallestDip = Math.max(...LANE_BUNTING.map((s) => s.y - s.sag));
  for (const l of LANE_LANTERNS) {
    const strand = LANE_BUNTING.find((s) => s.z === l.strandZ);
    assert.ok(strand.y - strand.sag <= tallestDip + 1e-9);
    assert.ok(strand.y - strand.sag > 0);
  }
  assert.equal(laneLanternsHang().ok, true);
  assert.equal(laneBuntingOverhead().ok, true);
});

test('the span keeps the gate approach and the far dark end open', () => {
  const span = laneCeilingSpan();
  assert.ok(span.minZ > LANE.minZ, 'the far end is left open');
  assert.ok(span.maxZ < LANE.maxZ, 'the gate approach is left open');
});

test('the planes sit in the shingles/roofedge frame: eaves at the wall sides, ridge at the centre', () => {
  const planes = laneCeilingPlanes();
  assert.equal(planes.length, 2);
  const eave = laneEaveHeight();
  const [west, east] = planes;
  const at = (p, v) => ({
    x: p.x + v * Math.sin(p.yaw),
    y: p.y - p.pitch * v,
    z: p.z + v * Math.cos(p.yaw)
  });
  const wEave = at(west, west.depth / 2);
  const wRidge = at(west, -west.depth / 2);
  const eEave = at(east, east.depth / 2);
  const eRidge = at(east, -east.depth / 2);
  // The eaves sit just outside the walls; the ridges meet at the lane centre.
  assert.ok(Math.abs(wEave.x - (LANE.minX - LANE_EAVE_OVERHANG)) < 1e-9);
  assert.ok(Math.abs(eEave.x - (LANE.maxX + LANE_EAVE_OVERHANG)) < 1e-9);
  assert.ok(Math.abs(wRidge.x - 10) < 1e-9);
  assert.ok(Math.abs(eRidge.x - 10) < 1e-9);
  // The tilted box's top face at the eave (v = +depth/2) sits one slab drop
  // (H*cos(t)) above the guard's eave, and the slab's underside there is the
  // eave itself.
  const drop = laneCeilingSlabDrop(LANE_CEILING_PITCH);
  const sin = laneCeilingEdgeRise(LANE_CEILING_PITCH);
  const topAtEave = west.y - sin * (west.depth / 2);
  assert.ok(Math.abs(topAtEave - (eave + drop)) < 1e-9, `${topAtEave} vs ${eave + drop}`);
  assert.ok(Math.abs((east.y - sin * (east.depth / 2)) - (eave + drop)) < 1e-9);
  assert.ok(wRidge.y > wEave.y && eRidge.y > eEave.y, 'the ridge is above the eave');
  assert.ok(Math.abs((topAtEave - drop) - eave) < 1e-9, 'the underside at the eave is the eave');
  // Both planes span the same z range as the span.
  const span = laneCeilingSpan();
  assert.ok(Math.abs((west.z - west.width / 2) - span.minZ) < 1e-9);
  assert.ok(Math.abs((west.z + west.width / 2) - span.maxZ) < 1e-9);
});

test('the ridge beam sits at the ridge and spans the planes', () => {
  const beam = laneRidgeBeam();
  const span = laneCeilingSpan();
  assert.ok(beam);
  assert.ok(Math.abs(beam.x - 10) < 1e-9);
  const half = (LANE.maxX - LANE.minX) / 2 + LANE_EAVE_OVERHANG;
  assert.ok(Math.abs(beam.y - (laneEaveHeight() + laneCeilingSlabDrop() + laneCeilingEdgeRise() * half)) < 1e-9);
  assert.ok(Math.abs(beam.depth - (span.maxZ - span.minZ)) < 1e-9);
  assert.ok(beam.width > 0 && beam.height > 0);
});

test('the guard refuses a span that would cover the lamp post', () => {
  // The shipped lane passes: the post stands past the covered span.
  assert.equal(laneCeilingClear().ok, true);
  // A post moved into the span is refused by the exemption itself: kept short
  // enough that the eave measurement does not rise to meet it, the only rule
  // left that can refuse it is the post exemption.
  const moved = [{ kind: 'post', height: 2.4, z: -21, depth: 0.4 }];
  const r = laneCeilingClear({ props: moved });
  assert.equal(r.ok, false, JSON.stringify(r));
  assert.ok(r.reason.includes('lamp post'), r.reason);
  // A tall post in the span is refused by the clearance rule instead.
  const tall = [{ kind: 'post', height: 3.0, z: -21, depth: 0.4 }];
  const rt = laneCeilingClear({ props: tall });
  assert.equal(rt.ok, false, JSON.stringify(rt));
  assert.ok(rt.reason.includes('clip'), rt.reason);
  // A strand hung higher than the walls can carry pins the eave at the wall
  // top and the clearance rule refuses the result.
  const high = [{ z: -20, y: 3.2, sag: 0.1 }];
  const r2 = laneCeilingClear({ strands: high });
  assert.equal(r2.ok, false, JSON.stringify(r2));
  assert.ok(r2.reason.includes('clip'), r2.reason);
  assert.ok(r2.eave <= LANE_CEILING_WALL_TOP);
  // Junk lists still return the plain shape rather than throwing.
  const r3 = laneCeilingClear({ strands: null, props: 'x' });
  assert.equal(typeof r3.ok, 'boolean');
});

test('the slab underside, not its top face, is what clears the bunting', () => {
  // Round 251's browser checks measured the lowest point of the built decks at
  // 2.782 m, then 2.907 m, against a 2.89 m eave: first the top face was put
  // at the eave, then the slope was read as tan(t) instead of the sin(t) the
  // tilted box actually has. The underside of the slab at the eave must be
  // the eave itself, exactly, as the rotation places it.
  const eave = laneEaveHeight();
  const drop = laneCeilingSlabDrop();
  const sin = laneCeilingEdgeRise();
  const planes = laneCeilingPlanes();
  for (const p of planes) {
    const topAtEave = p.y - sin * (p.depth / 2);
    assert.ok(Math.abs(topAtEave - (eave + drop)) < 1e-9, `${topAtEave} vs ${eave + drop}`);
    assert.ok(Math.abs((topAtEave - drop) - eave) < 1e-9, 'the underside at the eave is the eave');
    assert.ok(topAtEave - drop >= LANE_CEILING_FLOOR + LANE_CEILING_CLEARANCE - 1e-9);
    // The ridge end of the box's underside is what the beam covers, and the
    // top face at the centre is what shingles/trim are laid on.
    const topAtRidge = p.y + sin * (p.depth / 2);
    assert.ok(topAtRidge > topAtEave);
    assert.ok(Math.abs(p.pitch - Math.tan(Math.asin(sin))) < 1e-9);
  }
  assert.ok(drop <= LANE_CEILING_THICKNESS + 1e-9 && drop > 0, 'the drop is H*cos(t), never above H');
  // Junk pitch reads as the default pitch rather than NaN.
  assert.ok(Number.isFinite(laneCeilingSlabDrop(NaN)));
  assert.ok(Number.isFinite(laneCeilingSlabDrop(-1)));
  assert.ok(Number.isFinite(laneCeilingEdgeRise(NaN)));
  assert.ok(Number.isFinite(laneCeilingEdgeRise(-1)));
});

test('everything is total and deterministic', () => {
  assert.deepEqual(laneCeilingPlanes(), laneCeilingPlanes());
  assert.deepEqual(laneRidgeBeam(), laneRidgeBeam());
  assert.deepEqual(laneCeilingSpan(), laneCeilingSpan());
  assert.deepEqual(laneTallestFixed(), laneTallestFixed());
  assert.deepEqual(laneCeilingClear(), laneCeilingClear());
  for (const p of laneCeilingPlanes()) {
    for (const k of ['x', 'y', 'z', 'width', 'depth', 'yaw', 'pitch']) {
      assert.ok(Number.isFinite(p[k]), `${k} is finite`);
    }
  }
  for (const v of [LANE_CEILING_FLOOR, LANE_CEILING_WALL_TOP, LANE_CEILING_PITCH, LANE_CEILING_CLEARANCE]) {
    assert.ok(Number.isFinite(v));
  }
});
