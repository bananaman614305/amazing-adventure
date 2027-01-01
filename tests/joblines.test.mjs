// The work-board outcome lines and Halden's toll prompt (src/joblines.js).
// Round 281 moved them off inline literals in dialogue.js onto seeded
// two-entry banks; these tests hold each bank to the original wording first,
// an exact alternate second, and totality on hostile input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobDoneReply, tollPromptLine } from '../src/joblines.js';
import { mulberry32 } from '../src/canopysway.js';

const low = () => 0.1;
const high = () => 0.9;

const JOB_PAIRS = [
  ['sweep', 'You sweep the steps until the stone shows through. Mara nods once, which from her is a speech.',
    'You sweep the steps until the stone shows through. Mara gives a single nod — from her, that is a speech.'],
  ['carry', 'You haul crates until your arms ache. Oswin counts coins into your hand without looking up.',
    'You haul crates until your arms ache. Oswin counts out the coins into your hand without ever looking up.'],
  ['drill', 'Halden puts you through the paces twice. By the end he is correcting your stance instead of ignoring you.',
    'Halden runs you through the paces twice. By the end he is fixing your stance instead of ignoring you.'],
  ['something-else', 'You work until the job is done.', 'You keep at the job until it is finished.']
];

test('round 281 job done banks: original first variant, exact alternate at high draw', () => {
  for (const [id, first, second] of JOB_PAIRS) {
    assert.equal(jobDoneReply(id, low), first, `${id} original`);
    assert.equal(jobDoneReply(id, high), second, `${id} alternate`);
    assert.notEqual(first, second);
  }
  assert.equal(jobDoneReply(null, low), JOB_PAIRS[3][1], 'null id falls on the default bank');
  assert.equal(jobDoneReply(42, low), JOB_PAIRS[3][1], 'numeric id falls on the default bank');
  assert.equal(jobDoneReply('toString', low), JOB_PAIRS[3][1], 'prototype names fall on the default bank');
});

test('round 281 job done banks: total on hostile rng and deterministic', () => {
  const throwing = () => { throw new Error('bad rng'); };
  for (const [id] of JOB_PAIRS) {
    for (const rng of [throwing, () => NaN, null, undefined, 0, 'x']) {
      const text = jobDoneReply(id, rng);
      assert.equal(typeof text, 'string');
      assert.ok(text.length > 10 && !/NaN|undefined/.test(text), `clean text for ${id}: ${text}`);
    }
    assert.equal(jobDoneReply(id, mulberry32(11)), jobDoneReply(id, mulberry32(11)), 'same seed, same text');
  }
});

test('round 281 toll prompt: original and alternate with the cost interpolated', () => {
  assert.equal(tollPromptLine(4, () => 0), 'The toll. 4 coins, or a good reason why not.');
  assert.equal(tollPromptLine(4, () => 0.6), 'The toll stands at 4 coins — or give me a good reason why not.');
  assert.notEqual(tollPromptLine(4, () => 0), tollPromptLine(4, () => 0.6));
});

test('round 281 toll prompt: total on hostile input', () => {
  const throwing = () => { throw new Error('bad rng'); };
  for (const cost of [0, 4, -2, NaN, Infinity, undefined, null, '4', {}]) {
    for (const rng of [throwing, () => NaN, null, undefined, 0, 'x']) {
      const text = tollPromptLine(cost, rng);
      assert.equal(typeof text, 'string');
      assert.ok(text.length > 10 && !/NaN|undefined/.test(text), `clean text for ${String(cost)}: ${text}`);
    }
  }
  assert.equal(tollPromptLine(NaN, () => 0), 'The toll. 0 coins, or a good reason why not.');
  assert.equal(tollPromptLine(4, mulberry32(3)), tollPromptLine(4, mulberry32(3)), 'same seed, same prompt');
});

import { workMenuIntro } from '../src/joblines.js';

test('round 282 work menu intro: original first, exact alternate at high draw, total on hostile rng', () => {
  assert.equal(workMenuIntro(() => 0.1), '“Work is work. Pick something.”');
  assert.equal(workMenuIntro(() => 0.9), '“Work is work. Choose a job.”');
  assert.notEqual(workMenuIntro(() => 0.1), workMenuIntro(() => 0.9));
  for (const rng of [() => { throw new Error('bad'); }, () => NaN, null, undefined, 0, 'x']) {
    const text = workMenuIntro(rng);
    assert.equal(typeof text, 'string');
    assert.ok(text.length > 10 && !/NaN|undefined/.test(text));
  }
  assert.equal(workMenuIntro(mulberry32(5)), workMenuIntro(mulberry32(5)));
});
