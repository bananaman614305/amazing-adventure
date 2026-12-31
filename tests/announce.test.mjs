// Screen-reader support. The property that matters most: a blind player is told
// what is actually true, and is never told something the game does not know.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, QUEST_ORDER, QUESTS, addPerk, startKey, pickUpKey, returnKey } from '../src/state.js';
import {
  areaName, areaAnnouncement, interactableAnnouncement, questChanges,
  questTitle, coinAnnouncement, describeState, GATE_SENTENCES, gateSentence
} from '../src/announce.js';
import { carriedItems, standingSummary } from '../src/statechanges.js';
import { AREAS } from '../src/areas.js';
import { visitTerrace } from '../src/terrace.js';
import { startMaps, recordMapReading, drawMaps } from '../src/fourthmap.js';

test('every real area has a spoken name that is not its id', () => {
  for (const area of AREAS) {
    const name = areaName(area.id);
    assert.equal(name, area.name);
    assert.notEqual(name, area.id, 'an id is not a spoken name');
  }
});

test('an unknown area is described neutrally, not as a crash', () => {
  assert.equal(areaName('nowhere'), 'the open ground');
  assert.ok(areaAnnouncement(createInitialState(), 'nowhere').length > 10);
});

test('each area announcement says where you are', () => {
  for (const area of AREAS) {
    const text = areaAnnouncement(createInitialState(), area.id);
    assert.ok(text.startsWith(area.name), `${area.id} should open with its name`);
    assert.ok(text.length > 40, `${area.id} needs a real description`);
  }
});

test('an interactable is announced with its real label', () => {
  assert.equal(interactableAnnouncement({ label: 'talk to Oswin' }), 'You can talk to Oswin.');
  assert.equal(interactableAnnouncement(null), '', 'nothing to say when nothing is near');
});

test('a started quest is reported once, and not as progress', () => {
  const before = createInitialState();
  const after = createInitialState();
  after.quests.lanterns = 'started';
  const changes = questChanges(before, after);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].kind, 'started');
  assert.match(changes[0].text, /^New quest: /);
});

test('a finished quest is announced as complete', () => {
  const before = createInitialState();
  before.quests.lanterns = 'started';
  const after = createInitialState();
  after.quests.lanterns = 'done';
  const changes = questChanges(before, after);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].kind, 'done');
  assert.match(changes[0].text, /^Quest complete: /);
});

test('an unchanged state announces nothing at all', () => {
  const state = createInitialState();
  assert.deepEqual(questChanges(state, createInitialState()), []);
});

test('quest titles come from the same table the journal uses', () => {
  for (const questId of QUEST_ORDER) {
    assert.equal(questTitle(questId), QUESTS[questId].title,
      'spoken and written titles must not drift apart');
  }
});

test('a mid-quest step is spoken in words, not as an identifier', () => {
  const before = createInitialState();
  before.quests.lanterns = 'started';
  const after = createInitialState();
  after.quests.lanterns = 'oil_bought';
  const [change] = questChanges(before, after);
  assert.equal(/oil_bought/.test(change.text), false, 'underscores must not be read out');
  assert.match(change.text, /oil bought/i);
});

test('coin changes state the real total, not just the difference', () => {
  const before = createInitialState();
  const after = createInitialState();
  after.flags.coins = 9;
  const text = coinAnnouncement(before, after);
  assert.match(text, /Gained 3 coins/);
  assert.match(text, /You have 9 coins/, 'the player needs to know their balance');
});

test('spending coins is announced as a loss', () => {
  const before = createInitialState();
  before.flags.coins = 10;
  const after = createInitialState();
  after.flags.coins = 4;
  assert.match(coinAnnouncement(before, after), /^Lost 6 coins/);
});

test('a single coin is not called coins', () => {
  const before = createInitialState();
  before.flags.coins = 0;
  const after = createInitialState();
  after.flags.coins = 1;
  const text = coinAnnouncement(before, after);
  assert.match(text, /Gained 1 coin\./);
  assert.equal(/1 coins/.test(text), false);
});

test('an unchanged balance says nothing', () => {
  const state = createInitialState();
  assert.equal(coinAnnouncement(state, createInitialState()), '');
});

