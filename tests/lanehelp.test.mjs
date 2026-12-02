// Unit tests for src/lanehelp.js -- the market lane's one-time "lend a hand".
//
// The module's contract is small and economic: three working places, each helped
// once, ever; the help pays a little standing and never coins; the position
// lookup agrees with the lanecarries workspots about where the props are; and
// junk state or hostile data degrades to a refusal rather than throwing or
// reporting a change that did not happen.
//
// The hostile-input tests deliberately put the player AT a workspot, because a
// position in open ground returns "nothing here" before any state is touched --
// which is exactly how an earlier version of this suite passed while the module
// threw on every junk state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANE_HELP_SPOTS, LANE_HELP_ITEM, LANE_HELP_RANGE, laneHelpFlag, laneHelpSpot,
  laneHelpPoint, laneHelpAt, laneHelpDone, canLendHand, lendHand, spendLaneFavour,
  laneHelpHint
} from '../src/lanehelp.js';
import { LANE_WORKSPOTS } from '../src/lanecarries.js';
import { createInitialState, coins, hasItem, getFlag } from '../src/state.js';
import { reputation, tierName, REPUTATION_MAX, REPUTATION_MIN } from '../src/factions.js';

// The spot point the way the game's own lanecarries module places it.
function spotPoint(id) {
  const spot = LANE_WORKSPOTS.find((candidate) => candidate.id === id);
  assert.ok(spot, `lanecarries exports a ${id} workspot`);
  return { x: spot.x, z: spot.z, range: spot.range };
}

test('three help spots, in walking order, each aligned to a lanecarries workspot', () => {
  assert.deepEqual(LANE_HELP_SPOTS.map((s) => s.id), ['stall', 'crates', 'barrel']);
  for (const help of LANE_HELP_SPOTS) {
    assert.ok(spotPoint(help.id), `${help.id} has a matching lanecarries workspot`);
    assert.ok(help.factionId === 'trade' || help.factionId === 'keepers' || help.factionId === 'watch');
    assert.ok(help.rivals.length >= 1, `${help.id} names the rival it costs`);
    assert.ok(typeof help.line === 'string' && help.line.length > 10, `${help.id} has its own line`);
  }
});

test('laneHelpSpot reads the shipped table by id and refuses junk ids', () => {
  assert.equal(laneHelpSpot('stall').name, 'the stall');
  assert.equal(laneHelpSpot('barrel').name, 'the barrel');
  for (const bad of [null, undefined, 7, '', 'nope', {}, []]) {
    assert.equal(laneHelpSpot(bad), null);
  }
});

test('laneHelpAt finds the stall from its point and returns null from open plaza', () => {
  const stall = spotPoint('stall');
  const at = laneHelpAt({ x: stall.x, z: stall.z });
  assert.equal(at?.id, 'stall');
  assert.equal(at?.x, stall.x);
  assert.equal(at?.z, stall.z);
  assert.equal(laneHelpAt({ x: 0, z: 13 }), null);
});

test('laneHelpAt reaches a little beyond the prop radius but not down the lane', () => {
  const stall = spotPoint('stall');
  // The workspot radius is 1.5; with the default 0.9 slack a player two metres
  // off the stall centre is still "at the stall".
  assert.equal(laneHelpAt({ x: stall.x + 2.0, z: stall.z })?.id, 'stall');
  // Four metres east of the stall is the crates workspot, not the stall: the
  // shipped lane puts the two close enough that their reaches overlap, and the
  // lookup must name the place the player is actually at.
  assert.equal(laneHelpAt({ x: stall.x + 4.0, z: stall.z })?.id, 'crates');
  // Open plaza, well away from every workspot, is plain ground.
  assert.equal(laneHelpAt({ x: 0, z: 13 }), null);
});

