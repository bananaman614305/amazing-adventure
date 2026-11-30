// Dialogue announcements are plain live-region sentences; these tests hold the
// exact wording to one shape and the module to its promise of totality on
// hostile input. The module is the single source of truth for what a node or a
// focused choice sounds like, so the written panel and the spoken line cannot
// drift.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dialogueNodeAnnouncement,
  dialogueChoiceFocusAnnouncement,
  dialogueAnnouncement
} from '../src/dialogueannounce.js';

test('dialogueNodeAnnouncement returns the exact sentence for a normal node', () => {
  assert.equal(
    dialogueNodeAnnouncement({
      speaker: 'Mira',
      text: 'The tide is turning.',
      choices: [{ label: 'Ask why' }, { label: 'Leave' }]
    }),
    'Mira: The tide is turning. 1. Ask why. 2. Leave'
  );
});

test('dialogueNodeAnnouncement omits a missing speaker without "undefined:"', () => {
  assert.equal(
    dialogueNodeAnnouncement({
      text: 'The tide is turning.',
      choices: [{ label: 'Ask why' }, { label: 'Leave' }]
    }),
    'The tide is turning. 1. Ask why. 2. Leave'
  );
  assert.equal(
    dialogueNodeAnnouncement({
      speaker: '',
      text: 'The tide is turning.',
      choices: [{ label: 'Ask why' }]
    }),
    'The tide is turning. 1. Ask why'
  );
  assert.equal(
    dialogueNodeAnnouncement({
      speaker: '   ',
      text: 'The tide is turning.',
      choices: [{ label: 'Ask why' }]
    }),
    'The tide is turning. 1. Ask why'
  );
});

test('dialogueNodeAnnouncement degrades gracefully for missing/blank text and missing choices', () => {
  // Missing text: speaker + choices still read cleanly.
  assert.equal(
    dialogueNodeAnnouncement({
      speaker: 'Mira',
      choices: [{ label: 'Ask why' }, { label: 'Leave' }]
    }),
    'Mira: 1. Ask why. 2. Leave'
  );
  // Blank text is treated as absent, not spoken as whitespace.
  assert.equal(
    dialogueNodeAnnouncement({
      speaker: 'Mira',
      text: '   ',
      choices: [{ label: 'Ask why' }]
    }),
    'Mira: 1. Ask why'
  );
  // Missing choices: speaker + text, no trailing separator.
  assert.equal(
    dialogueNodeAnnouncement({ speaker: 'Mira', text: 'The tide is turning.' }),
    'Mira: The tide is turning.'
  );
  // Non-array choices are treated as absent.
  for (const badChoices of [undefined, null, 0, 42, NaN, 'a string', true, {}, () => {}]) {
    const result = dialogueNodeAnnouncement({ speaker: 'Mira', text: 'Hello.', choices: badChoices });
    assert.equal(result, 'Mira: Hello.');
  }
  // Empty choices array contributes nothing.
  assert.equal(
    dialogueNodeAnnouncement({ speaker: 'Mira', text: 'Hello.', choices: [] }),
    'Mira: Hello.'
  );
  // Totally empty node returns the empty string, never a placeholder.
  assert.equal(dialogueNodeAnnouncement({}), '');
  assert.equal(dialogueNodeAnnouncement(undefined), '');
  assert.equal(dialogueNodeAnnouncement(null), '');
});

test('dialogueNodeAnnouncement omits options when any choice label is missing, blank, or non-string', () => {
  const badLabels = [undefined, null, '', '   ', 0, 42, NaN, true, false, {}, [], () => {}];
  for (const bad of badLabels) {
    const result = dialogueNodeAnnouncement({
      speaker: 'Mira',
      text: 'The tide is turning.',
      choices: [{ label: 'Ask why' }, { label: bad }]
    });
    // The whole option list is omitted rather than announcing a partial/garbled
    // menu. The spoken line must not trail off into a separator or placeholder.
    assert.equal(result, 'Mira: The tide is turning.', `bad label ${String(bad)} leaked`);
    for (const forbidden of ['undefined', 'NaN', '[object Object]', '1. Ask why']) {
      assert.ok(!result.includes(forbidden), `${forbidden} found for bad label ${String(bad)}`);
    }
  }
  // A choice object that is itself missing/null also drops the option list.
  for (const badChoice of [undefined, null, 0, 'x', true]) {
    const result = dialogueNodeAnnouncement({
      speaker: 'Mira',
      text: 'The tide is turning.',
      choices: [{ label: 'Ask why' }, badChoice]
    });
    assert.equal(result, 'Mira: The tide is turning.');
  }
});

