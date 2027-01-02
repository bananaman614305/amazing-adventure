// Ambient NPC-to-NPC conversation tests. These are pure, so no browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AMBIENT_RANGE, chooseAmbientPair, buildExchange, scriptKeyFor,
  canOverhear, noteExchange, exchangesBetween, PAIRS, SCRIPTS
} from '../src/ambient.js';
import {
  createInitialState, startLanterns, buyOilWithCoins, deliverOil,
  startKey, pickUpKey, returnKey, startToll, collectToll, waiveToll, finishToll,
  startLedger, hearLedgerRumour, recoverLedger, returnLedger,
  startArrears, deliverArrears, startWicks, trimWicks,
  startCheer, watchLanterns, tellPipAboutLanterns,
  startTally, walkTally, finishTally,
  startNightLight, walkNightLight, finishNightLight,
  finishArrears
} from '../src/state.js';
import { startPipnote, deliverPipnote, finishPipnote } from '../src/pipnote.js';
import { startLanewake, walkLanewake, finishLanewake } from '../src/lanewake.js';
import { startPorterround, checkPorterround, finishPorterround } from '../src/porterround.js';
import { lightLaneLanterns } from '../src/areas.js';
import {
  startMaps, recordMapReading, drawMaps, finishMaps, drawnCount, allReadingsSeen
} from '../src/fourthmap.js';
import { visitTerrace } from '../src/terrace.js';
import { buntingRepairPoint, hitchRope } from '../src/buntingrepair.js';
import { wrenVouchesForYou } from '../src/lanevouch.js';

/** A tidy NPC list with controllable positions. */
function cast(overrides = {}) {
  const base = {
    mara: { x: 0, z: 0 },
    halden: { x: 1, z: 0.5 },
    oswin: { x: 12, z: 0 },
    pip: { x: 12.5, z: 0.5 },
    sable: { x: 20, z: 20 }
  };
  return Object.entries({ ...base, ...overrides }).map(([id, p]) => ({
    id, name: id[0].toUpperCase() + id.slice(1), position: p
  }));
}

// Far enough away that neither mara nor halden is excluded by the
// "do not start a conversation in the player's face" rule, but close enough
// that the pair is still staged nearby.
const nearPlayer = { x: 0, z: -8 };

test('a nearby eligible pair is chosen', () => {
  const pair = chooseAmbientPair({
    npcs: cast(), state: createInitialState(), phase: 'day', playerPosition: nearPlayer
  });
  assert.ok(pair);
  assert.equal(pair.a.id, 'mara');
  assert.equal(pair.b.id, 'halden');
});

test('NPCs further apart than the range do not converse', () => {
  // Spread everyone out so no scripted pair is close enough to each other.
  const spread = {};
  for (const [index, id] of ['mara', 'halden', 'oswin', 'pip', 'sable'].entries()) {
    spread[id] = { x: index * (AMBIENT_RANGE + 2), z: 0 };
  }
  const pair = chooseAmbientPair({
    npcs: cast(spread),
    state: createInitialState(),
    phase: 'day',
    playerPosition: { x: 0, z: -1 }
  });
  assert.equal(pair, null);
});

test('a conversation will not start right on top of the player', () => {
  // Player standing between mara and halden: those two must be excluded. A
  // different pair elsewhere may legitimately take over instead.
  const pair = chooseAmbientPair({
    npcs: cast(),
    state: createInitialState(),
    phase: 'day',
    playerPosition: { x: 0.5, z: 0.2 }
  });
  if (pair) {
    assert.deepEqual([pair.a.id, pair.b.id], ['oswin', 'pip'],
      'only the pair away from the player may converse');
  }

  // With nobody else eligible, standing on top of a pair means no conversation.
  const pairWhenAlone = chooseAmbientPair({
    npcs: cast({ oswin: { x: 60, z: 60 }, pip: { x: 61, z: 60 }, sable: { x: 70, z: 70 } }),
    state: createInitialState(),
    phase: 'day',
    playerPosition: { x: 0.5, z: 0.2 }
  });
  assert.equal(pairWhenAlone, null);
});

test('distant conversations are not staged', () => {
  // Everyone is either far from the player or far from each other.
  const pair = chooseAmbientPair({
    npcs: cast({
      mara: { x: 40, z: 40 }, halden: { x: 41, z: 40 },
      oswin: { x: -30, z: 30 }, pip: { x: 30, z: -30 }, sable: { x: 20, z: 20 }
    }),
    state: createInitialState(),
    phase: 'day',
    playerPosition: nearPlayer
  });
  assert.equal(pair, null);
});

test('busy and active NPCs are excluded', () => {
  const state = createInitialState();
  assert.equal(chooseAmbientPair({
    npcs: cast(), state, phase: 'day', playerPosition: nearPlayer, busyIds: ['mara']
  }), null);
  assert.equal(chooseAmbientPair({
    npcs: cast(), state, phase: 'day', playerPosition: nearPlayer, activeId: 'halden'
  }), null);
});

test('every script key produces well-formed lines', () => {
  for (const [key, script] of Object.entries(SCRIPTS)) {
    assert.ok(Array.isArray(script) && script.length >= 2, `${key} has at least two lines`);
    const lines = buildExchange({
      state: createInitialState(),
      phase: 'day',
      a: { id: 'mara' },
      b: { id: 'halden' },
      names: { mara: 'Mara', halden: 'Halden' }
    });
    assert.ok(lines.length >= 2);
    for (const line of lines) {
      assert.ok(['mara', 'halden'].includes(line.speakerId), `${key} speakers are from the pair`);
      assert.ok(line.text.length > 3, `${key} line has text`);
    }
  }
});

test('the lane lamps are what the cast talks about at dusk', () => {
  const state = createInitialState();
  assert.equal(scriptKeyFor(state, 'dusk'), 'lane_dark', 'an unlit lane is remarked on');
  // By full night an unlit lane has stopped being news: the pair talk about the
  // quiet, not repeat the dusk complaint.
  assert.equal(scriptKeyFor(state, 'night'), 'night');

  state.flags.laneLanternsLit = true;
  assert.equal(scriptKeyFor(state, 'dusk'), 'lane_lit');
  assert.equal(scriptKeyFor(state, 'night'), 'lane_lit', 'the lighting is noticed all night');
  // By day the flag is irrelevant: there is nothing lit or dark about noon.
  assert.equal(scriptKeyFor(state, 'day'), 'default', 'daylight ignores the lane flag');

  // The lit exchange has to actually be different text, not the same lines
  // under a new key, or the cast is silently ignoring what the player did.
  const dark = buildExchange({ state: createInitialState(), phase: 'dusk', a: { id: 'mara' }, b: { id: 'halden' } });
  const lit = buildExchange({ state, phase: 'dusk', a: { id: 'mara' }, b: { id: 'halden' } });
  assert.notDeepEqual(dark, lit);
  assert.ok(lit[0].text.toLowerCase().includes('bunting'), lit[0].text);
  assert.ok(dark[0].text.toLowerCase().includes('dark'), dark[0].text);

  // Higher-priority business still wins: a broken toll is never drowned out.
  state.quests.toll = 'collected';
  assert.equal(scriptKeyFor(state, 'dusk'), 'toll_collected');
});