test('laneHelpAt answers with the nearer place where two reaches overlap', () => {
  // The stall (7.4, -21.5, reach 2.4) and the barrel (6.9, -24.4, reach 2.3)
  // overlap in the shipped lane. A point inside both must name the prop the
  // player is nearest to, or walking to the barrel would help the stall.
  const point = { x: 7.4, z: -23.5 };
  const toStall = Math.hypot(7.4 - point.x, -21.5 - point.z);
  const toBarrel = Math.hypot(6.9 - point.x, -24.4 - point.z);
  assert.ok(toStall <= 2.4 && toBarrel <= 2.3, 'the probe point is inside both reaches');
  assert.ok(toBarrel < toStall, 'and it is nearer the barrel');
  assert.equal(laneHelpAt(point)?.id, 'barrel');
  // The stall centre still resolves to the stall.
  assert.equal(laneHelpAt({ x: 7.4, z: -21.5 })?.id, 'stall');
});

test('laneHelpAt guards junk and hostile positions without throwing', () => {
  for (const bad of [null, undefined, 7, 'x', {}, { x: NaN, z: 0 }, { x: Infinity, z: 0 }]) {
    assert.equal(laneHelpAt(bad), null);
  }
  const hostile = { get x() { throw new Error('no'); }, z: 0 };
  assert.equal(laneHelpAt(hostile), null);
  assert.doesNotThrow(() => laneHelpAt({ x: Symbol('nope'), z: 0 }));
  assert.equal(laneHelpAt({ x: Symbol('nope'), z: 0 }), null);
});

test('options are guarded: null, a throwing getter and a junk range cannot throw', () => {
  const stall = spotPoint('stall');
  const state = createInitialState();
  for (const options of [null, undefined, 7, 'x', [], {}, { range: null }, { range: NaN }, { range: Symbol('r') }]) {
    assert.doesNotThrow(() => laneHelpAt(stall, options), `${String(options)} must not throw`);
    assert.equal(laneHelpAt(stall, options)?.id, 'stall', 'an unusable range falls back to the default');
  }
  const hostile = { get range() { throw new Error('range'); } };
  assert.doesNotThrow(() => laneHelpAt(stall, hostile));
  assert.equal(laneHelpAt(stall, hostile)?.id, 'stall');
  // A negative slack means "at the prop itself": 1.6 m off the centre is inside
  // the default reach (radius 1.5 + 0.9) but outside the prop's own radius.
  assert.equal(laneHelpAt({ x: stall.x + 1.6, z: stall.z })?.id, 'stall');
  assert.equal(laneHelpAt({ x: stall.x + 1.6, z: stall.z }, { range: -1 }), null);
  assert.doesNotThrow(() => lendHand(state, stall, hostile));
});

test('laneHelpPoint resolves the point from lanecarries, or null when it is gone', () => {
  for (const help of LANE_HELP_SPOTS) {
    const point = laneHelpPoint(help.id);
    const spot = spotPoint(help.id);
    assert.equal(point?.x, spot.x, `${help.id} x comes from lanecarries`);
    assert.equal(point?.z, spot.z, `${help.id} z comes from lanecarries`);
    assert.equal(point?.reach, spot.range + LANE_HELP_RANGE, `${help.id} reach is the prop radius plus slack`);
  }
  for (const bad of [null, undefined, 7, 'nope', {}, []]) {
    assert.equal(laneHelpPoint(bad), null);
  }
});

test('laneHelpFlag names a per-place flag and refuses a non-string id', () => {
  assert.equal(laneHelpFlag('stall'), 'laneHelped_stall');
  for (const bad of [null, undefined, 7, Symbol('s'), {}, []]) {
    assert.doesNotThrow(() => laneHelpFlag(bad));
    assert.equal(laneHelpFlag(bad), null);
  }
  assert.equal(laneHelpFlag(''), null);
});

test('each place is helped once, ever: no flag means not done, the flag means done', () => {
  const state = createInitialState();
  for (const help of LANE_HELP_SPOTS) {
    assert.equal(laneHelpDone(state, help.id), false);
    assert.equal(getFlag(state, laneHelpFlag(help.id)), undefined);
  }
  const stall = spotPoint('stall');
  lendHand(state, stall);
  assert.equal(laneHelpDone(state, 'stall'), true);
  assert.equal(laneHelpDone(state, 'crates'), false, 'helping one place does not help another');
  // No dawn reset exists for this flag: the module has no clear/reset export at
  // all, so nothing can un-help a place without editing state by hand.
});

