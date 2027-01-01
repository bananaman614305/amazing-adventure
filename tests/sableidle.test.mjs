// Sable's idle small-talk block. Pure, so no browser needed: the node is data
// and every branch is reachable from a plain state object.
//
// Sable is the one idle block whose facts move through four stages, so most of
// this file is the opening line told apart: the errand's stage is said live
// whenever the quest row holds one, and only an errand the player has not taken
// is ever described as an offer. The sheet order and the reading flags are
// re-derived in the module rather than imported, so the tests pin the copies
// against fourthmap.js itself: a renamed reading fails here, not in a browser.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  sableIdle, sableNotes, SHEET_ORDER, LANTERN_NOTE,
  KEY_NOTE_STARTED, KEY_NOTE_FOUND, KEY_NOTE_DONE
} from '../src/sableidle.js';
import { createInitialState } from '../src/state.js';
import { visitTerrace } from '../src/terrace.js';
import {
  MAP_PHASES,
  mapReadingAt,
  recordMapReading,
  startMaps,
  drawMaps,
  finishMaps,
  joinList
} from '../src/fourthmap.js';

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

const rng = () => mulberry32(0xc0ffee);
const low = () => 0.1;
const high = () => 0.9;

/** A normal save with no idle-relevant facts set. */
const fresh = () => createInitialState();

/** The first choice with a given topic, so tests read one reply by name. */
const choiceFor = (result, topic) => result.node.choices.find((c) => c.topic === topic);

/** A save with the terrace seen and the errand taken but no readings yet. */
function started() {
  const state = createInitialState();
  visitTerrace(state);
  assert.equal(startMaps(state).changed, true, 'the errand starts from a seen terrace');
  return state;
}

/** A started errand with every sheet in hand, recorded in the game's order. */
function allReadings() {
  const state = started();
  // The same clock positions fourthmap.test.mjs uses, so dawn follows a real
  // night rather than being handed over by the boot clock.
  for (const [seconds, previous] of [[40, 'dawn'], [80, 'day'], [150, 'dusk'], [8, 'night']]) {
    const reading = mapReadingAt(seconds);
    assert.equal(recordMapReading(state, reading, previous).changed, true, reading);
  }
  return state;
}

/** A started errand partway through: only day is in hand. */
function partway() {
  const state = started();
  assert.equal(recordMapReading(state, 'day', null).changed, true);
  return state;
}

/** All four in hand and the sheet drawn, awaiting hand-in. */
function drawnState() {
  const state = allReadings();
  assert.equal(drawMaps(state).changed, true);
  return state;
}

/** All four in hand, drawn and paid. */
function doneState() {
  const state = drawnState();
  assert.equal(finishMaps(state).changed, true);
  return state;
}

const EXPECTED_LABELS = [
  'How stands the fourth map?',
  'Which hour do you draw best?',
  'Anyone else draw maps?',
  'What happens to the old maps?'
];
const EXPECTED_TOPICS = ['errand', 'hours', 'craft', 'oldmaps'];