// The trimmed plaza lamps (round 221) are a second world change the cast
// should notice: wicks_trimmed is chosen at dusk and night when the trim flag is
// set, but the lane flag stays in charge whenever it is set (a lit lane is
// never shadowed), and day ignores the trim because the glow only shows at
// dusk and night (wickGlow scales nothing in day).
test('the trimmed plaza lamps are noticed at dusk and night, but never over the lane', () => {
  // Fresh save: unchanged from before — lane_dark at dusk, quiet night at night.
  const fresh = createInitialState();
  assert.equal(scriptKeyFor(fresh, 'dusk'), 'lane_dark');
  assert.equal(scriptKeyFor(fresh, 'night'), 'night');

  const trimmed = createInitialState();
  trimmed.flags.wicksTrimmed = true;
  assert.equal(scriptKeyFor(trimmed, 'dusk'), 'wicks_trimmed');
  assert.equal(scriptKeyFor(trimmed, 'night'), 'wicks_trimmed',
    'the trim glows through the night too, so the cast remark on it then');

  // Day ignores the trim flag entirely: the trim does not glow by day.
  assert.equal(scriptKeyFor(trimmed, 'day'), 'default', 'daylight ignores the trim flag');

  // Truthfulness: a lit lane must still be the topic. The wicks_trimmed lines
  // speak only of the plaza lamps, so they must never shadow lane_lit.
  const both = createInitialState();
  both.flags.wicksTrimmed = true;
  both.flags.laneLanternsLit = true;
  assert.equal(scriptKeyFor(both, 'dusk'), 'lane_lit', 'the lit lane outranks the trimmed plaza');
  assert.equal(scriptKeyFor(both, 'night'), 'lane_lit');

  // Higher-priority business still wins: a collected toll is not drowned out.
  const busy = createInitialState();
  busy.flags.wicksTrimmed = true;
  busy.quests.toll = 'collected';
  assert.equal(scriptKeyFor(busy, 'dusk'), 'toll_collected');

  // The trimmed lines have to be different text from the untrimmed dusk lines,
  // not the same lines under a new key.
  const untrimmed = buildExchange({ state: createInitialState(), phase: 'dusk', a: { id: 'mara' }, b: { id: 'halden' } });
  const trimmedLines = buildExchange({ state: trimmed, phase: 'dusk', a: { id: 'mara' }, b: { id: 'halden' } });
  assert.notDeepEqual(untrimmed, trimmedLines);
  assert.ok(trimmedLines.some((l) => l.text.toLowerCase().includes('plaza')),
    'the trimmed lines name the plaza lamps');
  for (const line of trimmedLines) {
    assert.ok(!/\blane\b/i.test(line.text), `trimmed line must not claim the lane: ${line.text}`);
  }
});