test('describing the state reports the gate honestly in both states', () => {
  const locked = createInitialState();
  assert.match(describeState(locked, 'plaza', null), /gate is locked/);
  const open = createInitialState();
  open.quests.key = 'done';
  assert.match(describeState(open, 'plaza', null), /gate is open/);
});

test('describing the state never claims an interactable that is not there', () => {
  const state = createInitialState();
  const text = describeState(state, 'plaza', null);
  assert.equal(/You can /.test(text), false);
  const withItem = describeState(state, 'plaza', { label: 'sit on the bench' });
  assert.match(withItem, /You can sit on the bench\./);
});

test('the description is one readable paragraph, not fragments', () => {
  const text = describeState(createInitialState(), 'plaza', { label: 'talk to Mara' });
  assert.equal(text.includes('  '), false, 'no double spaces');
  assert.match(text, /\.$/, 'ends cleanly');
});

test('describing the state reports what you carry and where you stand', () => {
  // The describe key exists for players who cannot see the HUD, so it must name
  // the pack and the standing, using the very sentences statechanges.js owns.
  const state = createInitialState();
  state.inventory = ['brass_key', 'lantern_oil'];
  state.reputation.keepers = 30;
  const text = describeState(state, 'plaza', null);
  assert.ok(text.includes(carriedItems(state)), 'the carried line must be spoken verbatim');
  assert.ok(text.includes(standingSummary(state)), 'every faction line must be spoken verbatim');
  assert.match(text, /You carry Brass Key, Lantern Oil\./);
  assert.match(text, /Standing with The Keepers: Warm\./);
});

test('an empty pack says nothing about carrying anything', () => {
  const text = describeState(createInitialState(), 'plaza', null);
  assert.equal(/You carry/.test(text), false, 'an empty pack is silence, not "You carry ."');
});

test('describing still ends cleanly and never doubles a space with a pack and standing', () => {
  const state = createInitialState();
  state.inventory = ['rope'];
  const text = describeState(state, 'lane', { label: 'read the notice board' });
  assert.equal(text.includes('  '), false, 'no double spaces');
  assert.match(text, /\.$/);
});

test('describing the state names the favours the journal panel lists', () => {
  // The describe key and the journal panel both read the favour sentence from
  // perks.js, so a blind player hears what a sighted player sees.
  const state = createInitialState();
  addPerk(state, 'oswin_debt', true);
  const text = describeState(state, 'plaza', null);
  assert.ok(text.includes('Favours: Promise to Oswin.'), `missing the favour: ${text}`);
  assert.equal(text.includes('  '), false, 'no double spaces');
});

test('a fresh state mentions no favours at all', () => {
  const text = describeState(createInitialState(), 'plaza', null);
  assert.equal(text.includes('Favours'), false, 'a state with no favours says nothing about them');
});

test('the favour sentence is spoken after what you carry', () => {
  // Order matters for a screen reader: the pack, then the favours, then where
  // you stand reads as one sensible description rather than fragments.
  const state = createInitialState();
  state.inventory = ['rope'];
  addPerk(state, 'oswin_debt', true);
  const text = describeState(state, 'plaza', null);
  const carried = carriedItems(state);
  assert.ok(carried.length > 0);
  assert.equal(text.includes('  '), false, 'no double spaces');
  assert.ok(
    text.indexOf(carried) < text.indexOf('Favours: Promise to Oswin.'),
    'the carried sentence comes before the favours'
  );
});

test('describing the state reports the dusk phase when the clock is passed and the lane is dark', () => {
  // Round 217: the describe key names the hour and the phase, so a blind player
  // hears that the day is moving on. 87 is dusk, and on a fresh save the lane
  // lanterns are NOT lit: the lane only lights once the player walks Oswin's
  // lamp round (`laneLanternsShouldGlow` in areas.js). The sentence must say the
  // phase the world is actually in, not claim lanterns the player never lit.
  const text = describeState(createInitialState(), 'plaza', null, 87);
  assert.match(text, /It is 18:27 and the plaza is in Dusk\./);
  assert.equal(text.includes('lanterns are burning'), false, 'a dark lane is never called burning');
  assert.match(text, /It is/, 'the time sentence is spoken');
});

