import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOUNTAIN_WISH_FLAG, FOUNTAIN_WISH_COST, FOUNTAIN_WISH_LINE,
  FOUNTAIN_WISH_ALREADY_LINE, FOUNTAIN_WISH_BROKE_LINE,
  fountainWishDone, canTossCoin, tossCoin, fountainWishHint
} from '../src/fountainwish.js';
import { createInitialState, MAX_COINS } from '../src/state.js';

const fresh = (coinCount = 3) => {
  const s = createInitialState();
  s.flags.coins = coinCount;
  return s;
};
const hostile = () => new Proxy({}, { get() { throw new Error('boom'); } });

test('the constants are frozen-shape and name the toss', () => {
  assert.equal(FOUNTAIN_WISH_FLAG, 'fountainWish');
  assert.equal(FOUNTAIN_WISH_COST, 1);
  for (const line of [FOUNTAIN_WISH_LINE, FOUNTAIN_WISH_ALREADY_LINE, FOUNTAIN_WISH_BROKE_LINE]) {
    assert.equal(typeof line, 'string');
    assert.ok(line.length > 0);
    assert.doesNotMatch(line, /NaN|undefined|lane/i);
  }
  assert.match(FOUNTAIN_WISH_LINE, /coin/i);
  assert.match(FOUNTAIN_WISH_LINE, /fountain/i);
});

test('a fresh purse can toss: hint, ok and flag all agree', () => {
  const s = fresh();
  assert.equal(fountainWishDone(s), false);
  assert.equal(fountainWishHint(s), 'toss a coin into the fountain');
  assert.deepEqual(canTossCoin(s), { ok: true, reason: '' });
});

test('tossing spends exactly one coin, sets the flag and speaks the line', () => {
  const s = fresh(3);
  const out = tossCoin(s);
  assert.deepEqual(out, { changed: true, message: FOUNTAIN_WISH_LINE });
  assert.equal(s.flags.coins, 2);
  assert.equal(s.flags[FOUNTAIN_WISH_FLAG], true);
  assert.equal(fountainWishDone(s), true);
  assert.equal(fountainWishHint(s), '');
});

test('the toss is one-time: a second attempt changes nothing', () => {
  const s = fresh(5);
  tossCoin(s);
  const again = tossCoin(s);
  assert.deepEqual(again, { changed: false, message: FOUNTAIN_WISH_ALREADY_LINE });
  assert.equal(s.flags.coins, 4);
  assert.deepEqual(canTossCoin(s), { ok: false, reason: FOUNTAIN_WISH_ALREADY_LINE });
});

test('an empty purse is refused and never goes negative', () => {
  const s = fresh(0);
  assert.deepEqual(canTossCoin(s), { ok: false, reason: FOUNTAIN_WISH_BROKE_LINE });
  assert.deepEqual(tossCoin(s), { changed: false, message: FOUNTAIN_WISH_BROKE_LINE });
  assert.equal(s.flags.coins, 0);
  assert.equal(fountainWishDone(s), false);
  assert.equal(fountainWishHint(s), '');
});

test('junk coins are treated as an empty purse', () => {
  for (const bad of [NaN, Infinity, undefined, null, 'x', -4]) {
    const s = fresh(0);
    s.flags.coins = bad;
    assert.equal(canTossCoin(s).ok, false, String(bad));
    const out = tossCoin(s);
    assert.equal(out.changed, false, String(bad));
    assert.ok(!Number.isNaN(s.flags.coins) || Number.isNaN(bad), 'a refusal never writes NaN over the purse');
    assert.equal(s.flags.coins, bad, 'a refusal leaves the purse untouched');
  }
});

test('a frozen flags table refuses before spending, and a locked flag restores the coin', () => {
  const frozen = fresh(4);
  Object.freeze(frozen.flags);
  const refused = tossCoin(frozen);
  assert.equal(refused.changed, false);
  assert.equal(frozen.flags.coins, 4);

  const locked = fresh(4);
  Object.defineProperty(locked.flags, FOUNTAIN_WISH_FLAG, {
    value: false, writable: false, configurable: false, enumerable: true
  });
  assert.equal(fountainWishDone(locked), false);
  const out = tossCoin(locked);
  assert.equal(out.changed, false);
  assert.equal(locked.flags.coins, 4, 'the coin was put back');
  assert.equal(fountainWishDone(locked), false);
});

test('hostile and junk states never throw and return safe values', () => {
  const junk = [hostile(), undefined, null, 42, [], 'flags', { flags: null }, { flags: [] }, { flags: 'x' }];
  for (const s of junk) {
    assert.equal(fountainWishDone(s), false);
    const can = canTossCoin(s);
    assert.equal(can.ok, false);
    assert.equal(typeof can.reason, 'string');
    const out = tossCoin(s);
    assert.equal(out.changed, false);
    assert.equal(typeof out.message, 'string');
    assert.doesNotMatch(out.message, /NaN|undefined/);
    assert.equal(typeof fountainWishHint(s), 'string');
  }
});

test('a purse at the coin ceiling keeps the toss finite', () => {
  const s = fresh(MAX_COINS);
  const out = tossCoin(s);
  assert.equal(out.changed, true);
  assert.equal(s.flags.coins, MAX_COINS - 1);
});

test('done is only true for strict true in the flag table', () => {
  for (const v of [1, 'true', {}, [], null, undefined]) {
    const s = fresh();
    s.flags[FOUNTAIN_WISH_FLAG] = v;
    assert.equal(fountainWishDone(s), false, String(v));
  }
});

test('tossCoin is deterministic on identical fresh states', () => {
  const a = fresh(2);
  const b = fresh(2);
  assert.deepEqual(tossCoin(a), tossCoin(b));
  assert.deepEqual(a.flags, b.flags);
});
