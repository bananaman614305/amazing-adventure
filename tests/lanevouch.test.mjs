// Unit tests for src/lanevouch.js -- the consumer for the lane favour.
//
// The module's contract is a trade, and every hostile case here guards the same
// kind of failure: a trade that took one side and not the other. The cord (the
// token) must never leave the pack without the Market standing being paid, the
// standing must never be paid twice, and Wren must never be able to "vouch" from
// a state she cannot safely write. A suite that puts junk state in front of the
// action and gets `{changed:false}` back because the checks refused early would
// pass while the payment path threw, so the junk-state cases below deliberately
// carry the token where a token is possible, and the rollback cases reach the
// payment and then break the step after it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANE_VOUCH_REWARD, LANE_VOUCH_FLAG, LANE_VOUCH_WARM_FLOOR,
  canVouchForYou, vouchReached, wrenVouchesForYou
} from '../src/lanevouch.js';
import {
  createInitialState, addItem, hasItem, coins, getFlag
} from '../src/state.js';
import { LANE_HELP_SPOTS, lendHand } from '../src/lanehelp.js';
import { LANE_WORKSPOTS } from '../src/lanecarries.js';
import { reputation, tierFor, REPUTATION_MAX, FACTIONS } from '../src/factions.js';

/** A fresh state carrying the cord, the way the lane hands it out. */
function withFavour() {
  const state = createInitialState();
  addItem(state, 'lane_favour');
  return state;
}

/** Snapshot the parts of a state a vouch may move. */
function snapshot(state) {
  return {
    inventory: [...state.inventory],
    keepers: reputation(state, 'keepers'),
    trade: reputation(state, 'trade'),
    watch: reputation(state, 'watch'),
    coins: coins(state),
    flags: { ...state.flags },
    memory: JSON.parse(JSON.stringify(state.memory || {}))
  };
}

test('the reward is a modest, one-way Market gain with no rivals', () => {
  assert.equal(LANE_VOUCH_REWARD.factionId, 'trade');
  assert.ok(Object.hasOwn(FACTIONS, LANE_VOUCH_REWARD.factionId));
  assert.ok(Number.isFinite(LANE_VOUCH_REWARD.delta) && LANE_VOUCH_REWARD.delta > 0);
  assert.equal(LANE_VOUCH_REWARD.rivals, undefined, 'Wren’s word costs no other faction');
  // The floor is the ledger gate, so the token can always open what it promises.
  assert.equal(LANE_VOUCH_WARM_FLOOR, 25);
  assert.equal(tierFor(LANE_VOUCH_WARM_FLOOR).id, 'warm');
});

test('the cord can be earned through the real lane-help path and then spent', () => {
  const state = createInitialState();
  const spot = LANE_WORKSPOTS.find((candidate) => candidate.id === 'stall');
  const lent = lendHand(state, { x: spot.x, z: spot.z });
  assert.equal(lent.changed, true, `lending a hand failed: ${lent.message}`);
  assert.equal(hasItem(state, 'lane_favour'), true, 'the hand leaves the cord');

  const check = canVouchForYou(state);
  assert.equal(check.ok, true, check.reason);
  const before = snapshot(state);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, true, result.message);
  assert.equal(result.topic, 'lane_vouched');
  assert.equal(result.opinion, 1);
  assert.equal(result.advanceTime, undefined, 'a word does not cost a stretch of the day');

  const after = snapshot(state);
  assert.equal(hasItem(state, 'lane_favour'), false, 'the cord is spent');
  // The lane hand pays Trade +2 from zero, so the flat reward would leave the
  // player at 7 — just short of Wren's own Warm gate. The token promises a
  // favour and must deliver it, so the floor takes the score to 25 instead.
  assert.equal(after.trade, Math.min(REPUTATION_MAX,
    Math.max(before.trade + LANE_VOUCH_REWARD.delta, LANE_VOUCH_WARM_FLOOR)));
  assert.equal(tierFor(after.trade).id, 'warm', 'the cord opens the gate it promised');
  assert.equal(after.keepers, before.keepers, 'the Keepers are not slighted');
  assert.equal(after.watch, before.watch, 'the Watch is not slighted');
  assert.equal(after.coins, before.coins, 'no coins change hands');
  assert.equal(getFlag(state, LANE_VOUCH_FLAG), true, 'Wren remembers that she spoke');
  assert.equal(vouchReached(state), true);
});

test('the vouch lifts the Market to the ledger gate when the flat gain would not', () => {
  const state = withFavour();
  state.reputation.trade = 10;
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, true, result.message);
  assert.equal(reputation(state, 'trade'), 25, 'the floor from LEDGER_MIN_TIER is applied');
  assert.equal(tierFor(reputation(state, 'trade')).id, 'warm');
  assert.match(result.message, /deal with you now/);
});

test('a vouch above the floor is worth exactly the reward', () => {
  const state = withFavour();
  state.reputation.trade = 40;
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, true, result.message);
  assert.equal(reputation(state, 'trade'), 45);
});

test('without the cord nothing changes and the refusal names what is missing', () => {
  const state = createInitialState();
  const before = snapshot(state);
  const check = canVouchForYou(state);
  assert.equal(check.ok, false);
  assert.match(check.reason, /no lane favour/i);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, false);
  assert.ok(typeof result.message === 'string' && result.message.length > 10);
  assert.deepEqual(snapshot(state), before);
});

test('one vouch per game: a second changes nothing and pays nothing', () => {
  const state = withFavour();
  assert.equal(wrenVouchesForYou(state).changed, true);
  const before = snapshot(state);
  const again = wrenVouchesForYou(state);
  assert.equal(again.changed, false);
  assert.match(again.message, /already spoken/i);
  assert.deepEqual(snapshot(state), before);
});