test('lendHand pays standing, never coins, and reports the place it was lent', () => {
  const state = createInitialState();
  const beforeCoins = coins(state);
  const result = lendHand(state, spotPoint('stall'));
  assert.equal(result.changed, true);
  assert.equal(result.spot, 'stall');
  assert.equal(result.advanceTime, true);
  assert.equal(coins(state), beforeCoins, 'a hand is paid in time, not coins');
  assert.ok(reputation(state, 'trade') > 0, 'the place faction notices');
  assert.ok(reputation(state, 'keepers') < 0, 'the rival notices too');
  assert.match(result.message, /lend a hand at the stall/i);
});

test('a second lendHand at the same place changes nothing and does not pay twice', () => {
  const state = createInitialState();
  lendHand(state, spotPoint('stall'));
  const afterFirst = reputation(state, 'trade');
  const second = lendHand(state, spotPoint('stall'));
  assert.equal(second.changed, false);
  assert.equal(second.advanceTime, false);
  assert.match(second.message, /already helped/i);
  assert.equal(reputation(state, 'trade'), afterFirst);
});

test('canLendHand explains no-place, already-helped and unusable state in whole sentences', () => {
  const state = createInitialState();
  const nowhere = canLendHand(state, { x: 0, z: 13 });
  assert.equal(nowhere.ok, false);
  assert.ok(nowhere.reason.length > 10);
  lendHand(state, spotPoint('stall'));
  const again = canLendHand(state, spotPoint('stall'));
  assert.equal(again.ok, false);
  assert.match(again.reason, /already helped at the stall/);
  const unusable = canLendHand(null, spotPoint('crates'));
  assert.equal(unusable.ok, false);
  assert.match(unusable.reason, /cannot lend a hand right now/);
});

test('the token is added once and spendLaneFavour takes it back quietly', () => {
  const state = createInitialState();
  const first = lendHand(state, spotPoint('crates'));
  assert.equal(first.token, true);
  assert.equal(hasItem(state, LANE_HELP_ITEM), true);
  assert.equal(spendLaneFavour(state), true);
  assert.equal(hasItem(state, LANE_HELP_ITEM), false);
  assert.equal(spendLaneFavour(state), false, 'spending what you do not carry is a no-op');
  for (const bad of [null, undefined, 7, 'x', [], {}, { flags: {}, inventory: null }]) {
    assert.doesNotThrow(() => spendLaneFavour(bad), `${String(bad)} must not throw`);
    assert.equal(spendLaneFavour(bad), false);
  }
  // A different place can still be helped after the token is spent; only the
  // place itself is used up.
  const second = lendHand(state, spotPoint('barrel'));
  assert.equal(second.changed, true);
  assert.equal(second.token, true);
});

test('lendHand never throws and never pays on junk state at a workspot', () => {
  const stall = spotPoint('stall');
  for (const bad of [null, undefined, 7, 'state', [], {}, { flags: [] }, { flags: {}, inventory: null }]) {
    assert.doesNotThrow(() => lendHand(bad, stall), `${String(bad)} must not throw`);
    const result = lendHand(bad, stall);
    assert.equal(result.changed, false);
    assert.equal(result.advanceTime, false);
    assert.ok(result.message.length > 0, 'a refusal still says something');
  }
  // A throwing flags getter and a Proxy that throws on get are the hostile
  // shapes a corrupt save or a bug report could produce.
  const throwingFlags = { inventory: [], get flags() { throw new Error('flags'); } };
  assert.doesNotThrow(() => lendHand(throwingFlags, stall));
  assert.equal(lendHand(throwingFlags, stall).changed, false);
  const proxy = new Proxy({}, { get() { throw new Error('get'); } });
  assert.doesNotThrow(() => lendHand(proxy, stall));
  assert.equal(lendHand(proxy, stall).changed, false);
  const state = createInitialState();
  assert.doesNotThrow(() => lendHand(state, { x: NaN, z: NaN }));
  assert.equal(lendHand(state, { x: NaN, z: NaN }).changed, false);
});

