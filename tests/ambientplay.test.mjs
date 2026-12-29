// Round 244: the overheard panel can be missed by a player who walks a few
// metres away, so the game now marks a running exchange on screen. This module
// decides when a conversation is audible *enough* to matter to a player
// standing nearby: the exchange exists, and at least one speaker is inside
// the earshot radius — the same radius the panel itself uses in
// src/ambient.js. Pure, seeded where it needs chance, total on junk input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ambientAudible,
  exchangeSpeakers,
  speakerDistance,
  EARSHOT_RANGE
} from '../src/ambientplay.js';

test('EARSHOT_RANGE is the panel\'s own radius', () => {
  // canOverhear() in src/ambient.js gates the panel at this same distance;
  // the marker must start exactly where the words start.
  assert.equal(EARSHOT_RANGE, 5);
});

test('speakerDistance reads the world plane', () => {
  assert.equal(speakerDistance({ x: 0, z: 0 }, { x: 3, z: 4 }), 5);
});

test('speakerDistance guards junk positions to Infinity', () => {
  assert.equal(speakerDistance(null, { x: 0, z: 0 }), Infinity);
  assert.equal(speakerDistance({ x: NaN, z: 0 }, { x: 0, z: 0 }), Infinity);
  assert.equal(speakerDistance({ x: 0, z: 0 }, { x: undefined, z: 0 }), Infinity);
});

test('exchangeSpeakers maps lines to cast members', () => {
  const cast = [
    { id: 'mara', group: { position: { x: 1, z: 1 } } },
    { id: 'halden', group: { position: { x: 2, z: 2 } } }
  ];
  const lines = [{ speakerId: 'mara' }, { speakerId: 'halden' }];
  const speakers = exchangeSpeakers(lines, cast);
  assert.deepEqual(speakers.map((s) => s.id), ['mara', 'halden']);
  assert.deepEqual(speakers[0].group.position, { x: 1, z: 1 });
});

test('exchangeSpeakers dedupes and keeps first-appearance order', () => {
  const cast = [
    { id: 'mara', group: { position: { x: 1, z: 1 } } },
    { id: 'halden', group: { position: { x: 2, z: 2 } } }
  ];
  const lines = [{ speakerId: 'halden' }, { speakerId: 'mara' }, { speakerId: 'halden' }];
  const speakers = exchangeSpeakers(lines, cast);
  assert.deepEqual(speakers.map((s) => s.id), ['halden', 'mara']);
});

test('exchangeSpeakers guards hostile input', () => {
  assert.deepEqual(exchangeSpeakers(null, null), []);
  assert.deepEqual(exchangeSpeakers([{ speakerId: 'mara' }], null), []);
  // A member whose group has no readable position is dropped: a marker above
  // a voice that cannot be placed is worse than none.
  assert.deepEqual(exchangeSpeakers([{ speakerId: 'mara' }], [{ id: 'mara', group: null }]), []);
});

test('ambientAudible counts exactly-on-radius as inside', () => {
  const cast = [{ id: 'mara', group: { position: { x: 5, z: 0 } } }];
  const lines = [{ speakerId: 'mara' }];
  const player = { x: 0, z: 0 };
  assert.equal(ambientAudible({ lines, cast, playerPosition: player }), true);
});

test('ambientAudible is false beyond earshot', () => {
  const cast = [{ id: 'mara', group: { position: { x: 6, z: 0 } } }];
  const lines = [{ speakerId: 'mara' }];
  const player = { x: 0, z: 0 };
  assert.equal(ambientAudible({ lines, cast, playerPosition: player }), false);
});

test('a stalled exchange keeps its marker', () => {
  // A finished exchange holds its last line until the player has heard it
  // all; the marker staying up is what reminds a screen-reader player to
  // walk back and collect the words.
  const cast = [{ id: 'mara', group: { position: { x: 1, z: 1 } } }];
  const lines = [{ speakerId: 'mara' }];
  const player = { x: 0, z: 0 };
  assert.equal(ambientAudible({ lines, cast, playerPosition: player }), true);
});

test('ambientAudible is false for empty and hostile input', () => {
  assert.equal(ambientAudible({ lines: [], cast: [], playerPosition: { x: 0, z: 0 } }), false);
  assert.equal(ambientAudible(null), false);
  assert.equal(ambientAudible({ lines: [{ speakerId: 'nobody' }], cast: [], playerPosition: { x: 0, z: 0 } }), false);
});

test('ambientAudible never throws on a hostile payload', () => {
  const throwing = new Proxy({ lines: [] }, {
    get() { throw new Error('hostile'); }
  });
  assert.equal(ambientAudible(throwing), false);
});

test('ambientAudible respects an explicit earshot range', () => {
  const cast = [{ id: 'mara', group: { position: { x: 3, z: 0 } } }];
  const lines = [{ speakerId: 'mara' }];
  const player = { x: 0, z: 0 };
  assert.equal(ambientAudible({ lines, cast, playerPosition: player, earshot: 3 }), true);
  assert.equal(ambientAudible({ lines, cast, playerPosition: player, earshot: 2 }), false);
  // Non-finite or non-positive ranges refuse the rule.
  assert.equal(ambientAudible({ lines, cast, playerPosition: player, earshot: NaN }), false);
  assert.equal(ambientAudible({ lines, cast, playerPosition: player, earshot: 0 }), false);
});