// A script that scriptKeyFor() can never return is dead content: it reads as
// working dialogue in review and in the unit tests, but no player ever sees it.
// This round deleted exactly one of those, so it is checked from now on by
// walking real clock phases rather than trusting the keys to line up.
test('every script is reachable from some clock phase and state', () => {
  const reachable = new Set();
  for (const phase of ['day', 'dusk', 'night']) {
    reachable.add(scriptKeyFor(createInitialState(), phase));
  }
  const state = createInitialState();
  state.flags.laneLanternsLit = true;
  for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(state, phase));

  // Walk the quest states the game can actually be in, which is how the other
  // scripts are reached. Prerequisites matter: startToll() refuses until the key
  // is returned, so a walk that skips it is not a state the game can reach and
  // would have made this guard pass on impossible states.
  const keyDone = (s) => { startKey(s); pickUpKey(s); returnKey(s); };
  // The ledger needs a tier that passes ledgerUnlocked — 'warm' is the minimum,
  // and startArrears refuses until the ledger is returned, so each arrears
  // walk carries its own ledger walk with it.
  const ledgerDone = (s, choice) => { startLedger(s, 'warm'); hearLedgerRumour(s); recoverLedger(s); returnLedger(s, choice); };
  const questWalks = [
    (s) => { startLanterns(s); },
    (s) => { startLanterns(s); buyOilWithCoins(s); },
    (s) => { startLanterns(s); buyOilWithCoins(s); deliverOil(s); },
    (s) => { startKey(s); },
    (s) => { startKey(s); pickUpKey(s); },
    (s) => { keyDone(s); },
    (s) => { keyDone(s); startToll(s); },
    (s) => { keyDone(s); startToll(s); collectToll(s); },
    (s) => { keyDone(s); startToll(s); collectToll(s); finishToll(s); },
    (s) => { keyDone(s); startToll(s); waiveToll(s, 'trusted'); },
    (s) => { keyDone(s); startToll(s); waiveToll(s, 'trusted'); finishToll(s); },
    (s) => { s.perks.oswin_debt = true; },
    (s) => { s.perks.oswin_favour = true; },
    (s) => { ledgerDone(s, 'name'); },
    (s) => { ledgerDone(s, 'cover'); },
    (s) => { startLedger(s, 'trusted'); hearLedgerRumour(s); recoverLedger(s); },
    // Round 231: the in-flight arrears steps. deliverArrears writes the outcome
    // at the same moment it sets 'delivered', so the delivered gossip is only
    // reached by a save that has the step but has lost its outcome record --
    // the hand-edited shape the delivered rung exists to cover.
    (s) => { ledgerDone(s, 'name'); startArrears(s); },
    (s) => { ledgerDone(s, 'name'); startArrears(s); deliverArrears(s, 'pay'); delete s.outcomes.arrears; },
    (s) => { ledgerDone(s, 'name'); startArrears(s); deliverArrears(s, 'pay'); },
    (s) => { ledgerDone(s, 'name'); startArrears(s); deliverArrears(s, 'forgive'); }
  ];
  for (const walk of questWalks) {
    const s = createInitialState();
    walk(s);
    for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(s, phase));
  }

  // Reach wicks_trimmed through the real action rather than by setting the flag
  // by hand: startWicks needs the north lantern quest done, and trimWicks only
  // accepts the lit window (dusk or night), so the walk carries both.
  const wickState = createInitialState();
  startLanterns(wickState);
  buyOilWithCoins(wickState);
  deliverOil(wickState);
  const wickStarted = startWicks(wickState);
  assert.equal(wickStarted.changed, true, wickStarted.message);
  const trimmed = trimWicks(wickState, 'dusk');
  assert.equal(trimmed.changed, true, trimmed.message);
  assert.equal(wickState.flags.wicksTrimmed, true);
  for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(wickState, phase));

  // Round 234: the beyond-gate fallback needs a lane that has been lit at least
  // once. lightLaneLanterns is the only action that sets laneEverLit, and it
  // needs dusk, so the walk carries the phase it is actually allowed in.
  const walkedLane = createInitialState();
  assert.equal(lightLaneLanterns(walkedLane, 'dusk').changed, true, 'the lamp round must be walked');
  assert.equal(walkedLane.flags.laneEverLit, true, 'the round is remembered');
  for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(walkedLane, phase));

  // Reach the fourth-map gossip through the real errand: the terrace must be
  // seen before Sable hands over the map, and dawn only records after a night.
  // One reading of the day sheet gives maps_owed; all four give maps_hand;
  // drawing and finishing give maps_done.
  const mapsWalk = () => {
    const s = createInitialState();
    visitTerrace(s);
    assert.equal(startMaps(s).changed, true, 'the maps walk must actually start the errand');
    assert.equal(s.quests.maps, 'started');
    return s;
  };
  const owedState = mapsWalk();
  const firstReading = recordMapReading(owedState, 'day');
  assert.equal(firstReading.changed, true, firstReading.message);
  assert.ok(drawnCount(owedState) >= 1 && !allReadingsSeen(owedState), 'owed state is partial');
  assert.equal(scriptKeyFor(owedState, 'day'), 'maps_owed');
  reachable.add(scriptKeyFor(owedState, 'day'));
  reachable.add(scriptKeyFor(owedState, 'dusk'));
  reachable.add(scriptKeyFor(owedState, 'night'));

  const handState = mapsWalk();
  assert.equal(recordMapReading(handState, 'day').changed, true);
  assert.equal(recordMapReading(handState, 'dusk').changed, true);
  assert.equal(recordMapReading(handState, 'night').changed, true);
  assert.equal(recordMapReading(handState, 'dawn', 'night').changed, true);
  assert.equal(allReadingsSeen(handState), true);
  assert.equal(scriptKeyFor(handState, 'day'), 'maps_hand');
  reachable.add(scriptKeyFor(handState, 'day'));
  reachable.add(scriptKeyFor(handState, 'dusk'));
  reachable.add(scriptKeyFor(handState, 'night'));

  const doneState = mapsWalk();
  for (const reading of ['day', 'dusk', 'night']) recordMapReading(doneState, reading);
  recordMapReading(doneState, 'dawn', 'night');
  assert.equal(drawMaps(doneState).changed, true);
  assert.equal(finishMaps(doneState).changed, true);
  assert.equal(doneState.quests.maps, 'done');
  assert.equal(scriptKeyFor(doneState, 'day'), 'maps_done');
  reachable.add(scriptKeyFor(doneState, 'day'));
  reachable.add(scriptKeyFor(doneState, 'dusk'));
  reachable.add(scriptKeyFor(doneState, 'night'));

  // The last four done outcomes (round 226), each walked through the real
  // errand functions so a silently refused step cannot make this pass.
  const cheerDone = () => {
    const s = createInitialState();
    assert.equal(startCheer(s).changed, true);
    assert.equal(watchLanterns(s, 'dusk').changed, true);
    assert.equal(tellPipAboutLanterns(s).changed, true);
    assert.equal(s.quests.cheer, 'done');
    return s;
  };
  const pipnoteDone = () => {
    const s = cheerDone();
    assert.equal(startPipnote(s).changed, true);
    assert.equal(deliverPipnote(s).changed, true);
    assert.equal(finishPipnote(s).changed, true);
    assert.equal(s.quests.pipnote, 'done');
    return s;
  };
  const tallyDone = () => {
    const s = createInitialState();
    keyDone(s);
    assert.equal(startTally(s).changed, true);
    assert.equal(walkTally(s).changed, true);
    assert.equal(finishTally(s).changed, true);
    assert.equal(s.quests.tally, 'done');
    return s;
  };
  const nightlightDone = () => {
    const s = createInitialState();
    // The lane must have been lit before Oswin offers the night trade; the
    // real lamp round sets `laneEverLit`.
    assert.equal(lightLaneLanterns(s, 'dusk').changed, true);
    assert.equal(startNightLight(s).changed, true);
    assert.equal(walkNightLight(s).changed, true);
    assert.equal(finishNightLight(s).changed, true);
    assert.equal(s.quests.nightlight, 'done');
    return s;
  };
  for (const [walk, expected] of [
    [cheerDone, 'cheer_done'],
    [pipnoteDone, 'pipnote_done'],
    [tallyDone, 'tally_done'],
    [nightlightDone, 'nightlight_done']
  ]) {
    const s = walk();
    assert.equal(scriptKeyFor(s, 'day'), expected);
    reachable.add(scriptKeyFor(s, 'day'));
  }
  // Round 284: the lane wake's done script, through the real errand, which
  // only Wren offers once the arrears are closed.
  const laneWakeDone = createInitialState();
  ledgerDone(laneWakeDone, 'name');
  startArrears(laneWakeDone);
  deliverArrears(laneWakeDone, 'pay');
  assert.equal(finishArrears(laneWakeDone).changed, true, 'the arrears walk must close the arrears');
  assert.equal(startLanewake(laneWakeDone).changed, true);
  assert.equal(walkLanewake(laneWakeDone, 'dawn', 'night').changed, true);
  assert.equal(finishLanewake(laneWakeDone).changed, true);
  assert.equal(laneWakeDone.quests.laneWake, 'done');
  // The recorded spine outcomes are the louder gossip and sit above the chore
  // ladder (as they do for nightlight_done), so the done script is reached by
  // the shape whose outcome rows were lost.
  delete laneWakeDone.outcomes.arrears;
  delete laneWakeDone.outcomes.ledger;
  assert.equal(scriptKeyFor(laneWakeDone, 'day'), 'lanewake_done');
  reachable.add(scriptKeyFor(laneWakeDone, 'day'));

  // Round 286: Cob's porter round, through the real errand. It is offered only
  // once the lane wake is done, so the walk carries the wake too.
  const porterDone = laneWakeDone;
  assert.equal(startPorterround(porterDone).changed, true, 'the porter round must start');
  assert.equal(checkPorterround(porterDone, 'day', 'dawn').changed, true, 'the check must count');
  assert.equal(finishPorterround(porterDone).changed, true, 'the round must close');
  assert.equal(porterDone.quests.porterRound, 'done');
  assert.equal(scriptKeyFor(porterDone, 'day'), 'porterround_done');
  reachable.add(scriptKeyFor(porterDone, 'day'));

  // The round-206 lane pair has its own script, so it is reachable via the
  // wren/cob proximity rather than from any quest outcome.
  const laneNpcs = [
    { id: 'wren', name: 'Wren', position: { x: 0, z: 0 } },
    { id: 'cob', name: 'Cob', position: { x: 1, z: 0 } }
  ];
  const lanePair = chooseAmbientPair({
    npcs: laneNpcs, state: createInitialState(), phase: 'day', playerPosition: { x: 0, z: -10 }
  });
  assert.ok(lanePair, 'wren and cob can form a pair');
  assert.equal(lanePair.key, 'shift_change');
  reachable.add('shift_change');

  // Prove the walks themselves are real: a walk whose action was silently
  // refused tests nothing, because the state it inspects is the initial one.
  const keyDoneState = createInitialState();
  keyDone(keyDoneState);
  assert.equal(keyDoneState.quests.key, 'done', 'the key walk must actually finish the key');
  const collected = createInitialState();
  keyDone(collected);
  startToll(collected);
  const paid = collectToll(collected);
  assert.equal(paid.changed, true, paid.message);
  assert.equal(collected.quests.toll, 'collected');

  // The ledger walks must land the quests too: an unreachable ledger step
  // would silently make the recovered script impossible to reach.
  const ledgerRecovered = createInitialState();
  startLedger(ledgerRecovered, 'warm');
  hearLedgerRumour(ledgerRecovered);
  recoverLedger(ledgerRecovered);
  assert.equal(ledgerRecovered.quests.ledger, 'recovered');
  const ledgerNamed = createInitialState();
  ledgerDone(ledgerNamed, 'cover');
  assert.equal(ledgerNamed.quests.ledger, 'done');
  assert.equal(ledgerNamed.outcomes.ledger, 'cover');
  const arrearsPaid = createInitialState();
  ledgerDone(arrearsPaid, 'name');
  startArrears(arrearsPaid);
  deliverArrears(arrearsPaid, 'pay');
  assert.equal(arrearsPaid.outcomes.arrears, 'pay');
  assert.ok(arrearsPaid.inventory.includes('keeper_receipt'));

  // Round 268: the hitched bunting is reached through the real round-267 walk
  // -- rope in the pack, stand under the middle strand, hitchRope sets the flag
  // -- on a lane already walked once (so the day key proves it outranks the
  // road beyond the gate).
  const hitchedLane = createInitialState();
  assert.equal(lightLaneLanterns(hitchedLane, 'dusk').changed, true, 'the lamp round must be walked');
  hitchedLane.inventory.push('rope');
  const hitch = hitchRope(hitchedLane, buntingRepairPoint());
  assert.equal(hitch.changed, true, hitch.message);
  assert.equal(hitchedLane.flags.laneBuntingHitched, true);
  assert.equal(scriptKeyFor(hitchedLane, 'day'), 'bunting_taut', 'the hitch is day-time news over beyond_gate');
  for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(hitchedLane, phase));

  // Round 288: the wished coin (round 287's one-time toss) is day-time news,
  // reached the same way: flag set, clock at day. The wish is the ladder's
  // quietest rung, so the walk that sets it on a fresh plaza proves the rung
  // is real.
  const wishedLane = createInitialState();
  wishedLane.flags.fountainWish = true;
  assert.equal(scriptKeyFor(wishedLane, 'day'), 'fountain_coin', 'the wished coin is day-time news');
  for (const phase of ['dusk', 'night']) {
    assert.notEqual(scriptKeyFor(wishedLane, phase), 'fountain_coin', `${phase} keeps the lamp lines`);
  }
  for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(wishedLane, phase));

  // Round 294: Wren's vouch is reached through the real round-171 walk: the
  // cord in the pack, Wren takes it and speaks. The rung is day-only.
  const vouchedLane = createInitialState();
  vouchedLane.inventory = [...vouchedLane.inventory, 'lane_favour'];
  const vouchResult = wrenVouchesForYou(vouchedLane);
  assert.equal(vouchResult.changed, true, vouchResult.message);
  assert.equal(vouchedLane.flags.laneVouched, true);
  assert.equal(scriptKeyFor(vouchedLane, 'day'), 'lane_vouched', 'the vouch is day-time news');
  for (const phase of ['dusk', 'night']) {
    assert.notEqual(scriptKeyFor(vouchedLane, phase), 'lane_vouched', `${phase} keeps the lamp lines`);
  }
  for (const phase of ['day', 'dusk', 'night']) reachable.add(scriptKeyFor(vouchedLane, phase));

  for (const key of Object.keys(SCRIPTS)) {
    assert.ok(reachable.has(key), `script '${key}' is unreachable from any phase or state`);
  }
});

test('every script key has lines and a distinct opening', () => {
  const openings = new Map();
  for (const [key, script] of Object.entries(SCRIPTS)) {
    assert.ok(Array.isArray(script) && script.length >= 2, `${key} has an exchange`);
    for (const [who, text] of script) {
      assert.ok(['a', 'b'].includes(who), `${key} speaker is a or b`);
      assert.ok(typeof text === 'string' && text.length > 3, `${key} line has text`);
    }
    const opening = script[0][1];
    assert.ok(!openings.has(opening), `${key} shares its opening line with ${openings.get(opening)}`);
    openings.set(opening, key);
  }
});