test('laneHelpDone is false for unusable state or ids rather than throwing', () => {
  for (const bad of [null, undefined, 7, 'x', []]) {
    assert.equal(laneHelpDone(bad, 'stall'), false);
  }
  const state = createInitialState();
  for (const badId of [null, undefined, 7, Symbol('s'), {}, []]) {
    assert.doesNotThrow(() => laneHelpDone(state, badId), `${String(badId)} must not throw`);
    assert.equal(laneHelpDone(state, badId), false);
  }
  const throwing = { inventory: [], get flags() { throw new Error('flags'); } };
  assert.doesNotThrow(() => laneHelpDone(throwing, 'stall'));
  assert.equal(laneHelpDone(throwing, 'stall'), false);
});

test('all three places can be helped, in any order, for standing each time', () => {
  const state = createInitialState();
  const order = ['barrel', 'stall', 'crates'];
  const tradeBefore = reputation(state, 'trade');
  const keepersBefore = reputation(state, 'keepers');
  for (const id of order) {
    const result = lendHand(state, spotPoint(id));
    assert.equal(result.changed, true, `${id} can be helped`);
  }
  // The barrel helps the Keepers and costs the Market; stall and crates do the
  // reverse. Helping all three therefore nets +3 Market (+2 +2 -1) and an even
  // zero Keepers (+2 -1 -1).
  assert.equal(reputation(state, 'trade') - tradeBefore, 3);
  assert.equal(reputation(state, 'keepers') - keepersBefore, 0);
  assert.match(tierName(reputation(state, 'trade')), /\w/);
  // The barrel on its own does move the Keepers, so the zero above is a sum and
  // not a reaction that never fires.
  const solo = createInitialState();
  const keepersSolo = reputation(solo, 'keepers');
  lendHand(solo, spotPoint('barrel'));
  assert.ok(reputation(solo, 'keepers') > keepersSolo);
});

test('at the reputation cap the help is refused instead of spending the place', () => {
  const state = createInitialState();
  const stall = spotPoint('stall');
  state.reputation.trade = REPUTATION_MAX;
  const before = { ...state.reputation };
  const allowed = canLendHand(state, stall);
  assert.equal(allowed.ok, false);
  assert.match(allowed.reason, /could not think better/i);
  const result = lendHand(state, stall);
  assert.equal(result.changed, false);
  assert.equal(result.advanceTime, false, 'no stretch of the day is spent for nothing');
  assert.equal(laneHelpDone(state, 'stall'), false, 'the one-time place is not consumed');
  assert.equal(hasItem(state, LANE_HELP_ITEM), false, 'and no token is minted');
  assert.deepEqual(state.reputation, before);
});

test('a rival already at the floor does not stop the help being paid', () => {
  // Trade at neutral, Keepers already at the floor: the rival reaction applies
  // nothing, but the help itself still moves Trade, so it is a real change and
  // must not be refused. Only a payment that moves nothing at all is refused.
  const state = createInitialState();
  state.reputation.keepers = REPUTATION_MIN;
  const tradeBefore = reputation(state, 'trade');
  const result = lendHand(state, spotPoint('stall'));
  assert.equal(result.changed, true);
  assert.ok(reputation(state, 'trade') > tradeBefore);
  assert.equal(reputation(state, 'keepers'), REPUTATION_MIN);
});

test('laneHelpHint names the action, then the place once it is used up', () => {
  const state = createInitialState();
  const stall = spotPoint('stall');
  assert.equal(laneHelpHint(state, stall), 'lend a hand at the stall');
  assert.equal(laneHelpHint(state, { x: 0, z: 13 }), '', 'open ground offers nothing');
  lendHand(state, stall);
  assert.equal(laneHelpHint(state, stall), 'the stall — already helped');
  // Junk state must not make the prompt a lie: there is no honest action to
  // offer, so the prompt is empty rather than naming one that would refuse.
  assert.equal(laneHelpHint(null, stall), '');
  assert.equal(laneHelpHint({}, stall), '');
  assert.equal(laneHelpHint(state, { x: Symbol('no'), z: 0 }), '');
});

test('determinism: the same calls from a fresh state produce identical messages', () => {
  const run = () => {
    const state = createInitialState();
    const messages = LANE_HELP_SPOTS.map((help) => lendHand(state, spotPoint(help.id)).message);
    return { messages, trade: reputation(state, 'trade'), keepers: reputation(state, 'keepers') };
  };
  assert.deepEqual(run(), run());
});