test('the node has Sable’s name, real text and exactly four labelled choices', () => {
  const { node, changed } = sableIdle(fresh(), rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Sable the Cartographer');
  assert.equal(typeof node.text, 'string');
  assert.ok(node.text.length > 10);
  assert.ok(Array.isArray(node.choices));
  assert.equal(node.choices.length, 4);
  for (const choice of node.choices) {
    assert.equal(typeof choice.label, 'string');
    assert.ok(choice.label.length > 0);
    assert.equal(typeof choice.reply, 'string');
    assert.ok(choice.reply.length > 0);
  }
});

test('the four choices ship the exact labels and topics in order', () => {
  const { node } = sableIdle(fresh(), rng());
  assert.deepEqual(node.choices.map((c) => c.label), EXPECTED_LABELS);
  assert.deepEqual(node.choices.map((c) => c.topic), EXPECTED_TOPICS);
});

test('the module’s sheet order is fourthmap.js’s MAP_PHASES', () => {
  assert.deepEqual(SHEET_ORDER, MAP_PHASES);
  assert.deepEqual(SHEET_ORDER, ['day', 'dusk', 'night', 'dawn']);
});

test('totality: a null or non-object state yields a node and changed false', () => {
  for (const state of [null, undefined, 0, 'sable', [], true]) {
    const result = sableIdle(state, null);
    assert.equal(result.changed, false, `state ${String(state)} is not an exchange`);
    assert.equal(result.node.speaker, 'Sable the Cartographer');
    assert.ok(result.node.text.length > 0);
    assert.equal(result.node.choices.length, 4);
  }
});

test('totality: an empty object is still a usable exchange', () => {
  const { node, changed } = sableIdle({}, null);
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Sable the Cartographer');
  assert.equal(node.choices.length, 4);
});

test('totality: a malformed quests/flags/memory table reads as no live facts', () => {
  const state = createInitialState();
  state.quests = null;
  state.flags = null;
  state.memory = null;
  const { node, changed } = sableIdle(state, rng());
  assert.equal(changed, true);
  assert.equal(node.speaker, 'Sable the Cartographer');
  assert.equal(node.choices.length, 4);
  for (const choice of node.choices) assert.equal(typeof choice.reply, 'string');
});

test('totality: hostile getters never throw out of the module', () => {
  const hostile = {
    get quests() { throw new Error('quests'); },
    get flags() { throw new Error('flags'); },
    get memory() { throw new Error('memory'); }
  };
  const result = sableIdle(hostile, rng());
  assert.equal(result.changed, true);
  assert.equal(result.node.speaker, 'Sable the Cartographer');
  assert.equal(result.node.choices.length, 4);
  for (const choice of result.node.choices) assert.equal(typeof choice.reply, 'string');
});

test('a null rng is not an error and picks the first variant', () => {
  const { node } = sableIdle(fresh(), null);
  assert.equal(node.text, sableIdle(fresh(), () => 0).node.text);
  assert.equal(node.text, 'The plaza is the same place four times a day, and I have drawn each of them.');
});

test('a throwing rng is caught and treated as the first variant', () => {
  const boom = () => { throw new Error('boom'); };
  const { node } = sableIdle(fresh(), boom);
  assert.equal(node.text, sableIdle(fresh(), () => 0).node.text);
});

test('a non-finite rng draw is caught and treated as the first variant', () => {
  const { node } = sableIdle(fresh(), () => NaN);
  assert.equal(node.text, sableIdle(fresh(), () => 0).node.text);
});

test('determinism: two calls with the same seed give byte-equal nodes', () => {
  const a = sableIdle(fresh(), rng());
  const b = sableIdle(fresh(), rng());
  assert.equal(JSON.stringify(a.node), JSON.stringify(b.node));
});

test('both generic variants are reachable and differ', () => {
  const first = sableIdle(fresh(), low).node.text;
  const second = sableIdle(fresh(), high).node.text;
  assert.notEqual(first, second);
  assert.ok(first.length > 10 && second.length > 10);
});

test('the pre-terrace opening never claims the errand is offered or begun', () => {
  // A fresh save has not climbed the ramp, so the hint is the terrace, never a
  // stage of an errand the player could not have taken yet.
  for (const text of [sableIdle(fresh(), low).node.text, sableIdle(fresh(), high).node.text]) {
    assert.doesNotMatch(text, /one more thing I could use|stood up there|hand them over|still owe/i);
  }
});

test('the started errand names the readings still owed, in sheet order', () => {
  const { node } = sableIdle(partway(), low);
  // Day is in hand; dusk, night and dawn are owed, joined with the same `and`
  // the journal and the recording toast use.
  assert.match(node.text, /You still owe me the dusk, night and dawn readings/);
});

test('the started errand with one reading left says “reading”, not “readings”', () => {
  // Every sheet but dawn in hand, so the owed list has one name and the
  // singular is the one the line can be trusted to print.
  const state = started();
  assert.equal(recordMapReading(state, 'day', null).changed, true);
  assert.equal(recordMapReading(state, 'dusk', null).changed, true);
  assert.equal(recordMapReading(state, 'night', null).changed, true);
  const { node } = sableIdle(state, low);
  assert.match(node.text, /You still owe me the dawn reading\b/);
  assert.doesNotMatch(node.text, /dawn readings/);
});

test('the owed list reads exactly as fourthmap.js’s joinList would print it', () => {
  const state = partway();
  const owed = ['dusk', 'night', 'dawn'];
  assert.equal(
    joinList(owed),
    'dusk, night and dawn',
    'the pinning target: this is the sentence the module must reproduce'
  );
  const { node } = sableIdle(state, low);
  assert.ok(node.text.includes(joinList(owed)));
});

test('every sheet in hand is the one “started” state with its own sentence', () => {
  const { node } = sableIdle(allReadings(), rng());
  assert.match(node.text, /all four|Four sheets in your head/i);
  assert.doesNotMatch(node.text, /still owe/i);
});

test('the drawn errand is described as waiting for hand-in, not as owed', () => {
  for (const text of [sableIdle(drawnState(), low).node.text, sableIdle(drawnState(), high).node.text]) {
    assert.match(text, /hand|bring them|sheets are ready/i);
    assert.doesNotMatch(text, /still owe|missing/i);
  }
});

test('the paid errand is never described as owed', () => {
  for (const text of [sableIdle(doneState(), low).node.text, sableIdle(doneState(), high).node.text]) {
    assert.match(text, /fourth map is coming out|inking the last sheet/i);
    assert.doesNotMatch(text, /still owe|still missing|hand them over|hand them in/i);
  }
});

test('an offered-but-unstarted errand after the terrace sounds like an offer', () => {
  const state = createInitialState();
  visitTerrace(state);
  for (const text of [sableIdle(state, low).node.text, sableIdle(state, high).node.text]) {
    assert.match(text, /one more thing I could use|Worth a fourth map\?/);
    assert.doesNotMatch(text, /still owe|hand them over/i);
  }
});

test('an unrecognised quest status is never described as a stage of the errand', () => {
  for (const status of ['paused', 'abandoned', 'DONE-ish', ' ']) {
    const state = createInitialState();
    visitTerrace(state);
    state.quests.maps = status;
    const { node } = sableIdle(state, rng());
    assert.doesNotMatch(node.text, /still owe|hand them over|the errand needs the terrace/i, status);
    // With the terrace seen and an unknown row, the terrace itself is described.
    assert.match(node.text, /terrace|plaza|ring|lanterns/i, status);
  }
});

test('an unrecognised status without the terrace falls through to the generic line', () => {
  const state = createInitialState();
  state.quests.maps = 'paused';
  const { node } = sableIdle(state, low);
  assert.match(node.text, /plaza is the same place four times a day|Dusk is the hardest/);
});

test('the recall opens when nothing live is set and Sable remembers', () => {
  const state = createInitialState();
  state.memory.sable = { lastTopic: 'hours' };
  const { node } = sableIdle(state, rng());
  assert.match(node.text, /You asked about the four hours the other day/);
});

test('the recall names each remembered subject that a live fact does not outrank', () => {
  for (const [topic, label] of [['hours', 'the four hours'], ['craft', 'her craft'], ['oldmaps', 'the old maps']]) {
    const state = createInitialState();
    state.memory.sable = { lastTopic: topic };
    const { node } = sableIdle(state, rng());
    assert.match(node.text, new RegExp(`You asked about ${label} the other day`));
  }
});

test('a remembered errand is suppressed once the terrace is seen', () => {
  // After the climb, the errand fact (offer or stage) is said live, so a stale
  // errand memory must not repeat it in the same breath.
  const state = createInitialState();
  visitTerrace(state);
  state.memory.sable = { lastTopic: 'errand' };
  const { node } = sableIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about the fourth-map errand/);
});