test('a pair with its own key builds its own script', () => {
  // The round-206 lane pair (wren/cob) has a dedicated script (shift_change)
  // that the shared outcome ladder would never pick, so buildExchange must
  // honour the key the pair selector chose.
  const args = {
    state: createInitialState(), phase: 'day',
    a: { id: 'wren' }, b: { id: 'cob' },
    key: 'shift_change'
  };
  const lines = buildExchange(args);
  assert.equal(lines.length, 3);
  assert.equal(lines[0].speakerId, 'wren');
  assert.ok(lines[0].text.includes('gate torch'));
  assert.ok(lines.every((l) => l.text.includes('Watch changes at midnight') || l.text.includes('ledger') || l.text.includes('torch') || l.text.includes('nodding')),
    'shift_change lines, not the shared-ladder default lines');
});

test('the exchange is deterministic for the same inputs', () => {
  const args = {
    state: createInitialState(), phase: 'dusk',
    a: { id: 'mara' }, b: { id: 'halden' }
  };
  assert.deepEqual(buildExchange(args), buildExchange(args));
});

test('the script reflects quest progress', () => {
  const state = createInitialState();
  assert.equal(scriptKeyFor(state, 'day'), 'default');
  // Dusk now depends on the lane: an unlit lane is worth remarking on at dusk.
  assert.equal(scriptKeyFor(state, 'dusk'), 'lane_dark');
  assert.equal(scriptKeyFor(state, 'night'), 'night');

  startLanterns(state);
  assert.equal(scriptKeyFor(state, 'day'), 'lanterns_pending');
  buyOilWithCoins(state);
  deliverOil(state);
  assert.equal(scriptKeyFor(state, 'day'), 'lanterns_done');

  startKey(state);
  pickUpKey(state);
  assert.equal(scriptKeyFor(state, 'day'), 'lanterns_done', 'key quest is not done yet');
  returnKey(state);
  assert.equal(scriptKeyFor(state, 'day'), 'lanterns_done');
});

test('toll outcomes change what NPCs gossip about', () => {
  const paid = createInitialState();
  startKey(paid); pickUpKey(paid); returnKey(paid);
  // No lantern quest done yet, so the pair gossips about the returned key
  // until the toll is actually raised (round 232: the in-flight toll step
  // outranks the returned key).
  assert.equal(scriptKeyFor(paid, 'day'), 'key_done');
  startToll(paid);
  assert.equal(scriptKeyFor(paid, 'day'), 'toll_started');
  collectToll(paid);
  assert.equal(scriptKeyFor(paid, 'day'), 'toll_collected');
  finishToll(paid);
  assert.equal(scriptKeyFor(paid, 'day'), 'toll_done');

  const waived = createInitialState();
  startKey(waived); pickUpKey(waived); returnKey(waived);
  startToll(waived);
  waiveToll(waived, 'warm');
  assert.equal(scriptKeyFor(waived, 'day'), 'toll_waived');
});

test('an unpaid debt is what the plaza whispers about', () => {
  const state = createInitialState();
  state.perks.oswin_debt = true;
  assert.equal(scriptKeyFor(state, 'day'), 'oswin_debt');
  state.perks.oswin_debt = false;
  state.perks.oswin_favour = true;
  assert.equal(scriptKeyFor(state, 'day'), 'oswin_favour');
});

// The ledger and arrears are the game's conscience quests: whether the player
// named or covered for the trader, and paid or forgave the lane's debt, is the
// choice the world has to visibly remember. If the cast gossiped about the
// toll, a perk or the lane lamps first, that choice would read as unremarked
// and the exchange — whose job is to tell the player what their choice meant —
// would fail at exactly the moment it matters. The covered-ledger ending is
// the sharp case: covering grants oswin_favour, the same perk the toll waiver
// grants, so keying that gossip off the perk (as the ladder below the outcomes
// does) would conflate the two endings and leave the covered lines reachable
// only through the wrong walk. The outcomes therefore sit at the top of the
// ladder, checked off state.outcomes rather than off any perk.
test('the ledger and arrears outcomes are the first thing the cast hears about', () => {
  // Walk a real ledger quest up to the moment the book is in hand, asserting
  // each step actually changed state: a silently refused step would leave the
  // state at 'none' and the gossip assertions below would test nothing.
  const walkToRecovered = (s) => {
    const started = startLedger(s, 'warm');
    assert.equal(started.changed, true, started.message);
    assert.equal(s.quests.ledger, 'started');
    const heard = hearLedgerRumour(s);
    assert.equal(heard.changed, true, heard.message);
    assert.equal(s.quests.ledger, 'booked');
    const recovered = recoverLedger(s);
    assert.equal(recovered.changed, true, recovered.message);
    assert.equal(s.quests.ledger, 'recovered');
    assert.ok(s.inventory.includes('toll_ledger'), 'the found ledger is in hand before it is returned');
  };

  // Recovered but not yet returned: the in-hand drama is the talk of the
  // plaza, even at dusk where an unlit lane would otherwise be the topic.
  const named = createInitialState();
  walkToRecovered(named);
  assert.equal(scriptKeyFor(named, 'day'), 'ledger_recovered');
  assert.equal(scriptKeyFor(named, 'dusk'), 'ledger_recovered',
    'the recovered ledger outranks the lane_dark phase line');

  // Naming the trader settles the ledger quest and is what gets talked about.
  const namedReturn = returnLedger(named, 'name');
  assert.equal(namedReturn.changed, true, namedReturn.message);
  assert.equal(named.outcomes.ledger, 'name');
  assert.equal(named.quests.ledger, 'done');
  assert.equal(scriptKeyFor(named, 'day'), 'ledger_named');

  // Covering grants oswin_favour — the perk a toll waiver also grants — so
  // hearing the covered lines here, rather than the generic favour gossip,
  // proves the outcome, not the shared perk, is what drives the topic.
  const covered = createInitialState();
  walkToRecovered(covered);
  const coverReturn = returnLedger(covered, 'cover');
  assert.equal(coverReturn.changed, true, coverReturn.message);
  assert.equal(covered.outcomes.ledger, 'cover');
  assert.equal(covered.quests.ledger, 'done');
  assert.equal(covered.perks.oswin_favour, true,
    'covering grants the favour perk, which alone would yield oswin_favour gossip');
  assert.equal(scriptKeyFor(covered, 'day'), 'ledger_covered');

  // The arrears are the later conscience choice, so their outcome outranks
  // even the settled ledger outcome on a continuing named-ledger walk.
  const arrearsStarted = startArrears(named);
  assert.equal(arrearsStarted.changed, true, arrearsStarted.message);
  assert.equal(named.quests.arrears, 'started');
  assert.ok(named.inventory.includes('arrears_pouch'));
  const paid = deliverArrears(named, 'pay');
  assert.equal(paid.changed, true, paid.message);
  assert.equal(named.outcomes.arrears, 'pay');
  assert.equal(named.quests.arrears, 'delivered');
  assert.ok(named.inventory.includes('keeper_receipt'));
  assert.equal(scriptKeyFor(named, 'day'), 'arrears_paid',
    'the arrears outcome outranks ledger_named on the same walk');

  // Forgiving walks its own fresh ledger-and-arrears path to the other gossip.
  const forgiven = createInitialState();
  walkToRecovered(forgiven);
  const forgivenLedgerReturn = returnLedger(forgiven, 'name');
  assert.equal(forgivenLedgerReturn.changed, true, forgivenLedgerReturn.message);
  assert.equal(forgiven.outcomes.ledger, 'name');
  assert.equal(forgiven.quests.ledger, 'done');
  const forgivenArrearsStarted = startArrears(forgiven);
  assert.equal(forgivenArrearsStarted.changed, true, forgivenArrearsStarted.message);
  assert.equal(forgiven.quests.arrears, 'started');
  const forgivenDeliver = deliverArrears(forgiven, 'forgive');
  assert.equal(forgivenDeliver.changed, true, forgivenDeliver.message);
  assert.equal(forgiven.outcomes.arrears, 'forgive');
  assert.equal(forgiven.quests.arrears, 'delivered');
  assert.ok(forgiven.inventory.includes('keeper_note'));
  assert.equal(scriptKeyFor(forgiven, 'day'), 'arrears_forgiven');

  // Saves and hand-built states may lack outcomes entirely; the checks at the
  // top of the ladder must fall through silently rather than throw.
  const noOutcomes = createInitialState();
  delete noOutcomes.outcomes;
  assert.doesNotThrow(() => scriptKeyFor(noOutcomes, 'day'));
  assert.equal(scriptKeyFor(noOutcomes, 'day'), 'default');

  const emptyOutcomes = createInitialState();
  emptyOutcomes.outcomes = {};
  assert.doesNotThrow(() => scriptKeyFor(emptyOutcomes, 'day'));
  assert.equal(scriptKeyFor(emptyOutcomes, 'day'), 'default');
});

