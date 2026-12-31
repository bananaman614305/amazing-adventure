// Unit tests for src/buntingrepair.js -- the one-time use of Oswin's rope.
//
// The contract: the rope is spent once, only standing under the middle strand,
// only when carried; the flag remembers the knot; the reward is the line spoken
// and nothing in any table; and junk state or hostile flags degrade to a refusal
// without costing the player their rope.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUNTING_REPAIR_ITEM, BUNTING_REPAIR_FLAG, BUNTING_REPAIR_LINE,
  buntingRepairPoint, buntingRepairAt, buntingRepairDone,
  canHitchRope, hitchRope, buntingRepairHint
} from '../src/buntingrepair.js';
import { LANE_BUNTING_SPOTS } from '../src/lanecarries.js';
import { createInitialState, hasItem, getFlag, coins } from '../src/state.js';
import { reputation } from '../src/factions.js';

function withRope() {
  const state = createInitialState();
  state.inventory.push(BUNTING_REPAIR_ITEM);
  return state;
}

const HERE = () => buntingRepairPoint();

test('the point resolves from the lanecarries mid strand, with no slack', () => {
  const spot = LANE_BUNTING_SPOTS.find((candidate) => candidate.id === 'bunting-mid');
  assert.ok(spot);
  const point = buntingRepairPoint();
  assert.deepEqual(point, { x: spot.x, z: spot.z, reach: spot.range });
});

test('buntingRepairAt answers only within the strand reach', () => {
  const point = HERE();
  assert.ok(buntingRepairAt({ x: point.x, z: point.z }));
  assert.ok(buntingRepairAt({ x: point.x + point.reach - 0.01, z: point.z }));
  assert.equal(buntingRepairAt({ x: point.x + point.reach + 0.01, z: point.z }), null);
  assert.equal(buntingRepairAt({ x: 0, z: 13 }), null);
});

test('buntingRepairAt is total on junk and hostile input', () => {
  for (const junk of [null, undefined, 3, 'here', [], true]) {
    assert.equal(buntingRepairAt(junk), null);
  }
  assert.equal(buntingRepairAt({ x: NaN, z: 0 }), null);
  assert.equal(buntingRepairAt({ x: Infinity, z: -21.6 }), null);
  assert.equal(buntingRepairAt({ get x() { throw new Error('boom'); }, z: -21.6 }), null);
  assert.equal(buntingRepairAt({ x: Symbol('x'), z: -21.6 }), null);
});

test('the point-shaped answer carries the spot and the distance', () => {
  const point = HERE();
  const at = buntingRepairAt({ x: point.x + 0.5, z: point.z });
  assert.equal(at.x, point.x);
  assert.equal(at.z, point.z);
  assert.equal(at.radius, point.reach);
  assert.ok(Math.abs(at.distance - 0.5) < 1e-9);
});

test('done is false on a fresh state and reads only a strict true flag', () => {
  const state = createInitialState();
  assert.equal(buntingRepairDone(state), false);
  state.flags[BUNTING_REPAIR_FLAG] = 1;
  assert.equal(buntingRepairDone(state), false);
  state.flags[BUNTING_REPAIR_FLAG] = true;
  assert.equal(buntingRepairDone(state), true);
  assert.equal(buntingRepairDone(null), false);
  assert.equal(buntingRepairDone({ get flags() { throw new Error('boom'); } }), false);
});

test('canHitchRope refuses off the strand first, whatever the state', () => {
  const r = canHitchRope(withRope(), { x: 0, z: 13 });
  assert.deepEqual(r, { ok: false, reason: 'There is nothing here to mend.' });
  assert.equal(canHitchRope(null, { x: 0, z: 13 }).reason, 'There is nothing here to mend.');
});

test('canHitchRope refuses an unusable state under the strand', () => {
  for (const junk of [null, undefined, 4, 'x', [], {}, { flags: {}, inventory: 'no' }]) {
    assert.equal(canHitchRope(junk, HERE()).reason, 'You cannot mend the bunting right now.');
  }
  assert.equal(canHitchRope({ get flags() { throw new Error('boom'); }, inventory: [] }, HERE()).reason, 'You cannot mend the bunting right now.');
});

test('canHitchRope refuses without the rope and allows with it', () => {
  const bare = createInitialState();
  assert.deepEqual(canHitchRope(bare, HERE()), { ok: false, reason: 'You have no rope to string with.' });
  assert.deepEqual(canHitchRope(withRope(), HERE()), { ok: true, reason: '' });
});

test('canHitchRope refuses a strand already hitched, even with a rope', () => {
  const state = withRope();
  state.flags[BUNTING_REPAIR_FLAG] = true;
  assert.deepEqual(canHitchRope(state, HERE()), { ok: false, reason: 'The bunting already hangs taut.' });
});

test('canHitchRope refuses a frozen flags table before the rope is touched', () => {
  const state = withRope();
  Object.freeze(state.flags);
  assert.equal(canHitchRope(state, HERE()).reason, 'You cannot mend the bunting right now.');
  const r = hitchRope(state, HERE());
  assert.equal(r.changed, false);
  assert.equal(hasItem(state, BUNTING_REPAIR_ITEM), true);
});

