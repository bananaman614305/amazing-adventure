// Occlusion: the north wall's muffling of the lane murmur. Pure, deterministic.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GATE_OPENING,
  MURMUR_OCCLUDED_GAIN,
  WALL_SPAN,
  crossingX,
  linePassesGate,
  murmurOcclusion,
  occludedMurmurGain
} from '../src/occlusion.js';

const LANE = { minX: 6, maxX: 14, minZ: -26, maxZ: -17.5 };

test('occlusion constants are sane', () => {
  assert.equal(GATE_OPENING.minX, 8);
  assert.equal(GATE_OPENING.maxX, 11);
  assert.equal(GATE_OPENING.z, -17);
  assert.ok(Object.isFrozen(GATE_OPENING));
  assert.ok(MURMUR_OCCLUDED_GAIN >= 0.2 && MURMUR_OCCLUDED_GAIN <= 0.6);
  assert.equal(WALL_SPAN.minX, -17);
  assert.equal(WALL_SPAN.maxX, 17);
  assert.ok(Object.isFrozen(WALL_SPAN));
});

test('crossingX returns exact values where the segment meets the plane', () => {
  // Straight south-to-north through x 9 => crosses at x 9.
  assert.equal(crossingX(9, -10, 9, -25, -17), 9);
  // A slanted segment: from (0, -10) to (10, -24); pz -17 is 7/14 of the way,
  // so the x is t*10 = 5.
  assert.ok(Math.abs(crossingX(0, -10, 10, -24, -17) - 5) < 1e-9);
  // Endpoint exactly on the plane counts (inclusive tie-break).
  assert.equal(crossingX(4, -17, 4, -25, -17), 4);
  assert.equal(crossingX(4, -25, 4, -17, -17), 4);
});

test('crossingX returns null when the segment never crosses', () => {
  assert.equal(crossingX(9, -10, 9, -12, -17), null); // both south of plane
  assert.equal(crossingX(9, -20, 9, -25, -17), null); // both north of plane
  assert.equal(crossingX(9, -17, 9, -17, -17), null); // degenerate, on the plane
  assert.equal(crossingX(9, -20, 9, -20, -17), null); // degenerate point
});

test('crossingX is total and null on bad input', () => {
  assert.equal(crossingX(NaN, -10, 9, -25, -17), null);
  assert.equal(crossingX(9, -10, Infinity, -25, -17), null);
  assert.equal(crossingX(9, -10, 9, -25, undefined), null);
  assert.equal(crossingX(undefined, null, 'x', -25, -17), null);
});

test('linePassesGate accepts a line through the gate centre', () => {
  // From a plaza point straight north through x 9.5, the centre of the opening.
  assert.equal(linePassesGate(9.5, -10, 9.5, -20), true);
});

test('linePassesGate rejects a line through wall stone', () => {
  // Crossing at x 5 is inside the wall segment west of the gate.
  assert.equal(linePassesGate(5, -10, 5, -20), false);
  // Crossing x 13 is inside the wall segment east of the gate.
  assert.equal(linePassesGate(13, -10, 13, -20), false);
});

test('linePassesGate uses inclusive jamb edges', () => {
  assert.equal(linePassesGate(8, -10, 8, -20), true); // west jamb
  assert.equal(linePassesGate(11, -10, 11, -20), true); // east jamb
  assert.equal(linePassesGate(7.999, -10, 7.999, -20), false);
  assert.equal(linePassesGate(11.001, -10, 11.001, -20), false);
});

test('linePassesGate is false for a degenerate or non-crossing segment', () => {
  assert.equal(linePassesGate(9.5, -10, 9.5, -14), false); // never crosses
  assert.equal(linePassesGate(9.5, -20, 9.5, -20), false); // degenerate
});

test('linePassesGate is false on malformed opening or non-finite input', () => {
  assert.equal(linePassesGate(9.5, -10, 9.5, -20, null), true); // null -> default
  assert.equal(linePassesGate(9.5, -10, 9.5, -20, { minX: NaN, maxX: 1, z: -17 }), false);
  assert.equal(linePassesGate(9.5, -10, 9.5, -20, {}), false);
  assert.equal(linePassesGate(NaN, -10, 9.5, -20), false);
});

test('murmurOcclusion is 1 for a listener inside the lane', () => {
  assert.equal(murmurOcclusion(10, -22, { lane: LANE }), 1);
  assert.equal(murmurOcclusion(6, -26, { lane: LANE }), 1);
});

test('murmurOcclusion is 1 in the gateway throat north of the wall', () => {
  // z -17.2 sits between the wall plane (-17) and the lane's south edge (-17.5):
  // the listener is already past the wall, in the opening's throat.
  assert.equal(murmurOcclusion(9.5, -17.2, { lane: LANE }), 1);
});

test('murmurOcclusion is 1 for a plaza listener dead behind the gate', () => {
  // Standing south of the wall, lined up with the opening: straight through.
  assert.equal(murmurOcclusion(9.5, -10, { lane: LANE }), 1);
  assert.equal(murmurOcclusion(8, -6, { lane: LANE }), 1);
});

