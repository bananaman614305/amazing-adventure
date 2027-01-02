// Cob the Lane Porter's idle small-talk block. Pure, so no browser needed: the
// node is data and every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import { cobIdle } from '../src/cobidle.js';
import { createInitialState } from '../src/state.js';

/**
 * The same seeded PRNG the rest of the repo uses. Copied rather than imported so
 * the test pins the exact draw order the module consumes: two fresh generators
 * with the same seed must give the module the same sequence.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = () => mulberry32(0x5eed);

/** A normal save with no idle-relevant facts set. */
const fresh = () => createInitialState();

/** The first choice whose reply mentions the lane, so tests read the flag. */
const laneChoice = (result) => result.node.choices.find((c) => c.topic === 'lane_lanterns');

test('the node has Cob’s name, real text and a small set of labelled choices', () => {
  const { node, changed } = cobIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Cob the Lane Porter');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices) && node.choices.length >= 3 && node.choices.length <= 5);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('every choice carries a memory topic string', () => {
  const { node } = cobIdle(fresh(), rng());
  const topics = new Set();
  for (const choice of node.choices) {
    assert.equal(typeof choice.topic, 'string', 'topic is a string');
    assert.ok(choice.topic.length > 0, 'topic is non-empty');
    assert.ok(!topics.has(choice.topic), `topic ${choice.topic} is unique`);
    topics.add(choice.topic);
  }
});

test('determinism: two identical runs produce a byte-identical node', () => {
  const state = fresh();
  state.flags.laneEverLit = true;
  const a = cobIdle(state, rng());
  const b = cobIdle(state, rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
  assert.equal(a.changed, b.changed);
  // A different seed is allowed to choose a different variant, but must still be
  // stable for its own seed.
  const c = cobIdle(state, mulberry32(1));
  const d = cobIdle(state, mulberry32(1));
  assert.equal(JSON.stringify(c.node), JSON.stringify(d.node));
});

test('a lit lane is remarked on', () => {
  const lit = fresh();
  lit.flags.laneEverLit = true;
  const withLit = cobIdle(lit, rng()).node.text;
  const without = cobIdle(fresh(), rng()).node.text;
  assert.match(withLit, /lane|lantern/i, 'the lit lane makes him remark on it');
  assert.match(withLit, /burning|steady light/i, 'a lit lane is claimed as lit');
  assert.notEqual(withLit, without);
  // Both seeded variants must mention the lit lane, not just the first.
  for (const seed of [0, 1, 2, 3]) {
    assert.match(cobIdle(lit, mulberry32(seed)).node.text, /lane|lantern/i);
  }
});

test('the opening does not claim a lane that was never lit', () => {
  // laneEverLit is the only live fact the porter reads: without it a player
  // must not be told the lane is burning — the same truthfulness rule as
  // round 198's wren idle fix.
  const dark = fresh();
  const lit = fresh();
  lit.flags.laneEverLit = true;
  for (const seed of [0, 1, 2, 3]) {
    const darkText = cobIdle(dark, mulberry32(seed)).node.text;
    assert.doesNotMatch(darkText, /burning|steady light|lit again/i,
      `a dark lane is not claimed as lit: ${darkText}`);
    assert.notEqual(darkText, cobIdle(lit, mulberry32(seed)).node.text);
  }
});

test('the lane-lanterns answer reads laneEverLit', () => {
  const dark = fresh();
  const lit = fresh();
  lit.flags.laneEverLit = true;

  const darkReply = laneChoice(cobIdle(dark, rng())).reply;
  const litReply = laneChoice(cobIdle(lit, rng())).reply;
  assert.notEqual(darkReply, litReply, 'the answer changes with the flag');
  assert.match(litReply, /accounted for|walked the round/i);
  assert.match(darkReply, /dark|until somebody/i);
});

test('totality: hostile and null inputs never throw and never emit NaN', () => {
  const hostile = [
    undefined,
    null,
    0,
    42,
    'state',
    [],
    [1, 2, 3],
    {},
    { quests: 'garbage' },
    { quests: null, perks: null, flags: null, inventory: null },
    { quests: [], perks: [], flags: [], inventory: 'not-an-array' },
    { flags: { laneEverLit: 1 } }
  ];
  for (const state of hostile) {
    assert.doesNotThrow(() => cobIdle(state, rng()));
    const { node } = cobIdle(state, rng());
    assert.equal(node.speaker, 'Cob the Lane Porter');
    assert.equal(typeof node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.text), `text is clean: ${node.text}`);
    for (const choice of node.choices) {
      assert.equal(typeof choice.label, 'string');
      assert.equal(typeof choice.topic, 'string');
      assert.equal(typeof choice.reply, 'string');
      assert.ok(!/NaN|undefined/.test(choice.reply), `reply is clean: ${choice.reply}`);
    }
  }
  // A non-object state is not an exchange, so nothing should be remembered.
  assert.equal(cobIdle(null, rng()).changed, false);
  assert.equal(cobIdle(undefined, rng()).changed, false);
});