test('hitchRope spends the rope once, sets the flag and speaks the line', () => {
  const state = withRope();
  const before = { coins: coins(state), trade: reputation(state, 'trade'), keepers: reputation(state, 'keepers'), watch: reputation(state, 'watch') };
  const r = hitchRope(state, HERE());
  assert.deepEqual(r, { changed: true, message: BUNTING_REPAIR_LINE });
  assert.equal(hasItem(state, BUNTING_REPAIR_ITEM), false);
  assert.equal(getFlag(state, BUNTING_REPAIR_FLAG), true);
  assert.equal(buntingRepairDone(state), true);
  // No economy side effects: the reward is the visible strand and the line.
  assert.deepEqual({ coins: coins(state), trade: reputation(state, 'trade'), keepers: reputation(state, 'keepers'), watch: reputation(state, 'watch') }, before);
  assert.equal(state.quests.toll?.status, createInitialState().quests.toll?.status);
});

test('a second hitchRope refuses and changes nothing', () => {
  const state = withRope();
  state.inventory.push('lantern_oil');
  assert.equal(hitchRope(state, HERE()).changed, true);
  const again = hitchRope(state, HERE());
  assert.deepEqual(again, { changed: false, message: 'The bunting already hangs taut.' });
  assert.deepEqual(state.inventory, ['lantern_oil']);
  assert.equal(getFlag(state, BUNTING_REPAIR_FLAG), true);
});

test('hitchRope refuses off the strand without touching the rope', () => {
  const state = withRope();
  const r = hitchRope(state, { x: 7.4, z: -21.5 });
  assert.deepEqual(r, { changed: false, message: 'There is nothing here to mend.' });
  assert.equal(hasItem(state, BUNTING_REPAIR_ITEM), true);
  assert.notEqual(getFlag(state, BUNTING_REPAIR_FLAG), true);
});

test('hitchRope refuses with junk positions without throwing', () => {
  const state = withRope();
  for (const junk of [null, undefined, NaN, { x: NaN, z: NaN }, { get x() { throw new Error('boom'); }, z: 0 }]) {
    const r = hitchRope(state, junk);
    assert.equal(r.changed, false);
  }
  assert.equal(hasItem(state, BUNTING_REPAIR_ITEM), true);
});

test('hitchRope restores the rope when the flag write does not stick', () => {
  // A Proxy that passes the descriptor probe but throws on set: the probe
  // cannot see this one, so hitchRope has to catch the failure itself.
  const state = withRope();
  const backing = state.flags;
  state.flags = new Proxy(backing, {
    get(target, key) { return target[key]; },
    getOwnPropertyDescriptor(target, key) {
      return Object.getOwnPropertyDescriptor(target, key) || { configurable: true, writable: true, enumerable: true, value: undefined };
    },
    set() { throw new Error('nope'); }
  });
  const r = hitchRope(state, HERE());
  assert.deepEqual(r, { changed: false, message: 'The knot did not hold, and nothing changed.' });
  assert.equal(hasItem(state, BUNTING_REPAIR_ITEM), true);
  assert.equal(buntingRepairDone(state), false);
});

test('hitchRope does not treat a flag that silently failed to write as success', () => {
  const state = withRope();
  const backing = {};
  state.flags = new Proxy(backing, {
    get(target, key) { return target[key]; },
    set() { return true; }, // claims success, stores nothing
    getOwnPropertyDescriptor() { return { configurable: true, writable: true, enumerable: true, value: undefined }; }
  });
  const r = hitchRope(state, HERE());
  assert.equal(r.changed, false);
  assert.equal(hasItem(state, BUNTING_REPAIR_ITEM), true);
});

test('hint is the action only when all four conditions hold', () => {
  const state = withRope();
  assert.equal(buntingRepairHint(state, HERE()), 'string a fresh rope across the bunting');
  assert.equal(buntingRepairHint(state, { x: 0, z: 13 }), '');
  assert.equal(buntingRepairHint(createInitialState(), HERE()), '');
  assert.equal(buntingRepairHint(null, HERE()), '');
  assert.equal(buntingRepairHint({ flags: {}, inventory: 'no' }, HERE()), '');
  hitchRope(state, HERE());
  assert.equal(buntingRepairHint(state, HERE()), '');
});

test('the hint disappears the moment the knot is tied', () => {
  const state = withRope();
  assert.notEqual(buntingRepairHint(state, HERE()), '');
  assert.equal(hitchRope(state, HERE()).changed, true);
  assert.equal(canHitchRope(state, HERE()).ok, false);
  assert.equal(buntingRepairHint(state, HERE()), '');
});

test('the flag name and item are stable strings', () => {
  assert.equal(BUNTING_REPAIR_ITEM, 'rope');
  assert.equal(BUNTING_REPAIR_FLAG, 'laneBuntingHitched');
  assert.equal(typeof BUNTING_REPAIR_LINE, 'string');
  assert.ok(BUNTING_REPAIR_LINE.length > 0);
});
