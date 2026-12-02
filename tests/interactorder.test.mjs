// The interactable ordering rule: a one-shot pickup outranks a repeatable
// action, and everything else stays nearest-first.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONE_SHOT_KINDS,
  interactPriority,
  orderInteractables
} from '../src/interactorder.js';

const entry = (kind, distance, extra = {}) => ({ kind, distance, label: `${kind} at ${distance}`, ...extra });

test('ONE_SHOT_KINDS is frozen and names only the saved world pickups', () => {
  assert.ok(Object.isFrozen(ONE_SHOT_KINDS));
  assert.deepEqual([...ONE_SHOT_KINDS], ['key', 'ledger']);
});

test('interactPriority ranks the two pickups above everything and is total', () => {
  assert.equal(interactPriority('key'), 0);
  assert.equal(interactPriority('ledger'), 0);
  for (const kind of ['npc', 'lend', 'lanterns', 'wicks', 'gate', 'notice', 'bench', 'jobboard', 'unknown']) {
    assert.equal(interactPriority(kind), 1, kind);
  }
  for (const junk of [undefined, null, '', 0, 42, true, {}, [], 'KEY', ' ledger']) {
    assert.equal(interactPriority(junk), 1, String(junk));
  }
});

test('a pickup outranks a nearer repeatable action (the Round 169 regression)', () => {
  // The measured positions from the lane: the barrel was 1.063 m away and the
  // ledger nook 1.400 m, so a distance-only sort named the barrel.
  const ordered = orderInteractables([
    entry('lend', 1.063),
    entry('ledger', 1.4)
  ]);
  assert.deepEqual(ordered.map((e) => e.kind), ['ledger', 'lend']);
});

test('the key pickup outranks even a much nearer NPC', () => {
  const ordered = orderInteractables([
    entry('npc', 0.2),
    entry('key', 2.5)
  ]);
  assert.deepEqual(ordered.map((e) => e.kind), ['key', 'npc']);
});

test('repeatable actions stay nearest-first among themselves', () => {
  const ordered = orderInteractables([
    entry('notice', 1.9),
    entry('bench', 1.1),
    entry('npc', 2.2),
    entry('lend', 0.9)
  ]);
  assert.deepEqual(ordered.map((e) => e.kind), ['lend', 'bench', 'notice', 'npc']);
});

test('two pickups keep the caller order when the distances tie', () => {
  const ordered = orderInteractables([entry('ledger', 1.4), entry('key', 1.4)]);
  assert.deepEqual(ordered.map((e) => e.kind), ['ledger', 'key']);
});

test('ties between different kinds keep the caller order rather than sorting on kind', () => {
  const ordered = orderInteractables([entry('npc', 1.0), entry('bench', 1.0), entry('ledger', 1.0)]);
  assert.deepEqual(ordered.map((e) => e.kind), ['ledger', 'npc', 'bench']);
});

test('an entry without a usable distance sorts last but is never dropped', () => {
  const ordered = orderInteractables([
    entry('bench', undefined),
    entry('notice', 3),
    entry('gate', 'not a number')
  ]);
  assert.equal(ordered.length, 3);
  assert.deepEqual(ordered.map((e) => e.kind), ['notice', 'bench', 'gate']);
});

test('a negative or NaN distance is not treated as nearer than the player', () => {
  const ordered = orderInteractables([entry('bench', -5), entry('notice', 0.5), entry('gate', NaN)]);
  assert.deepEqual(ordered.map((e) => e.kind), ['notice', 'bench', 'gate']);
});

test('a one-shot pickup with an unusable distance still outranks a repeatable one', () => {
  const ordered = orderInteractables([entry('lend', 0.1), entry('ledger', Infinity)]);
  assert.deepEqual(ordered.map((e) => e.kind), ['ledger', 'lend']);
});

test('orderInteractables returns a new array and leaves the input untouched', () => {
  const list = [entry('lend', 1.06), entry('ledger', 1.4)];
  const snapshot = list.map((e) => e.label);
  const ordered = orderInteractables(list);
  assert.notEqual(ordered, list);
  assert.deepEqual(list.map((e) => e.label), snapshot);
  assert.equal(list[0].kind, 'lend');
});

test('malformed containers yield an empty array instead of throwing', () => {
  for (const junk of [null, undefined, {}, 'x', 7, true]) {
    const ordered = orderInteractables(junk);
    assert.ok(Array.isArray(ordered));
    assert.equal(ordered.length, 0);
  }
});

test('holes and junk entries are skipped, and real entries survive', () => {
  const list = [null, entry('lend', 2), undefined, 5, 'x', entry('ledger', 3), ['nested']];
  const ordered = orderInteractables(list);
  assert.deepEqual(ordered.map((e) => e.kind), ['ledger', 'lend']);
});

test('a hostile getter inside an entry does not escape the ordering', () => {
  const hostile = {
    get kind() { throw new Error('boom'); },
    get distance() { throw new Error('boom'); }
  };
  assert.equal(interactPriority(undefined), 1);
  const ledger = entry('ledger', 1);
  const ordered = orderInteractables([hostile, ledger]);
  // Reading `kind` off the hostile entry throws, so the test compares identity
  // rather than asking the entry what it is.
  assert.equal(ordered.length, 2);
  assert.equal(ordered[0], ledger);
  assert.equal(ordered[1], hostile);
  assert.doesNotThrow(() => orderInteractables({ get length() { throw new Error('boom'); } }));
});

test('ordering is deterministic and never produces NaN in the result', () => {
  const build = () => [
    entry('npc', 2.0), entry('ledger', 1.4), entry('lend', 1.06),
    entry('key', 9), entry('bench', NaN), entry('notice', '3')
  ];
  const first = orderInteractables(build()).map((e) => e.kind);
  const second = orderInteractables(build()).map((e) => e.kind);
  assert.deepEqual(first, second);
  assert.deepEqual(first, ['ledger', 'key', 'lend', 'npc', 'notice', 'bench']);
  // A NaN distance cannot leak into the ordering itself: the bench carrying NaN
  // sorts after the notice board's readable '3', i.e. it was ranked as unusable
  // rather than compared as a number.
  assert.ok(first.indexOf('notice') < first.indexOf('bench'));
  // The entries are reordered, not rebuilt, so a caller can still run() them.
  for (const e of orderInteractables(build())) {
    assert.equal(typeof e.label, 'string');
  }
});

test('the sequence is a strict total order over kind and distance', () => {
  const ordered = orderInteractables([
    entry('npc', 1.5), entry('ledger', 1.6), entry('key', 0.4), entry('npc', 0.9), entry('notice', 1.2)
  ]);
  const ranks = ordered.map((e) => [interactPriority(e.kind), e.distance]);
  for (let i = 1; i < ranks.length; i += 1) {
    const [pa, da] = ranks[i - 1];
    const [pb, db] = ranks[i];
    assert.ok(pa < pb || (pa === pb && da <= db), `rank ${i} out of order`);
  }
});
