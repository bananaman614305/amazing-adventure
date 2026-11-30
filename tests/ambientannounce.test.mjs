// Overheard lines are plain DOM text; these tests hold the spoken version to
// one exact shape and to the module's promise of totality on hostile input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { overheardAnnouncement, ambientAnnouncement } from '../src/ambientannounce.js';

test('a named line speaks the speaker name and text with a colon', () => {
  assert.equal(
    overheardAnnouncement({ speakerName: 'Mara', text: 'Halden says the toll is paid at last.' }),
    'Mara: Halden says the toll is paid at last.'
  );
});

test('leading and trailing whitespace is trimmed from both fields', () => {
  assert.equal(
    overheardAnnouncement({ speakerName: '  Mara ', text: '  Cold evening.\n' }),
    'Mara: Cold evening.'
  );
});

test('a missing speaker name falls back to the stable speaker id', () => {
  assert.equal(overheardAnnouncement({ speakerId: 'halden', text: 'The lane is dark.' }), 'halden: The lane is dark.');
  assert.equal(overheardAnnouncement({ speakerName: '   ', speakerId: 'mara', text: 'Hello.' }), 'mara: Hello.');
});

test('a line with no usable speaker speaks only the text', () => {
  assert.equal(overheardAnnouncement({ text: 'Cold evening.' }), 'Cold evening.');
  assert.equal(overheardAnnouncement({ speakerName: 42, speakerId: null, text: 'Cold evening.' }), 'Cold evening.');
});

test('blank or non-string text is silent', () => {
  for (const text of [undefined, null, '', '   ', '\n\t ', 0, 42, true, {}, [], () => {}]) {
    assert.equal(overheardAnnouncement({ speakerName: 'Mara', text }), '');
  }
});

test('non-object lines are silent', () => {
  for (const line of [undefined, null, 0, 42, 'text', true, Symbol('line'), () => {}]) {
    assert.equal(overheardAnnouncement(line), '');
  }
});

test('hostile getters cannot throw out of the announcement path', () => {
  const hostileText = { get text() { throw new Error('no text'); } };
  const hostileName = { get text() { return 'Hello.'; }, get speakerName() { throw new Error('no name'); } };
  assert.equal(overheardAnnouncement(hostileText), '');
  // A throwing name getter is skipped, and the text still gets spoken without
  // a speaker, so a broken view cannot silence a whole line.
  assert.equal(overheardAnnouncement(hostileName), 'Hello.');
});

test('ambientAnnouncement dispatches overheard to overheardAnnouncement', () => {
  const line = { speakerName: 'Pip', text: 'Quiet tonight.' };
  assert.equal(ambientAnnouncement('overheard', { line }), 'Pip: Quiet tonight.');
  assert.equal(ambientAnnouncement('overheard', line), 'Pip: Quiet tonight.');
});

test('ambientAnnouncement is silent for unknown kinds', () => {
  for (const kind of ['nope', '', undefined, null, 0, Symbol('kind')]) {
    assert.equal(ambientAnnouncement(kind, { line: { speakerName: 'Mara', text: 'Hi.' } }), '');
  }
});

test('ambientAnnouncement guards malformed payloads and hostile getters', () => {
  for (const payload of [undefined, null, 0, 'x', true, Symbol('p'), () => {}]) {
    assert.equal(ambientAnnouncement('overheard', payload), '');
  }
  const hostile = { get line() { throw new Error('no line'); } };
  assert.equal(ambientAnnouncement('overheard', hostile), '');
});

test('determinism: identical inputs produce identical outputs', () => {
  const line = { speakerName: 'Mara', text: 'Cold evening.' };
  assert.equal(overheardAnnouncement(line), overheardAnnouncement(line));
  assert.equal(ambientAnnouncement('overheard', { line }), ambientAnnouncement('overheard', { line }));
});

test('no output contains NaN, undefined or null', () => {
  const bads = [null, undefined, 0, NaN, Infinity, 'x', true, Symbol('p'), {}, []];
  const outputs = [];
  for (const bad of bads) {
    outputs.push(overheardAnnouncement(bad));
    outputs.push(overheardAnnouncement({ speakerName: bad, text: bad }));
    for (const kind of ['overheard', 'nope', bad]) outputs.push(ambientAnnouncement(kind, bad));
  }
  for (const output of outputs) {
    assert.equal(typeof output, 'string');
    for (const forbidden of ['NaN', 'undefined', 'null']) {
      assert.ok(!output.includes(forbidden), `${forbidden} found in ${JSON.stringify(output)}`);
    }
  }
});