test('dialogueChoiceFocusAnnouncement returns exact 1-based wording', () => {
  const choices = [{ label: 'Ask why' }, { label: 'Leave' }, { label: 'Wait' }];
  assert.equal(dialogueChoiceFocusAnnouncement(choices, 0), 'Choice 1 of 3: Ask why');
  assert.equal(dialogueChoiceFocusAnnouncement(choices, 1), 'Choice 2 of 3: Leave');
  assert.equal(dialogueChoiceFocusAnnouncement(choices, 2), 'Choice 3 of 3: Wait');
});

test('dialogueChoiceFocusAnnouncement clamps negative/non-finite index and guards bad ranges', () => {
  const choices = [{ label: 'Ask why' }, { label: 'Leave' }];
  // Negative and non-finite clamp to the first choice.
  for (const badIndex of [-1, -100, NaN, Infinity, -Infinity, undefined, null, 'x', {}, []]) {
    assert.equal(
      dialogueChoiceFocusAnnouncement(choices, badIndex),
      'Choice 1 of 2: Ask why',
      `index ${String(badIndex)} should clamp to first choice`
    );
  }
  // Fractional indices are floored to a real choice, never spoken as 1.7.
  assert.equal(dialogueChoiceFocusAnnouncement(choices, 0.9), 'Choice 1 of 2: Ask why');
  assert.equal(dialogueChoiceFocusAnnouncement(choices, 1.9), 'Choice 2 of 2: Leave');

  // Out of range, empty, or non-array returns the deliberate empty string.
  for (const badIndex of [2, 3, 100]) {
    assert.equal(dialogueChoiceFocusAnnouncement(choices, badIndex), '');
  }
  assert.equal(dialogueChoiceFocusAnnouncement([], 0), '');
  for (const badChoices of [undefined, null, 0, 42, NaN, 'a string', true, {}, () => {}]) {
    assert.equal(dialogueChoiceFocusAnnouncement(badChoices, 0), '');
  }

  // A missing/blank/non-string label at the focused index says nothing.
  for (const badLabel of [undefined, null, '', '   ', 0, 42, NaN, true, {}, [], () => {}]) {
    assert.equal(
      dialogueChoiceFocusAnnouncement([{ label: badLabel }, { label: 'Leave' }], 0),
      '',
      `bad label ${String(badLabel)} should produce empty announcement`
    );
  }
});

test('dialogueAnnouncement dispatches node and choice-focus; unknown kinds return empty string', () => {
  const node = { speaker: 'Mira', text: 'Hello.', choices: [{ label: 'Go' }] };
  assert.equal(dialogueAnnouncement('node', node), 'Mira: Hello. 1. Go');
  assert.equal(
    dialogueAnnouncement('choice-focus', { choices: [{ label: 'Go' }, { label: 'Stay' }], index: 1 }),
    'Choice 2 of 2: Stay'
  );

  for (const kind of ['nope', '', 'NODE', 'choice', undefined, null, 0, 42, NaN, true, {}, [], Symbol('k'), () => {}]) {
    assert.equal(dialogueAnnouncement(kind, node), '', `unknown kind ${String(kind)} should be silent`);
  }
});

test('dialogueAnnouncement guards malformed payloads without throwing', () => {
  for (const bad of [undefined, null, 0, 42, NaN, 'a string', true, false, Symbol('p'), () => {}]) {
    assert.equal(dialogueAnnouncement('node', bad), '');
    assert.equal(dialogueAnnouncement('choice-focus', bad), '');
    assert.equal(dialogueAnnouncement('unknown', bad), '');
  }
  // A payload with the wrong shape is not an excuse to throw.
  assert.equal(dialogueAnnouncement('choice-focus', { choices: 'nope', index: 'also nope' }), '');
  assert.equal(dialogueAnnouncement('node', { speaker: 42, text: [], choices: {} }), '');
});