test('totality: a null or broken rng yields a deterministic default line', () => {
  const state = fresh();
  state.flags.laneEverLit = true;
  for (const badRng of [null, undefined, 0, 'rng', () => NaN, () => Infinity, () => { throw new Error('boom'); }]) {
    const a = cobIdle(state, badRng);
    const b = cobIdle(state, badRng);
    assert.equal(JSON.stringify(a.node), JSON.stringify(b.node), 'broken rng is deterministic');
    assert.equal(a.changed, true, 'a usable state is still an exchange');
    assert.ok(!/NaN/.test(a.node.text));
  }
  // All the broken generators collapse to the same first-variant line.
  const first = cobIdle(state, null).node.text;
  assert.equal(cobIdle(state, () => NaN).node.text, first);
  assert.equal(cobIdle(state, () => { throw new Error('boom'); }).node.text, first);
});

test('a malformed quest table does not break the lantern branch', () => {
  // A corrupt save can carry anything under quests; the module must treat an
  // unrecognised table as "not done" rather than throw or leak a bad value.
  for (const quests of [null, 'done', [], { lanterns: 'garbage' }, { lanterns: 'done' }]) {
    const state = fresh();
    state.quests = quests;
    assert.doesNotThrow(() => cobIdle(state, rng()));
    assert.equal(typeof cobIdle(state, rng()).node.text, 'string');
  }
});

test('he remembers the idle topic you asked about last', () => {
  const state = fresh();
  state.memory.cob = { talks: 1, lastTopic: 'gate_toll', opinion: 0 };
  const recalled = cobIdle(state, rng()).node.text;
  const plain = cobIdle(fresh(), rng()).node.text;
  assert.notEqual(recalled, plain, 'the recall changes the opening');
  assert.match(recalled, /toll pays for|porter who carries/i);
  // The choices are still offered, so the player can ask again or ask something new.
  assert.ok(cobIdle(state, rng()).node.choices.length >= 3);
});

test('the recall is suppressed when the live opening is already that topic', () => {
  const state = fresh();
  state.flags.laneEverLit = true;
  state.memory.cob = { talks: 1, lastTopic: 'lane_lanterns', opinion: 0 };
  const text = cobIdle(state, rng()).node.text;
  assert.doesNotMatch(text, /You asked me about the lane lanterns/,
    'the live line stands in for the recall');
  assert.match(text, /lane|lantern/i);
});

test('a malformed memory table is ignored, not fatal', () => {
  for (const memory of [null, 'x', [], { cob: 'x' }, { cob: { lastTopic: 42 } }, { cob: { lastTopic: 'nonsense' } }]) {
    const state = fresh();
    state.memory = memory;
    assert.doesNotThrow(() => cobIdle(state, rng()));
    assert.equal(typeof cobIdle(state, rng()).node.text, 'string');
    assert.ok(!/NaN|undefined/.test(cobIdle(state, rng()).node.text));
  }
});

test('inherited object keys are not mistaken for remembered topics', () => {
  for (const topic of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const state = fresh();
    state.memory.cob = { talks: 1, lastTopic: topic, opinion: 0 };
    const { node } = cobIdle(state, rng());
    assert.equal(typeof node.text, 'string', `${topic} must not replace the line`);
    assert.doesNotMatch(node.text, /native code|\[object Object\]/);
    assert.equal(node.text, cobIdle(fresh(), rng()).node.text, `${topic} reads as nothing remembered`);
  }
});

// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Cob opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = cobIdle(state, rng(), phase).node.text;
    assert.notEqual(text, cobIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
});

test('at day or with no phase, Cob keeps the generic default line', () => {
  const state = fresh();
  assert.doesNotMatch(cobIdle(state, rng(), 'day').node.text, /lantern/i);
  assert.equal(cobIdle(state, rng(), undefined).node.text, cobIdle(state, rng()).node.text);
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => cobIdle(state, rng(), junk));
    assert.doesNotMatch(cobIdle(state, rng(), junk).node.text, /lantern/i);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const lit = fresh();
  lit.flags.laneEverLit = true;
  assert.match(cobIdle(lit, rng(), 'dusk').node.text, /lane|lantern/i,
    'a lit lane is a live fact and wins over the dusk line');
  const recalled = fresh();
  recalled.memory.cob = { talks: 1, lastTopic: 'wren', opinion: 0 };
  assert.match(cobIdle(recalled, rng(), 'dusk').node.text, /You asked about Wren/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = cobIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// --- Round 235: "How is Wren’s book?" reads the missing-ledger errand
const wrenChoice = (result) => result.node.choices.find((c) => c.topic === 'wren');
const withLedger = (status, outcome) => {
  const state = fresh();
  state.quests.ledger = status;
  if (outcome !== undefined) state.outcomes.ledger = outcome;
  return state;
};
const wrenReplyAt = (status, outcome) => wrenChoice(cobIdle(withLedger(status, outcome), rng())).reply;

test('the Wren answer reads the ledger errand: fresh, steps, branches', () => {
  assert.equal(wrenReplyAt('none'), 'She keeps the book straight, even when the traders will not. The ledger balances on her watch, or it does not balance.',
    'a fresh game keeps the original line');
  const started = wrenReplyAt('started');
  const booked = wrenReplyAt('booked');
  const recovered = wrenReplyAt('recovered');
  const named = wrenReplyAt('done', 'name');
  const covered = wrenReplyAt('done', 'cover');
  const closed = wrenReplyAt('done');
  const all = [started, booked, recovered, named, covered, closed];
  assert.equal(new Set(all).size, 6, 'each ledger state has its own wording');
  for (const line of [started, booked, recovered]) {
    assert.doesNotMatch(line, /balances|terms even|straight again/i, `an open ledger is not claimed closed: ${line}`);
  }
  assert.match(started, /short one book|walked off/i);
  assert.match(booked, /name/i);
  assert.match(recovered, /holding it/i);
  assert.match(named, /named/i);
  assert.match(covered, /no names were sold/i);
  assert.doesNotMatch(closed, /named in it|no names were sold|balances/i, 'a closed column never claims which way');
});

test('the recorded ledger branch beats the in-flight step', () => {
  assert.equal(wrenReplyAt('started', 'name'), wrenReplyAt('done', 'name'));
  assert.equal(wrenReplyAt('started', 'cover'), wrenReplyAt('done', 'cover'));
  assert.equal(wrenReplyAt('booked', 'name'), wrenReplyAt('done', 'name'));
});

test('junk ledger tables never throw and fall back to the neutral wording', () => {
  const original = wrenReplyAt('none');
  const junk = [
    { ...fresh(), quests: null },
    { ...fresh(), quests: { ledger: 9 } },
    { ...fresh(), quests: { ledger: ['done'] } },
    { ...fresh(), quests: { ledger: 'done' }, outcomes: null },
    { ...fresh(), quests: { ledger: 'done' }, outcomes: { ledger: 'teleported' } },
    { ...fresh(), quests: { ledger: 'done' }, outcomes: [] }
  ];
  for (const state of junk) {
    assert.doesNotThrow(() => cobIdle(state, rng()));
    const reply = wrenChoice(cobIdle(state, rng())).reply;
    assert.equal(typeof reply, 'string');
    assert.ok(!/NaN|undefined|null/.test(reply), `clean reply: ${reply}`);
  }
  assert.equal(wrenChoice(cobIdle(junk[0], rng())).reply, original);
  assert.equal(wrenChoice(cobIdle(junk[1], rng())).reply, original);
  assert.equal(wrenChoice(cobIdle(junk[2], rng())).reply, original);
  assert.equal(wrenChoice(cobIdle(junk[3], rng())).reply, wrenReplyAt('done'));
  assert.equal(wrenChoice(cobIdle(junk[4], rng())).reply, wrenReplyAt('done'));
  assert.equal(wrenChoice(cobIdle(junk[5], rng())).reply, wrenReplyAt('done'));
  const throwingQuests = fresh();
  Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(wrenChoice(cobIdle(throwingQuests, rng())).reply, original);
  const throwingOutcomes = withLedger('started', 'name');
  Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
  assert.equal(wrenChoice(cobIdle(throwingOutcomes, rng())).reply, wrenReplyAt('started'),
    'a throwing outcomes table falls back to the in-flight step, not the settled branch');
  const throwingDone = fresh();
  throwingDone.quests.ledger = 'done';
  Object.defineProperty(throwingDone, 'outcomes', { get() { throw new Error('boom'); } });
  assert.equal(wrenChoice(cobIdle(throwingDone, rng())).reply, wrenReplyAt('done'));
});

test('the four choices keep their order, labels and topics', () => {
  const { node } = cobIdle(withLedger('started'), rng());
  assert.deepEqual(node.choices.map((c) => c.topic), ['lane_lanterns', 'gate_toll', 'crates', 'wren']);
  assert.equal(node.choices[3].label, 'How is Wren’s book?');
});

test('the Wren recall line no longer claims the book balances', () => {
  const state = fresh();
  state.memory.cob = { talks: 1, lastTopic: 'wren', opinion: 0 };
  const text = cobIdle(state, rng()).node.text;
  assert.match(text, /^You asked about Wren/);
  assert.doesNotMatch(text, /balanc/i, 'the recall makes no claim the porter cannot know');
});

// ---- Round 236: the gate-toll answer reads the toll errand ----

const gateChoice = (result) => result.node.choices.find((c) => c.topic === 'gate_toll');
const withToll = (status, outcome) => {
  const state = fresh();
  state.quests.toll = status;
  if (outcome !== undefined) state.outcomes.toll = outcome;
  return state;
};
const gateReplyAt = (status, outcome) => gateChoice(cobIdle(withToll(status, outcome), rng())).reply;

test('the gate-toll answer reads the toll row: fresh, steps, branches', () => {
  assert.equal(gateReplyAt('none'), 'The gate, the oil, the ladder. The toll is how the lane stays lit, and a lit lane is how the porter keeps his rounds.',
    'a fresh game keeps the original line');
  const started = gateReplyAt('started');
  const collected = gateReplyAt('collected');
  const waived = gateReplyAt('waived');
  const closed = gateReplyAt('done');
  assert.equal(new Set([started, collected, waived, closed]).size, 4, 'each toll state has its own wording');
  for (const line of [started, closed]) {
    assert.ok(!/NaN|undefined|null/.test(line), `clean reply: ${line}`);
  }
  assert.match(started, /Oswin/);
  assert.match(started, /three weeks/);
  assert.doesNotMatch(started, /paid at last|waived|collected/i, 'an open toll is not claimed settled');
  assert.match(collected, /paid at last/i);
  assert.doesNotMatch(collected, /waived/i);
  assert.match(waived, /waived, not paid/i);
  assert.match(closed, /closed/i);
  assert.doesNotMatch(closed, /paid at last|waived|collected/i, 'a closed column never claims which way');
});

test('the recorded toll branch beats the in-flight step', () => {
  assert.equal(gateReplyAt('started', 'collected'), gateReplyAt('done', 'collected'));
  assert.equal(gateReplyAt('started', 'waived'), gateReplyAt('done', 'waived'));
  assert.equal(gateReplyAt('started', 'teleported'), gateReplyAt('started'));
  assert.equal(gateReplyAt('none', 'collected'), gateReplyAt('done', 'collected'));
});

test('junk toll tables never throw and fall back to the neutral or step wording', () => {
  const original = gateReplyAt('none');
  const junk = [
    { ...fresh(), quests: null },
    { ...fresh(), quests: { toll: 9 } },
    { ...fresh(), quests: { toll: ['done'] } },
    { ...fresh(), quests: { toll: 'done' }, outcomes: null },
    { ...fresh(), quests: { toll: 'done' }, outcomes: { toll: 'teleported' } },
    { ...fresh(), quests: { toll: 'done' }, outcomes: [] }
  ];
  for (const state of junk) {
    assert.doesNotThrow(() => cobIdle(state, rng()));
    const reply = gateChoice(cobIdle(state, rng())).reply;
    assert.equal(typeof reply, 'string');
    assert.ok(!/NaN|undefined|null|THREW/.test(reply), `clean reply: ${reply}`);
  }
  assert.equal(gateChoice(cobIdle(junk[0], rng())).reply, original);
  assert.equal(gateChoice(cobIdle(junk[1], rng())).reply, original);
  assert.equal(gateChoice(cobIdle(junk[2], rng())).reply, original);
  assert.equal(gateChoice(cobIdle(junk[3], rng())).reply, gateReplyAt('done'));
  assert.equal(gateChoice(cobIdle(junk[4], rng())).reply, gateReplyAt('done'));
  assert.equal(gateChoice(cobIdle(junk[5], rng())).reply, gateReplyAt('done'));
  assert.equal(gateReplyAt('started', 'done'), gateReplyAt('started'), 'a junk outcome leaves the in-flight step');
  const throwingQuests = fresh();
  Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(gateChoice(cobIdle(throwingQuests, rng())).reply, original);
  const throwingOutcomes = withToll('started', 'collected');
  Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
  assert.equal(gateChoice(cobIdle(throwingOutcomes, rng())).reply, gateReplyAt('started'),
    'a throwing outcomes table falls back to the in-flight step, not the settled branch');
  const throwingDone = fresh();
  throwingDone.quests.toll = 'done';
  Object.defineProperty(throwingDone, 'outcomes', { get() { throw new Error('boom'); } });
  assert.equal(gateChoice(cobIdle(throwingDone, rng())).reply, gateReplyAt('done'));
});

test('a live toll state leaves the four choices in order with their labels and topics', () => {
  for (const status of ['started', 'collected', 'waived', 'done']) {
    const { node } = cobIdle(withToll(status), rng());
    assert.deepEqual(node.choices.map((c) => c.topic), ['lane_lanterns', 'gate_toll', 'crates', 'wren']);
    assert.equal(node.choices[1].label, 'What does the gate toll actually pay for?');
  }
});

test('the gate-toll recall still makes no claim about payment', () => {
  for (const status of ['none', 'started', 'done']) {
    const state = withToll(status);
    state.memory.cob = { talks: 1, lastTopic: 'gate_toll', opinion: 0 };
    const text = cobIdle(state, rng()).node.text;
    assert.match(text, /toll pays for|porter who carries/i);
    assert.doesNotMatch(text, /paid at last|waived/i, 'the recall makes no claim about how the toll was settled');
  }
});

// --- Round 238: "Are the crates for the Watch really?" reads the key errand
const cratesChoice = (result) => result.node.choices.find((c) => c.topic === 'crates');
const withKey = (status) => {
  const state = fresh();
  if (status) state.quests.key = status;
  return state;
};
const cratesReplyAt = (status) => cratesChoice(cobIdle(withKey(status), rng())).reply;

test('the crates answer reads the key errand: fresh, started, found, done', () => {
  assert.equal(cratesReplyAt('none'),
    'Stacked for the Watch and stacked to stay. Touch one and Wren will have your name for more than the book.');
  const started = cratesReplyAt('started');
  const found = cratesReplyAt('found');
  const done = cratesReplyAt('done');
  assert.match(started, /key/i);
  assert.match(started, /east wall|grass/i, 'the started line points at the grass by the crates');
  assert.match(found, /key/i);
  assert.match(found, /Halden/, 'the found line names Halden');
  assert.match(done, /key/i);
  assert.match(done, /gate/i);
  assert.equal(new Set([cratesReplyAt('none'), started, found, done]).size, 4, 'four distinct crates replies');
  assert.doesNotMatch(found, /your pack|you carry/i, 'the porter cannot see the player’s pack');
});

test('the crates answer is total: junk key rows never throw and fall back to the fresh line', () => {
  const freshLine = cratesReplyAt('none');
  const cases = [
    () => ({ ...fresh(), quests: null }),
    () => ({ ...fresh(), quests: { key: 9 } }),
    () => ({ ...fresh(), quests: { key: 'teleported' } }),
    () => ({ ...fresh(), quests: { key: null } })
  ];
  for (const make of cases) {
    let reply;
    assert.doesNotThrow(() => { reply = cratesChoice(cobIdle(make(), rng())).reply; });
    assert.equal(reply, freshLine);
    assert.doesNotMatch(reply, /NaN|undefined/);
  }
  const throwing = fresh();
  Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(cratesChoice(cobIdle(throwing, rng())).reply, freshLine,
    'a throwing quests table falls back to the fresh crates line');
});

test('a live key errand leaves the four choices in order with their labels and topics', () => {
  for (const status of ['none', 'started', 'found', 'done']) {
    const { node } = cobIdle(withKey(status), rng());
    assert.deepEqual(node.choices.map((c) => c.topic), ['lane_lanterns', 'gate_toll', 'crates', 'wren']);
    assert.equal(node.choices[2].label, 'Are the crates for the Watch really?');
  }
});

test('the crates answer is deterministic and the crates recall still says only what the porter knows', () => {
  assert.equal(JSON.stringify(cobIdle(withKey('found'), rng())), JSON.stringify(cobIdle(withKey('found'), rng())));
  for (const status of ['none', 'started', 'found', 'done']) {
    const state = withKey(status);
    state.memory.cob = { talks: 1, lastTopic: 'crates', opinion: 0 };
    const text = cobIdle(state, rng()).node.text;
    assert.match(text, /crates/i);
    assert.doesNotMatch(text, /key|gate open/i, 'the crates recall makes no claim about the key');
  }
});

// Round 286: the five spoken banks for Cob's porter round. Each is pure text
// selected by the seeded rng, so the contract is: a non-empty string, the same
// text for the same seed, more than one variant in the bank, and the facts the
// player has to act on kept in every variant.
test('the porter round openers are seeded, varied, and keep their facts', async () => {
  const { cobPorterOfferOpening, cobPorterReply, cobPorterStartedOpening, cobPorterCheckedOpening, cobPorterDoneReply } = await import('../src/cobidle.js');
  const banks = [
    ['offer', cobPorterOfferOpening, /crates?/i],
    ['reply', cobPorterReply, /first day after a dawn/i],
    ['started', cobPorterStartedOpening, /first day after a dawn/i],
    ['checked', cobPorterCheckedOpening, /tally|slip|standing/i],
    ['done', cobPorterDoneReply, /two coins/i]
  ];
  for (const [name, fn, fact] of banks) {
    const first = fn(mulberry32(1));
    assert.equal(typeof first, 'string');
    assert.ok(first.length > 20, `${name} opener has real text`);
    assert.equal(fn(mulberry32(1)), first, `${name} is deterministic for a seed`);
    assert.doesNotMatch(first, /NaN|undefined/);
    assert.match(first, fact, `${name} keeps the fact`);
    const variants = new Set();
    for (let seed = 1; seed <= 40; seed += 1) variants.add(fn(mulberry32(seed)));
    assert.ok(variants.size >= 2, `${name} has more than one variant in its bank`);
    for (const text of variants) assert.doesNotMatch(text, /NaN|undefined/);
  }
});

test('the porter round openers are total on a hostile rng', async () => {
  const { cobPorterOfferOpening, cobPorterReply, cobPorterStartedOpening, cobPorterCheckedOpening, cobPorterDoneReply } = await import('../src/cobidle.js');
  const fns = [cobPorterOfferOpening, cobPorterReply, cobPorterStartedOpening, cobPorterCheckedOpening, cobPorterDoneReply];
  const hostile = [undefined, null, 0, () => NaN, () => -1, () => Infinity, () => 1.5, () => { throw new Error('boom'); }];
  for (const fn of fns) {
    for (const r of hostile) {
      assert.doesNotThrow(() => {
        const text = fn(r);
        assert.equal(typeof text, 'string');
        assert.ok(text.length > 20);
        assert.doesNotMatch(text, /NaN|undefined/);
      });
    }
  }
});