test('describing the state names the lane lanterns burning only once they are lit', () => {
  // With the lane's own flag set the world glows the lane (`applyPhase` gets
  // laneLanternsShouldGlow === true), so the describe key says the lanterns
  // burn; the hour comes from the same world clock.
  const state = createInitialState();
  state.flags.laneLanternsLit = true;
  assert.match(describeState(state, 'plaza', null, 87), /It is 18:27 and the lane lanterns are burning\./);
  assert.match(describeState(state, 'plaza', null, 142), /It is 01:25 and the lane lanterns are burning\./);
  // The lantern sentence replaces the phase sentence at dusk and night, so the
  // phase word is deliberately absent there.
  assert.equal(describeState(state, 'plaza', null, 87).includes('in Dusk'), false);
});

test('a lit lane flag in day still names the Day phase, never burning lanterns', () => {
  // The world rule returns false in day regardless of the flag, so a stale flag
  // carried into morning must not produce a sentence the world cannot back.
  const state = createInitialState();
  state.flags.laneLanternsLit = true;
  const text = describeState(state, 'plaza', null, 10);
  assert.match(text, /It is 08:25 and the plaza is in Day\./);
  assert.equal(text.includes('lanterns are burning'), false);
});

test('describing the state reports a daytime clock as Day', () => {
  // 10 is morning, when the lane lanterns are out and the plaza is simply in Day.
  const text = describeState(createInitialState(), 'plaza', null, 10);
  assert.match(text, /It is 08:25 and the plaza is in Day\./);
});

test('a state without a flags table still describes the time without throwing', () => {
  // describeState reads most fields through guards; the lane-lit rule reads
  // state.flags, so a hand-built state with no flags must degrade to the unlit
  // sentence rather than throw out of the keypress.
  const bare = { quests: {}, inventory: [], reputation: {} };
  const text = describeState(bare, 'plaza', null, 87);
  assert.match(text, /It is 18:27 and the plaza is in Dusk\./);
  assert.equal(text.includes('lanterns are burning'), false);
  assert.equal(/NaN|undefined/.test(text), false, 'no NaN or undefined leaks');
});

test('describeState names the trimmed plaza lamps only while wicksTrimmed is set', () => {
  const trimmed = createInitialState();
  trimmed.flags.wicksTrimmed = true;
  const text = describeState(trimmed, 'plaza', null, 87);
  assert.match(text, /It is 18:27 and the trimmed plaza lamps are burning steady\./);
  assert.equal(/lane lanterns are burning/.test(text), false, 'the lane is not claimed');
  // By day the same flag changes nothing.
  const day = describeState(trimmed, 'plaza', null, 10);
  assert.match(day, /It is 08:25 and the plaza is in Day\./);
  // Without the flag the sentence is the plain phase sentence.
  const plain = describeState(createInitialState(), 'plaza', null, 87);
  assert.match(plain, /It is 18:27 and the plaza is in Dusk\./);
});

test('a hostile wicksTrimmed getter does not break describeState', () => {
  // The trim read is guarded on its own: a flags table whose wicksTrimmed
  // getter throws reads as an untrimmed plaza rather than escaping the keypress.
  const bare = { quests: {}, inventory: [], reputation: {},
    flags: { coins: 6, get wicksTrimmed() { throw new Error('hostile'); } } };
  const text = describeState(bare, 'plaza', null, 87);
  assert.match(text, /It is 18:27 and the plaza is in Dusk\./);
  assert.equal(/NaN|undefined/.test(text), false);
});

test('an undefined clock appends no time sentence and keeps the old contract', () => {
  // Callers that pass no clock (the old contract) hear nothing about the time,
  // and the sentence still reads as one clean paragraph.
  const text = describeState(createInitialState(), 'plaza', null);
  assert.equal(text.includes('It is'), false, 'no time is spoken without a clock');
  assert.equal(text.includes('  '), false, 'no double spaces');
  assert.match(text, /\.$/, 'still ends cleanly');
});