// The fourth-map gossip (round 225): by day the plaza should notice Sable's
// errand as it moves through its stages, and the done outcome should be heard
// at day even when other chores are mid-flight. At night the lane keeps the
// floor, because dusk and night belong to the lamps.
test('the fourth-map gossip is chosen by day and never over the night lane', () => {
  const walk = () => {
    const s = createInitialState();
    visitTerrace(s);
    assert.equal(startMaps(s).changed, true);
    return s;
  };

  const owed = walk();
  assert.equal(recordMapReading(owed, 'day').changed, true);
  assert.equal(scriptKeyFor(owed, 'day'), 'maps_owed');

  // A started errand with no sheets yet owes nothing: the ladder falls through.
  const startedOnly = walk();
  assert.equal(scriptKeyFor(startedOnly, 'day'), 'default');

  const hand = walk();
  for (const reading of ['day', 'dusk', 'night']) recordMapReading(hand, reading);
  recordMapReading(hand, 'dawn', 'night');
  assert.equal(allReadingsSeen(hand), true);
  assert.equal(scriptKeyFor(hand, 'day'), 'maps_hand');

  const done = walk();
  for (const reading of ['day', 'dusk', 'night']) recordMapReading(done, reading);
  recordMapReading(done, 'dawn', 'night');
  assert.equal(drawMaps(done).changed, true);
  assert.equal(finishMaps(done).changed, true);
  assert.equal(scriptKeyFor(done, 'day'), 'maps_done');

  // Other chores in progress do not drown out the day-time map gossip.
  const busy = walk();
  for (const reading of ['day', 'dusk', 'night']) recordMapReading(busy, reading);
  recordMapReading(busy, 'dawn', 'night');
  drawMaps(busy);
  finishMaps(busy);
  startLanterns(busy);
  assert.equal(scriptKeyFor(busy, 'day'), 'maps_done');
  const busyOwed = walk();
  recordMapReading(busyOwed, 'day');
  startLanterns(busyOwed);
  assert.equal(scriptKeyFor(busyOwed, 'day'), 'maps_owed');

  // At night the lane/night lines still win over maps_done (and over the
  // in-progress map keys).
  assert.equal(scriptKeyFor(done, 'night'), 'night');
  assert.equal(scriptKeyFor(done, 'dusk'), 'lane_dark');
  done.flags.laneLanternsLit = true;
  assert.equal(scriptKeyFor(done, 'night'), 'lane_lit');
  assert.equal(scriptKeyFor(done, 'dusk'), 'lane_lit');
});

// Round 226: the four errands that had no gossip at all — Pip's note and the
// lantern favour that opens it, Halden's gate tally and Oswin's night order —
// are day-time talk below the lane lines, heard only once done, in the order
// the story runs them.
test('the last four done errands are gossiped about by day and never over the night lane', () => {
  const cheer = () => {
    const s = createInitialState();
    startCheer(s); watchLanterns(s, 'dusk'); tellPipAboutLanterns(s);
    return s;
  };
  const note = () => {
    const s = cheer();
    startPipnote(s); deliverPipnote(s); finishPipnote(s);
    return s;
  };
  const tally = () => {
    const s = createInitialState();
    startKey(s); pickUpKey(s); returnKey(s);
    startTally(s); walkTally(s); finishTally(s);
    return s;
  };
  const nightlight = () => {
    const s = createInitialState();
    lightLaneLanterns(s, 'dusk');
    startNightLight(s); walkNightLight(s); finishNightLight(s);
    return s;
  };

  // Round 284: the lane wake is the last chore, so its done script outranks
  // pipnote on the same day-time ladder rung. Walked through the real errand
  // functions, which need the arrears closed first.
  const lanewake = () => {
    const s = createInitialState();
    startLedger(s, 'warm'); hearLedgerRumour(s); recoverLedger(s); returnLedger(s, 'name');
    startArrears(s); deliverArrears(s, 'pay'); finishArrears(s);
    startLanewake(s); walkLanewake(s, 'dawn', 'night'); finishLanewake(s);
    assert.equal(s.quests.laneWake, 'done');
    // The spine outcomes outrank the chore ladder, so the laneWake rung is
    // reached by the shape that lost its outcome rows.
    delete s.outcomes.arrears;
    delete s.outcomes.ledger;
    return s;
  };
  assert.equal(scriptKeyFor(lanewake(), 'day'), 'lanewake_done');
  // Started but not yet walked: no gossip about an unwalked round.
  const lanewakeStarted = createInitialState();
  lanewakeStarted.quests.arrears = 'done';
  assert.equal(startLanewake(lanewakeStarted).changed, true);
  assert.equal(scriptKeyFor(lanewakeStarted, 'day'), 'default');
  // laneWake done outranks pipnote done on the same day.
  const bothDone = note();
  bothDone.quests.laneWake = 'done';
  assert.equal(scriptKeyFor(bothDone, 'day'), 'lanewake_done');
  // The new script exists, is three lines, and says something of its own.
  assert.equal(SCRIPTS.lanewake_done.length, 3);

  const text = (key) => SCRIPTS[key].map(([, line]) => line).join(' ');
  assert.notEqual(text('cheer_done'), text('default'));
  assert.notEqual(text('cheer_done'), text('pipnote_done'));
  assert.notEqual(text('lanewake_done'), text('pipnote_done'));
  assert.notEqual(text('lanewake_done'), text('default'));
  assert.equal(scriptKeyFor(cheer(), 'day'), 'cheer_done');
  assert.equal(scriptKeyFor(note(), 'day'), 'pipnote_done');
  assert.equal(scriptKeyFor(tally(), 'day'), 'tally_done');
  assert.equal(scriptKeyFor(nightlight(), 'day'), 'nightlight_done');
  // Nothing is said about them while they are still under way.
  const cheerStarted = createInitialState();
  startCheer(cheerStarted);
  assert.equal(scriptKeyFor(cheerStarted, 'day'), 'default');
  const tallyWalking = createInitialState();
  startKey(tallyWalking); pickUpKey(tallyWalking); returnKey(tallyWalking); startTally(tallyWalking);
  assert.equal(scriptKeyFor(tallyWalking, 'day'), 'key_done');

  // Story order: the later errand outranks its predecessor.
  const both = note(); // note implies cheer done too
  assert.equal(both.quests.cheer, 'done');
  assert.equal(scriptKeyFor(both, 'day'), 'pipnote_done');
  const cheerAndTally = tally();
  startCheer(cheerAndTally); watchLanterns(cheerAndTally, 'dusk'); tellPipAboutLanterns(cheerAndTally);
  assert.equal(scriptKeyFor(cheerAndTally, 'day'), 'cheer_done');

  // Higher-priority business still wins, and the lane keeps dusk and night.
  const busy = nightlight();
  busy.quests.toll = 'collected';
  assert.equal(scriptKeyFor(busy, 'day'), 'toll_collected');
  assert.equal(scriptKeyFor(note(), 'dusk'), 'lane_dark');
  assert.equal(scriptKeyFor(note(), 'night'), 'night');
  const lit = note();
  lit.flags.laneLanternsLit = true;
  assert.equal(scriptKeyFor(lit, 'dusk'), 'lane_lit');
  assert.equal(scriptKeyFor(lit, 'night'), 'lane_lit');
});