test('a stale errand memory before the terrace falls through to the generic line', () => {
  const state = createInitialState();
  state.memory.sable = { lastTopic: 'errand' };
  const { node } = sableIdle(state, low);
  assert.match(node.text, /plaza is the same place four times a day/);
});

test('a live errand stage outranks a remembered topic', () => {
  const state = started();
  state.memory.sable = { lastTopic: 'hours' };
  const { node } = sableIdle(state, rng());
  assert.doesNotMatch(node.text, /You asked about/);
  assert.match(node.text, /still owe|all four|sheets/i);
});

test('an inherited memory key is not a remembered topic', () => {
  for (const topic of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'terrace']) {
    const state = createInitialState();
    state.memory.sable = { lastTopic: topic };
    const { node } = sableIdle(state, rng());
    assert.doesNotMatch(node.text, /You asked about/);
    assert.doesNotMatch(node.text, /\[native code\]/);
  }
});

test('the errand reply reads the quest row at every stage', () => {
  // None, before the terrace: the directions, never an offer.
  const before = createInitialState();
  assert.match(choiceFor(sableIdle(before, rng()), 'errand').reply, /climb the ramp|terrace/i);

  // None, after the terrace: the offer's first line.
  const offered = createInitialState();
  visitTerrace(offered);
  assert.match(choiceFor(sableIdle(offered, rng()), 'errand').reply, /one more thing I could use/i);

  // Started with a sheet owed: the owed sentence.
  assert.match(choiceFor(sableIdle(partway(), rng()), 'errand').reply, /still owe me the dusk, night and dawn readings/i);

  // Started with every sheet in hand: the drawn line.
  assert.match(choiceFor(sableIdle(allReadings(), rng()), 'errand').reply, /hand them over|handed them over/i);

  // Drawn: the hand-in sentence.
  assert.match(choiceFor(sableIdle(drawnState(), rng()), 'errand').reply, /hand|close the map/i);

  // Done: the paid sentence, and never “owed”.
  const paid = choiceFor(sableIdle(doneState(), rng()), 'errand').reply;
  assert.match(paid, /coming out better|inking the last sheet/i);
  assert.doesNotMatch(paid, /owe|missing/i);
});