test('a NaN clock appends nothing rather than a broken sentence', () => {
  // A junk clock must not leak NaN or an empty fragment into the description.
  const text = describeState(createInitialState(), 'plaza', null, NaN);
  assert.equal(text.includes('It is'), false, 'no time is spoken from a junk clock');
  assert.equal(/NaN|undefined/.test(text), false, 'no NaN or undefined leaks');
  assert.match(text, /\.$/, 'still ends cleanly');
});

test('describeState names the north terrace when the caller says the player stands on it', () => {
  // The terrace sits inside the plaza rectangle, so areaAt alone cannot tell a
  // blind player they are up on the gallery. The caller passes onTerrace from
  // terrain.js; the sentence lands right after the area name and everything
  // else stays in the same order.
  const base = describeState(createInitialState(), 'plaza', null, 10);
  const up = describeState(createInitialState(), 'plaza', null, 10, { onTerrace: true });
  const sentence = 'You are up on the north terrace, looking down over the plaza.';
  assert.ok(up.includes(sentence), up);
  assert.equal(up.replace(`${sentence} `, ''), base, 'every other sentence is unchanged and in order');
  assert.equal(base.includes('north terrace'), false, 'absent without the option');
  assert.equal(describeState(createInitialState(), 'plaza', null, 10, {}).includes(sentence), false);
  assert.equal(describeState(createInitialState(), 'plaza', null, 10, { onTerrace: false }).includes(sentence), false);
});

test('only the literal boolean true counts for onTerrace, and junk options never throw', () => {
  const sentence = 'You are up on the north terrace, looking down over the plaza.';
  for (const value of [1, 'true', {}, [], 'yes']) {
    const text = describeState(createInitialState(), 'plaza', null, 10, { onTerrace: value });
    assert.equal(text.includes(sentence), false, `onTerrace ${JSON.stringify(value)} is not true`);
  }
  for (const options of [null, 'yes', 42, { get onTerrace() { throw new Error('boom'); } }]) {
    assert.doesNotThrow(() => describeState(createInitialState(), 'plaza', null, 10, options));
    const text = describeState(createInitialState(), 'plaza', null, 10, options);
    assert.equal(text.includes(sentence), false);
    assert.equal(/NaN|undefined/.test(text), false);
  }
});

test('on the terrace, the describe key names the fourth-map readings still owed', () => {
  // Round 225: Sable's errand is watched from the terrace, so standing up there
  // with the errand open adds the same progress sentence the journal appends —
  // and only up there, and only while the errand is open.
  const state = createInitialState();
  assert.equal(visitTerrace(state), true);
  assert.equal(startMaps(state).changed, true);
  assert.equal(recordMapReading(state, 'day').changed, true);
  const owedLine = '1 of 4 readings in hand. Still owed: dusk, night and dawn.';
  const terrace = 'You are up on the north terrace, looking down over the plaza.';
  const up = describeState(state, 'plaza', null, 10, { onTerrace: true });
  assert.ok(up.includes(`${terrace} ${owedLine}`), up);
  assert.equal(up.includes(owedLine), true);
  // Off the terrace the sentence is absent: the errand line is the terrace's.
  assert.equal(describeState(state, 'plaza', null, 10).includes(owedLine), false);
  // With all four readings in hand the closing line replaces the owed list.
  const full = createInitialState();
  visitTerrace(full);
  startMaps(full);
  for (const reading of ['day', 'dusk', 'night']) recordMapReading(full, reading);
  recordMapReading(full, 'dawn', 'night');
  const doneLine = 'All 4 readings in hand. Bring them to Sable at her table in the plaza.';
  assert.ok(describeState(full, 'plaza', null, 10, { onTerrace: true }).includes(doneLine));
  // Once the map is drawn the journal entry speaks for itself, so the describe
  // key adds nothing beyond the terrace sentence.
  drawMaps(full);
  const drawn = describeState(full, 'plaza', null, 10, { onTerrace: true });
  assert.equal(drawn.includes(doneLine), false);
  assert.equal(drawn.includes('readings in hand'), false);
  // A fresh save (errand not started) on the terrace says nothing about maps.
  const fresh = createInitialState();
  assert.equal(describeState(fresh, 'plaza', null, 10, { onTerrace: true }).includes('readings'), false);
});

