// The refusal classifier: every choice result in the game goes through it,
// so the contract — refusal == unchanged with a message, no-op == unchanged
// without one — is the rule the whole dialogue system leans on.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyChoiceResult } from '../src/choicerefusal.js';

test('an unchanged result with a message is a refusal', () => {
  // The exact sentence the regex used to miss: the work board's "no work"
  // refusal says none of the magic words.
  assert.equal(classifyChoiceResult({ changed: false, message: 'There is no work here.' }), 'refuse');
  // The reputation refusal that never said "will not deal".
  assert.equal(classifyChoiceResult({ changed: false, message: 'They could not think better of you than they already do.' }), 'refuse');
  // The classic covered-by-the-old-regex refusal still classifies.
  assert.equal(classifyChoiceResult({ changed: false, message: 'You need 3 coins for this.' }), 'refuse');
});

test('an unchanged result without a message is a neutral no-op', () => {
  assert.equal(classifyChoiceResult({ changed: false, message: '' }), 'neutral');
  assert.equal(classifyChoiceResult({ changed: false, newlySeen: [], message: '' }), 'neutral');
});

test('a changed result is a success cue of one kind', () => {
  assert.equal(classifyChoiceResult({ changed: true, message: 'Quest started: The Fourth Map' }), 'quest');
  assert.equal(classifyChoiceResult({ changed: true, message: 'Quest complete: The Fourth Map (+2 coins).' }), 'quest');
  assert.equal(classifyChoiceResult({ changed: true, message: 'Reputation: You earned 2 standing with the Keepers.' }), 'work');
  assert.equal(classifyChoiceResult({ changed: true, message: 'Sable’s dawn sheet is in your head (1 of 4).' }), 'choose');
});

test('junk input is a no-op, never a throw or a refusal', () => {
  assert.equal(classifyChoiceResult(null), 'neutral');
  assert.equal(classifyChoiceResult(undefined), 'neutral');
  assert.equal(classifyChoiceResult('nope'), 'neutral');
  assert.equal(classifyChoiceResult(42), 'neutral');
  assert.equal(classifyChoiceResult({}), 'neutral');
  assert.equal(classifyChoiceResult({ changed: false }), 'neutral');
  // A non-string message is the no-op shape, not a refusal.
  assert.equal(classifyChoiceResult({ changed: false, message: 42 }), 'neutral');
  assert.equal(classifyChoiceResult({ changed: true, message: null }), 'choose');
});

test('the classifier is pure: same input, same output, no state', () => {
  const result = { changed: false, message: 'Sable is still drawing.' };
  assert.equal(classifyChoiceResult(result), classifyChoiceResult({ ...result }));
  assert.equal(classifyChoiceResult(result), 'refuse');
});