test('the errand reply for an unknown status is the neutral craft answer', () => {
  const state = createInitialState();
  state.quests.maps = 'mystery';
  const reply = choiceFor(sableIdle(state, rng()), 'errand').reply;
  assert.match(reply, /dawn, at noon, at dusk and at night|lanterns redraw it/);
  assert.doesNotMatch(reply, /still owe|owe me|hand them/i);
});

test('the three small-talk replies are new ground, not copies of the errand line', () => {
  const result = sableIdle(fresh(), rng());
  const errand = choiceFor(result, 'errand').reply;
  for (const topic of ['hours', 'craft', 'oldmaps']) {
    const reply = choiceFor(result, topic).reply;
    assert.ok(reply.length > 0);
    assert.notEqual(reply, errand, `${topic} must not repeat the errand reply`);
  }
  assert.match(choiceFor(result, 'hours').reply, /Dusk/);
  assert.match(choiceFor(result, 'craft').reply, /never met another/);
  assert.match(choiceFor(result, 'oldmaps').reply, /Rolled in the chest/);
});

test('the idle menu never duplicates a label on Sable’s standing node', () => {
  // Sable's standing nodes already ask "Why four maps?", give the terrace
  // directions and rundown the cast; the idle menu was designed as new ground,
  // the round-202 rule. This pins the four labels apart from those.
  const standing = [
    'Why four maps?',
    'How do I get up on the terrace?',
    'Show me what you are drawing.',
    'What do you know about the people here?',
    'How is the fourth map coming?',
    'About the fourth map.',
    'I have all four readings.',
    'Where can I see all of it at once?',
    'Which hour do you like best?'
  ];
  const labels = sableIdle(fresh(), rng()).node.choices.map((c) => c.label);
  for (const label of labels) {
    assert.ok(!standing.includes(label), `idle label duplicates a standing choice: ${label}`);
  }
});
// --- Round 211: the dusk light speaks (src/duskidle.js)
test('at dusk with no live fact and no recall, Sable opens on the lanterns', () => {
  const state = fresh();
  for (const phase of ['dusk', 'night']) {
    const text = sableIdle(state, rng(), phase).node.text;
    assert.notEqual(text, sableIdle(state, rng(), 'day').node.text, `phase ${phase} remarks on the lit lanterns instead of the default`);
  }
});

test('at day or with no phase, Sable keeps the generic default line', () => {
  const state = fresh();
  assert.doesNotMatch(sableIdle(state, rng(), 'day').node.text, /lantern/i);
  assert.equal(sableIdle(state, rng(), undefined).node.text, sableIdle(state, rng()).node.text);
});

test('a junk phase degrades to the generic default, never a throw', () => {
  const state = fresh();
  for (const junk of [null, undefined, 7, NaN, {}, ['dusk']]) {
    assert.doesNotThrow(() => sableIdle(state, rng(), junk));
    assert.doesNotMatch(sableIdle(state, rng(), junk).node.text, /lantern/i);
  }
});