test('a hostile state on the terrace still describes without throwing', () => {
  const bare = { quests: {}, inventory: [], reputation: {},
    flags: { coins: 6, get coins() { return 6; }, get mapSeenDay() { throw new Error('hostile'); } } };
  let text = '';
  assert.doesNotThrow(() => { text = describeState(bare, 'plaza', null, 10, { onTerrace: true }); });
  assert.equal(text.includes('north terrace'), true);
  assert.equal(/NaN|undefined/.test(text), false);
  // A flags table whose map getters throw reads as an errand with no readings
  // yet, not as an exception out of the describe key.
  const hostile = { quests: { maps: 'started' }, inventory: [], reputation: {},
    flags: { coins: 6, get mapSeenDay() { throw new Error('boom'); }, get mapSeenDusk() { throw new Error('boom'); },
      get mapSeenNight() { throw new Error('boom'); }, get mapSeenDawn() { throw new Error('boom'); } } };
  let other = '';
  assert.doesNotThrow(() => { other = describeState(hostile, 'plaza', null, 10, { onTerrace: true }); });
  assert.equal(other.includes('north terrace'), true);
  assert.equal(/NaN|undefined/.test(other), false);
});

test('the describe key follows the key errand step by step', () => {
  // Round 246: the describe key was the last gate surface that knew only
  // "locked" or "open". Through the real key actions it must name the lost
  // key at started and the key in hand at found, and never claim the gate is
  // open before the key is returned.
  const fresh = createInitialState();
  const none = describeState(fresh, 'plaza', null);
  assert.ok(none.includes('The north gate is locked.'), none);
  assert.equal(none.includes('Halden has lost'), false);
  assert.equal(none.includes('brass key to return'), false);

  const started = createInitialState();
  assert.equal(startKey(started).changed, true);
  const startedText = describeState(started, 'plaza', null);
  assert.ok(startedText.includes(GATE_SENTENCES.started), startedText);
  assert.equal(startedText.includes('gate is open'), false);

  const found = createInitialState();
  startKey(found);
  assert.equal(pickUpKey(found).changed, true);
  const foundText = describeState(found, 'plaza', null);
  assert.ok(foundText.includes(GATE_SENTENCES.found), foundText);
  assert.equal(foundText.includes('Halden has lost'), false, 'found is newer than started');
  assert.equal(foundText.includes('gate is open'), false);

  const done = createInitialState();
  startKey(done); pickUpKey(done);
  assert.equal(returnKey(done).changed, true);
  const doneText = describeState(done, 'plaza', null);
  assert.ok(doneText.includes('The north gate is open.'), doneText);
  assert.equal(doneText.includes('brass key to return'), false);

  // Three distinct shut sentences, one per step, and the open sentence apart.
  const shut = new Set([GATE_SENTENCES.none, GATE_SENTENCES.started, GATE_SENTENCES.found]);
  assert.equal(shut.size, 3);
  assert.equal(shut.has(GATE_SENTENCES.done), false);
  for (const step of ['none', 'started', 'found', 'done']) {
    assert.equal(gateSentence(step), GATE_SENTENCES[step]);
  }
  for (const junk of [undefined, null, 7, 'STARTED', {}, 'weird']) {
    assert.equal(gateSentence(junk), GATE_SENTENCES.none, `junk step ${JSON.stringify(junk)} stays neutral`);
  }
});

test('a junk or hostile quests table reads as an untouched key errand in describeState', () => {
  // questStatus is unguarded in state.js, so the describe key reads the step
  // through its own guard: a missing, null or throwing quests table must give
  // the plain locked sentence rather than escape the keypress.
  const bare = { inventory: [], reputation: {}, flags: { coins: 6 } };
  let text = '';
  assert.doesNotThrow(() => { text = describeState(bare, 'plaza', null); });
  assert.ok(text.includes(GATE_SENTENCES.none), text);
  assert.equal(/NaN|undefined/.test(text), false);

  const throwing = { quests: { get key() { throw new Error('hostile'); } }, inventory: [], reputation: {}, flags: { coins: 6 } };
  let hostile = '';
  assert.doesNotThrow(() => { hostile = describeState(throwing, 'plaza', null); });
  assert.ok(hostile.includes(GATE_SENTENCES.none), hostile);
  assert.equal(/NaN|undefined/.test(hostile), false);

  const junkStep = { quests: { key: 7 }, inventory: [], reputation: {}, flags: { coins: 6 } };
  assert.ok(describeState(junkStep, 'plaza', null).includes(GATE_SENTENCES.none));
});