// Round 234: once the lane has been walked and no errand is news, the shared
// ladder falls back to the road beyond the gate instead of the generic sky
// lines. It is a memory, not a live lamp: the flag that says the lane has been
// lit at least once (`laneEverLit`) is what chooses it, and it never outranks a
// real errand or the dusk and night lane lines.
test('the beyond-gate fallback is chosen only for a lane that has been walked', () => {
  const fresh = createInitialState();
  assert.equal(scriptKeyFor(fresh, 'day'), 'default', 'an unwalked lane keeps the generic lines');

  // Only the ever-lit memory counts: a lane lit right now but never remembered
  // (a hand-edited save) is not something the pair could be talking about.
  const litOnly = createInitialState();
  litOnly.flags.laneLanternsLit = true;
  assert.equal(scriptKeyFor(litOnly, 'day'), 'default', 'a live lamp alone is not the memory');

  const walked = createInitialState();
  assert.equal(lightLaneLanterns(walked, 'dusk').changed, true);
  assert.equal(walked.flags.laneEverLit, true);
  assert.equal(scriptKeyFor(walked, 'day'), 'beyond_gate');

  // The lane still keeps dusk and night: at dusk the lit lane is remarked on,
  // and at night the quiet lines come back once the lamps are out at dawn.
  assert.equal(scriptKeyFor(walked, 'dusk'), 'lane_lit');
  assert.equal(scriptKeyFor(walked, 'night'), 'lane_lit');
  const dawned = createInitialState();
  dawned.flags.laneEverLit = true;
  assert.equal(scriptKeyFor(dawned, 'dusk'), 'lane_dark');
  assert.equal(scriptKeyFor(dawned, 'night'), 'night');

  // A real errand outranks the fallback: the toll, a perk and a returned key
  // (which the walked lane used to talk about before this round) all win.
  const busy = createInitialState();
  busy.flags.laneEverLit = true;
  busy.quests.toll = 'collected';
  assert.equal(scriptKeyFor(busy, 'day'), 'toll_collected');
  const perk = createInitialState();
  perk.flags.laneEverLit = true;
  perk.perks.oswin_favour = true;
  assert.equal(scriptKeyFor(perk, 'day'), 'oswin_favour');
  const keyed = createInitialState();
  keyed.flags.laneEverLit = true;
  startKey(keyed); pickUpKey(keyed); returnKey(keyed);
  assert.equal(scriptKeyFor(keyed, 'day'), 'beyond_gate',
    'the lit lane is fresher news than the key that opened it');

  // Malformed flags never throw and never choose the fallback.
  for (const flags of [undefined, null, {}, { laneEverLit: false }, { laneEverLit: 1 }, { laneEverLit: 'yes' }]) {
    const s = createInitialState();
    s.flags = flags;
    assert.doesNotThrow(() => scriptKeyFor(s, 'day'));
    assert.equal(scriptKeyFor(s, 'day'), 'default');
  }
  const noFlags = createInitialState();
  delete noFlags.flags;
  assert.equal(scriptKeyFor(noFlags, 'day'), 'default');
  // A save whose flags getter throws must not wedge the conversation.
  const throwingFlags = createInitialState();
  Object.defineProperty(throwingFlags, 'flags', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => scriptKeyFor(throwingFlags, 'day'));
  assert.equal(scriptKeyFor(throwingFlags, 'day'), 'default');

  // The lines are a real exchange and not the generic sky lines under a new key.
  const lines = SCRIPTS.beyond_gate;
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map(([who]) => who), ['a', 'b', 'a']);
  assert.ok(lines.every(([, text]) => typeof text === 'string' && text.length > 3));
  assert.notEqual(lines[0][1], SCRIPTS.default[0][1]);

  const a = { id: 'mara' };
  const b = { id: 'halden' };
  const exchanged = buildExchange({ state: walked, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } });
  assert.equal(exchanged.length, 3);
  assert.equal(exchanged[0].speakerId, 'mara');
  assert.equal(exchanged[1].speakerId, 'halden');
  assert.deepEqual(exchanged, buildExchange({ state: walked, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } }));

  // The pair selector puts the walked-lane day default on the same key.
  const near = { x: 0, z: -8 };
  const pick = chooseAmbientPair({ npcs: cast(), state: walked, phase: 'day', playerPosition: near });
  assert.equal(pick.key, 'beyond_gate');
  const freshPick = chooseAmbientPair({ npcs: cast(), state: fresh, phase: 'day', playerPosition: near });
  assert.equal(freshPick.key, 'default');
});

test('round 288: the wished coin is the ladder’s quietest day-time rung', () => {
  // A fresh plaza with only the round-287 flag reads the new script by day.
  const wished = createInitialState();
  wished.flags.fountainWish = true;
  assert.equal(scriptKeyFor(wished, 'day'), 'fountain_coin');

  // Only by day: dusk and night keep the lamp lines.
  assert.notEqual(scriptKeyFor(wished, 'dusk'), 'fountain_coin');
  assert.notEqual(scriptKeyFor(wished, 'night'), 'fountain_coin');

  // Above the road beyond the gate (its rumour is older than a coin), below
  // the hitched bunting (a repair matters more than a coin), and below every
  // errand rung.
  const walked = () => {
    const s = createInitialState();
    s.flags.fountainWish = true;
    s.flags.laneEverLit = true;
    return s;
  };
  assert.equal(scriptKeyFor(walked(), 'day'), 'fountain_coin');
  const repaired = () => {
    const s = createInitialState();
    s.flags.fountainWish = true;
    s.flags.laneEverLit = true;
    s.flags.laneBuntingHitched = true;
    return s;
  };
  assert.equal(scriptKeyFor(repaired(), 'day'), 'bunting_taut');
  const busy = () => {
    const s = createInitialState();
    s.flags.fountainWish = true;
    s.quests.toll = 'collected';
    return s;
  };
  assert.equal(scriptKeyFor(busy(), 'day'), 'toll_collected');

  // Strict read: only a true boolean counts, and a hostile getter never throws.
  for (const value of [false, undefined, null, 1, 'yes', 'true']) {
    const s = createInitialState();
    s.flags.fountainWish = value;
    assert.equal(scriptKeyFor(s, 'day'), 'default', `flag ${JSON.stringify(value)} is not a toss`);
  }
  const hostile = createInitialState();
  Object.defineProperty(hostile, 'flags', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => scriptKeyFor(hostile, 'day'));
  assert.equal(scriptKeyFor(hostile, 'day'), 'default');

  // The script is a real three-line exchange, distinct from the generic sky.
  const lines = SCRIPTS.fountain_coin;
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map(([who]) => who), ['a', 'b', 'a']);
  assert.ok(lines.every(([, text]) => typeof text === 'string' && text.length > 3));
  assert.notEqual(lines[0][1], SCRIPTS.default[0][1]);
  assert.notEqual(lines[0][1], SCRIPTS.beyond_gate[0][1]);
  assert.notEqual(lines[0][1], SCRIPTS.bunting_taut[0][1]);

  const a = { id: 'mara' };
  const b = { id: 'halden' };
  const exchanged = buildExchange({ state: wished, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } });
  assert.equal(exchanged.length, 3);
  assert.equal(exchanged[0].speakerId, 'mara');
  assert.equal(exchanged[1].speakerId, 'halden');
  assert.deepEqual(exchanged, buildExchange({ state: wished, phase: 'day', a, b, names: { mara: 'Mara', halden: 'Halden' } }));

  // The pair selector lands the fresh plaza on the same key.
  const near = { x: 0, z: -8 };
  const pick = chooseAmbientPair({ npcs: cast(), state: wished, phase: 'day', playerPosition: near });
  assert.equal(pick.key, 'fountain_coin');
});