test('a live fact and a recall still outrank the dusk light', () => {
  const seen = fresh();
  seen.flags.seen_terrace = true;
  assert.notEqual(sableIdle(seen, rng(), 'dusk').node.text, sableIdle(fresh(), rng(), 'dusk').node.text,
    'seeing the terrace is a live fact and wins over the dusk line');
  const recalled = fresh();
  recalled.memory.sable = { lastTopic: 'hours' };
  assert.match(sableIdle(recalled, rng(), 'dusk').node.text, /You asked about the four hours/,
    'the recall outranks the dusk light');
});

test('the dusk-light opening is total on a hostile rng', () => {
  const state = fresh();
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = sableIdle(state, bad, 'dusk');
    assert.equal(typeof node.node.text, 'string');
    assert.ok(!/NaN|undefined|null/.test(node.node.text));
  }
});

// --- Round 270: the pre-terrace notes moved into the ladder -------------------
test('sableNotes names the lantern note once the lantern errand is known', () => {
  const state = fresh();
  assert.deepEqual(sableNotes(state), []);
  state.quests.lanterns = 'started';
  assert.deepEqual(sableNotes(state), [LANTERN_NOTE]);
});

test('sableNotes speaks one key note per live key stage, and any junk row reads as started', () => {
  for (const [value, expected] of [
    ['started', KEY_NOTE_STARTED], ['found', KEY_NOTE_FOUND], ['done', KEY_NOTE_DONE],
    [9, KEY_NOTE_STARTED], ['weird', KEY_NOTE_STARTED]
  ]) {
    const state = fresh();
    state.quests.key = value;
    assert.deepEqual(sableNotes(state), [expected], `key row ${JSON.stringify(value)}`);
  }
});

test('sableNotes is empty for the unknown key row and total on hostile input', () => {
  const state = fresh();
  for (const none of [null, undefined, '', 'none']) {
    state.quests.key = none;
    assert.deepEqual(sableNotes(state), [], `key row ${String(none)} is not a note`);
  }
  for (const bad of [null, undefined, 7, 'x', () => {}]) {
    assert.deepEqual(sableNotes(bad), []);
  }
  const throwing = { get quests() { throw new Error('boom'); } };
  assert.deepEqual(sableNotes(throwing), []);
});

test('sableNotes lists the lantern note before the key note', () => {
  const state = fresh();
  state.quests.lanterns = 'started';
  state.quests.key = 'found';
  assert.deepEqual(sableNotes(state), [LANTERN_NOTE, KEY_NOTE_FOUND]);
});

test('pre-terrace Sable opens on the first note, outranking a recall and the dusk light', () => {
  const state = fresh();
  state.quests.lanterns = 'started';
  state.memory.sable = { lastTopic: 'hours' };
  for (const phase of ['day', 'dusk']) {
    const text = sableIdle(state, rng(), phase).node.text;
    assert.equal(text, `You have been busy. ${LANTERN_NOTE}`, `phase ${phase}`);
  }
  state.quests.key = 'found';
  assert.equal(sableIdle(state, rng(), 'day').node.text, `You have been busy. ${LANTERN_NOTE}`,
    'the first note stays the opening; dialogue.js offers the second as a question');
});

test('a key note alone opens the pre-terrace conversation, and the terrace still outranks notes', () => {
  const state = fresh();
  state.quests.key = 'done';
  assert.equal(sableIdle(state, rng(), 'day').node.text, `You have been busy. ${KEY_NOTE_DONE}`);
  // Once the terrace is seen the terrace branches own the opening, even with notes live.
  state.flags.seen_terrace = true;
  const text = sableIdle(state, rng(), 'day').node.text;
  assert.match(text, /one more thing I could use|You came down from the terrace/);
  assert.doesNotMatch(text, /You have been busy\./);
});