test('murmurOcclusion is MURMUR_OCCLUDED_GAIN behind wall stone', () => {
  // Directly behind the west wall segment.
  assert.equal(murmurOcclusion(2, -10, { lane: LANE }), MURMUR_OCCLUDED_GAIN);
  // Directly behind the east wall segment.
  assert.equal(murmurOcclusion(14, -10, { lane: LANE }), MURMUR_OCCLUDED_GAIN);
});

test('murmurOcclusion occludes at the plaza corner', () => {
  // (-16, -16) is far west, south of the wall: its line to the nearest lane
  // point crosses x far west of the gate, so it is behind stone.
  assert.equal(murmurOcclusion(-16, -16, { lane: LANE }), MURMUR_OCCLUDED_GAIN);
});

test('murmurOcclusion is 1 on non-finite listener coordinates', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    assert.equal(murmurOcclusion(bad, 0, { lane: LANE }), 1);
    assert.equal(murmurOcclusion(0, bad, { lane: LANE }), 1);
  }
});

test('murmurOcclusion is total on bad opts and falls back to the real gate', () => {
  // A listener behind wall stone, so the answer is unambiguous even when opts
  // are junk: every fallback still lands on the wall's real occluded value.
  for (const opts of [null, undefined, {}, 'nope', 7, { opening: null }]) {
    assert.equal(murmurOcclusion(2, -10, opts), MURMUR_OCCLUDED_GAIN, `opts ${String(opts)}`);
  }
  // A malformed opening override is not trusted as a hole in the wall: it falls
  // back to the real opening, so a listener lined up with the gate hears the
  // lane in full rather than inheriting a broken caller's silence.
  assert.equal(murmurOcclusion(9.5, -10, { opening: { minX: 'a' }, lane: LANE }), 1);
  assert.equal(murmurOcclusion(2, -10, { opening: { minX: 'a' }, lane: LANE }), MURMUR_OCCLUDED_GAIN);
});

test('murmurOcclusion follows the line to the lane\'s nearest point', () => {
  // East of the gate but already past the lane's east edge: the line to the
  // nearest lane point (14, -17.5) crosses the wall east of the opening, so the
  // wall stands between them even though a line to the gate centre would not.
  assert.equal(murmurOcclusion(12, -6, { lane: LANE }), MURMUR_OCCLUDED_GAIN);
  // The same x while lined up with the opening sings straight through.
  assert.equal(murmurOcclusion(10, -6, { lane: LANE }), 1);
});

test('murmurOcclusion never leaves [MURMUR_OCCLUDED_GAIN, 1] over a grid sweep', () => {
  let sawGate = false;
  let sawWall = false;
  for (let gx = -20; gx <= 20; gx += 0.5) {
    for (let gz = -30; gz <= 20; gz += 0.5) {
      const g = murmurOcclusion(gx, gz, { lane: LANE });
      assert.ok(g >= MURMUR_OCCLUDED_GAIN && g <= 1, `out of range at ${gx},${gz}: ${g}`);
      if (g === 1) sawGate = true;
      if (g === MURMUR_OCCLUDED_GAIN) sawWall = true;
    }
  }
  assert.ok(sawGate, 'sweep should include audible positions');
  assert.ok(sawWall, 'sweep should include occluded positions');
});

test('occludedMurmurGain scales and clamps the base gain', () => {
  const base = 0.02;
  // Through the gate: unchanged.
  assert.ok(Math.abs(occludedMurmurGain(9.5, -10, { base, lane: LANE }) - base) < 1e-12);
  // Behind the wall: base * MURMUR_OCCLUDED_GAIN.
  assert.ok(Math.abs(
    occludedMurmurGain(2, -10, { base, lane: LANE }) - base * MURMUR_OCCLUDED_GAIN
  ) < 1e-12);
  // With a ceiling, clamped.
  assert.ok(occludedMurmurGain(9.5, -10, { base: 5, maxGain: 0.03, lane: LANE }) <= 0.03);
});

test('occludedMurmurGain is total on bad opts and never returns a negative gain', () => {
  assert.equal(typeof occludedMurmurGain(2, -10, null), 'number');
  assert.equal(typeof occludedMurmurGain(2, -10, { base: NaN }), 'number');
  const g = occludedMurmurGain(2, -10, { maxGain: -1 });
  assert.ok(Number.isFinite(g));
  // A gain node fed a negative value is a click, not a quiet sound: a negative
  // base reads as silence rather than passing the sign through.
  assert.equal(occludedMurmurGain(2, -10, { base: -1 }), 0);
  assert.equal(occludedMurmurGain(9.5, -10, { base: -5 }), 0);
  assert.equal(occludedMurmurGain(2, -10, { base: 0.5 }), 0.5 * MURMUR_OCCLUDED_GAIN);
});