test('round 268: the hitched bunting is day-time talk above the road beyond the gate', () => {
  const hitched = createInitialState();
  hitched.flags.laneBuntingHitched = true;

  // A fresh lane with the flag set is enough: the pair remark on the repair by day.
  assert.equal(scriptKeyFor(hitched, 'day'), 'bunting_taut');
  // Dusk and night keep the lane's lamp lines; the hitch is not night news.
  assert.notEqual(scriptKeyFor(hitched, 'dusk'), 'bunting_taut');
  assert.notEqual(scriptKeyFor(hitched, 'night'), 'bunting_taut');

  // Outranks beyond_gate on a walked lane, but any errand still wins.
  const walked = createInitialState();
  walked.flags.laneEverLit = true;
  walked.flags.laneBuntingHitched = true;
  assert.equal(scriptKeyFor(walked, 'day'), 'bunting_taut');
  const busy = createInitialState();
  busy.flags.laneBuntingHitched = true;
  busy.quests.toll = 'collected';
  assert.equal(scriptKeyFor(busy, 'day'), 'toll_collected');
  const maps = createInitialState();
  maps.flags.laneBuntingHitched = true;
  visitTerrace(maps);
  startMaps(maps);
  recordMapReading(maps, 'day');
  assert.equal(scriptKeyFor(maps, 'day'), 'maps_owed');

  // Strict read: only a true boolean counts, and a hostile getter never throws.
  for (const value of [false, undefined, null, 1, 'yes', 'true']) {
    const s = createInitialState();
    s.flags.laneBuntingHitched = value;
    assert.equal(scriptKeyFor(s, 'day'), 'default', `flag ${JSON.stringify(value)} is not a hitch`);
  }
  const hostile = createInitialState();
  Object.defineProperty(hostile, 'flags', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => scriptKeyFor(hostile, 'day'));
  assert.equal(scriptKeyFor(hostile, 'day'), 'default');

  // The script is a real three-line exchange, distinct from the generic sky.
  const lines = SCRIPTS.bunting_taut;
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map(([who]) => who), ['a', 'b', 'a']);
  assert.ok(lines.every(([, text]) => typeof text === 'string' && text.length > 3));
  assert.notEqual(lines[0][1], SCRIPTS.default[0][1]);
  assert.notEqual(lines[0][1], SCRIPTS.beyond_gate[0][1]);

  const a = { id: 'mara' };
  const b = { id: 'halden' };
  const names = { mara: 'Mara', halden: 'Halden' };
  const exchanged = buildExchange({ state: hitched, phase: 'day', a, b, names });
  assert.equal(exchanged.length, 3);
  assert.deepEqual(exchanged.map((l) => l.text), lines.map(([, text]) => text));
  assert.equal(exchanged[0].speakerId, 'mara');
  assert.equal(exchanged[1].speakerId, 'halden');
  const pick = chooseAmbientPair({ npcs: cast(), state: hitched, phase: 'day', playerPosition: { x: 0, z: -8 } });
  assert.equal(pick.key, 'bunting_taut');
  const nightPick = chooseAmbientPair({ npcs: cast(), state: hitched, phase: 'night', playerPosition: { x: 0, z: -8 } });
  assert.notEqual(nightPick.key, 'bunting_taut');
});

test('overhearing requires proximity', () => {
  assert.equal(canOverhear({ x: 0, z: 0 }, { x: 2, z: 0 }), true);
  assert.equal(canOverhear({ x: 0, z: 0 }, { x: 10, z: 0 }), false);
  assert.equal(canOverhear(null, { x: 0, z: 0 }), false);
  assert.equal(canOverhear({ x: 0, z: 0 }, null), false);
});

test('exchanges are counted per pair, in either order', () => {
  const state = createInitialState();
  assert.equal(noteExchange(state, 'mara', 'halden'), 1);
  assert.equal(noteExchange(state, 'halden', 'mara'), 2);
  assert.equal(exchangesBetween(state, 'mara', 'halden'), 2);
  assert.equal(exchangesBetween(state, 'halden', 'mara'), 2);
  assert.equal(exchangesBetween(state, 'oswin', 'pip'), 0);
});

test('every scripted pair is a real pair of known NPCs', () => {
  const ids = new Set(['mara', 'oswin', 'pip', 'halden', 'sable', 'wren', 'cob']);
  for (const [a, b] of PAIRS) {
    assert.ok(ids.has(a) && ids.has(b), `${a}/${b} are known NPCs`);
    assert.notEqual(a, b);
  }
});

// Round 231: the lane's arrears errand has two in-flight steps the cast should
// be able to talk about while the player is walking them: the pouch going
// south (started) and Mara's mark coming back north (delivered). They sit
// below the settled outcomes and above the ledger keys.
test('the in-flight arrears steps are talked about before the errand settles', () => {
  const state = createInitialState();
  const walkLedger = () => {
    assert.equal(startLedger(state, 'warm').changed, true);
    assert.equal(hearLedgerRumour(state).changed, true);
    assert.equal(recoverLedger(state).changed, true);
    assert.equal(returnLedger(state, 'name').changed, true);
    assert.equal(state.outcomes.ledger, 'name');
    assert.equal(state.quests.ledger, 'done');
  };
  walkLedger();
  assert.equal(startArrears(state).changed, true);
  assert.equal(state.quests.arrears, 'started');
  assert.equal(scriptKeyFor(state, 'day'), 'arrears_started');

  // Even with the outcome record missing, a delivered step reads as delivered.
  assert.equal(deliverArrears(state, 'pay').changed, true);
  assert.equal(state.quests.arrears, 'delivered');
  delete state.outcomes.arrears;
  assert.equal(scriptKeyFor(state, 'day'), 'arrears_delivered');

  // A recorded outcome outranks the in-flight step.
  assert.equal(scriptKeyFor(state, 'day'), 'arrears_delivered');
  state.outcomes.arrears = 'pay';
  assert.equal(scriptKeyFor(state, 'day'), 'arrears_paid');

  // The ledger's own in-hand drama is older news than the arrears step.
  const carried = createInitialState();
  assert.equal(startLedger(carried, 'warm').changed, true);
  assert.equal(hearLedgerRumour(carried).changed, true);
  assert.equal(recoverLedger(carried).changed, true);
  assert.equal(scriptKeyFor(carried, 'day'), 'ledger_recovered');
  // startArrears refuses until the ledger is back, so the walk returns it first.
  assert.equal(returnLedger(carried, 'name').changed, true);
  assert.equal(startArrears(carried).changed, true);
  assert.equal(scriptKeyFor(carried, 'day'), 'arrears_started');

  // Wording: each new script is a three-line a/b/a exchange, names the step's
  // own object, and never borrows the settled words.
  for (const [key, pattern] of [
    ['arrears_started', /pouch/i],
    ['arrears_delivered', /mark/i]
  ]) {
    const script = SCRIPTS[key];
    assert.ok(Array.isArray(script) && script.length === 3, `${key} is a three-line exchange`);
    assert.deepEqual(script.map((line) => line[0]), ['a', 'b', 'a'], `${key} alternates speakers`);
    for (const [, text] of script) {
      assert.ok(typeof text === 'string' && text.length > 10, `${key} line has substance`);
      assert.doesNotMatch(text, /paid in full|written off|forgiven|\bpaid\b/i, `${key} claims no outcome: ${text}`);
    }
    const joined = script.map((line) => line[1]).join(' ');
    assert.match(joined, pattern, `${key} names its object`);
  }
  assert.match(SCRIPTS.arrears_delivered.map((line) => line[1]).join(' '), /Wren|column/i);
  assert.notDeepEqual(SCRIPTS.arrears_started, SCRIPTS.arrears_delivered);
});

// Round 232: the in-flight toll step is talked about before the errand settles.
test('the in-flight toll step is talked about before the errand settles', () => {
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  startToll(state);
  assert.equal(scriptKeyFor(state, 'day'), 'toll_started');

  // A recorded/settled branch still outranks the step (the row only carries one).
  collectToll(state);
  assert.equal(scriptKeyFor(state, 'day'), 'toll_collected');

  // A pending debt from Oswin outranks nothing here: the toll step sits above it.
  const owed = createInitialState();
  startKey(owed); pickUpKey(owed); returnKey(owed);
  startToll(owed);
  owed.perks.oswin_debt = true;
  assert.equal(scriptKeyFor(owed, 'day'), 'toll_started');

  const script = SCRIPTS.toll_started;
  assert.ok(Array.isArray(script) && script.length === 3, 'toll_started is a three-line exchange');
  assert.deepEqual(script.map(([who]) => who), ['a', 'b', 'a'], 'toll_started is a/b/a');
  for (const [, line] of script) {
    assert.ok(line.length > 10, `toll_started line is real text: ${line}`);
    assert.doesNotMatch(line, /paid in full|written off|forgiven|\bcollected\b|\bwaived\b/i,
      `toll_started claims no outcome: ${line}`);
  }
  const text = script.map(([, line]) => line).join(' ');
  assert.match(text, /toll/i);
  assert.match(text, /Halden/i);
});

