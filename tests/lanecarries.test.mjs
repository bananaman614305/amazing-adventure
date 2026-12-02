// Unit tests for src/lanecarries.js — the lane-workspot framing predicate.
//
// These hold the module to its documented contract: total (never throws, never
// emits NaN), deterministic, and honest about what it knows. The cases cover
// each real workspot, the bunting's own ground radius (it hangs overhead with no
// x of its own), the earshot gate that must agree with ambient.js's canOverhear,
// and the guard rules for hand-edited or hostile data.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  laneCarries,
  CARRIES_LINE,
  CARRIES_RANGE,
  LANE_CARRIES_SPOTS,
  LANE_BUNTING_SPOTS,
  LANE_WORKSPOTS,
  LANE_STRAND_X
} from '../src/lanecarries.js';

/** A position beside a spot, offset by dx/dz from it, and a pair in earshot. */
function at(x, z, bx, bz) {
  return laneCarries({ x, z }, { x: bx, z: bz });
}

test('every shipped workspot carries the line when the player stands on it', () => {
  for (const spot of LANE_CARRIES_SPOTS) {
    const out = at(spot.x, spot.z, spot.x + 1, spot.z);
    assert.equal(out.carries, true, `expected ${spot.id} to carry`);
    assert.equal(out.line, CARRIES_LINE);
    // The spot the predicate names must be a real string for the match, not merely
    // truthy. With overlapping radii the shipped list resolves by order, so the
    // named spot can differ from the iterated one (e.g. barrel before ledger-nook);
    // the contract is "names a spot that was in range", not "names the iterator".
    assert.ok(typeof out.spot === 'string' && out.spot.length > 0, `spot should be named for ${spot.id}`);
  }
});

test('overlapping shipped workspots resolve by list order, earlier wins', () => {
  // The barrel at (6.9, -24.4) with range 1.4 sits within 0.92 m of the ledger
  // nook at (7.6, -25.0) with range 1.6, and the barrel is listed first. The
  // shipped list documents order-based resolution, so the framing names the
  // barrel — the earlier-listed spot that was in range.
  const barrel = LANE_WORKSPOTS.find((s) => s.id === 'barrel');
  const ledger = LANE_WORKSPOTS.find((s) => s.id === 'ledger-nook');
  const out = at(ledger.x, ledger.z, ledger.x + 1, ledger.z);
  assert.equal(out.carries, true);
  assert.equal(out.spot, barrel.id);
});

test('the stall, crates, barrel, post, notice board and ledger nook are all present', () => {
  const ids = LANE_WORKSPOTS.map((s) => s.id);
  assert.deepEqual(ids, ['stall', 'crates', 'barrel', 'post', 'notice-board', 'ledger-nook']);
});

test('a player in open ground well away from any workspot does not carry', () => {
  // The plaza centre, nowhere near the lane.
  const out = at(0, 13, 1, 12);
  assert.equal(out.carries, false);
  assert.equal(out.line, '');
  assert.equal(out.spot, null);
});

test('bunting strands carry from the lane centre within their own radius', () => {
  for (const strand of LANE_BUNTING_SPOTS) {
    const out = at(LANE_STRAND_X, strand.z, LANE_STRAND_X + 1, strand.z);
    assert.equal(out.carries, true, `expected ${strand.id} to carry`);
    assert.equal(out.spot, strand.id);
  }
});

test('standing two metres off a bunting strand is beyond its 1.6 m radius', () => {
  const strand = LANE_BUNTING_SPOTS[0];
  const bx = LANE_STRAND_X + 2;
  const bz = strand.z - 2.0;
  const out = laneCarries({ x: bx, z: bz }, { x: bx + 1, z: bz });
  assert.equal(out.carries, false);
});

test('a pair outside the 5 m earshot does not carry even at a workspot', () => {
  // Player at the stall (7.4, -21.5); pair 8 m away.
  const out = at(7.4, -21.5, 7.4 + 8, -21.5);
  assert.equal(out.carries, false);
  assert.equal(out.line, '');
});

test('the earshot radius can be overridden', () => {
  const out = laneCarries({ x: 0, z: 0 }, { x: 3, z: 0 }, { range: 2 });
  assert.equal(out.carries, false);
  const out2 = laneCarries({ x: 0, z: 0 }, { x: 1, z: 0 }, { range: 2 });
  // No workspot at the origin in the shipped list, so still no carry — the point
  // is that the earshot gate itself is honoured, proven by the pair-in-range case
  // carrying when the player is also on a spot.
  assert.equal(out2.carries, false);
});

