// Control announcements are plain live-region sentences; these tests hold the
// exact wording to one shape and the module to its promise of totality on
// hostile input.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  pauseAnnouncement,
  resumeAnnouncement,
  soundAnnouncement,
  controlAnnouncement
} from '../src/controlannounce.js';

test('pauseAnnouncement returns the exact game-paused sentence', () => {
  assert.equal(pauseAnnouncement(), 'Game paused.');
});

test('resumeAnnouncement returns the exact game-resumed sentence', () => {
  assert.equal(resumeAnnouncement(), 'Game resumed.');
});

test('soundAnnouncement returns the exact on and off strings', () => {
  assert.equal(soundAnnouncement(true), 'Sound on.');
  assert.equal(soundAnnouncement(false), 'Sound off.');
});

test('soundAnnouncement coerces truthy and falsy input like the audio toggle', () => {
  for (const truthy of [1, -1, 3.5, 'x', 'false', {}, [], () => {}]) {
    assert.equal(soundAnnouncement(truthy), 'Sound on.');
  }
  for (const falsy of [0, -0, '', null, undefined, NaN, false]) {
    assert.equal(soundAnnouncement(falsy), 'Sound off.');
  }
});

test('controlAnnouncement dispatches pause and resume without needing a payload', () => {
  assert.equal(controlAnnouncement('pause'), 'Game paused.');
  assert.equal(controlAnnouncement('resume'), 'Game resumed.');
  assert.equal(controlAnnouncement('pause', undefined), 'Game paused.');
  assert.equal(controlAnnouncement('resume', null), 'Game resumed.');
  assert.equal(controlAnnouncement('pause', {}), 'Game paused.');
});

test('controlAnnouncement dispatches sound with boolean-ish coercion', () => {
  assert.equal(controlAnnouncement('sound', { on: true }), 'Sound on.');
  assert.equal(controlAnnouncement('sound', { on: false }), 'Sound off.');
  assert.equal(controlAnnouncement('sound', { on: 1 }), 'Sound on.');
  assert.equal(controlAnnouncement('sound', { on: 'yes' }), 'Sound on.');
  assert.equal(controlAnnouncement('sound', { on: 0 }), 'Sound off.');
  assert.equal(controlAnnouncement('sound', {}), 'Sound off.');
  assert.equal(controlAnnouncement('sound'), 'Sound off.');
});

test('controlAnnouncement is silent for unknown kinds', () => {
  for (const kind of ['nope', '', 'PAUSE', undefined, null, 0, 42, Symbol('kind'), () => {}]) {
    assert.equal(controlAnnouncement(kind, { on: true }), '');
  }
});

test('controlAnnouncement guards malformed payloads without throwing', () => {
  for (const bad of [undefined, null, 0, 42, NaN, 'a string', true, Symbol('p'), () => {}]) {
    assert.equal(controlAnnouncement('pause', bad), 'Game paused.');
    assert.equal(controlAnnouncement('resume', bad), 'Game resumed.');
    assert.equal(controlAnnouncement('sound', bad), 'Sound off.');
  }
});

test('hostile getters cannot throw out of the announcement path', () => {
  const hostile = { get on() { throw new Error('no state'); } };
  assert.equal(controlAnnouncement('sound', hostile), 'Sound off.');
  const hostilePrototype = Object.create({ get on() { throw new Error('no state'); } });
  assert.equal(controlAnnouncement('sound', hostilePrototype), 'Sound off.');
  assert.equal(controlAnnouncement('pause', hostile), 'Game paused.');
  assert.equal(controlAnnouncement('resume', hostile), 'Game resumed.');
});

test('every known-kind result is a nonempty string with no forbidden substrings', () => {
  const results = [
    pauseAnnouncement(),
    resumeAnnouncement(),
    soundAnnouncement(true),
    soundAnnouncement(false),
    soundAnnouncement({ toString() { throw new Error('no string'); } }),
    controlAnnouncement('pause'),
    controlAnnouncement('resume'),
    controlAnnouncement('sound', { on: NaN }),
    controlAnnouncement('sound', { on: {} })
  ];
  for (const result of results) {
    assert.equal(typeof result, 'string');
    assert.ok(result.length > 0);
    for (const forbidden of ['NaN', 'undefined', 'null', '[object Object]']) {
      assert.ok(!result.includes(forbidden), `${forbidden} found in ${JSON.stringify(result)}`);
    }
  }
  // The unknown kind is the one deliberate empty string: the caller announces
  // nothing rather than speaking a placeholder.
  assert.equal(controlAnnouncement('unknown', {}), '');
});

test('determinism: identical inputs always yield equal outputs', () => {
  assert.equal(pauseAnnouncement(), pauseAnnouncement());
  assert.equal(resumeAnnouncement(), resumeAnnouncement());
  assert.equal(soundAnnouncement(false), soundAnnouncement(false));
  assert.equal(controlAnnouncement('pause', {}), controlAnnouncement('pause', {}));
  assert.equal(controlAnnouncement('sound', { on: true }), controlAnnouncement('sound', { on: true }));
  assert.equal(controlAnnouncement('sound', { on: NaN }), controlAnnouncement('sound', { on: NaN }));
});