// Round 245: the two in-flight key steps get their own gossip, so a player
// who has just been sent to look, or who is carrying the key back, is not
// greeted with the generic weather lines.
test('the in-flight key steps are talked about before the errand settles', () => {
  const state = createInitialState();
  assert.equal(scriptKeyFor(state, 'day'), 'default', 'a fresh game makes no key claim');
  startKey(state);
  assert.equal(scriptKeyFor(state, 'day'), 'key_started', 'asked to look: the key is still lost');
  pickUpKey(state);
  assert.equal(scriptKeyFor(state, 'day'), 'key_found', 'found outranks started: the key is off the grass');
  returnKey(state);
  assert.equal(scriptKeyFor(state, 'day'), 'key_done');

  // Neither in-flight exchange claims the gate is open or the key returned.
  for (const key of ['key_started', 'key_found']) {
    const script = SCRIPTS[key];
    assert.ok(Array.isArray(script) && script.length === 3, `${key} is a three-line exchange`);
    assert.deepEqual(script.map(([who]) => who), ['a', 'b', 'a'], `${key} is a/b/a`);
    for (const [, line] of script) {
      assert.ok(line.length > 10, `${key} line is real text: ${line}`);
      assert.doesNotMatch(line, /\bopen\b|returned it|turned up, then/i,
        `${key} claims no settled outcome: ${line}`);
    }
    assert.match(script.map(([, line]) => line).join(' '), /key/i);
  }
  assert.notEqual(SCRIPTS.key_started[0][1], SCRIPTS.key_found[0][1]);

  // The in-flight steps sit below the lit lane and the dusk/night lane lines:
  // a walked lane is fresher news than the key errand that opened it, exactly
  // as key_done already was.
  const walked = createInitialState();
  walked.flags.laneEverLit = true;
  startKey(walked);
  assert.equal(scriptKeyFor(walked, 'day'), 'beyond_gate', 'the walked lane outranks the started key');
  pickUpKey(walked);
  assert.equal(scriptKeyFor(walked, 'day'), 'beyond_gate', 'the walked lane outranks the found key');
  assert.equal(scriptKeyFor(walked, 'dusk'), 'lane_dark', 'dusk lane news outranks the key step');
  assert.equal(scriptKeyFor(walked, 'night'), 'night', 'night lines outrank the key step');
});

// Round 286: the porter's crate round is the last small errand in the lane, so
// the pair talk about the count once it has been handed in and never over the
// lane at dusk or night.
test('the porter round is day-time gossip, above the lane wake, and silent while in flight', () => {
  const walked = () => {
    const s = createInitialState();
    startLedger(s, 'warm'); hearLedgerRumour(s); recoverLedger(s); returnLedger(s, 'name');
    startArrears(s); deliverArrears(s, 'pay'); finishArrears(s);
    startLanewake(s); walkLanewake(s, 'dawn', 'night'); finishLanewake(s);
    delete s.outcomes.arrears;
    delete s.outcomes.ledger;
    assert.equal(s.quests.laneWake, 'done');
    return s;
  };
  const inFlight = () => {
    const s = walked();
    assert.equal(startPorterround(s).changed, true);
    return s;
  };
  // Taken but not walked: the pair still talk about Wren's wake, not a count
  // that has not happened.
  assert.equal(scriptKeyFor(inFlight(), 'day'), 'lanewake_done');
  // Walked and checked but not yet handed in: still no gossip.
  const checkedState = inFlight();
  assert.equal(checkPorterround(checkedState, 'day', 'dawn').changed, true);
  assert.equal(scriptKeyFor(checkedState, 'day'), 'lanewake_done');
  // Handed in: the porter round outranks the lane wake above it.
  const doneState = checkedState;
  assert.equal(finishPorterround(doneState).changed, true);
  assert.equal(scriptKeyFor(doneState, 'day'), 'porterround_done');
  // The same news by the save that lost its outcome rows: the rung is reached
  // through the quest ladder, not through an outcome.
  delete doneState.outcomes.arrears;
  delete doneState.outcomes.ledger;
  assert.equal(scriptKeyFor(doneState, 'day'), 'porterround_done');
  // Dusk and night still belong to the lane.
  assert.equal(scriptKeyFor(doneState, 'dusk'), 'lane_dark');
  assert.equal(scriptKeyFor(doneState, 'night'), 'night');
  doneState.flags.laneLanternsLit = true;
  assert.equal(scriptKeyFor(doneState, 'dusk'), 'lane_lit');
  assert.equal(scriptKeyFor(doneState, 'night'), 'lane_lit');
  // The script exists, is three lines, and says something of its own.
  assert.equal(SCRIPTS.porterround_done.length, 3);
  const text = (key) => SCRIPTS[key].map(([, line]) => line).join(' ');
  assert.match(text('porterround_done'), /crates?|stack/i);
  assert.notEqual(text('porterround_done'), text('lanewake_done'));
  assert.notEqual(text('porterround_done'), text('default'));
});

test('round 294: the vouch is the least of the three day-time flag rungs', () => {
  // A fresh plaza with only the round-171 flag reads the new script by day.
  const vouched = createInitialState();
  vouched.flags.laneVouched = true;
  assert.equal(scriptKeyFor(vouched, 'day'), 'lane_vouched');

  // Only by day: dusk and night keep the lamp lines.
  assert.notEqual(scriptKeyFor(vouched, 'dusk'), 'lane_vouched');
  assert.notEqual(scriptKeyFor(vouched, 'night'), 'lane_vouched');

  // Above the road beyond the gate (a spoken word is newer than old rumour),
  // below the coin in the fountain and below the hitched bunting, and below
  // every errand rung.
  const walked = createInitialState();
  walked.flags.laneVouched = true;
  walked.flags.laneEverLit = true;
  assert.equal(scriptKeyFor(walked, 'day'), 'lane_vouched');
  const wished = createInitialState();
  wished.flags.laneVouched = true;
  wished.flags.fountainWish = true;
  assert.equal(scriptKeyFor(wished, 'day'), 'fountain_coin');
  const hitched = createInitialState();
  hitched.flags.laneVouched = true;
  hitched.flags.laneBuntingHitched = true;
  assert.equal(scriptKeyFor(hitched, 'day'), 'bunting_taut');
  const busy = createInitialState();
  busy.flags.laneVouched = true;
  busy.quests.toll = 'collected';
  assert.equal(scriptKeyFor(busy, 'day'), 'toll_collected');

  // Strict read: only a true boolean counts, and a hostile getter never throws.
  for (const value of [false, undefined, null, 1, 'yes', 'true']) {
    const s = createInitialState();
    s.flags.laneVouched = value;
    assert.equal(scriptKeyFor(s, 'day'), 'default', `flag ${JSON.stringify(value)} is not a vouch`);
  }
  const hostile = createInitialState();
  Object.defineProperty(hostile, 'flags', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => scriptKeyFor(hostile, 'day'));
  assert.equal(scriptKeyFor(hostile, 'day'), 'default');

  // The script is a real three-line exchange, distinct from every other rung,
  // and claims only what the vouch does: no coins change hands, no rival is
  // slighted, no quest is finished.
  const lines = SCRIPTS.lane_vouched;
  assert.equal(lines.length, 3);
  assert.deepEqual(lines.map(([who]) => who), ['a', 'b', 'a']);
  assert.ok(lines.every(([, text]) => typeof text === 'string' && text.length > 3));
  const joined = lines.map(([, text]) => text).join(' ');
  assert.match(joined, /Wren/);
  assert.match(joined, /cord|word/i);
  assert.equal(/\bcoin/i.test(joined), false, 'no coins change hands on a vouch');
  assert.equal(/keepers|watch/i.test(joined), false, 'no rival is slighted');
  assert.notEqual(lines[0][1], SCRIPTS.default[0][1]);
  assert.notEqual(lines[0][1], SCRIPTS.fountain_coin[0][1]);
  assert.notEqual(lines[0][1], SCRIPTS.bunting_taut[0][1]);
  // Every pair uses the same shared script for the shared ladder.
  const a = { id: 'mara' };
  const b = { id: 'halden' };
  const names = { mara: 'Mara', halden: 'Halden' };
  const exchanged = buildExchange({ state: vouched, phase: 'day', a, b, names });
  assert.equal(exchanged.length, 3);
  assert.deepEqual(exchanged.map((l) => l.text), lines.map(([, text]) => text));
  assert.deepEqual(exchanged, buildExchange({ state: vouched, phase: 'day', a, b, names }));
  const pick = chooseAmbientPair({ npcs: cast(), state: vouched, phase: 'day', playerPosition: { x: 0, z: -8 } });
  assert.equal(pick.key, 'lane_vouched');
});
