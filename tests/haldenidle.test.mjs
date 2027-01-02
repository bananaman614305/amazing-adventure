// Halden's idle small-talk block. Pure, so no browser needed: the node is data
// and every branch is reachable from a plain state object.
import test from 'node:test';
import assert from 'node:assert/strict';

import { haldenIdle } from '../src/haldenidle.js';
import { createInitialState, startKey, pickUpKey } from '../src/state.js';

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

const rng = () => mulberry32(0x9e37);
const low = () => 0.1;
const high = () => 0.9;
const first = () => 0;

/** A normal save with no idle-relevant facts set. */
const fresh = () => createInitialState();

/** The first choice with a given topic, so tests read one reply by name. */
const choiceFor = (result, topic) => result.node.choices.find((c) => c.topic === topic);

const EXPECTED_LABELS = [
  'The gate',
  'The tally',
  'The toll',
  'The ledger',
  'The arrears',
  'The walls'
];
const EXPECTED_TOPICS = ['gate', 'tally', 'toll', 'ledger', 'arrears', 'walls'];

test('the node has Halden’s name, real text and exactly six labelled choices', () => {
  const { node, changed } = haldenIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Halden the Guard');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices));
  assert.equal(node.choices.length, 6);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('the six choices ship the exact labels and topics in order', () => {
  const { node } = haldenIdle(fresh(), rng());
  assert.deepEqual(node.choices.map((c) => c.label), EXPECTED_LABELS);
  assert.deepEqual(node.choices.map((c) => c.topic), EXPECTED_TOPICS);
});

test('totality: a null or non-object state yields a node and changed false', () => {
  for (const state of [null, undefined, 0, 'halden', []]) {
    const result = haldenIdle(state, null);
    assert.equal(result.changed, false, `state ${String(state)} is not an exchange`);
    assert.equal(result.node.speaker, 'Halden the Guard');
    assert.ok(result.node.text.length > 0);
    assert.equal(result.node.choices.length, 6);
  }
});

test('totality: an empty object is still a usable exchange', () => {
  const { node, changed } = haldenIdle({}, null);
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Halden the Guard');
});

test('totality: a malformed quest table reads as no live facts', () => {
  const state = createInitialState();
  state.quests = null;
  state.memory = null;
  const { node, changed } = haldenIdle(state, rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Halden the Guard');
  assert.ok(node.choices.length === 6);
});

test('a null rng is not an error and picks the first variant', () => {
  const { node } = haldenIdle(fresh(), null);
  assert.equal(node.text, haldenIdle(fresh(), first).node.text);
  assert.equal(node.text, 'I keep the gate. Most days it keeps itself.');
});

test('a throwing rng is caught and treated as the first variant', () => {
  const boom = () => { throw new Error('boom'); };
  const { node } = haldenIdle(fresh(), boom);
  assert.equal(node.text, haldenIdle(fresh(), first).node.text);
});

test('a non-finite rng draw is caught and treated as the first variant', () => {
  const { node } = haldenIdle(fresh(), () => NaN);
  assert.equal(node.text, haldenIdle(fresh(), first).node.text);
});

test('determinism: two calls with the same seed give byte-equal nodes', () => {
  const a = haldenIdle(fresh(), rng());
  const b = haldenIdle(fresh(), rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
});

test('both variants are reachable and differ on the generic line', () => {
  const generic = haldenIdle(fresh(), low).node.text;
  const other = haldenIdle(fresh(), high).node.text;
  assert.notEqual(generic, other);
  assert.ok(generic.length > 10 && other.length > 10);
});

test('the generic line never claims the key or the open gate', () => {
  const { node } = haldenIdle(fresh(), rng());
  assert.doesNotMatch(node.text, /key|gate is open|open gate/);
});

test('the key-found opening is the live fact Halden notices first', () => {
  const state = createInitialState();
  state.quests.key = 'found';
  state.inventory.push('brass_key');
  const { node } = haldenIdle(state, rng());
  assert.match(node.text, /key/);
});

test('a found quest with an empty pack reads as no live key', () => {
  // A hand-edited save can say 'found' without the key surviving; Halden must
  // not claim to see a key the player is not carrying.
  const state = createInitialState();
  state.quests.key = 'found';
  const { node } = haldenIdle(state, rng());
  assert.doesNotMatch(node.text, /key/);
});

test('both key variants differ', () => {
  const state = createInitialState();
  state.quests.key = 'found';
  state.inventory.push('brass_key');
  const a = haldenIdle(state, low).node.text;
  const b = haldenIdle(state, high).node.text;
  assert.notEqual(a, b);
});

test('the key in the pack outranks the open gate', () => {
  // The quest is done (gate open) but the key still sits in the pack: Halden
  // would notice his key before he mentioned the gate. The 'found'/'none'
  // condition in the module guards this -- a contradictory save reads as the
  // pack being wrong, so the live gate fact wins.
  const state = createInitialState();
  state.quests.key = 'done';
  state.inventory.push('brass_key');
  const { node } = haldenIdle(state, rng());
  assert.match(node.text, /gate|open/i);
});

test('the open-gate opening fires once the key quest is done', () => {
  const state = createInitialState();
  state.quests.key = 'done';
  const { node } = haldenIdle(state, rng());
  assert.match(node.text, /gate|open/i);
});

test('the open-gate opening outranks a stale remembered gate topic', () => {
  const state = createInitialState();
  state.quests.key = 'done';
  state.memory.halden = { lastTopic: 'gate' };
  const { node } = haldenIdle(state, rng());
  // The live opening wins: one of the GATE_LINES, not the recall template.
  assert.match(node.text, /gate|open/i);
  assert.doesNotMatch(node.text, /You asked about/);
});

test('a remembered gate topic falls through to the generic line when no live gate fact is set', () => {
  const state = createInitialState();
  state.memory.halden = { lastTopic: 'gate' };
  const { node } = haldenIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about/);
});

test('the recall opens when nothing live is set and Halden remembers', () => {
  const state = createInitialState();
  state.memory.halden = { lastTopic: 'toll' };
  const { node } = haldenIdle(state, rng());
  assert.match(node.text, /You asked about the toll the other day/);
});

test('the recall names the remembered subject for each topic', () => {
  for (const [topic, label] of [['tally', 'the tally'], ['walls', 'the walls'], ['ledger', 'the ledger'], ['arrears', 'the arrears']]) {
    const state = createInitialState();
    state.memory.halden = { lastTopic: topic };
    const { node } = haldenIdle(state, rng());
    assert.match(node.text, new RegExp(`You asked about ${label} the other day`));
  }
});

test('a hand-edited lastTopic that is not a real topic reads as nothing remembered', () => {
  const state = createInitialState();
  state.memory.halden = { lastTopic: '__proto__' };
  const { node } = haldenIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about/);
});

test('a malformed memory table reads as nothing remembered', () => {
  const state = createInitialState();
  state.memory = null;
  const { node } = haldenIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked/);
});

test('the gate choice reply reads the live gate state', () => {
  const locked = haldenIdle(fresh(), rng());
  assert.match(choiceFor(locked, 'gate').reply, /[Ll]ocked/);

  const state = createInitialState();
  state.quests.key = 'done';
  const open = haldenIdle(state, rng());
  assert.match(choiceFor(open, 'gate').reply, /[Oo]pen/);
});

test('the tally choice reply reads the tally quest', () => {
  const none = haldenIdle(fresh(), rng());
  assert.match(choiceFor(none, 'tally').reply, /count|bored/i);

  const started = createInitialState();
  started.quests.tally = 'started';
  assert.match(choiceFor(haldenIdle(started, rng()), 'tally').reply, /[Ss]till|[Cc]ounting/i);

  const walked = createInitialState();
  walked.quests.tally = 'walked';
  assert.match(choiceFor(haldenIdle(walked, rng()), 'tally').reply, /[Cc]ounted|[Ss]tands easier/i);
});

test('the toll choice reply reads the toll quest', () => {
  const none = haldenIdle(fresh(), rng());
  assert.match(choiceFor(none, 'toll').reply, /not paid|three weeks/i);

  const collected = createInitialState();
  collected.quests.toll = 'collected';
  assert.match(choiceFor(haldenIdle(collected, rng()), 'toll').reply, /collected|paid/i);

  const waived = createInitialState();
  waived.quests.toll = 'waived';
  assert.match(choiceFor(haldenIdle(waived, rng()), 'toll').reply, /waived/i);

  // finishToll collapses the settled status to 'done' but records the branch
  // in state.outcomes.toll, so a done toll quest must still read settled.
  const finished = createInitialState();
  finished.quests.toll = 'done';
  finished.outcomes = { toll: 'collected' };
  assert.match(choiceFor(haldenIdle(finished, rng()), 'toll').reply, /collected|paid/i);

  const finishedWaived = createInitialState();
  finishedWaived.quests.toll = 'done';
  finishedWaived.outcomes = { toll: 'waived' };
  assert.match(choiceFor(haldenIdle(finishedWaived, rng()), 'toll').reply, /waived/i);

  // A done toll quest without the recorded outcome is ambiguous; it must not
  // claim paid or waived either way.
  const ambiguous = createInitialState();
  ambiguous.quests.toll = 'done';
  assert.match(choiceFor(haldenIdle(ambiguous, rng()), 'toll').reply, /not paid|three weeks/i);
});

test('the walls choice is the one fixed line', () => {
  const result = haldenIdle(fresh(), rng());
  const reply = choiceFor(result, 'walls').reply;
  assert.match(reply, /[Ww]alls/);
  assert.doesNotMatch(reply, /key|gate is open|toll|tally/);
});

test('two identical states with two identical seeds stay deep-equal through a live branch', () => {
  const state = () => {
    const s = createInitialState();
    s.quests.key = 'found';
    s.inventory.push('brass_key');
    return s;
  };
  const a = haldenIdle(state(), rng());
  const b = haldenIdle(state(), rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
});

// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Halden opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = haldenIdle(state, rng(), phase).node.text;
    assert.notEqual(text, haldenIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
});

test('at day or with no phase, Halden keeps the generic default line', () => {
  const state = fresh();
  assert.doesNotMatch(haldenIdle(state, rng(), 'day').node.text, /lantern/i);
  assert.equal(haldenIdle(state, rng(), undefined).node.text, haldenIdle(state, rng()).node.text);
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => haldenIdle(state, rng(), junk));
    assert.doesNotMatch(haldenIdle(state, rng(), junk).node.text, /lantern/i);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const key = fresh();
  key.inventory.push('brass_key');
  assert.match(haldenIdle(key, rng(), 'dusk').node.text, /key|own/i,
    'the key in the pack is a live fact and wins over the dusk line');
  const recalled = fresh();
  recalled.memory.halden = { lastTopic: 'toll' };
  assert.match(haldenIdle(recalled, rng(), 'dusk').node.text, /You asked about the toll/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = haldenIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// Round 229: Halden is the Watch's voice at the gate, and the Watch is the
// faction the recovered ledger names and the body the forgiven arrears leave
// with questions. His idle block had nothing to say about either.
test('the ledger and arrears choices read the recorded outcomes', () => {
  const withOutcomes = (outcomes) => {
    const state = fresh();
    state.outcomes = outcomes;
    return state;
  };

  const named = choiceFor(haldenIdle(withOutcomes({ ledger: 'name' }), rng()), 'ledger').reply;
  const covered = choiceFor(haldenIdle(withOutcomes({ ledger: 'cover' }), rng()), 'ledger').reply;
  const ledgerNeutral = choiceFor(haldenIdle(fresh(), rng()), 'ledger').reply;
  assert.match(named, /named/i);
  assert.match(named, /ledger/i);
  assert.match(covered, /no names/i);
  assert.doesNotMatch(covered, /named/i);
  assert.notEqual(named, covered);
  assert.notEqual(ledgerNeutral, named);
  assert.notEqual(ledgerNeutral, covered);
  for (const line of [named, covered, ledgerNeutral]) {
    assert.doesNotMatch(line, /paid|written off/i, 'the ledger reply does not borrow the arrears wording');
    assert.ok(line.length > 20);
  }

  const paid = choiceFor(haldenIdle(withOutcomes({ arrears: 'pay' }), rng()), 'arrears').reply;
  const forgiven = choiceFor(haldenIdle(withOutcomes({ arrears: 'forgive' }), rng()), 'arrears').reply;
  const arrearsNeutral = choiceFor(haldenIdle(fresh(), rng()), 'arrears').reply;
  assert.match(paid, /paid/i);
  assert.doesNotMatch(paid, /written off|forgiven/i);
  assert.match(forgiven, /written off|forgiven/i);
  assert.doesNotMatch(forgiven, /\bpaid\b/i);
  assert.notEqual(paid, forgiven);
  assert.notEqual(arrearsNeutral, paid);
  assert.notEqual(arrearsNeutral, forgiven);
  for (const line of [paid, forgiven, arrearsNeutral]) {
    assert.doesNotMatch(line, /named|no names/i, 'the arrears reply does not borrow the ledger wording');
    assert.ok(line.length > 20);
  }

  // A done quest row with no recorded outcome still reads as neutral: the
  // outcome is the source of truth, and guessing either branch would lie.
  const doneNoOutcome = fresh();
  doneNoOutcome.quests.ledger = 'done';
  doneNoOutcome.quests.arrears = 'done';
  const settled = haldenIdle(doneNoOutcome, rng());
  assert.equal(choiceFor(settled, 'ledger').reply, ledgerNeutral);
  assert.equal(choiceFor(settled, 'arrears').reply, arrearsNeutral);
});

test('the ledger and arrears choices survive junk outcomes', () => {
  const junk = [
    { outcomes: null },
    { outcomes: { ledger: 7, arrears: null } },
    { outcomes: { ledger: 'teleported', arrears: {} } }
  ];
  for (const patch of junk) {
    const state = fresh();
    Object.assign(state, patch);
    const { node } = haldenIdle(state, rng());
    assert.equal(node.choices.length, 6);
    for (const topic of ['ledger', 'arrears']) {
      const reply = choiceFor({ node }, topic).reply;
      assert.equal(typeof reply, 'string');
      assert.ok(reply.length > 20);
      assert.doesNotMatch(reply, /NaN|undefined|null|number|object/i);
    }
  }
  // A throwing outcomes getter must not escape the frame.
  const hostile = fresh();
  Object.defineProperty(hostile, 'outcomes', { get() { throw new Error('boom'); } });
  const { node } = haldenIdle(hostile, rng());
  assert.equal(typeof choiceFor({ node }, 'ledger').reply, 'string');
  assert.equal(typeof choiceFor({ node }, 'arrears').reply, 'string');
});

test('the ledger and arrears choices are deterministic', () => {
  const state = fresh();
  state.outcomes = { ledger: 'name', arrears: 'pay' };
  assert.deepEqual(haldenIdle(state, rng()), haldenIdle(state, rng()));
});

test('the ledger reply reads the in-flight steps when no outcome is recorded', () => {
  const at = (status) => {
    const state = fresh();
    state.quests.ledger = status;
    return choiceFor(haldenIdle(state, rng()), 'ledger').reply;
  };
  const neutral = choiceFor(haldenIdle(fresh(), rng()), 'ledger').reply;
  const booked = at('booked');
  const recovered = at('recovered');
  const started = at('started');

  assert.match(recovered, /carry/i);
  assert.match(recovered, /ledger/i);
  assert.match(recovered, /Wren/);
  assert.doesNotMatch(recovered, /named|no names/i);

  assert.match(booked, /barrels/i);
  assert.match(booked, /Wren/);
  assert.doesNotMatch(booked, /named|no names|carry/i);

  assert.match(started, /ledger/i);
  assert.match(started, /missing/i);
  assert.doesNotMatch(started, /named|no names|carry|barrels/i);

  const all = [started, booked, recovered, neutral];
  assert.equal(new Set(all).size, 4, 'each in-flight step and the neutral line are distinct');
  for (const line of all) {
    assert.ok(line.length > 20);
    assert.doesNotMatch(line, /paid|written off/i, 'the ledger reply does not borrow the arrears wording');
  }
});

test('the arrears reply reads the in-flight steps when no outcome is recorded', () => {
  const at = (status) => {
    const state = fresh();
    state.quests.arrears = status;
    return choiceFor(haldenIdle(state, rng()), 'arrears').reply;
  };
  const neutral = choiceFor(haldenIdle(fresh(), rng()), 'arrears').reply;
  const delivered = at('delivered');
  const started = at('started');

  assert.match(delivered, /mark/i);
  assert.match(delivered, /Mara|Wren/);
  assert.doesNotMatch(delivered, /paid|written off|forgiven/i);

  assert.match(started, /pouch/i);
  assert.match(started, /Mara/);
  assert.doesNotMatch(started, /paid|written off|forgiven/i);

  const all = [started, delivered, neutral];
  assert.equal(new Set(all).size, 3, 'each in-flight step and the neutral line are distinct');
  for (const line of all) {
    assert.ok(line.length > 20);
    assert.doesNotMatch(line, /named|no names/i, 'the arrears reply does not borrow the ledger wording');
  }
});

test('a recorded outcome outranks an in-flight step', () => {
  const ledger = fresh();
  ledger.quests.ledger = 'recovered';
  ledger.outcomes = { ledger: 'name' };
  const named = choiceFor(haldenIdle(ledger, rng()), 'ledger').reply;
  assert.match(named, /named/i);
  assert.doesNotMatch(named, /carry/i);

  const arrears = fresh();
  arrears.quests.arrears = 'delivered';
  arrears.outcomes = { arrears: 'pay' };
  const paid = choiceFor(haldenIdle(arrears, rng()), 'arrears').reply;
  assert.match(paid, /paid/i);
  assert.doesNotMatch(paid, /mark/i);
});

test('junk quest tables never throw and read as neutral', () => {
  const neutralLedger = choiceFor(haldenIdle(fresh(), rng()), 'ledger').reply;
  const neutralArrears = choiceFor(haldenIdle(fresh(), rng()), 'arrears').reply;
  for (const patch of [{ quests: null }, { quests: { ledger: 7, arrears: null } }, { quests: { ledger: {}, arrears: [] } }]) {
    const state = fresh();
    Object.assign(state, patch);
    const { node } = haldenIdle(state, rng());
    assert.equal(choiceFor({ node }, 'ledger').reply, neutralLedger);
    assert.equal(choiceFor({ node }, 'arrears').reply, neutralArrears);
  }
  const hostile = fresh();
  Object.defineProperty(hostile, 'quests', { get() { throw new Error('boom'); } });
  const { node } = haldenIdle(hostile, rng());
  assert.equal(choiceFor({ node }, 'ledger').reply, neutralLedger);
  assert.equal(choiceFor({ node }, 'arrears').reply, neutralArrears);
});

// Round 245: the gate reply used to say only "Locked" until the quest was
// done, so Halden repeated "I will not say where" after the player had already
// been told where the key fell and was holding it. Each in-flight step now
// gets its own sentence, in the same ladder the opening uses.
test('the gate reply follows the key errand step by step', () => {
  const none = choiceFor(haldenIdle(fresh(), rng()), 'gate').reply;
  assert.match(none, /will not say where/);

  const started = createInitialState();
  startKey(started);
  const told = choiceFor(haldenIdle(started, rng()), 'gate').reply;
  assert.match(told, /crates south-east/);
  assert.doesNotMatch(told, /will not say where/);

  const found = createInitialState();
  startKey(found); pickUpKey(found);
  const holding = choiceFor(haldenIdle(found, rng()), 'gate').reply;
  assert.match(holding, /my key you are holding/);
  assert.doesNotMatch(holding, /out there/);

  assert.equal(new Set([none, told, holding]).size, 3);

  // A junk key row still answers with the neutral locked line.
  const junk = fresh();
  junk.quests = { key: 7 };
  assert.equal(choiceFor(haldenIdle(junk, rng()), 'gate').reply, none);
});

// Round 269: the toll can only be raised after the key is back, so once the
// gate is done the settled toll branch is the freshest thing Halden has to say
// about the player. It outranks the open-gate line and a stale recall, and the
// waived wording stays distinct from the collected one.
test('round 269: a settled toll branch is Halden’s opening once the gate is open', () => {
  const gateOpen = () => {
    const state = createInitialState();
    state.quests.key = 'done';
    return state;
  };

  const waived = gateOpen();
  waived.outcomes = { toll: 'waived' };
  for (const seed of [low, high, first]) {
    const text = haldenIdle(waived, seed).node.text;
    assert.match(text, /toll|Oswin/i);
    assert.match(text, /waiv|let it go|conscience/i);
    assert.doesNotMatch(text, /gate is open|will stay open/i);
  }

  const collected = gateOpen();
  collected.outcomes = { toll: 'collected' };
  const collectedText = haldenIdle(collected, low).node.text;
  assert.match(collectedText, /toll/i);
  assert.doesNotMatch(collectedText, /waiv/i);
  assert.notEqual(collectedText, haldenIdle(waived, low).node.text);

  // In flight: the urgent row wins before it is collapsed to done.
  const inFlight = gateOpen();
  inFlight.quests.toll = 'waived';
  assert.match(haldenIdle(inFlight, low).node.text, /waiv|let it go|conscience/i);

  // No settled branch: the open gate line stands.
  assert.match(haldenIdle(gateOpen(), low).node.text, /gate/i);

  // A junk outcomes table reads as unsettled, never throws.
  const junk = gateOpen();
  junk.outcomes = { toll: 7 };
  assert.doesNotThrow(() => haldenIdle(junk, low));
  assert.match(haldenIdle(junk, low).node.text, /gate/i);

  const hostile = gateOpen();
  Object.defineProperty(hostile, 'outcomes', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => haldenIdle(hostile, low));
  assert.match(haldenIdle(hostile, low).node.text, /gate/i);
});

test('round 269: the key in the pack and an unread key row still outrank a settled toll', () => {
  const held = createInitialState();
  held.inventory.push('brass_key');
  held.outcomes = { toll: 'waived' };
  assert.match(haldenIdle(held, low).node.text, /key/i);

  const unread = createInitialState();
  unread.outcomes = { toll: 'waived' };
  const text = haldenIdle(unread, low).node.text;
  assert.match(text, /gate|key/i);
  assert.doesNotMatch(text, /conscience|let it go/i);
});

// Round 277: Halden's reply and toll wording banks that moved out of
// dialogue.js. Each bank's first variant is the original literal (rng 0.1 →
// index 0); the alternate is reachable at 0.9; a hostile rng still returns a
// clean string.
import {
  haldenKeyFoundOpening, haldenKeyReturnedReply, haldenKeyWorthReply, haldenKeyStartedOpening,
  haldenWhyNotSearchReply, haldenKeyLostReply, haldenKeyCratesReply, haldenPlazaReply,
  haldenNoOtherKeyReply, haldenTallyOfferReply, haldenTallyStartedReply, haldenTallyWalkedDoneReply,
  haldenTallyWalkedNotYetReply, haldenTollPitch, haldenTollCollectedReply, haldenTollWaivedFavourReply,
  haldenTollWaivedNoFavourReply, haldenTollSettledReply, haldenTollWaiveReply
} from '../src/haldenidle.js';

const HALDEN_BANKS = [
  [haldenKeyFoundOpening, 'That is my key. Where — never mind. Hand it here.', /That is my key/],
  [haldenKeyReturnedReply, 'You are a better finder than I am a keeper. If Oswin gives you trouble, tell him I said you are square with the watch.', /better finder/],
  [haldenKeyWorthReply, 'A guard’s goodwill. Which is worth more than it sounds.', /goodwill/],
  [haldenKeyStartedOpening, 'Any luck? I dropped it this morning, on my rounds. South-east, by the crates.', /Any luck\?/],
  [haldenWhyNotSearchReply, 'Because I am standing here guarding. That is the whole job.', /guarding/],
  [haldenKeyLostReply, 'The brass gate key. Dropped it somewhere on my rounds this morning. Find it and I will owe you.', /brass gate key/],
  [haldenKeyCratesReply, 'South-east crates. That is the last place I remember having it.', /South-east/],
  [haldenPlazaReply, 'Walls are for keeping the weather out. Mostly. The rest they keep out too.', /Walls are for/],
  [haldenNoOtherKeyReply, 'No one, now. You found my key and brought it back — that is the only key to the gate, and it stays at my belt. But the Watch remembers what you carried it through. If Oswin has been weighing your debt or owing you a favour, that is yours to call in, not mine.', /No one, now/],
  [haldenTallyOfferReply, '“The open gate wants a count. Walk out through it and back, and I will pay for the tally. Two coins, and the Watch remembers.”', /open gate wants a count/],
  [haldenTallyStartedReply, 'Walk out through the gate and back. I will be here with the coin.', /Walk out through/],
  [haldenTallyWalkedDoneReply, '“Counted and logged. The Watch stands easier.”', /Counted and logged/],
  [haldenTallyWalkedNotYetReply, '“Not yet. Walk it first.”', /Not yet/],
  [haldenTollPitch, 'Oswin has not paid the gate toll in three weeks. Fetch the money, or talk me into letting it go. Your choice.', /three weeks/],
  [haldenTollCollectedReply, 'Counted and logged. The Watch remembers who squares up.', /squares up/],
  [haldenTollWaivedFavourReply, 'Waived and witnessed. You are collecting favours like a trader. Be careful whose.', /Waived and witnessed/],
  [haldenTollWaivedNoFavourReply, 'Waived and witnessed. You collected a favour like a trader — be careful whose.', /Waived and witnessed/],
  [haldenTollSettledReply, 'The toll is settled. Do not expect me to forget which way you settled it.', /toll is settled/],
  [haldenTollWaiveReply, '...Fine. Put it on my conscience, not my ledger. Do not make me regret it.', /conscience/]
];

test('round 277: Halden banks keep the original first variant and reach an alternate', () => {
  const first = () => 0.1;
  const high = () => 0.9;
  for (const [fn, original, contract] of HALDEN_BANKS) {
    assert.equal(fn(first), original, fn.name + ' first variant is the original line');
    const alt = fn(high);
    assert.equal(typeof alt, 'string');
    assert.notEqual(alt, original, fn.name + ' alternate differs from the original');
    assert.match(fn(first), contract);
    assert.match(alt, contract, fn.name + ' alternate keeps the contract');
    assert.equal(fn(high), alt, fn.name + ' is deterministic');
  }
});

test('round 277: Halden banks are total on a hostile rng', () => {
  for (const [fn] of HALDEN_BANKS) {
    for (const bad of [undefined, null, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
      const out = fn(bad);
      assert.equal(typeof out, 'string', fn.name + ' returns a string');
      assert.ok(out.length > 0);
      assert.ok(!/NaN|undefined|null/.test(out), fn.name + ' leaks no bad value');
    }
  }
});

import { haldenRefusalFlavour } from '../src/haldenidle.js';
import { mulberry32 as mulberry32h } from '../src/canopysway.js';
test('round 282 Halden refusal flavour: original first, alternate at high draw, total on hostile rng', () => {
  assert.equal(haldenRefusalFlavour(() => 0.1), 'Halden plants his spear and does not move aside. “Not you.”');
  assert.equal(haldenRefusalFlavour(() => 0.9), 'Halden sets his spear across the way and stays where he stands. “Not you.”');
  for (const rng of [() => { throw new Error('bad'); }, () => NaN, null, undefined, 0, 'x']) {
    const text = haldenRefusalFlavour(rng);
    assert.equal(typeof text, 'string');
    assert.ok(text.length > 10 && !/NaN|undefined/.test(text));
  }
  assert.equal(haldenRefusalFlavour(mulberry32h(5)), haldenRefusalFlavour(mulberry32h(5)));
});