test('describeState speaks the weather only while the pulse rains', () => {
  // Round 249: the describe key names the live weather from the same schedule
  // the visible rain field rides. t=75 is the dusk peak (0.55, steady), t=15
  // the day peak (0.25, light) and t=0 dry. A dry sky adds nothing.
  assert.match(describeState(createInitialState(), 'plaza', null, 75), /It is raining steadily\./);
  assert.match(describeState(createInitialState(), 'plaza', null, 15), /Light rain is falling\./);
  assert.equal(describeState(createInitialState(), 'plaza', null, 15).includes('raining steadily'), false);
  assert.equal(/rain/i.test(describeState(createInitialState(), 'plaza', null, 0)), false);
  assert.equal(/rain/i.test(describeState(createInitialState(), 'plaza', null)), false, 'no clock, no weather');
  // The lit-lane sentence still comes first, then the weather.
  const lit = createInitialState();
  lit.flags.laneLanternsLit = true;
  assert.match(describeState(lit, 'plaza', null, 75), /It is 17:25 and the lane lanterns are burning\. It is raining steadily\./);
  // Round 254: the describe key's weather sentence follows the area -- in the
  // roofed lane it says the rain is on the roof, exactly as the HUD pill does.
  const inLane = describeState(createInitialState(), 'lane', null, 75);
  assert.match(inLane, /It is raining steadily on the roof\./);
  assert.equal(inLane.includes('It is raining steadily. '), false);
  assert.match(describeState(createInitialState(), 'lane', null, 15), /Light rain is falling on the roof\./);
  assert.equal(/rain/i.test(describeState(createInitialState(), 'lane', null, 0)), false);
  assert.equal(/rain/i.test(describeState(createInitialState(), 'lane', null)), false);
  // On open ground the sentence is unchanged.
  assert.match(describeState(createInitialState(), 'outside', null, 75), /It is raining steadily\./);
  assert.equal(describeState(createInitialState(), 'outside', null, 75).includes('on the roof'), false);
  // A junk clock never leaks NaN into the describe string.
  assert.equal(/NaN|undefined/.test(describeState(createInitialState(), 'plaza', null, 75)), false);
});

test('describeState speaks the damp floor under the lane roof', () => {
  // Round 257: the lane floor under the canopy is painted from the covered
  // wetness (src/raincover.js); the describe key now names it too. The damp
  // sentence follows the roofed weather sentence, on open ground and on a
  // dry clock it is absent, and nothing can leak NaN.
  const dusk = describeState(createInitialState(), 'lane', null, 75);
  assert.match(dusk, /It is raining steadily on the roof\./);
  assert.match(dusk, /The cobbles are damp under the roof\./);
  assert.ok(dusk.indexOf('on the roof.') < dusk.indexOf('The cobbles are damp under the roof.'),
    'the roof sentence comes before the damp one');
  const day = describeState(createInitialState(), 'lane', null, 15);
  assert.match(day, /Light rain is falling on the roof\./);
  assert.match(day, /The cobbles are damp under the roof\./);
  const dry = describeState(createInitialState(), 'lane', null, 0);
  assert.equal(/damp|rain/i.test(dry), false, `dry lane should be silent: ${dry}`);
  const noClock = describeState(createInitialState(), 'lane', null);
  assert.equal(/damp|rain/i.test(noClock), false, 'no clock, no damp');
  assert.equal(describeState(createInitialState(), 'plaza', null, 75).includes('damp under the roof'), false);
  assert.equal(describeState(createInitialState(), 'outside', null, 75).includes('damp under the roof'), false);
  assert.equal(/NaN|undefined/.test(describeState(createInitialState(), 'lane', null, NaN)), false);
});

