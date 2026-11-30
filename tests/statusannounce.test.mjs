import test from 'node:test';
import assert from 'node:assert/strict';
import {
  restoredAnnouncement,
  saveAnnouncement,
  adaptiveAnnouncement,
  ledgerAnnouncement,
  statusAnnouncement
} from '../src/statusannounce.js';

test('restoredAnnouncement returns the exact graphics-back sentence', () => {
  assert.equal(restoredAnnouncement(), 'The graphics are back.');
});

test('saveAnnouncement returns the exact progress-saved sentence', () => {
  assert.equal(saveAnnouncement(), 'Progress saved.');
});

test('adaptiveAnnouncement returns the exact on and off strings', () => {
  assert.equal(adaptiveAnnouncement(true), 'Adaptive resolution on.');
  assert.equal(adaptiveAnnouncement(false), 'Adaptive resolution off — fixed at native.');
});

test('adaptiveAnnouncement coerces truthy and falsy input like the P key does', () => {
  const on = 'Adaptive resolution on.';
  const off = 'Adaptive resolution off — fixed at native.';
  for (const truthy of [1, 'x', {}, [], 3.5]) {
    assert.equal(adaptiveAnnouncement(truthy), on);
  }
  for (const falsy of [0, '', null, undefined, NaN]) {
    assert.equal(adaptiveAnnouncement(falsy), off);
  }
});

test('ledgerAnnouncement trims a supplied message', () => {
  assert.equal(ledgerAnnouncement('  You found the toll ledger tucked behind a barrel.  '), 'You found the toll ledger tucked behind a barrel.');
  assert.equal(ledgerAnnouncement('\tYou found it.\n'), 'You found it.');
});

test('ledgerAnnouncement falls back for non-string or blank input', () => {
  const fallback = 'The toll ledger is tucked away.';
  for (const bad of [null, undefined, 0, 42, NaN, {}, [], '', '   ', '\n\t ']) {
    assert.equal(ledgerAnnouncement(bad), fallback);
  }
});

test('statusAnnouncement dispatches the restored and save kinds', () => {
  assert.equal(statusAnnouncement('restored', {}), 'The graphics are back.');
  assert.equal(statusAnnouncement('save', {}), 'Progress saved.');
  assert.equal(statusAnnouncement('restored', undefined), restoredAnnouncement());
  assert.equal(statusAnnouncement('save', null), saveAnnouncement());
});

test('statusAnnouncement dispatches the adaptive kind with coercion', () => {
  assert.equal(statusAnnouncement('adaptive', { on: true }), 'Adaptive resolution on.');
  assert.equal(statusAnnouncement('adaptive', { on: false }), 'Adaptive resolution off — fixed at native.');
  assert.equal(statusAnnouncement('adaptive', { on: 1 }), 'Adaptive resolution on.');
  assert.equal(statusAnnouncement('adaptive', { on: 'yes' }), 'Adaptive resolution on.');
  assert.equal(statusAnnouncement('adaptive', {}), 'Adaptive resolution off — fixed at native.');
});

test('statusAnnouncement dispatches the ledger kind and trims its message', () => {
  assert.equal(statusAnnouncement('ledger', { message: '  A found ledger.  ' }), 'A found ledger.');
  assert.equal(statusAnnouncement('ledger', { message: 7 }), 'The toll ledger is tucked away.');
  assert.equal(statusAnnouncement('ledger', {}), 'The toll ledger is tucked away.');
});

test('statusAnnouncement returns "" for unknown kinds and never throws', () => {
  assert.equal(statusAnnouncement('nope', {}), '');
  assert.equal(statusAnnouncement(undefined, undefined), '');
  assert.equal(statusAnnouncement(null, null), '');
  assert.equal(statusAnnouncement(42, 'x'), '');
});

test('statusAnnouncement guards malformed payloads without throwing', () => {
  for (const bad of [null, undefined, 0, 'a string', true, Symbol('s')]) {
    assert.equal(statusAnnouncement('restored', bad), 'The graphics are back.');
    assert.equal(statusAnnouncement('save', bad), 'Progress saved.');
    assert.equal(statusAnnouncement('adaptive', bad), 'Adaptive resolution off — fixed at native.');
    assert.equal(statusAnnouncement('ledger', bad), 'The toll ledger is tucked away.');
  }
});

test('every known-kind result is a nonempty string with no NaN or undefined', () => {
  const results = [
    restoredAnnouncement(),
    saveAnnouncement(),
    adaptiveAnnouncement(true),
    adaptiveAnnouncement(false),
    ledgerAnnouncement('  hi  '),
    ledgerAnnouncement(null),
    statusAnnouncement('adaptive', { on: 0 }),
    statusAnnouncement('ledger', {})
  ];
  for (const result of results) {
    assert.equal(typeof result, 'string');
    assert.ok(result.length > 0);
    assert.ok(!result.includes('NaN'));
    assert.ok(!result.includes('undefined'));
    assert.ok(!result.includes('null'));
  }
  // The unknown kind is the one deliberate empty string: the caller announces
  // nothing rather than speaking a placeholder.
  assert.equal(statusAnnouncement('unknown', {}), '');
});

test('determinism: the same inputs always yield equal outputs', () => {
  assert.equal(restoredAnnouncement(), restoredAnnouncement());
  assert.equal(saveAnnouncement(), saveAnnouncement());
  assert.equal(adaptiveAnnouncement(false), adaptiveAnnouncement(false));
  assert.equal(ledgerAnnouncement('  padded  '), ledgerAnnouncement('  padded  '));
  assert.equal(statusAnnouncement('ledger', { message: 'x' }), statusAnnouncement('ledger', { message: 'x' }));
  assert.equal(statusAnnouncement('adaptive', { on: true }), statusAnnouncement('adaptive', { on: true }));
});