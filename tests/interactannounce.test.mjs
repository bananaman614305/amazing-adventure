import test from 'node:test';
import assert from 'node:assert/strict';
import {
  gateAnnouncement,
  noticeAnnouncement,
  restAnnouncement,
  interactAnnouncement
} from '../src/interactannounce.js';
import { noticeText } from '../src/areas.js';
import { clockLabel } from '../src/daynight.js';

test('gateAnnouncement returns the exact open sentence for truthy open', () => {
  assert.equal(gateAnnouncement(true), 'The north gate stands open. The market lane is beyond.');
  assert.equal(gateAnnouncement(1), 'The north gate stands open. The market lane is beyond.');
});

test('gateAnnouncement returns the exact locked sentence for falsy open', () => {
  assert.equal(gateAnnouncement(false), 'Locked. Halden keeps the brass key — and he tends to lose it.');
  assert.equal(gateAnnouncement(0), 'Locked. Halden keeps the brass key — and he tends to lose it.');
  assert.equal(gateAnnouncement(undefined), 'Locked. Halden keeps the brass key — and he tends to lose it.');
});

test('noticeAnnouncement returns noticeText result unchanged for hostile standing', () => {
  const state = { quests: {}, flags: {} };
  assert.equal(noticeAnnouncement(state, 'hostile'), noticeText(state, 'hostile'));
});

test('noticeAnnouncement returns noticeText result unchanged for cold standing', () => {
  const state = { quests: {}, flags: {} };
  assert.equal(noticeAnnouncement(state, 'cold'), noticeText(state, 'cold'));
});

test('noticeAnnouncement returns noticeText result unchanged for trusted standing', () => {
  const state = { quests: {}, flags: {} };
  assert.equal(noticeAnnouncement(state, 'trusted'), noticeText(state, 'trusted'));
});

test('noticeAnnouncement returns noticeText result for a waived toll', () => {
  const state = { quests: { toll: 'waived' }, flags: {} };
  assert.equal(noticeAnnouncement(state, 'neutral'), noticeText(state, 'neutral'));
});

test('noticeAnnouncement returns noticeText result for a collected toll', () => {
  const state = { quests: { toll: 'collected' }, flags: {} };
  assert.equal(noticeAnnouncement(state, 'neutral'), noticeText(state, 'neutral'));
});

test('noticeAnnouncement falls back safely when noticeText would throw', () => {
  assert.equal(noticeAnnouncement(null, 'neutral'), '');
});

test('restAnnouncement returns the exact string for a known clock', () => {
  const seconds = 100;
  assert.equal(restAnnouncement(seconds), `You rest a while. It is now ${clockLabel(seconds)}.`);
});

test('restAnnouncement contains "rest a while" and the clock label', () => {
  const seconds = 37;
  const result = restAnnouncement(seconds);
  assert.ok(result.includes('rest a while'));
  assert.ok(result.includes(clockLabel(seconds)));
});

test('restAnnouncement never emits NaN for bad input', () => {
  for (const bad of [NaN, Infinity, -Infinity, undefined, null, 'x']) {
    const result = restAnnouncement(bad);
    assert.ok(!result.includes('NaN'), `NaN found for ${bad}: ${result}`);
    assert.equal(result, `You rest a while. It is now ${clockLabel(0)}.`);
  }
});

test('interactAnnouncement dispatches each kind and returns "" for unknown', () => {
  const state = { quests: {}, flags: {} };
  assert.equal(interactAnnouncement('gate', { open: true }), gateAnnouncement(true));
  assert.equal(interactAnnouncement('notice', { state, standing: 'hostile' }), noticeAnnouncement(state, 'hostile'));
  assert.equal(interactAnnouncement('rest', { clockSeconds: 50 }), restAnnouncement(50));
  assert.equal(interactAnnouncement('nope', {}), '');
  assert.equal(interactAnnouncement('gate', null), gateAnnouncement(undefined));
});

test('interactAnnouncement is total on missing payload', () => {
  assert.equal(interactAnnouncement('rest', undefined), restAnnouncement(undefined));
  assert.equal(interactAnnouncement(undefined, undefined), '');
});

test('determinism: same inputs yield equal outputs', () => {
  assert.equal(gateAnnouncement(true), gateAnnouncement(true));
  const state = { quests: { toll: 'collected' }, flags: {} };
  assert.equal(noticeAnnouncement(state, 'neutral'), noticeAnnouncement(state, 'neutral'));
  assert.equal(restAnnouncement(12.5), restAnnouncement(12.5));
  assert.equal(interactAnnouncement('rest', { clockSeconds: 12.5 }), interactAnnouncement('rest', { clockSeconds: 12.5 }));
});
test('gateAnnouncement follows the key errand while the gate is shut', () => {
  // Round 245: the shut gate no longer claims Halden keeps the key once he has
  // asked for it to be found, or the player is carrying it back.
  const started = gateAnnouncement(false, 'started');
  const found = gateAnnouncement(false, 'found');
  assert.notEqual(started, gateAnnouncement(false));
  assert.notEqual(found, gateAnnouncement(false));
  assert.notEqual(started, found);
  assert.match(started, /Lost|lost|lose/);
  assert.match(found, /key/);
  // Junk key status keeps the original sentence.
  assert.equal(gateAnnouncement(false, null), gateAnnouncement(false));
  assert.equal(gateAnnouncement(false, 'nonsense'), gateAnnouncement(false));
  assert.equal(gateAnnouncement(true, 'started'), gateAnnouncement(true));
  assert.equal(interactAnnouncement('gate', { open: false, keyStatus: 'found' }), found);
});