test('the pre-terrace notes opening is total on a hostile rng', () => {
  const state = fresh();
  state.quests.lanterns = 'started';
  for (const bad of [null, undefined, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
    const node = sableIdle(state, bad, 'day');
    assert.equal(node.node.text, `You have been busy. ${LANTERN_NOTE}`);
  }
});

// Round 277: Sable's reply wording that moved out of dialogue.js. In this
// module a hostile rng falls back to 0 (the first variant), so the tests check
// the original at 0.1, the alternate at 0.9 and the totality of every export.
import {
  sableMapsOfferOpening, sableMapsStartedReply, sableMapsDoneReply, sableMapsNotYetReply,
  sableMapsOwedReply, sableMapsAllInReply, sableMapsProgressReply, sableTerraceReply,
  sableDrawingReply, sableWhyFourMapsReply, sableWhereSeeAllReply, sableFavouriteHourReply,
  sablePeopleReply
} from '../src/sableidle.js';

const SABLE_REPLY_BANKS = [
  [sableMapsOfferOpening, 'Sable sets her pen down. “You have been up on the terrace. Then you can do something no one else here has: watch the plaza at dawn, at day, at dusk and at night, and come back and tell me what changed. Four readings, and I will draw the fourth map from them.”', /fourth map/],
  [sableMapsStartedReply, '“Then go up at each hour. Dawn is the one you will have to wait for — the sky has to come up while you are watching it, or it does not count.”', /Dawn/],
  [sableMapsDoneReply, '“Dawn, day, dusk, night — and you saw the difference. Here. Two coins and the Keepers’ thanks. The fourth map is yours as much as mine.”', /Two coins/],
  [sableMapsNotYetReply, '“Not yet. Watch the plaza through every reading first.”', /Not yet/],
  [sableMapsAllInReply, '“You have all four readings. Come down and tell me what changed between them.”', /all four readings/],
  [sableMapsProgressReply, '“Better than the last three. You watched the light change; most people only look at it.”', /Better than the last three/],
  [sableTerraceReply, 'Ramp in the middle of the terrace wall, on the plaza side. Steep, but the view is worth the climb.', /terrace wall/],
  [sableDrawingReply, 'The plaza, four times over. One for each hour the light changes. The dusk sheet is the one I keep redrawing.', /dusk sheet/],
  [sableWhyFourMapsReply, 'Because the plaza is not the same place at dawn, at noon, at dusk and at night. The lanterns redraw it every evening.', /lanterns/],
  [sableWhereSeeAllReply, 'The north terrace. Climb the ramp in the middle of the terrace wall, from the plaza side, and you will see all four lanterns together when they light.', /north terrace/],
  [sableFavouriteHourReply, 'Dusk. Always dusk. Everything goes gold for about a minute and then it is over.', /Dusk/],
  [sablePeopleReply, 'Mara keeps the light. Halden keeps the gate. Oswin keeps accounts of everyone. Pip keeps secrets badly.', /Mara keeps the light/]
];

test('Sable reply banks: original first variant, alternate reachable, deterministic', () => {
  const first = () => 0.1;
  const high = () => 0.9;
  for (const [fn, original, contract] of SABLE_REPLY_BANKS) {
    assert.equal(fn(first), original, fn.name + ' first variant is the original line');
    const alt = fn(high);
    assert.equal(typeof alt, 'string');
    assert.notEqual(alt, original, fn.name + ' alternate differs');
    assert.match(alt, contract, fn.name + ' alternate keeps the contract');
    assert.equal(fn(high), alt, fn.name + ' is deterministic');
  }
});

test('Sable owed-readings reply names the owed list and is total on hostile input', () => {
  assert.equal(sableMapsOwedReply(['day', 'dusk'], () => 0.1),
    '“You still owe me the day and dusk readings. Watch it from the terrace and bring it back.”');
  assert.equal(sableMapsOwedReply(['dawn'], () => 0.9),
    '“You still owe me the dawn reading. Watch from the terrace and bring it back.”');
  for (const bad of [undefined, null, 7, 'day', {}]) {
    const out = sableMapsOwedReply(bad, () => 0.1);
    assert.equal(typeof out, 'string');
    assert.ok(!/NaN|undefined/.test(out));
  }
  for (const [fn] of SABLE_REPLY_BANKS) {
    for (const bad of [undefined, null, 0, 'rng', () => NaN, () => { throw new Error('boom'); }]) {
      const out = fn(bad);
      assert.equal(typeof out, 'string', fn.name + ' returns a string');
      assert.ok(!/NaN|undefined|null/.test(out), fn.name + ' leaks no bad value');
    }
  }
});