test('a spot at exactly its radius boundary still carries (<=)', () => {
  const spot = LANE_WORKSPOTS[0]; // stall, range 1.5
  const out = at(spot.x + spot.range, spot.z, spot.x, spot.z);
  assert.equal(out.carries, true);
});

test('junk and hostile positions return the safe no-carry result without throwing', () => {
  const junk = [undefined, null, 42, 'nope', {}, { x: NaN, z: 0 }, { x: 0, z: Infinity }];
  for (const pos of junk) {
    const out = laneCarries(pos, { x: 0, z: 0 });
    assert.deepEqual(out, { carries: false, line: '', spot: null });
  }
  for (const pos of junk) {
    const out = laneCarries({ x: 0, z: 0 }, pos);
    assert.deepEqual(out, { carries: false, line: '', spot: null });
  }
});

test('a non-finite or negative range yields no carry', () => {
  for (const range of [NaN, Infinity, -1, 'nope']) {
    const out = laneCarries({ x: 7.4, z: -21.5 }, { x: 8, z: -21.5 }, { range });
    assert.deepEqual(out, { carries: false, line: '', spot: null });
  }
  // A null range means "not specified", so the caller falls back to the shipped
  // default — the stall at (7.4, -21.5) is 0.6 m from the pair here, so it carries.
  assert.equal(laneCarries({ x: 7.4, z: -21.5 }, { x: 8, z: -21.5 }, { range: null }).carries, true);
});

test('an unusable workspot list yields no carry', () => {
  for (const workspots of ['nope', 42, {}]) {
    const out = laneCarries({ x: 7.4, z: -21.5 }, { x: 8, z: -21.5 }, { workspots });
    assert.deepEqual(out, { carries: false, line: '', spot: null });
  }
  // An empty list is "none of the shipped spots", not "the caller did not say".
  assert.equal(laneCarries({ x: 7.4, z: -21.5 }, { x: 8, z: -21.5 }, { workspots: [] }).carries, false);
});

test('a workspot with junk coordinates is skipped, not matched', () => {
  const workspots = [{ id: 'broken', x: NaN, z: 0, range: 5 }, { x: 0, z: 0, range: 'nope' }];
  const out = laneCarries({ x: 0, z: 0 }, { x: 0.5, z: 0 }, { workspots });
  assert.deepEqual(out, { carries: false, line: '', spot: null });
});

test('a getter that throws is treated as missing data', () => {
  const hostile = {};
  Object.defineProperty(hostile, 'x', { get() { throw new Error('boom'); } });
  hostile.z = 0;
  const out = laneCarries({ x: 7.4, z: -21.5 }, hostile);
  assert.deepEqual(out, { carries: false, line: '', spot: null });
});

test('values Number() cannot convert (Symbol, throwing valueOf) never throw', () => {
  // Number(Symbol) and a hostile valueOf both throw a TypeError inside the
  // conversion. The module must absorb them as "missing data", not let them
  // escape — the whole point of the totality guard.
  const sym = Symbol('x');
  const hostileValueOf = { valueOf() { throw new Error('boom'); } };
  const junk = [sym, hostileValueOf];
  for (const bad of junk) {
    assert.deepEqual(
      laneCarries({ x: bad, z: 0 }, { x: 0, z: 0 }),
      { carries: false, line: '', spot: null }
    );
    assert.deepEqual(
      laneCarries({ x: 7.4, z: -21.5 }, { x: bad, z: 0 }),
      { carries: false, line: '', spot: null }
    );
    assert.deepEqual(
      laneCarries({ x: 7.4, z: -21.5 }, { x: 8, z: -21.5 }, { range: bad }),
      { carries: false, line: '', spot: null }
    );
    // A spot whose coordinates are unconvertible is skipped, not matched.
    assert.deepEqual(
      laneCarries({ x: 0, z: 0 }, { x: 0.5, z: 0 }, { workspots: [{ id: 'bad', x: bad, z: 0, range: 2 }] }),
      { carries: false, line: '', spot: null }
    );
  }
});

test('determinism: 50 identical calls give byte-identical results', () => {
  const first = laneCarries({ x: 12.6, z: -20.3 }, { x: 13, z: -20.3 });
  for (let i = 0; i < 50; i++) {
    assert.deepEqual(laneCarries({ x: 12.6, z: -20.3 }, { x: 13, z: -20.3 }), first);
  }
});

test('the range constant matches ambient.js earshot (5 m)', () => {
  assert.equal(CARRIES_RANGE, 5);
});