test('at the reputation ceiling the vouch is refused and the cord stays in the pack', () => {
  const state = withFavour();
  state.reputation.trade = REPUTATION_MAX;
  const check = canVouchForYou(state);
  assert.equal(check.ok, false);
  const before = snapshot(state);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, false);
  assert.equal(hasItem(state, 'lane_favour'), true, 'a place is never consumed for no payment');
  assert.deepEqual(snapshot(state), before);
});

test('a flag that cannot be written refuses the vouch and rolls the score back', () => {
  const state = withFavour();
  Object.defineProperty(state.flags, LANE_VOUCH_FLAG, {
    value: undefined, writable: false, configurable: false, enumerable: false
  });
  const before = snapshot(state);
  assert.equal(canVouchForYou(state).ok, false);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, false);
  assert.deepEqual(snapshot(state), before);
  assert.equal(hasItem(state, 'lane_favour'), true);
});

test('a Proxy flags table that lies about its descriptor still cannot pay unrecorded', () => {
  const state = withFavour();
  state.flags = new Proxy(state.flags, {
    set() { throw new Error('nope'); },
    getOwnPropertyDescriptor() { return { value: undefined, writable: true, configurable: true }; }
  });
  const before = snapshot(state);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, false);
  assert.equal(reputation(state, 'trade'), before.trade, 'the score is put back');
  // restoreToken re-adds the cord, which was never removed on this path; the
  // item must not be duplicated.
  assert.equal(state.inventory.filter((id) => id === 'lane_favour').length, 1);
});

test('an inventory that refuses the spend puts the score and the flag back', () => {
  const state = withFavour();
  // Freeze the inventory so spendLaneFavour cannot splice it out. removeItem on
  // a frozen array throws in strict mode, which is exactly the mid-payment
  // failure this test wants.
  Object.freeze(state.inventory);
  const before = snapshot(state);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, false);
  assert.equal(reputation(state, 'trade'), before.trade, 'the score is put back');
  assert.equal(getFlag(state, LANE_VOUCH_FLAG), false, 'the flag is cleared');
  assert.equal(state.inventory.includes('lane_favour'), true, 'the cord never left');
});

test('an inventory whose includes() throws is a refusal, not a throw', () => {
  // The totality header promises no junk state can take either export down. The
  // pack is the one part state.js reads without a guard, so this module reads it
  // itself; a Proxy that throws from includes is the case that used to escape.
  const state = withFavour();
  const real = state.inventory;
  state.inventory = new Proxy(real, {
    get(target, key) {
      if (key === 'includes') return () => { throw new Error('hostile includes'); };
      return target[key];
    }
  });
  const before = snapshot(state);
  assert.doesNotThrow(() => canVouchForYou(state));
  const check = canVouchForYou(state);
  assert.equal(check.ok, false);
  assert.match(check.reason, /no lane favour/i);
  const result = wrenVouchesForYou(state);
  assert.equal(result.changed, false);
  assert.equal(typeof result.message, 'string');
  assert.equal(reputation(state, 'trade'), before.trade, 'nothing was paid');
  assert.notEqual(getFlag(state, LANE_VOUCH_FLAG), true, 'nothing was recorded');
});

test('a throwing reputation getter makes neither export throw', () => {
  const state = withFavour();
  state.reputation = new Proxy(state.reputation, {
    get() { throw new Error('hostile'); }
  });
  assert.doesNotThrow(() => vouchReached(state));
  const check = canVouchForYou(state);
  assert.equal(check.ok, false);
  assert.equal(typeof check.reason, 'string');
  assert.doesNotThrow(() => wrenVouchesForYou(state));
});

test('junk state is total: no throws, no NaN, and an honest refusal', () => {
  const junk = [undefined, null, 0, 'x', true, {}, [], Object.freeze(createInitialState())];
  for (const state of junk) {
    const check = canVouchForYou(state);
    assert.equal(typeof check, 'object');
    assert.equal(typeof check.ok, 'boolean');
    assert.equal(typeof check.reason, 'string');
    assert.equal(vouchReached(state), false);
    const result = wrenVouchesForYou(state);
    assert.equal(result.changed, false);
    assert.equal(typeof result.message, 'string');
    assert.ok(result.message.length > 0);
    assert.doesNotMatch(result.message, /NaN|undefined/);
  }
  // A state whose parts are the wrong shape must be refused, not half-written.
  const broken = createInitialState();
  broken.flags = null;
  addItem(broken, 'lane_favour');
  assert.equal(canVouchForYou(broken).ok, false);
  assert.equal(wrenVouchesForYou(broken).changed, false);
  const arrayInventory = createInitialState();
  arrayInventory.inventory = 'lane_favour';
  assert.equal(canVouchForYou(arrayInventory).ok, false);
});

test('determinism: two identical runs produce identical messages and scores', () => {
  const one = withFavour();
  const two = withFavour();
  const first = wrenVouchesForYou(one);
  const second = wrenVouchesForYou(two);
  assert.equal(first.message, second.message);
  assert.deepEqual(snapshot(one), snapshot(two));
});

test('the module is pure: no clock, DOM or Math.random in its executable source', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../src/lanevouch.js', import.meta.url), 'utf8');
  // Strip comments before scanning: the header may *mention* the forbidden
  // things (it must, to explain the purity contract) without doing them.
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  assert.doesNotMatch(code, /Math\.random/);
  assert.doesNotMatch(code, /Date\.now/);
  assert.doesNotMatch(code, /document\./);
  assert.doesNotMatch(code, /window\./);
  assert.doesNotMatch(code, /from 'three/);
});