test('describeState speaks the canopy eave drips in the lane', () => {
  // Round 258: the drip field has drawn beads since round 252 and made sound
  // since round 253; the describe key now names the dripping eaves after the
  // roof and damp-floor sentences, exactly while the drip field is running.
  const dusk = describeState(createInitialState(), 'lane', null, 75);
  assert.match(dusk, /Water drips from the eaves of the roof\./);
  assert.ok(dusk.indexOf('The cobbles are damp under the roof.') < dusk.indexOf('Water drips from the eaves of the roof.'),
    'the eave sentence comes after the damp floor sentence');
  const night = describeState(createInitialState(), 'lane', null, 135);
  assert.match(night, /Water drips from the eaves of the roof\./);
  const dry = describeState(createInitialState(), 'lane', null, 0);
  assert.equal(/eaves/i.test(dry), false, `dry lane should not mention eaves: ${dry}`);
  // t=90: the dusk shower has passed and only residue is left (below the drip
  // threshold), so the visible field has stopped and the sentence with it.
  const residue = describeState(createInitialState(), 'lane', null, 90);
  assert.equal(/eaves/i.test(residue), false, `residue lane should not mention eaves: ${residue}`);
  assert.equal(describeState(createInitialState(), 'plaza', null, 75).includes('eaves'), false);
  assert.equal(describeState(createInitialState(), 'outside', null, 75).includes('eaves'), false);
  assert.equal(/NaN|undefined/.test(describeState(createInitialState(), 'lane', null, NaN)), false);
});

test('describeState speaks the soaked paving on the plaza', () => {
  // Round 259: the open plaza floor's finish has read surfaceWetness since
  // round 122; the describe key now names the soaked paving after the weather
  // sentence. The lane is covered by the damp-under-the-roof sentence, so
  // it never hears this one, and dry clocks stay byte-identical.
  const dusk = describeState(createInitialState(), 'plaza', null, 75);
  assert.match(dusk, /It is raining steadily\./);
  assert.match(dusk, /The paving is soaked with rain\./);
  assert.ok(dusk.indexOf('It is raining steadily.') < dusk.indexOf('The paving is soaked with rain.'),
    'the weather sentence comes before the soaked paving one');
  const night = describeState(createInitialState(), 'plaza', null, 135);
  assert.match(night, /The paving is soaked with rain\./);
  const dry = describeState(createInitialState(), 'plaza', null, 0);
  assert.equal(/soaked/.test(dry), false, `dry plaza should be silent: ${dry}`);
  // t=105: the night shower has passed and the residue is below the threshold.
  const residue = describeState(createInitialState(), 'plaza', null, 105);
  assert.equal(/soaked/.test(residue), false, `residue plaza should be silent: ${residue}`);
  const lane = describeState(createInitialState(), 'lane', null, 75);
  assert.equal(lane.includes('soaked with rain'), false, 'the lane has its own damp sentence');
  assert.equal(describeState(createInitialState(), 'outside', null, 75).includes('soaked with rain'), false);
  assert.equal(/NaN|undefined/.test(describeState(createInitialState(), 'plaza', null, NaN)), false);
});

test('describeState speaks the standing rainwater on the plaza', () => {
  // Round 260: the puddle field is a separate thing from the soaked paving;
  // the key now names the water in the hollows after the paving sentence, on
  // the plaza only, and a dry clock stays byte-identical.
  const dusk = describeState(createInitialState(), 'plaza', null, 75);
  assert.match(dusk, /The paving is soaked with rain\./);
  assert.match(dusk, /Rainwater stands in the hollows of the paving\./);
  assert.ok(dusk.indexOf('The paving is soaked with rain.') < dusk.indexOf('Rainwater stands in the hollows'),
    'the soaked paving sentence comes before the standing water one');
  assert.equal(/  /.test(dusk), false, `no double space: ${dusk}`);
  const night = describeState(createInitialState(), 'plaza', null, 135);
  assert.match(night, /Rainwater stands in the hollows of the paving\./);
  const dry = describeState(createInitialState(), 'plaza', null, 0);
  assert.equal(/Rainwater/.test(dry), false, `dry plaza should be silent: ${dry}`);
  // t=105: the night shower has passed and the residue is below the threshold.
  const residue = describeState(createInitialState(), 'plaza', null, 105);
  assert.equal(/Rainwater/.test(residue), false, `residue plaza should be silent: ${residue}`);
  const lane = describeState(createInitialState(), 'lane', null, 75);
  assert.equal(lane.includes('Rainwater'), false, 'the lane has no puddles');
  assert.equal(describeState(createInitialState(), 'outside', null, 75).includes('Rainwater'), false);
  assert.equal(/NaN|undefined/.test(describeState(createInitialState(), 'plaza', null, NaN)), false);
});