test('hostile getters on node/choice objects do not throw and do not produce forbidden substrings', () => {
  const hostileNode = {
    get speaker() { throw new Error('no speaker'); },
    get text() { throw new Error('no text'); },
    get choices() { throw new Error('no choices'); }
  };
  assert.equal(dialogueNodeAnnouncement(hostileNode), '');
  assert.equal(dialogueAnnouncement('node', hostileNode), '');

  const hostileChoice = { get label() { throw new Error('no label'); } };
  assert.equal(dialogueNodeAnnouncement({ speaker: 'Mira', text: 'Hi.', choices: [hostileChoice] }), 'Mira: Hi.');
  assert.equal(dialogueChoiceFocusAnnouncement([hostileChoice, { label: 'Ok' }], 0), '');
  assert.equal(dialogueChoiceFocusAnnouncement([{ label: 'Ok' }, hostileChoice], 1), '');

  // A hostile payload whose property reads throw must not escape the dispatcher.
  const hostilePayload = {
    get choices() { throw new Error('no choices'); },
    get index() { throw new Error('no index'); }
  };
  assert.equal(dialogueAnnouncement('choice-focus', hostilePayload), '');
  const hostileNodePayload = {
    get speaker() { throw new Error('no speaker'); },
    get text() { throw new Error('no text'); },
    get choices() { throw new Error('no choices'); }
  };
  assert.equal(dialogueAnnouncement('node', hostileNodePayload), '');

  const results = [
    dialogueNodeAnnouncement(hostileNode),
    dialogueAnnouncement('node', hostileNode),
    dialogueNodeAnnouncement({ speaker: 'Mira', text: 'Hi.', choices: [hostileChoice] }),
    dialogueChoiceFocusAnnouncement([hostileChoice], 0),
    dialogueAnnouncement('choice-focus', hostilePayload),
    dialogueAnnouncement('node', hostileNodePayload)
  ];
  for (const result of results) {
    assert.equal(typeof result, 'string');
    for (const forbidden of ['undefined', 'NaN', '[object Object]']) {
      assert.ok(!result.includes(forbidden), `${forbidden} found in ${JSON.stringify(result)}`);
    }
  }
});

test('no guarded result contains "undefined", "NaN", or "[object Object]"', () => {
  const nastyValues = [undefined, null, NaN, Infinity, -Infinity, {}, [], () => {}, Symbol('x'), 0 / 0];
  const results = [];
  for (const v of nastyValues) {
    results.push(dialogueNodeAnnouncement(v));
    results.push(dialogueNodeAnnouncement({ speaker: v, text: v, choices: v }));
    results.push(dialogueNodeAnnouncement({ speaker: 'A', text: 'B', choices: [{ label: v }] }));
    results.push(dialogueChoiceFocusAnnouncement(v, v));
    results.push(dialogueChoiceFocusAnnouncement([{ label: v }], 0));
    results.push(dialogueChoiceFocusAnnouncement([{ label: 'Ok' }], v));
    results.push(dialogueAnnouncement(v, v));
    results.push(dialogueAnnouncement('node', v));
    results.push(dialogueAnnouncement('choice-focus', v));
    results.push(dialogueAnnouncement('choice-focus', { choices: v, index: v }));
  }
  // Unknown kind returning '' is the deliberate silent case.
  results.push(dialogueAnnouncement('unknown', {}));
  results.push(dialogueAnnouncement('nope', { speaker: undefined }));

  for (const result of results) {
    assert.equal(typeof result, 'string', `non-string result: ${String(result)}`);
    for (const forbidden of ['undefined', 'NaN', '[object Object]']) {
      assert.ok(!result.includes(forbidden), `${forbidden} found in ${JSON.stringify(result)}`);
    }
  }
});

test('determinism: identical inputs yield equal outputs', () => {
  const node = { speaker: 'Mira', text: 'The tide is turning.', choices: [{ label: 'Ask why' }, { label: 'Leave' }] };
  const choices = [{ label: 'Ask why' }, { label: 'Leave' }];
  assert.equal(dialogueNodeAnnouncement(node), dialogueNodeAnnouncement(node));
  assert.equal(dialogueChoiceFocusAnnouncement(choices, 1), dialogueChoiceFocusAnnouncement(choices, 1));
  assert.equal(dialogueAnnouncement('node', node), dialogueAnnouncement('node', node));
  assert.equal(
    dialogueAnnouncement('choice-focus', { choices, index: 0 }),
    dialogueAnnouncement('choice-focus', { choices, index: 0 })
  );
  assert.equal(dialogueAnnouncement('unknown', { x: 1 }), dialogueAnnouncement('unknown', { x: 1 }));
  // Determinism also holds across the guarded/clamped edge cases.
  assert.equal(dialogueChoiceFocusAnnouncement(choices, NaN), dialogueChoiceFocusAnnouncement(choices, NaN));
  assert.equal(dialogueNodeAnnouncement({ speaker: 42, text: null }), dialogueNodeAnnouncement({ speaker: 42, text: null }));
});
