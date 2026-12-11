// The favours in the pack. Round 186's gap: a perk changes dialogue and ambient
// chatter, survives a save, and appeared nowhere in the HUD. These tests hold
// the new view to three promises: it names known perks in a stable order, it
// never hides a favour a save actually holds, and it never throws or prints
// junk for a malformed state.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERKS, PERK_ORDER, perkItems, perkName, owedPerks, perkChanges
} from '../src/perks.js';
import { createInitialState, addPerk } from '../src/state.js';

test('every ordered perk has a name, a description and both change sentences', () => {
  for (const id of PERK_ORDER) {
    const entry = PERKS[id];
    assert.ok(entry, `${id} missing from PERKS`);
    assert.ok(entry.name && entry.name.length > 2, `${id} needs a name`);
    assert.ok(entry.description && entry.description.length > 20, `${id} needs a description`);
    assert.ok(entry.gained && entry.lost, `${id} needs gained and lost sentences`);
    assert.notEqual(entry.name, id, 'an id is not a name');
  }
});

test('a fresh state holds no favours and says nothing about them', () => {
  const state = createInitialState();
  assert.deepEqual(perkItems(state), []);
  assert.equal(owedPerks(state), '');
});

test('the debt and the favour are listed in a stable order', () => {
  const state = createInitialState();
  addPerk(state, 'oswin_favour', true);
  addPerk(state, 'oswin_debt', true);
  const items = perkItems(state);
  assert.deepEqual(items.map((item) => item.id), ['oswin_debt', 'oswin_favour']);
  assert.equal(items[0].name, 'Promise to Oswin');
  assert.equal(items[1].name, 'Oswin’s Favour');
  assert.equal(owedPerks(state), 'Favours: Promise to Oswin, Oswin’s Favour.');
});

test('a perk cleared to false is not listed', () => {
  const state = createInitialState();
  addPerk(state, 'oswin_favour', true);
  assert.equal(perkItems(state).length, 1);
  addPerk(state, 'oswin_favour', false);
  assert.equal(perkItems(state).length, 0, 'the spent favour leaves the panel');
  assert.equal(owedPerks(state), '');
});

test('a favour a hand-edited save holds is shown, not hidden', () => {
  // The panel must not be the one place a held favour disappears: an unknown id
  // gets a humanised name and a neutral description rather than being dropped.
  const state = createInitialState();
  state.perks.lane_kindness = true;
  const items = perkItems(state);
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'lane_kindness');
  assert.equal(items[0].name, 'Lane kindness');
  assert.ok(items[0].description.length > 10);
});

test('malformed perk tables read as no favours instead of throwing', () => {
  const bad = [null, undefined, 5, 'perks', [], { perks: null }, { perks: 'oswin_favour' }, { perks: [] }];
  for (const state of bad) {
    assert.deepEqual(perkItems(state), [], String(state));
    assert.equal(owedPerks(state), '', String(state));
    assert.doesNotThrow(() => perkChanges(state, state));
  }
  const hostile = { get perks() { throw new Error('no perks'); } };
  assert.doesNotThrow(() => perkItems(hostile));
});

test('perkName falls back to a readable label for unknown and junk ids', () => {
  assert.equal(perkName('oswin_debt'), 'Promise to Oswin');
  assert.equal(perkName('some_other'), 'Some other');
  assert.equal(perkName(''), 'a favour');
  assert.equal(perkName(null), 'a favour');
  assert.equal(perkName('__proto__'), 'Proto'); // an inherited key is not a table hit
});

test('granting and spending a perk each speak exactly one sentence', () => {
  const before = createInitialState();
  const owed = createInitialState();
  addPerk(owed, 'oswin_favour', true);
  const granted = perkChanges(before, owed);
  assert.deepEqual(granted, [{ kind: 'gain', text: PERKS.oswin_favour.gained }]);

  const spent = perkChanges(owed, before);
  assert.deepEqual(spent, [{ kind: 'loss', text: PERKS.oswin_favour.lost }]);

  // One action can move both perks (returnKey clears the debt while the marker
  // is handed over); the order is PERK_ORDER, so the debt is reported first.
  const both = createInitialState();
  addPerk(both, 'oswin_debt', true);
  addPerk(both, 'oswin_favour', true);
  assert.deepEqual(perkChanges(before, both).map((c) => c.kind), ['gain', 'gain']);
  assert.deepEqual(perkChanges(both, before).map((c) => c.kind), ['loss', 'loss']);
});

test('a perk that is false in both snapshots is not a change', () => {
  const before = createInitialState();
  const after = createInitialState();
  addPerk(before, 'oswin_debt', false); // the shape createInitialState leaves behind
  addPerk(after, 'oswin_debt', false);
  assert.deepEqual(perkChanges(before, after), []);
  assert.deepEqual(perkChanges(before, null), []);
  assert.deepEqual(perkChanges(null, after), []);
});