// Round 262: describeState's covered lane sentences follow options.spot; the
// open ends read as open sky and wet paving, and no spot keeps the old strings.
test('round 262: describeState follows the lane spot for covered sentences', () => {
  const state = createInitialState();
  const covered = describeState(state, 'lane', null, 75, { spot: { x: 10, z: -21 } });
  assert.equal(covered.includes('It is raining steadily on the roof.'), true);
  assert.equal(covered.includes('The cobbles are damp under the roof.'), true);
  assert.equal(covered.includes('Water drips from the eaves of the roof.'), true);
  assert.equal(covered.includes('The paving is soaked with rain.'), false);
  for (const z of [-17.8, -25]) {
    const open = describeState(state, 'lane', null, 75, { spot: { x: 10, z } });
    assert.equal(open.includes('It is raining steadily.'), true, `z=${z}`);
    assert.equal(open.includes(' on the roof'), false, `z=${z}`);
    assert.equal(open.includes('damp under the roof'), false, `z=${z}`);
    assert.equal(open.includes('eaves of the roof'), false, `z=${z}`);
    assert.equal(open.includes('The paving is soaked with rain.'), true, `z=${z}`);
  }
  // No spot, a junk spot or a hostile options object keeps the old area-only string.
  const old = describeState(state, 'lane', null, 75);
  assert.equal(describeState(state, 'lane', null, 75, {}), old);
  assert.equal(describeState(state, 'lane', null, 75, { spot: { x: NaN, z: -25 } }), old);
  assert.equal(describeState(state, 'lane', null, 75, 7), old);
  const hostile = { get spot() { throw new Error('boom'); } };
  assert.equal(describeState(state, 'lane', null, 75, hostile), old);
});

test('round 266: the lane entry line names an open end when the player stands there', () => {
  const state = createInitialState();
  const covered = 'The Market Lane. A covered corridor of stalls running north from the gate.';
  const open = 'The Market Lane. A corridor of stalls running north from the gate. Here you stand out in the open, with no canopy overhead.';
  // No point, a covered point and junk all keep the old covered corridor line.
  assert.equal(areaAnnouncement(state, 'lane'), covered);
  assert.equal(areaAnnouncement(state, 'lane', { x: 10, z: -21 }), covered);
  assert.equal(areaAnnouncement(state, 'lane', { x: NaN, z: -17.8 }), covered);
  assert.equal(areaAnnouncement(state, 'lane', null), covered);
  assert.equal(areaAnnouncement(state, 'lane', 7), covered);
  const hostile = { get x() { throw new Error('boom'); }, z: -17.8 };
  assert.equal(areaAnnouncement(state, 'lane', hostile), covered);
  // Both open ends (gate approach and far dark end) say so.
  for (const z of [-17.8, -25.2]) {
    assert.equal(areaAnnouncement(state, 'lane', { x: 10, z }), open, `z=${z}`);
  }
  // The entry line still opens with the area's name and the plaza is untouched
  // by a lane-like point.
  assert.ok(areaAnnouncement(state, 'lane', { x: 10, z: -17.8 }).startsWith('The Market Lane'));
  assert.equal(areaAnnouncement(state, 'plaza', { x: 10, z: -17.8 }),
    'The Plaza. An open courtyard with a fountain at the centre. Shops and people stand around it.');
  // describeState passes the spot through to the entry line as well.
  assert.equal(describeState(state, 'lane', null, 10, { spot: { x: 10, z: -17.8 } }).startsWith(open), true);
  assert.equal(describeState(state, 'lane', null, 10).startsWith(covered), true);
  assert.equal(describeState(state, 'lane', null, 10, 7).startsWith(covered), true);
});
