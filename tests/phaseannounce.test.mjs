import test from 'node:test';
import assert from 'node:assert/strict';
import {
  duskAnnouncement,
  dawnAnnouncement,
  phaseAnnouncement
} from '../src/phaseannounce.js';

// The dusk sentence is chosen by whether the lane lanterns are lit, and the two
// branches must stay the exact words the toast shows.
test('duskAnnouncement names the burning lane when the lanterns glow', () => {
  assert.equal(duskAnnouncement(true), 'Dusk. The lane lanterns are burning.');
});

test('duskAnnouncement names the dark lane when they do not', () => {
  assert.equal(
    duskAnnouncement(false),
    'Dusk. The plaza lamps are lit; the lane lanterns are still dark.'
  );
});

test('dawnAnnouncement names both resets when both happened', () => {
  assert.equal(
    dawnAnnouncement(true, true),
    'Dawn. The lane lanterns have burned out and want lighting again tonight. ' +
      'The plaza lanterns are out; the wick round is walked for tonight.'
  );
});

test('dawnAnnouncement reports the wick reset when only that happened', () => {
  assert.equal(
    dawnAnnouncement(false, true),
    'Dawn. The plaza lanterns are out; the wick round is walked for tonight.'
  );
});

test('dawnAnnouncement is a plain Dawn when neither reset happened', () => {
  assert.equal(dawnAnnouncement(false, false), 'Dawn.');
});

test('phaseAnnouncement returns the dusk sentence for the dusk phase', () => {
  assert.equal(
    phaseAnnouncement('dusk', { laneLanternsShouldGlow: true }),
    'Dusk. The lane lanterns are burning.'
  );
  assert.equal(
    phaseAnnouncement('dusk', { laneLanternsShouldGlow: false }),
    'Dusk. The plaza lamps are lit; the lane lanterns are still dark.'
  );
});

test('phaseAnnouncement returns the dawn sentence for the dawn phase', () => {
  assert.equal(
    phaseAnnouncement('dawn', { dawnReset: true, wicksReset: false }),
    'Dawn. The lane lanterns have burned out and want lighting again tonight.'
  );
  assert.equal(
    phaseAnnouncement('dawn', { dawnReset: false, wicksReset: true }),
    'Dawn. The plaza lanterns are out; the wick round is walked for tonight.'
  );
  assert.equal(
    phaseAnnouncement('dawn', { dawnReset: true, wicksReset: true }),
    'Dawn. The lane lanterns have burned out and want lighting again tonight. ' +
      'The plaza lanterns are out; the wick round is walked for tonight.'
  );
});

test('phaseAnnouncement is silent for phases that carry no message', () => {
  for (const phase of ['day', 'night', 'dawnish', '', 'DUSK', 'dusk ']) {
    assert.equal(phaseAnnouncement(phase), '');
  }
});

test('phaseAnnouncement is silent for missing or non-string phases', () => {
  assert.equal(phaseAnnouncement(undefined), '');
  assert.equal(phaseAnnouncement(null), '');
  assert.equal(phaseAnnouncement(0), '');
  assert.equal(phaseAnnouncement({ id: 'dusk' }), '');
});

test('phaseAnnouncement coerces truthy flags and ignores missing options', () => {
  assert.equal(phaseAnnouncement('dusk', { laneLanternsShouldGlow: 1 }),
    'Dusk. The lane lanterns are burning.');
  assert.equal(phaseAnnouncement('dusk', { laneLanternsShouldGlow: 0 }),
    'Dusk. The plaza lamps are lit; the lane lanterns are still dark.');
  // No options object at all: defaults to a dark lane at dusk and a plain dawn.
  assert.equal(phaseAnnouncement('dusk'),
    'Dusk. The plaza lamps are lit; the lane lanterns are still dark.');
  assert.equal(phaseAnnouncement('dawn'), 'Dawn.');
});

test('phaseAnnouncement is a pure, repeatable function of its inputs', () => {
  const options = { laneLanternsShouldGlow: true, dawnReset: false, wicksReset: false };
  const first = phaseAnnouncement('dusk', options);
  const second = phaseAnnouncement('dusk', options);
  assert.equal(first, second);
  assert.equal(first, 'Dusk. The lane lanterns are burning.');
});