import test from 'node:test';
import assert from 'node:assert/strict';
import {
  keyPickupAnnouncement,
  pickupAnnouncement,
  pickupToastPair
} from '../src/pickupannounce.js';

const FALLBACK = 'The brass key is in your pack.';
const TOAST = 'Found the Brass Key.';

test('keyPickupAnnouncement returns a real message unchanged', () => {
  assert.equal(keyPickupAnnouncement(TOAST), TOAST);
  assert.equal(keyPickupAnnouncement('You found the brass key in the grass.'), 'You found the brass key in the grass.');
});

test('keyPickupAnnouncement trims leading and trailing whitespace', () => {
  assert.equal(keyPickupAnnouncement('  Found the Brass Key.\n'), TOAST);
  assert.equal(keyPickupAnnouncement('\tThe key is yours.  '), 'The key is yours.');
});

test('keyPickupAnnouncement falls back for blank and whitespace-only strings', () => {
  assert.equal(keyPickupAnnouncement(''), FALLBACK);
  assert.equal(keyPickupAnnouncement('   '), FALLBACK);
  assert.equal(keyPickupAnnouncement('\n\t '), FALLBACK);
});

test('keyPickupAnnouncement falls back for every non-string input', () => {
  for (const bad of [null, undefined, 0, 1, NaN, Infinity, true, false, Symbol('key'), {}, [], () => {}]) {
    assert.equal(keyPickupAnnouncement(bad), FALLBACK);
  }
});

test('pickupAnnouncement dispatches key to keyPickupAnnouncement', () => {
  assert.equal(pickupAnnouncement('key', { message: TOAST }), TOAST);
  assert.equal(pickupAnnouncement('key', { message: '  A key. ' }), 'A key.');
  assert.equal(pickupAnnouncement('key', {}), FALLBACK);
});

test('pickupAnnouncement returns "" for unknown kinds', () => {
  for (const kind of ['ledger', 'nope', '', undefined, null, 0, Symbol('kind')]) {
    assert.equal(pickupAnnouncement(kind, { message: TOAST }), '');
  }
});

test('pickupAnnouncement coerces malformed payloads to an empty object', () => {
  for (const payload of [null, undefined, 0, 1, 'x', true, false, NaN, Symbol('p'), () => {}]) {
    assert.equal(pickupAnnouncement('key', payload), FALLBACK);
  }
  assert.equal(pickupAnnouncement('key', []), FALLBACK);
});

test('pickupAnnouncement never throws on bad payloads or kinds', () => {
  const bads = [null, undefined, 0, 'x', true, Symbol('p'), NaN];
  for (const kind of bads) {
    for (const payload of bads) {
      assert.doesNotThrow(() => pickupAnnouncement(kind, payload));
    }
  }
  const hostile = { get message() { throw new Error('no message'); } };
  assert.equal(pickupAnnouncement('key', hostile), FALLBACK);
});

test('pickupToastPair pins the exact key toast and its spoken sentence', () => {
  assert.deepEqual(pickupToastPair('key', { message: TOAST }), { toast: TOAST, spoken: TOAST });
  assert.deepEqual(pickupToastPair('key', {}), { toast: TOAST, spoken: FALLBACK });
});

test('pickupToastPair returns an empty pair for unknown kinds', () => {
  for (const kind of ['ledger', 'nope', undefined, null, 0, Symbol('k')]) {
    assert.deepEqual(pickupToastPair(kind, { message: TOAST }), { toast: '', spoken: '' });
  }
});

test('pickupToastPair is total on malformed payloads', () => {
  for (const payload of [null, undefined, 0, 'x', true, Symbol('p')]) {
    assert.doesNotThrow(() => pickupToastPair('key', payload));
    const pair = pickupToastPair('key', payload);
    assert.equal(pair.toast, TOAST);
    assert.equal(pair.spoken, FALLBACK);
  }
});

test('pair consistency: spoken always matches pickupAnnouncement', () => {
  for (const payload of [{ message: TOAST }, { message: '  Hello. ' }, {}, null, undefined, 0, 'x', true, Symbol('p')]) {
    const pair = pickupToastPair('key', payload);
    assert.equal(pair.spoken, pickupAnnouncement('key', payload));
    assert.equal(pair.spoken, keyPickupAnnouncement(payload?.message));
  }
});

test('determinism: identical inputs produce identical outputs', () => {
  assert.equal(keyPickupAnnouncement(TOAST), keyPickupAnnouncement(TOAST));
  assert.equal(pickupAnnouncement('key', { message: TOAST }), pickupAnnouncement('key', { message: TOAST }));
  assert.deepEqual(pickupToastPair('key', { message: TOAST }), pickupToastPair('key', { message: TOAST }));
});

test('no output contains the strings NaN, undefined or null', () => {
  const bads = [null, undefined, 0, NaN, Infinity, 'x', true, Symbol('p'), {}, []];
  const outputs = [];
  for (const bad of bads) {
    outputs.push(keyPickupAnnouncement(bad));
    for (const kind of ['key', 'nope', bad]) {
      outputs.push(pickupAnnouncement(kind, bad));
      const pair = pickupToastPair(kind, bad);
      outputs.push(pair.toast, pair.spoken);
    }
  }
  for (const output of outputs) {
    assert.equal(typeof output, 'string');
    for (const forbidden of ['NaN', 'undefined', 'null']) {
      assert.ok(!output.includes(forbidden), `${forbidden} found in ${JSON.stringify(output)}`);
    }
  }
});
