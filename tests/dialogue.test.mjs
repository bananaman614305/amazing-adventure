// Dialogue tests: every NPC, every quest state, every reachable choice.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createInitialState, questStatus, startLanterns, buyOilWithCoins,
  buyOilWithPromise, deliverOil, startKey, pickUpKey, returnKey,
  startCheer, watchLanterns, tellPipAboutLanterns,
  startToll, collectToll, waiveToll, finishToll,
  hasItem, coins, addCoins, startWicks, trimWicks, finishWicks, startTally, walkTally, finishTally,
  setQuestStep, hasPerk, addPerk, redeemOswinFavour, OSWIN_FAVOUR_REWARD,
  startNightLight, walkNightLight, finishNightLight, setFlag, removeItem
} from '../src/state.js';
import { reputation, changeReputation } from '../src/factions.js';
import { startConversation, applyChoice, DIALOGUE, KEY_NOTE_STARTED, KEY_NOTE_FOUND, KEY_NOTE_DONE } from '../src/dialogue.js';
import { pipIdle } from '../src/pipidle.js';
import { startMaps, recordMapReading, drawMaps, missingReadings, joinList } from '../src/fourthmap.js';
import { startPipnote, deliverPipnote } from '../src/pipnote.js';
import { visitTerrace } from '../src/terrace.js';
import { TERRACE } from '../src/terrain.js';

const npcIds = Object.keys(DIALOGUE);

test('every NPC opens with a node that has at least one labelled choice', () => {
  for (const npcId of npcIds) {
    const node = startConversation(createInitialState(), npcId);
    assert.ok(node, `${npcId} has an opening node`);
    assert.ok(node.speaker && node.speaker.length > 0, `${npcId} names its speaker`);
    assert.ok(node.text.length > 10, `${npcId} says something real`);
    assert.ok(Array.isArray(node.choices) && node.choices.length > 0, `${npcId} offers choices`);
    for (const choice of node.choices) {
      assert.equal(typeof choice.label, 'string');
      assert.ok(choice.label.length > 0);
    }
  }
  assert.equal(startConversation(createInitialState(), 'nobody'), null);
});

test('the cast includes all distinct NPCs with unique ids', () => {
  assert.ok(npcIds.length >= 6);
  assert.equal(new Set(npcIds).size, npcIds.length, 'ids are unique');
  const speakers = new Set(npcIds.map((id) => DIALOGUE[id].name));
  assert.equal(speakers.size, npcIds.length, 'names are unique');
});

test('Wren refuses her quest until the Market trusts you', () => {
  const state = createInitialState();
  const open = startConversation(state, 'wren');
  assert.match(open.text, /Market business is for people the Market trusts/);
  const ask = open.choices.find((c) => /look for it/i.test(c.label));
  assert.equal(ask, undefined, 'no quest offer at neutral standing');
  assert.equal(questStatus(state, 'ledger'), 'none');
  // Asking what would earn trust must not start the quest either.
  const advice = open.choices.find((c) => /earn that trust/i.test(c.label));
  assert.ok(advice);
  const adviceNode = advice.next();
  assert.match(adviceNode.text, /Dues paid/);
  assert.equal(questStatus(state, 'ledger'), 'none');
});

test('Mara → Oswin → Mara completes the lantern quest', () => {
  const state = createInitialState();
  const maraOpen = startConversation(state, 'mara');
  const askChoice = maraOpen.choices.find((c) => c.label.includes('lanterns'));
  assert.ok(askChoice, 'Mara offers the lantern hook');
  assert.equal(applyChoice(state, 'mara', askChoice).changed, true);
  assert.equal(questStatus(state, 'lanterns'), 'started');

  const oswinOpen = startConversation(state, 'oswin');
  assert.match(oswinOpen.text, /Four coins/);
  const promise = oswinOpen.choices.find((c) => c.label.includes('owe you'));
  assert.equal(applyChoice(state, 'oswin', promise).changed, true);
  assert.equal(hasItem(state, 'lantern_oil'), true);
  assert.equal(state.perks.oswin_debt, true);

  const maraReturn = startConversation(state, 'mara');
  assert.match(maraReturn.text, /Hand it over/);
  const deliver = maraReturn.choices.find((c) => c.label.includes('oil'));
  assert.equal(applyChoice(state, 'mara', deliver).changed, true);
  assert.equal(questStatus(state, 'lanterns'), 'done');
  assert.equal(hasItem(state, 'keeper_promise'), true);
});

test('the coins branch of the oil trade actually spends coins', () => {
  const state = createInitialState();
  startLanterns(state);
  const open = startConversation(state, 'oswin');
  const pay = open.choices.find((c) => c.label.includes('Pay 4 coins'));
  assert.ok(pay);
  applyChoice(state, 'oswin', pay);
  assert.equal(coins(state), 2);
  assert.equal(state.perks.oswin_debt, undefined);
});

test('the oil trade is not offered before the quest starts', () => {
  const state = createInitialState();
  const open = startConversation(state, 'oswin');
  assert.equal(open.choices.some((c) => c.label.includes('Pay 4 coins')), false);
});

test('Oswin only offers the debt branch when his ledger has your name', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  const withDebt = startConversation(state, 'oswin');
  const settle = withDebt.choices.find((c) => c.label.includes('Settle'));
  assert.ok(settle, 'settle option appears while owed');
  const result = applyChoice(state, 'oswin', settle);
  assert.equal(result.changed, true);
  assert.equal(state.perks.oswin_debt, false);
  assert.equal(coins(state), 2, '6 starting coins minus the 4-coin debt');
  assert.equal(startConversation(state, 'oswin').choices.some((c) => c.label.includes('Settle')), false);
});

test('paying upfront leaves no debt for Mara to mention', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithCoins(state);
  const maraNode = startConversation(state, 'mara');
  assert.match(maraNode.text, /Hand it over/);
  // Complete it, then ask Mara about Oswin.
  applyChoice(state, 'mara', maraNode.choices[0]);
  const after = startConversation(state, 'mara');
  const oswinTalk = after.choices.find((c) => c.label.includes('Oswin'));
  assert.match(oswinTalk.next().text, /never lets a favour go/);
});

test('Mara offers to settle Oswin\'s debt at her door once the lanterns are saved', () => {
  // Round 184: Mara's done node used to tell an indebted player to settle up
  // and then give them no way to do it, because the settle choice only existed
  // on Oswin's own nodes. The same helper is now spread in here.
  const state = createInitialState();
  setQuestStep(state, 'lanterns', 'done');
  state.perks.oswin_debt = true;
  assert.equal(coins(state), 6);

  const open = startConversation(state, 'mara');
  const labels = open.choices.map((c) => c.label);
  assert.ok(labels.includes('Settle the debt — 4 coins.'),
    'Mara offers the settlement: ' + labels.join(' | '));

  const settle = open.choices.find((c) => c.label === 'Settle the debt — 4 coins.');
  const result = applyChoice(state, 'mara', settle);
  assert.equal(result.changed, true);
  assert.equal(state.perks.oswin_debt, false);
  assert.equal(coins(state), 2, '6 starting coins minus the 4-coin debt');

  // The choice disappears once the debt is gone.
  const after = startConversation(state, 'mara');
  assert.ok(!after.choices.some((c) => c.label === 'Settle the debt — 4 coins.'),
    'no settlement offered once paid: ' + after.choices.map((c) => c.label).join(' | '));

  // A light purse still sees the offer, but applying it refuses and keeps the debt.
  const broke = createInitialState();
  setQuestStep(broke, 'lanterns', 'done');
  broke.perks.oswin_debt = true;
  addCoins(broke, -4);
  assert.equal(coins(broke), 2);
  const lightOpen = startConversation(broke, 'mara');
  const lightSettle = lightOpen.choices.find((c) => c.label === 'Settle the debt — 4 coins.');
  assert.ok(lightSettle, 'the offer is still shown when coins are short');
  const refused = applyChoice(broke, 'mara', lightSettle);
  assert.equal(refused.changed, false);
  // The refusal is spoken by the person in front of you: at Mara's door it is
  // her line, not Oswin's, or the game would answer a Keeper in a trader's voice.
  assert.ok(/^Mara .*Four coins/.test(refused.message), 'Mara speaks the refusal at her own door');
  assert.ok(!/Oswin taps the ledger/.test(refused.message), 'Oswin does not speak through Mara');
  assert.equal(broke.perks.oswin_debt, true, 'the debt survives a refusal');
  assert.equal(coins(broke), 2);
});

test('Wren repeats the barrel hint while the ledger is booked', () => {
  // Round 184: the booked node used to offer only the vouch and Leave, so a
  // player who had heard the hint could not re-hear it — a dialogue dead end.
  const state = createInitialState();
  setQuestStep(state, 'ledger', 'booked');

  const open = startConversation(state, 'wren');
  const labels = open.choices.map((c) => c.label);
  assert.ok(labels.includes('Where was it again?'),
    'Wren repeats the hint: ' + labels.join(' | '));
  assert.ok(labels.includes('Leave'), 'the booked node still offers Leave: ' + labels.join(' | '));

  const ask = open.choices.find((c) => c.label === 'Where was it again?');
  const reply = ask.next();
  assert.match(reply.text, /barrel/i, 'the reply names the barrels');

  const result = applyChoice(state, 'wren', ask);
  assert.equal(result.changed, false, 're-hearing the hint changes nothing');
  assert.equal(questStatus(state, 'ledger'), 'booked', 'the quest stays booked');
});

test('Halden gives the key quest and accepts the key back', () => {
  const state = createInitialState();
  const open = startConversation(state, 'halden');
  const lost = open.choices.find((c) => c.label.includes('lost'));
  assert.equal(applyChoice(state, 'halden', lost).changed, true);
  assert.equal(questStatus(state, 'key'), 'started');

  pickUpKey(state);
  const withKey = startConversation(state, 'halden');
  assert.match(withKey.text, /That is my key/);
  const hand = withKey.choices.find((c) => c.label.includes('Here it is'));
  assert.equal(applyChoice(state, 'halden', hand).changed, true);
  assert.equal(questStatus(state, 'key'), 'done');
  assert.equal(hasItem(state, 'oswin_marker'), true);
});

test('Halden will not take the key before it is found', () => {
  const state = createInitialState();
  startKey(state);
  const open = startConversation(state, 'halden');
  assert.equal(open.choices.some((c) => c.label.includes('Here it is')), false);
});

test('Pip gives the dusk quest and pays out after the watch', () => {
  const state = createInitialState();
  const open = startConversation(state, 'pip');
  const special = open.choices.find((c) => c.label.includes('special'));
  assert.equal(applyChoice(state, 'pip', special).changed, true);
  assert.equal(questStatus(state, 'cheer'), 'started');

  watchLanterns(state, 'dusk');
  const back = startConversation(state, 'pip');
  assert.match(back.text, /Did you see it/);
  const tell = back.choices.find((c) => c.label.includes('I did'));
  assert.equal(applyChoice(state, 'pip', tell).changed, true);
  assert.equal(questStatus(state, 'cheer'), 'done');
  assert.equal(hasItem(state, 'pip_ribbon'), true);
});

test('Pip will not pay out before the watch happens', () => {
  const state = createInitialState();
  startCheer(state);
  const open = startConversation(state, 'pip');
  assert.equal(open.choices.some((c) => c.label.includes('I did')), false);
});

test('Sable exists and reacts to what the player has done', () => {
  const state = createInitialState();
  const open = startConversation(state, 'sable');
  assert.ok(open.text.length > 10);
  startLanterns(state);
  startKey(state);
  const after = startConversation(state, 'sable');
  assert.notEqual(after.text, open.text);
});

test('Sable offers terrace reactions once the terrace is seen, even with a quest under way', () => {
  // Before Round 174 the reaction choices only existed on the "no quest yet"
  // branch, so a player who had spoken to Mara or Halden never saw them.
  const unseen = createInitialState();
  startLanterns(unseen);
  const beforeRamp = startConversation(unseen, 'sable');
  assert.ok(!beforeRamp.choices.some((c) => c.label === 'About Mara’s lantern?'),
    'no terrace reaction before the terrace is seen');

  const state = createInitialState();
  visitTerrace(state);
  startLanterns(state);
  startKey(state);
  const after = startConversation(state, 'sable');
  const labels = after.choices.map((c) => c.label);
  assert.ok(labels.includes('About Mara’s lantern?'), 'lantern reaction present with the quest started: ' + labels.join(' | '));
  assert.ok(labels.includes('Where did Halden drop it?'), 'key reaction present with the quest started: ' + labels.join(' | '));

  // Choose the lantern reaction and confirm the reply is the full terrace line.
  const reaction = after.choices.find((c) => c.label === 'About Mara’s lantern?');
  const reply = typeof reaction.next === 'function' ? reaction.next() : reaction.next;
  assert.match(reply.text, /north one/);
  assert.ok(reply.text.length > reaction.label.length, 'the reply is the full line, not the button');
});

test('Sable sends the player to the real ramp, not the wall', () => {
  // Round 191: three of Sable's lines used to say the terrace ramp was "on the
  // west end". terrain.js puts it at x ∈ [-1.9, 1.9] (centred) and z ∈
  // [-13.2, -8.6] (the plaza end of the terrace wall), so a blind player
  // following the old sentence would walk into a solid wall. The geometry is
  // the authority here: assert it first, then hold Sable's words to it.
  const ramp = TERRACE.ramp;
  const centred = Math.abs(ramp.minX + ramp.maxX) < 1e-9;
  const atPlaza = ramp.maxZ > TERRACE.maxZ;
  assert.ok(centred, `the ramp is centred in x: ${JSON.stringify(ramp)}`);
  assert.ok(atPlaza, `the ramp is at the plaza (south) end: ${JSON.stringify(TERRACE)}`);

  const lines = [];

  // Branch 1: a quest under way, terrace not yet seen.
  const busy = createInitialState();
  startLanterns(busy);
  const how = startConversation(busy, 'sable').choices.find((c) => /how do i get up/i.test(c.label));
  assert.ok(how, 'Sable answers how to reach the terrace');
  lines.push(how.next().text);

  // Branches 2 and 3: the "why four maps" thread, seen and unseen terrace.
  for (const state of [createInitialState(), (() => { const s = createInitialState(); visitTerrace(s); return s; })()]) {
    const why = startConversation(state, 'sable').choices.find((c) => /why four maps/i.test(c.label));
    assert.ok(why, 'Sable explains the four maps');
    const where = why.next().choices.find((c) => /see all of it at once/i.test(c.label));
    assert.ok(where, 'the four-maps thread offers the viewpoint');
    lines.push(where.next().text);
  }

  assert.equal(lines.length, 3, 'all three terrace-direction lines were collected');
  for (const line of lines) {
    assert.doesNotMatch(line, /west end|east end/i, line);
    assert.match(line, /middle of the terrace wall/i, line);
    assert.match(line, /plaza side/i, line);
  }
});

test('Sable offers the fourth map only after the terrace is reached', () => {
  const state = createInitialState();
  // A player who has not climbed the terrace is not offered the errand, in any
  // of Sable's three openings.
  const before = startConversation(state, 'sable');
  assert.ok(!before.choices.some((c) => /need seen/i.test(c.label)),
    'no errand before the terrace: ' + before.choices.map((c) => c.label).join(' | '));

  visitTerrace(state);
  const open = startConversation(state, 'sable');
  const offer = open.choices.find((c) => /need seen/i.test(c.label));
  assert.ok(offer, 'Sable offers the errand at a seen terrace: ' + open.choices.map((c) => c.label).join(' | '));
  // The offer is a conversation, and only the explicit acceptance takes it.
  const prompt = offer.next();
  assert.match(prompt.text, /four readings|fourth map/i);
  assert.equal(questStatus(state, 'maps'), 'none', 'reading the offer does not take it');
  const accept = prompt.choices.find((c) => /I will watch them/i.test(c.label));
  assert.ok(accept, 'the offer can be accepted');
  applyChoice(state, 'sable', accept);
  assert.equal(questStatus(state, 'maps'), 'started');
});

test('Sable reminds the player which readings are owed and then takes the hand-in', () => {
  const state = createInitialState();
  visitTerrace(state);
  startMaps(state);

  // With nothing recorded, the reminder names all four in sheet order.
  const reminder = startConversation(state, 'sable');
  const about = reminder.choices.find((c) => /fourth map/i.test(c.label));
  assert.ok(about, 'Sable has a reminder once the errand is taken');
  // The reminder goes through joinList (Oxford "and"), matching the toast,
  // the terrace hint and the journal. Round 181 fixed the drift where Sable
  // alone used a bare comma list.
  assert.match(about.next().text, /the day, dusk, night and dawn readings/);

  // Record three, and the reminder names only the one still owed.
  recordMapReading(state, 'day', null);
  recordMapReading(state, 'dusk', null);
  recordMapReading(state, 'night', null);
  const partial = startConversation(state, 'sable').choices.find((c) => /fourth map/i.test(c.label));
  assert.match(partial.next().text, /the dawn reading/);

  recordMapReading(state, 'dawn', 'night');
  // The hand-in has to be reachable from Sable's own menu once all four are in
  // hand: nothing else in the game calls drawMaps, so a missing button here is
  // a soft-lock, not a missing convenience.
  const handIn = startConversation(state, 'sable');
  const close = handIn.choices.find((c) => /all four readings/i.test(c.label));
  assert.ok(close, 'Sable takes the hand-in once every reading is recorded');
  applyChoice(state, 'sable', close);
  assert.equal(questStatus(state, 'maps'), 'done');
  // Once done, Sable talks about it rather than offering or closing it again.
  const after = startConversation(state, 'sable');
  assert.ok(after.choices.some((c) => /how is the fourth map coming/i.test(c.label)));
});

// --- The exhaustive sweep -------------------------------------------------

// Quest states worth testing: every NPC must produce a sane node in each.
const STATES = [
  ['fresh', (s) => {}],
  ['lanterns started', startLanterns],
  ['oil paid', (s) => { startLanterns(s); buyOilWithCoins(s); }],
  ['oil promised', (s) => { startLanterns(s); buyOilWithPromise(s); }],
  ['key started', startKey],
  ['key found', (s) => { startKey(s); pickUpKey(s); }],
  ['cheer started', startCheer],
  ['cheer watched', (s) => { startCheer(s); watchLanterns(s, 'dusk'); }],
  ['key returned', (s) => { startKey(s); pickUpKey(s); returnKey(s); }],
  ['toll started', (s) => { startKey(s); pickUpKey(s); returnKey(s); startToll(s); }],
  ['toll collected', (s) => {
    startKey(s); pickUpKey(s); returnKey(s); startToll(s); collectToll(s);
  }],
  ['toll waived', (s) => {
    startKey(s); pickUpKey(s); returnKey(s); startToll(s); waiveToll(s, 'warm');
  }],
  ['everything', (s) => {
    startLanterns(s); buyOilWithPromise(s); deliverOil(s);
    startKey(s); pickUpKey(s); returnKey(s);
    startCheer(s); watchLanterns(s, 'dusk'); tellPipAboutLanterns(s);
    startToll(s); waiveToll(s, 'warm'); finishToll(s);
  }],
  ['note carried', (s) => {
    startCheer(s); watchLanterns(s, 'dusk'); tellPipAboutLanterns(s);
    startPipnote(s);
  }],
  ['note delivered', (s) => {
    startCheer(s); watchLanterns(s, 'dusk'); tellPipAboutLanterns(s);
    startPipnote(s); deliverPipnote(s);
  }]
];

test('every reachable dialogue node in every quest state is well formed', () => {
  let nodes = 0;
  for (const [label, seed] of STATES) {
    for (const npcId of npcIds) {
      const state = createInitialState();
      seed(state);
      const open = startConversation(state, npcId);
      const queue = [open];
      const seen = new Set();
      while (queue.length) {
        const node = queue.shift();
        if (!node || seen.has(node)) continue;
        seen.add(node);
        nodes += 1;
        assert.equal(typeof node.text, 'string', `${label}/${npcId}: text is a string`);
        assert.ok(node.text.trim().length > 0, `${label}/${npcId}: text is not empty`);
        for (const choice of node.choices || []) {
          assert.equal(typeof choice.label, 'string');
          const next = typeof choice.next === 'function' ? choice.next() : choice.next;
          if (next) queue.push(next);
        }
      }
    }
  }
  assert.ok(nodes > 100, `walked ${nodes} dialogue nodes`);
});

test('applying every choice in every state never throws or corrupts state', () => {
  for (const [label, seed] of STATES) {
    for (const npcId of npcIds) {
      for (const index of [0, 1, 2, 3]) {
        const state = createInitialState();
        seed(state);
        const open = startConversation(state, npcId);
        const choice = open.choices?.[index];
        if (!choice) continue;
        assert.doesNotThrow(() => applyChoice(state, npcId, choice), `${label}/${npcId}#${index}`);
        // The state must always stay loadable.
        const parsed = JSON.parse(JSON.stringify(state));
        assert.ok(parsed.quests, `${label}/${npcId}#${index} keeps quests`);
        for (const value of Object.values(state.quests)) {
          assert.ok(['none', 'done', 'started', 'oil_bought', 'found', 'watched',
            'collected', 'waived', 'delivered', 'walked', 'note_carried', 'trimmed', 'drawn', 'booked', 'recovered'].includes(value),
            `${label}/${npcId}#${index} keeps valid quest steps (saw ${value})`);
        }
      }
    }
  }
});

test('choice actions report a changed flag and a message when they do something', () => {
  const state = createInitialState();
  const open = startConversation(state, 'mara');
  const result = applyChoice(state, 'mara', open.choices[0]);
  assert.equal(result.changed, true);
  assert.match(result.message, /Quest started/);
});

test('Mara offers the wick round in the dialogue once the lanterns are saved', () => {
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  setQuestStep(state, 'lanterns', 'done');
  const open = startConversation(state, 'mara');
  const labels = open.choices.map((c) => c.label);
  assert.ok(labels.some((l) => /else need doing/.test(l)), 'Mara offers the extra work: ' + labels.join(' | '));
  applyChoice(state, 'mara', open.choices.find((c) => /else need doing/.test(c.label)));
  assert.equal(questStatus(state, 'wicks'), 'started', 'the choice takes the chore');

  // The walk is not a dialogue button; the hotspot does it, then Mara closes it.
  trimWicks(state, 'dusk');
  const again = startConversation(state, 'mara');
  const finish = again.choices.find((c) => /wick round is walked/.test(c.label));
  assert.ok(finish, 'Mara offers to close a walked round');
  applyChoice(state, 'mara', finish);
  assert.equal(questStatus(state, 'wicks'), 'done');
});

test('Halden offers the gate tally in the dialogue once the gate is open', () => {
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  const open = startConversation(state, 'halden');
  const labels = open.choices.map((c) => c.label);
  assert.ok(labels.some((l) => /else need doing/.test(l)), 'Halden offers the extra work: ' + labels.join(' | '));
  applyChoice(state, 'halden', open.choices.find((c) => /else need doing/.test(c.label)));
  assert.equal(questStatus(state, 'tally'), 'started', 'the choice takes the chore');

  walkTally(state);
  const again = startConversation(state, 'halden');
  const finish = again.choices.find((c) => /tally is walked/.test(c.label));
  assert.ok(finish, 'Halden offers to close a walked tally');
  applyChoice(state, 'halden', finish);
  assert.equal(questStatus(state, 'tally'), 'done');
});

test('Halden does not claim the gate is locked after the key is returned', () => {
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  assert.equal(questStatus(state, 'key'), 'done');
  const open = startConversation(state, 'halden');
  assert.doesNotMatch(open.text, /locked/i, 'the gate is open, so Halden must not say it is locked: ' + open.text);
  assert.match(open.text, /open/i, 'Halden recognises the gate stands open: ' + open.text);
});

test('neither chore is offered before its gate opens', () => {
  const state = createInitialState();
  const mara = startConversation(state, 'mara');
  assert.ok(!mara.choices.some((c) => /else need doing/.test(c.label)), 'Mara waits for the lanterns');
  const halden = startConversation(state, 'halden');
  assert.ok(!halden.choices.some((c) => /else need doing/.test(c.label)), 'Halden waits for the key');
  assert.equal(startWicks(state).changed, false);
  assert.equal(startTally(state).changed, false);
});

test('Oswin sells rope through the dialogue and will not sell it twice', () => {
  const state = createInitialState();
  const open = startConversation(state, 'oswin');
  const sell = open.choices.find((c) => /What do you sell/.test(c.label));
  assert.ok(sell, 'the stall offers its wares: ' + open.choices.map((c) => c.label).join(' | '));
  const wares = sell.next();
  const buy = wares.choices.find((c) => /Buy Coil of Rope/.test(c.label));
  assert.ok(buy, 'the rope is priced: ' + wares.choices.map((c) => c.label).join(' | '));
  assert.match(buy.label, /3 coins/, 'the label states the price');
  const bought = applyChoice(state, 'oswin', buy);
  assert.equal(bought.changed, true);
  assert.equal(coins(state), 3, '6 starting coins minus 3');
  assert.equal(hasItem(state, 'rope'), true);
  assert.match(buy.next().text, /No refunds/, 'the purchase closes with the handover');

  // Reopening the stall shows the rope as owned and a second attempt is inert.
  const again = startConversation(state, 'oswin')
    .choices.find((c) => /What do you sell/.test(c.label)).next();
  const owned = again.choices.find((c) => /already yours/.test(c.label));
  assert.ok(owned, 'the rope is shown as owned: ' + again.choices.map((c) => c.label).join(' | '));
  assert.ok(!again.choices.some((c) => /Buy Coil of Rope/.test(c.label)), 'no second purchase is offered');
  const noop = applyChoice(state, 'oswin', owned);
  assert.equal(noop.changed, false);
  assert.equal(coins(state), 3, 'the failed second buy costs nothing');
});

test('Oswin still offers the wares when the player cannot afford them', () => {
  const state = createInitialState();
  addCoins(state, -4); // down to 2 coins, a normal working balance
  assert.equal(coins(state), 2);
  const open = startConversation(state, 'oswin');
  const sell = open.choices.find((c) => /What do you sell/.test(c.label));
  assert.ok(sell, 'the stall is browsable with a light purse: ' + open.choices.map((c) => c.label).join(' | '));
  const wares = sell.next();
  const buy = wares.choices.find((c) => /Buy Coil of Rope/.test(c.label));
  const result = applyChoice(state, 'oswin', buy);
  assert.equal(result.changed, false, '2 coins cannot buy a 3-coin rope');
  assert.equal(coins(state), 2);
  assert.equal(hasItem(state, 'rope'), false);
  assert.match(buy.next().text, /Coins first/);
});

test('Mara offers to honour her word only while the promise is held', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  deliverOil(state);
  assert.equal(hasItem(state, 'keeper_promise'), true);
  const withPromise = startConversation(state, 'mara');
  // Mara's done branch is gated on quest status 'done'; force it
  // by checking choices after delivery — the promise choice appears on the done node.
  // Drive to done node by re-entering after delivery (status now done).
  const after = startConversation(state, 'mara');
  const callIn = after.choices.find((c) => /Call in Mara/.test(c.label));
  assert.ok(callIn, 'the call-in choice appears while the token is held: ' + after.choices.map((c) => c.label).join(' | '));
  const result = applyChoice(state, 'mara', callIn);
  assert.equal(result.changed, true);
  assert.equal(hasItem(state, 'keeper_promise'), false);
  const again = startConversation(state, 'mara');
  assert.ok(!again.choices.some((c) => /Call in Mara/.test(c.label)), 'the choice disappears once spent');
});

test('Mara quotes her promise at the player’s current Keepers standing, not the nominal delta', () => {
  // Round 195. The call-in label was the last priced choice still quoting the
  // reward table's raw delta, so at Keepers 96 it read "Keepers +10" while
  // redeemKeeperPromise applied the clamped +4. The label now goes through
  // standingLabel like Oswin's marker and favour, so the sentence and the
  // action cannot disagree at the ceiling.
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  deliverOil(state);
  assert.equal(hasItem(state, 'keeper_promise'), true);
  const before = reputation(state, 'keepers');
  const open = startConversation(state, 'mara');
  const callIn = open.choices.find((c) => /Call in Mara/.test(c.label));
  assert.ok(callIn, 'the call-in choice appears while the token is held');
  // The label names the faction once and states the coin pay as the sibling
  // redemptions do: "… — 2 coins, The Keepers +N".
  assert.match(callIn.label, /^Call in Mara’s word — 2 coins, The Keepers \+\d+$/, callIn.label);
  const quoted = Number(callIn.label.match(/The Keepers \+(\d+)$/)[1]);
  const result = applyChoice(state, 'mara', callIn);
  assert.equal(result.changed, true);
  const applied = reputation(state, 'keepers') - before;
  assert.equal(quoted, applied, 'the number in the label is the number the action pays');
});

test('Mara’s promise quotes the clamped gain at the Keepers ceiling', () => {
  // The exact defect the round exists for: at Keepers 96 the reward asks for
  // +10 but the ceiling allows +4. The label must read +4, the action must pay
  // +4, and the phase must land at exactly 100.
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  deliverOil(state);
  state.reputation.keepers = 96;
  const open = startConversation(state, 'mara');
  const callIn = open.choices.find((c) => /Call in Mara/.test(c.label));
  assert.ok(callIn, 'the call-in choice is offered at Keepers 96');
  assert.equal(callIn.label, 'Call in Mara’s word — 2 coins, The Keepers +4',
    'the label quotes the applied gain, not the nominal +10');
  const result = applyChoice(state, 'mara', callIn);
  assert.equal(result.changed, true);
  assert.equal(reputation(state, 'keepers'), 100);
  assert.match(callIn.next().text, /word kept/);
  // And at the ceiling itself the promise is worth no standing, so the label
  // must say so rather than promising a gain the action cannot make.
  const capped = createInitialState();
  startLanterns(capped);
  buyOilWithPromise(capped);
  deliverOil(capped);
  capped.reputation.keepers = 100;
  const cappedOpen = startConversation(capped, 'mara');
  const cappedChoice = cappedOpen.choices.find((c) => /Call in Mara/.test(c.label));
  assert.equal(cappedChoice.label, 'Call in Mara’s word — 2 coins, The Keepers 0',
    'at the ceiling the promise pays no standing and the label says 0, not +10');
  applyChoice(capped, 'mara', cappedChoice);
  assert.equal(reputation(capped, 'keepers'), 100, 'the score does not move past the ceiling');
});

test('Oswin offers to honour his marker only while it is held', () => {
  const state = createInitialState();
  startKey(state);
  pickUpKey(state);
  returnKey(state);
  assert.equal(hasItem(state, 'oswin_marker'), true);
  const open = startConversation(state, 'oswin');
  const callIn = open.choices.find((c) => /Call in Oswin/.test(c.label));
  assert.ok(callIn, 'the call-in choice appears while the token is held: ' + open.choices.map((c) => c.label).join(' | '));
  // The label must name the faction exactly once: "The Market +10", never the
  // doubled "Market The Market +10" a hard-coded prefix would produce.
  assert.equal(callIn.label, 'Call in Oswin’s marker — 2 coins, The Market +10');
  const result = applyChoice(state, 'oswin', callIn);
  assert.equal(result.changed, true);
  assert.equal(hasItem(state, 'oswin_marker'), false);
  const again = startConversation(state, 'oswin');
  assert.ok(!again.choices.some((c) => /Call in Oswin/.test(c.label)), 'the choice disappears once spent');
});

test('Oswin offers to honour the standing favour only while it is owed', () => {
  // Round 185: the toll waiver and the ledger cover both leave Oswin owing a
  // favour, and the epilogue and ambient chatter describe it as a debt. The
  // spending action rides beside the marker choice at every node Oswin can be
  // reached from, so a player holding both is offered both.
  const state = createInitialState();
  addPerk(state, 'oswin_favour', true);
  const beforeCoins = coins(state);
  const beforeStanding = reputation(state, 'trade');
  const open = startConversation(state, 'oswin');
  const callIn = open.choices.find((c) => /Call in Oswin’s favour/.test(c.label));
  assert.ok(callIn, 'the favour choice appears while the favour is owed: ' + open.choices.map((c) => c.label).join(' | '));
  assert.ok(callIn.label.includes(`${OSWIN_FAVOUR_REWARD.coins} coins`), 'the label states the coin pay');
  // Same single-name rule as the marker: exactly "The Market +10", never the
  // doubled "Market The Market +10".
  assert.equal(callIn.label, 'Call in Oswin’s favour — 3 coins, The Market +10');
  const result = applyChoice(state, 'oswin', callIn);
  assert.equal(result.changed, true);
  assert.equal(hasPerk(state, 'oswin_favour'), false, 'the favour is spent');
  assert.equal(coins(state), beforeCoins + OSWIN_FAVOUR_REWARD.coins, 'it pays the stated coins');
  assert.equal(reputation(state, 'trade'), beforeStanding + OSWIN_FAVOUR_REWARD.delta, 'it pays the stated standing');
  const again = startConversation(state, 'oswin');
  assert.ok(!again.choices.some((c) => /Call in Oswin’s favour/.test(c.label)), 'the choice disappears once spent');
});

test('the favour choice is offered on the night-order nodes too', () => {
  // The night order has four gated nodes (lit and dark while started, walked,
  // done) and the unlock-offer node. The favour must be callable at each one,
  // exactly where markerChoice is, or a player carrying it into that branch
  // would have no way to spend it.
  for (const [label, prepare] of [
    ['started + lit', (s) => { setFlag(s, 'laneEverLit', true); setFlag(s, 'laneLanternsLit', true); startNightLight(s); }],
    ['started + dark', (s) => { setFlag(s, 'laneEverLit', true); startNightLight(s); }],
    ['walked', (s) => { setFlag(s, 'laneEverLit', true); setFlag(s, 'laneLanternsLit', true); startNightLight(s); walkNightLight(s); }],
    ['done', (s) => { setFlag(s, 'laneEverLit', true); setFlag(s, 'laneLanternsLit', true); startNightLight(s); walkNightLight(s); finishNightLight(s); }],
    ['unlock offer', (s) => { setFlag(s, 'laneEverLit', true); }]
  ]) {
    const state = createInitialState();
    addPerk(state, 'oswin_favour', true);
    prepare(state);
    const open = startConversation(state, 'oswin');
    assert.ok(
      open.choices.some((c) => /Call in Oswin’s favour/.test(c.label)),
      `the favour choice is offered on the ${label} node: ` + open.choices.map((c) => c.label).join(' | ')
    );
  }
});

test('the favour is callable at the oil offer before the lanterns are done', () => {
  // Round 185 regression. The oil-offer node (lanterns started, oil still owed)
  // spread neither markerChoice nor favourChoice, so a player who waived the toll
  // and only then took Mara's quest was offered "Pay 4 coins / I will owe you
  // one / Never mind" and no way to call in the debt. Nothing gates startLanterns
  // on the toll, so that order is real play, not a contrived save.
  const state = createInitialState();
  addPerk(state, 'oswin_favour', true);
  assert.equal(startLanterns(state).changed, true);
  const open = startConversation(state, 'oswin');
  assert.match(open.text, /oil/i, 'this is the oil-offer node');
  const callIn = open.choices.find((c) => /Call in Oswin’s favour/.test(c.label));
  assert.ok(callIn, 'the favour is offered while the oil is still owed: ' + open.choices.map((c) => c.label).join(' | '));
  assert.equal(applyChoice(state, 'oswin', callIn).changed, true);
  assert.equal(hasPerk(state, 'oswin_favour'), false, 'the oil offer does not block spending the favour');
  const after = startConversation(state, 'oswin');
  assert.match(after.text, /oil/i, 'the oil order still stands after the favour is spent');
  assert.ok(after.choices.some((c) => /I will owe you one/.test(c.label)), 'and the oil choices survive');
});

test('every fourth-map owed list uses the same wording', () => {
  // Round 181: Sable's reminder and the drawMaps refusal used a bare comma
  // join while the toast, hint and journal used joinList, so the same state
  // was described two ways. Pin the agreement on a partially-done errand:
  // the reminder Sable speaks and the refusal the act returns must both carry
  // joinList's rendering of the owed readings.
  const state = createInitialState();
  visitTerrace(state);
  startMaps(state);
  recordMapReading(state, 'day', null);
  recordMapReading(state, 'dusk', null);
  const owed = missingReadings(state);
  assert.deepEqual(owed, ['night', 'dawn'], 'sanity: two readings owed, sheet order');
  const joined = joinList(owed);
  assert.equal(joined, 'night and dawn');

  const about = startConversation(state, 'sable').choices.find((c) => /fourth map/i.test(c.label));
  assert.ok(about, 'Sable still offers the reminder');
  assert.ok(about.next().text.includes(`the ${joined} readings`),
    `Sable must use joinList ("the night and dawn readings"); got: ${about.next().text}`);

  const refusal = drawMaps(state);
  assert.equal(refusal.changed, false, 'two readings is not four');
  assert.ok(refusal.message.includes(`the ${joined} reading`),
    `the refusal must use joinList; got: ${refusal.message}`);
  // And no bare comma list remains in either sentence.
  assert.ok(!/night, dawn/.test(about.next().text), 'no comma-only list in Sable\'s line');
  assert.ok(!/night, dawn/.test(refusal.message), 'no comma-only list in the refusal');
});

// --- Pip's idle block (round 189) ----------------------------------------
//
// src/pipidle.js is pure and tested on its own, but the wiring that decides
// *when* its five idle questions are offered lives in dialogue.js. These tests
// pin that seam: the questions must reach the player on the nodes where Pip has
// nothing left to push (fresh and done), and must stay out of the two nodes
// where Pip is mid-errand and should be steering the player forward.

const PIP_IDLE_LABELS = [
  'Do you still have my ribbon?',
  'What do you see from the wall?',
  'What is beyond the gate?',
  'Does Oswin ever pay you for messages?',
  'What do you do around here?'
];

test('Pip\'s fresh node offers the five idle questions alongside the quest hook and Leave', () => {
  // Before round 189 Pip was the thinnest NPC: a fresh player could start the
  // dusk errand or ask what Pip does, and nothing else. The idle block now sits
  // on the same default node, and the original quest-start choice must survive
  // beside it or the errand would become unreachable.
  const state = createInitialState();
  const open = startConversation(state, 'pip');
  const labels = open.choices.map((c) => c.label);

  for (const idle of PIP_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `fresh Pip offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Leave'), 'the fresh node still offers Leave: ' + labels.join(' | '));
  assert.ok(labels.includes('What is so special about the lanterns?'),
    'the quest hook survives the idle block: ' + labels.join(' | '));
});

test('Pip\'s errand nodes do not offer idle questions while the errand is mid-flight', () => {
  // Idle chatter on the "go and watch" nodes would bury the one instruction
  // the player needs to finish the quest, so the block is deliberately absent
  // from both the started and the watched branch.
  const started = createInitialState();
  startCheer(started);
  const startedLabels = startConversation(started, 'pip').choices.map((c) => c.label);
  for (const idle of PIP_IDLE_LABELS) {
    assert.ok(!startedLabels.includes(idle),
      `started Pip does not offer "${idle}": ` + startedLabels.join(' | '));
  }

  const watched = createInitialState();
  startCheer(watched);
  watchLanterns(watched, 'dusk');
  const watchedLabels = startConversation(watched, 'pip').choices.map((c) => c.label);
  for (const idle of PIP_IDLE_LABELS) {
    assert.ok(!watchedLabels.includes(idle),
      `watched Pip does not offer "${idle}": ` + watchedLabels.join(' | '));
  }
});

test('Pip\'s done node offers the idle questions and opens on the ribbon when it is held', () => {
  // The done node is where the idle block earns its keep: the errand is over
  // and Pip has nothing to ask of the player. The opening line must also be
  // honest about the keepsake -- a ribbon still in the pack is remarked on, one
  // already given away must not be claimed. The live check is not just the
  // inventory: Pip's own opinion has to be positive too, and only a real
  // conversation writes that, so this drives the errand through applyChoice the
  // way a player would rather than forcing a hand-built state.
  const state = createInitialState();
  const fresh = startConversation(state, 'pip');
  applyChoice(state, 'pip', fresh.choices.find((c) => c.label.includes('special')));
  watchLanterns(state, 'dusk');
  const watched = startConversation(state, 'pip');
  applyChoice(state, 'pip', watched.choices.find((c) => c.label.includes('I did')));
  assert.equal(hasItem(state, 'pip_ribbon'), true, 'sanity: the errand paid the ribbon');

  const done = startConversation(state, 'pip');
  const labels = done.choices.map((c) => c.label);
  for (const idle of PIP_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `done Pip offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Leave'), 'the done node still offers Leave: ' + labels.join(' | '));
  assert.match(done.text, /ribbon/i, 'holding the ribbon, Pip remarks on it: ' + done.text);

  // Spend the keepsake and reopen: the same node must stop claiming it.
  removeItem(state, 'pip_ribbon');
  const afterSpend = startConversation(state, 'pip');
  assert.doesNotMatch(afterSpend.text, /ribbon/i,
    'without the ribbon Pip must not claim it: ' + afterSpend.text);
});

test('taking Pip\'s ribbon idle choice remembers the topic and answers from the pure module', () => {
  // applyChoice is the single `remember` site for the whole cast; the idle
  // wrapper hands it the topic through `do`. This pins that the ribbon choice
  // writes memory.pip.lastTopic, changes nothing else, and speaks the exact
  // reply pipIdle() would have produced for the same state -- so the wiring
  // cannot drift from the pure module it wraps.
  const state = createInitialState();
  const open = startConversation(state, 'pip');
  const ribbon = open.choices.find((c) => c.label === 'Do you still have my ribbon?');
  assert.ok(ribbon, 'the ribbon question is offered');

  // The pure module's own answer for this exact state, taken by matching topic.
  const expected = pipIdle(state, () => 0.5).node.choices.find((c) => c.topic === 'ribbon');

  const result = applyChoice(state, 'pip', ribbon);
  assert.equal(result.changed, false, 'idle small talk changes no quest or item');
  assert.equal(state.memory.pip.lastTopic, 'ribbon', 'the topic is remembered');

  const reply = ribbon.next();
  assert.equal(reply.speaker, 'Pip', 'Pip speaks the answer');
  assert.equal(reply.text, expected.reply, 'the wired reply matches pipIdle\'s ribbon answer');
});

test('asking Pip the around-here question remembers the topic and answers from the pure module', () => {
  // The around-here hook is state-aware like the other idle questions: applyChoice
  // is the single remember site and the wired reply must match the pure module
  // for the same state, so the two cannot drift.
  const state = createInitialState();
  const open = startConversation(state, 'pip');
  const around = open.choices.find((c) => c.label === 'What do you do around here?');
  assert.ok(around, 'the around-here question is offered');

  // The pure module's own answer for this exact state, taken by matching topic.
  const expected = pipIdle(state, () => 0.5).node.choices.find((c) => c.topic === 'aroundHere');

  const result = applyChoice(state, 'pip', around);
  assert.equal(result.changed, false, 'idle small talk changes no quest or item');
  assert.equal(state.memory.pip.lastTopic, 'aroundHere', 'the topic is remembered');

  const reply = around.next();
  assert.equal(reply.speaker, 'Pip', 'Pip speaks the answer');
  assert.equal(reply.text, expected.reply, 'the wired reply matches pipIdle aroundHere answer');

  // The answer reads the live facts: no quests done, the plain default line.
  assert.match(reply.text, /nobody tells me the important ones/i, 'unseen and locked: ' + reply.text);
});

// --- Halden's idle block (round 200) -------------------------------------
//
// src/haldenidle.js is pure and tested on its own; these tests pin the seam
// that decides *when* the block reaches the player. Returning the key is the
// first thing most players do, so the done node is the branch they see for the
// rest of the game -- leaving the block only on the default node would have
// given Halden idle chat for the first five minutes and never again.

const HALDEN_IDLE_LABELS = ['The gate', 'The tally', 'The toll', 'The ledger', 'The arrears', 'The walls'];

test('Halden\'s fresh node offers the idle small talk beside the key hook', () => {
  const state = createInitialState();
  const labels = startConversation(state, 'halden').choices.map((c) => c.label);
  for (const idle of HALDEN_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `fresh Halden offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.some((l) => /lost something/.test(l)), 'the key hook survives: ' + labels.join(' | '));
  assert.ok(labels.includes('Leave'), 'the fresh node still offers Leave: ' + labels.join(' | '));
});

test('Halden\'s done node offers the idle small talk, the toll and Leave', () => {
  // The done branch is the only one a player reaches after the key is returned
  // that is not a mid-errand steer, so the idle block has to be here.
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  const labels = startConversation(state, 'halden').choices.map((c) => c.label);
  for (const idle of HALDEN_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `done Halden offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Ask about the gate toll.'), 'the toll hook survives the idle block: ' + labels.join(' | '));
  assert.ok(labels.includes('Leave'), 'the done node still offers Leave: ' + labels.join(' | '));
});

test('Halden\'s started-key node keeps the idle block out of the way', () => {
  // Mid-errand the player needs the one steer Halden has for them, so the idle
  // questions stay off this node, the way Pip's started node does.
  const state = createInitialState();
  startKey(state);
  const labels = startConversation(state, 'halden').choices.map((c) => c.label);
  for (const idle of HALDEN_IDLE_LABELS) {
    assert.ok(!labels.includes(idle), `started Halden does not offer "${idle}": ` + labels.join(' | '));
  }
});

test('taking Halden\'s gate idle choice remembers the topic and speaks the pure reply', () => {
  const state = createInitialState();
  const open = startConversation(state, 'halden');
  const gate = open.choices.find((c) => c.label === 'The gate');
  assert.ok(gate, 'the gate question is offered');

  const result = applyChoice(state, 'halden', gate);
  assert.equal(result.changed, false, 'idle small talk changes nothing');
  assert.equal(state.memory.halden.lastTopic, 'gate', 'the topic is remembered');

  const reply = gate.next();
  assert.equal(reply.speaker, 'Halden the Guard');
  // The key is still lost, so the gate answer must say the gate is shut.
  assert.match(reply.text, /[Ll]ocked/, 'a fresh game hears the locked gate: ' + reply.text);
});

// Round 269: Halden's done node used to open on one fixed line ("The gate
// stands open...") and only append the idle block's choices, so the live-fact
// opening haldenIdle computes -- the settled toll branch above all -- never
// reached the player. The done node now opens on the idle text like every
// other NPC's idle-opening node, and the default node does too.
test('round 269: Halden\'s done node opens on the settled toll branch', () => {
  const waived = createInitialState();
  startKey(waived); pickUpKey(waived); returnKey(waived);
  startToll(waived); waiveToll(waived, 'warm');
  const waivedNode = startConversation(waived, 'halden');
  assert.match(waivedNode.text, /waived|let it go|conscience/i,
    'the waived toll is the opening: ' + waivedNode.text);
  assert.doesNotMatch(waivedNode.text, /gate is open/i, 'the open-gate line does not outrank the toll');
  assert.ok(waivedNode.choices.some((c) => /toll/i.test(c.label)),
    'the toll choice survives the rewiring: ' + waivedNode.choices.map((c) => c.label).join(' | '));

  const collected = createInitialState();
  startKey(collected); pickUpKey(collected); returnKey(collected);
  startToll(collected); addCoins(collected, 10); collectToll(collected);
  const collectedNode = startConversation(collected, 'halden');
  assert.match(collectedNode.text, /toll is in|toll is squared/i,
    'the collected toll is the opening: ' + collectedNode.text);
  assert.notEqual(collectedNode.text, waivedNode.text, 'the two branches read differently');

  // The settled branch stays the opening after finishToll collapses the quest
  // row to 'done' and records the branch in state.outcomes.
  finishToll(waived);
  const finished = startConversation(waived, 'halden');
  assert.match(finished.text, /waived|let it go|conscience/i,
    'a finished waived toll still opens on the branch: ' + finished.text);

  // With the toll untouched, the done node still opens on the open gate.
  const plain = createInitialState();
  startKey(plain); pickUpKey(plain); returnKey(plain);
  const plainNode = startConversation(plain, 'halden');
  assert.match(plainNode.text, /gate/i, 'the open-gate opening when nothing newer: ' + plainNode.text);
  assert.doesNotMatch(plainNode.text, /toll/i, 'no toll line before the toll exists: ' + plainNode.text);
});

test('round 269: Halden\'s default node opens on the idle text too', () => {
  const state = createInitialState();
  const open = startConversation(state, 'halden');
  // The pure opening for a fresh game is one of the generic guard lines; the
  // old hard-coded line is gone.
  assert.match(open.text, /I keep the gate|Do not lean on the gate/,
    'the fresh node opens on the idle opening: ' + open.text);
  assert.ok(open.choices.some((c) => /lost something/.test(c.label)),
    'the key hook survives: ' + open.choices.map((c) => c.label).join(' | '));

  // A promised topic outranks the generic line on a later visit.
  state.memory = state.memory || {};
  state.memory.halden = { ...(state.memory.halden || {}), lastTopic: 'tally', talks: 0 };
  const recalled = startConversation(state, 'halden');
  assert.match(recalled.text, /You asked about the tally the other day\./,
    'a remembered topic opens the fresh node: ' + recalled.text);
});

test('Halden\'s post-waive reply is honest about whether the favour is still owed', () => {
  // Round 189: the waived-toll reply is the epilogue of the whole faction
  // dilemma, so it must read the live ledger. Waiving adds the oswin_favour
  // perk (Oswin still owes you), and walking back to Halden with the favour
  // unspent tells the truth -- you are "collecting favours". Once it is spent
  // the same choice must use the past tense. Halden's Watch refusal is gated on
  // Cold standing, but returning the key lifts the Watch to Warm, so the real
  // path reaches the waived branch without any hand-forcing.
  const label = 'Tell Halden the toll is settled.';

  // Favour still held: waiveToll itself grants it, so this is the honest path.
  const holding = createInitialState();
  startKey(holding); pickUpKey(holding); returnKey(holding);
  startToll(holding);
  waiveToll(holding, 'warm');
  assert.equal(hasPerk(holding, 'oswin_favour'), true, 'sanity: waiving owes Oswin\'s favour');
  const heldChoice = startConversation(holding, 'halden').choices.find((c) => c.label === label);
  assert.ok(heldChoice, 'Halden offers the settled-toll line after the waiver');
  assert.match(heldChoice.next().text, /collecting favours/,
    'with the favour unspent Halden says you are collecting favours: ' + heldChoice.next().text);

  // Favour spent: build the same waived state but drop the perk, so the reply
  // has to fall back to the past tense rather than keep claiming a live debt.
  const spent = createInitialState();
  startKey(spent); pickUpKey(spent); returnKey(spent);
  startToll(spent);
  setQuestStep(spent, 'toll', 'waived');
  assert.equal(hasPerk(spent, 'oswin_favour'), false, 'sanity: no favour owed');
  const spentChoice = startConversation(spent, 'halden').choices.find((c) => c.label === label);
  assert.ok(spentChoice, 'Halden still offers the settled-toll line with no favour owed');
  assert.match(spentChoice.next().text, /collected a favour/,
    'with the favour spent Halden uses the past tense: ' + spentChoice.next().text);
});

// Halden's key answer names no second holder and offers the redemption choices
// the player actually holds (the marker item, or the waived favour perk). The
// old fabricated line -- "Mara, the captain, and me" -- invented a second key
// holder after the gate had already stood open, which the honest sentence must
// not do.
const haldenKeyAnswer = (state) =>
  startConversation(state, 'halden').choices.find((c) => c.label === 'Who else has a key?');

const keyReturnedState = () => {
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  return state;
};

test('Halden\'s key answer after the return names no fabricated second holder', () => {
  const state = keyReturnedState();
  const ask = haldenKeyAnswer(state);
  assert.ok(ask, 'the key question is offered once the quest is done');
  const node = ask.next();
  assert.match(node.text, /no one/i, 'the honest sentence admits no other holder: ' + node.text);
  assert.doesNotMatch(node.text, /captain/i, 'no captain is named: ' + node.text);
  assert.doesNotMatch(node.text, /Mara/i, 'no Mara is named: ' + node.text);
  assert.match(node.text, /brought it back/, 'the truth credits the return: ' + node.text);
});

test('Halden\'s key answer offers the marker when the player holds it', () => {
  // Returning the key grants Oswin's marker, so this is the natural path: the
  // marker redemption has to be reachable from Halden's answer, not only from
  // Oswin's own menu.
  const state = keyReturnedState();
  assert.equal(hasItem(state, 'oswin_marker'), true, 'the return grants the marker');
  const ask = haldenKeyAnswer(state);
  const node = ask.next();
  const marker = node.choices.find((c) => /marker/.test(c.label));
  assert.ok(marker, 'the marker call-in is offered from the key answer: ' +
    node.choices.map((c) => c.label).join(' | '));
  assert.match(marker.label, /2 coins/, 'the marker redeems for two coins: ' + marker.label);

  const before = coins(state);
  const result = applyChoice(state, 'halden', marker);
  assert.equal(result.changed, true, 'spending the marker changes state');
  assert.equal(hasItem(state, 'oswin_marker'), false, 'the marker is consumed');
  assert.equal(coins(state) - before, 2, 'the marker pays out its two coins');
});

test('Halden\'s key answer offers the favour when the perk is held', () => {
  // The waived toll leaves the oswin_favour perk behind; a player who walks to
  // Halden with it must see the call-in here too. addPerk is handed the state
  // directly because the toll quest itself is not part of this path.
  const state = keyReturnedState();
  addPerk(state, 'oswin_favour');
  assert.equal(hasPerk(state, 'oswin_favour'), true, 'sanity: the favour perk is held');
  const ask = haldenKeyAnswer(state);
  const node = ask.next();
  const favour = node.choices.find((c) => /favour/.test(c.label));
  assert.ok(favour, 'the favour call-in is offered from the key answer: ' +
    node.choices.map((c) => c.label).join(' | '));
  assert.match(favour.label, /3 coins/, 'the favour redeems for three coins: ' + favour.label);
});

test('Halden\'s key answer offers no redemption when nothing is owed', () => {
  // A fresh key return actually holds the marker (returnKey grants it), so the
  // "nothing owed" state is built by taking the token back. The answer must
  // then name no call-in the player cannot take.
  const state = keyReturnedState();
  assert.equal(removeItem(state, 'oswin_marker'), true, 'the marker is taken back');
  assert.equal(hasItem(state, 'oswin_marker'), false, 'sanity: nothing is held');
  assert.equal(hasPerk(state, 'oswin_favour'), false, 'sanity: no perk is held');
  const ask = haldenKeyAnswer(state);
  const node = ask.next();
  assert.equal(node.choices.some((c) => /marker|favour/i.test(c.label)), false,
    'no redemption is offered when nothing is owed: ' +
    node.choices.map((c) => c.label).join(' | '));
});

test('the key answer is not offered before the key is returned', () => {
  // The honest sentence presupposes the return ("you found my key and brought
  // it back"), so it cannot be offered mid-errand. Sanity: the label only lives
  // in the done branch of Halden's talk function.
  const state = createInitialState();
  startKey(state); pickUpKey(state);
  const labels = startConversation(state, 'halden').choices.map((c) => c.label);
  assert.equal(labels.some((l) => /Who else has a key/.test(l)), false,
    'the key answer waits for the done branch: ' + labels.join(' | '));
});

test('the key answer\'s marker is spent once', () => {
  const state = keyReturnedState();
  const before = coins(state);

  const first = haldenKeyAnswer(state);
  const marker = first.next().choices.find((c) => /marker/.test(c.label));
  assert.ok(marker, 'the marker is offered on the first pass');
  const result = applyChoice(state, 'halden', marker);
  assert.equal(result.changed, true, 'the first spend takes the marker');
  assert.equal(hasItem(state, 'oswin_marker'), false, 'the marker is gone after one spend');

  // Re-opening the same conversation must not offer the call-in again: the
  // choice list is built from the live item set, so a consumed token cannot be
  // farmed.
  const second = haldenKeyAnswer(state);
  assert.equal(second.next().choices.some((c) => /marker/.test(c.label)), false,
    'the marker is not offered a second time');
  assert.equal(coins(state) - before, 2, 'the total payout is exactly two coins');
});

test('the refusal path hands its work menu the real clock', () => {
  // Round 193 follow-up: the work board names the phase a time job's rest
  // lands in, but the refusal path built its menu with no clock at all, so a
  // refused player's jobs said "the rest of this time" while the board named
  // the phase. Same jobs everywhere means the same price.
  const state = createInitialState();
  state.reputation.trade = -40; // cold: Oswin refuses, and the lanterns quest is not started
  const refused = startConversation(state, 'oswin', { clock: 100 });
  assert.ok(refused, 'a cold player is refused');
  const askWhy = refused.choices.find((c) => c.label === 'What would change your mind?');
  assert.ok(askWhy, 'the refusal offers the work way back');
  const menu = askWhy.next();
  const showWork = menu.choices.find((c) => c.label === 'Show me the work.');
  assert.ok(showWork, 'the way back offers the work');
  const jobs = showWork.next();
  const labels = jobs.choices.map((c) => c.label);
  assert.ok(labels.some((l) => /Sweep the fountain steps/.test(l)), 'the sweep job is offered');
  assert.ok(labels.some((l) => /rest until night/.test(l)),
    'a time job names the phase the rest lands in: ' + JSON.stringify(labels));
  assert.ok(!labels.some((l) => /rest of this time/.test(l)),
    'no clock-less fallback leaks into the offered jobs: ' + JSON.stringify(labels));
});

// --- Mara's idle block (round 201) ---------------------------------------
//
// src/maraidle.js is pure and tested on its own; these tests pin the seam that
// decides *when* the block reaches the player. Mara is the NPC most players
// come back to -- the wick round, the promise and the arrears all pass through
// her door -- so the block has to survive on every terminal node, not only the
// fresh one, or she runs out of small talk the moment the lanterns are lit.

const MARA_IDLE_LABELS = ['The lanterns', 'The arrears', 'The wicks', 'The fountain'];

test('Mara\'s fresh node offers the idle small talk beside the lantern hook', () => {
  const state = createInitialState();
  const labels = startConversation(state, 'mara').choices.map((c) => c.label);
  for (const idle of MARA_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `fresh Mara offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('The lanterns look low. What is wrong?'),
    'the errand hook survives: ' + labels.join(' | '));
  assert.ok(labels.includes('Who are you?'), 'the fixed answer survives: ' + labels.join(' | '));
  assert.ok(labels.includes('Leave'), 'the fresh node still offers Leave: ' + labels.join(' | '));
});

test('Mara\'s done node offers the idle small talk, the wick work and Leave', () => {
  // After the lanterns are lit this is the node the player sees for the rest of
  // the game, so the idle questions have to be here.
  const state = createInitialState();
  startLanterns(state); buyOilWithPromise(state); deliverOil(state);
  const labels = startConversation(state, 'mara').choices.map((c) => c.label);
  for (const idle of MARA_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `done Mara offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.some((l) => /else need doing/.test(l)),
    'the wick offer survives the idle block: ' + labels.join(' | '));
  assert.ok(labels.includes('Leave'), 'the done node still offers Leave: ' + labels.join(' | '));
});

test('Mara\'s arrears-delivered node offers the idle small talk and Leave', () => {
  // The mark walk back north is a long errand with nothing to say in between;
  // this node used to be a bare steer plus Leave.
  const state = createInitialState();
  setQuestStep(state, 'arrears', 'delivered');
  state.outcomes.arrears = 'pay';
  const labels = startConversation(state, 'mara').choices.map((c) => c.label);
  for (const idle of MARA_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `delivered Mara offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Leave'), 'the delivered node still offers Leave: ' + labels.join(' | '));
});

test('Mara\'s mid-errand steer nodes keep the idle block out of the way', () => {
  // While the player owes Mara oil or a walk to Oswin, she has one thing to
  // say; the small talk would bury it.
  const started = createInitialState();
  startLanterns(started);
  const startedLabels = startConversation(started, 'mara').choices.map((c) => c.label);
  for (const idle of MARA_IDLE_LABELS) {
    assert.ok(!startedLabels.includes(idle), `started Mara does not offer "${idle}": ` + startedLabels.join(' | '));
  }

  const carrying = createInitialState();
  startLanterns(carrying);
  buyOilWithPromise(carrying);
  const oilLabels = startConversation(carrying, 'mara').choices.map((c) => c.label);
  for (const idle of MARA_IDLE_LABELS) {
    assert.ok(!oilLabels.includes(idle), `oil-carrying Mara does not offer "${idle}": ` + oilLabels.join(' | '));
  }
});

test('taking Mara\'s fountain idle choice remembers the topic and speaks the pure reply', () => {
  const state = createInitialState();
  const open = startConversation(state, 'mara');
  const fountain = open.choices.find((c) => c.label === 'The fountain');
  assert.ok(fountain, 'the fountain question is offered');

  const result = applyChoice(state, 'mara', fountain);
  assert.equal(result.changed, false, 'idle small talk changes nothing');
  assert.equal(state.memory.mara.lastTopic, 'fountain', 'the topic is remembered');

  const reply = fountain.next();
  assert.equal(reply.speaker, 'Mara the Keeper');
  assert.match(reply.text, /fountain was here before the lanterns/,
    'the wired reply matches maraIdle\'s fixed fountain answer: ' + reply.text);
});

test('Mara\'s default node speaks the pure module\'s opening, not a generic greeting', () => {
  // The wiring prepends idle.node.text to the standing greeting, so the live
  // fact order the pure tests pin survives into the real frame. The done node
  // is a fixed text (like Halden's), so the opening is observable here, on the
  // fresh/default branch.
  const recalled = createInitialState();
  recalled.memory.mara = { lastTopic: 'wicks' };
  const open = startConversation(recalled, 'mara');
  assert.match(open.text, /You asked about the wicks last time/,
    'the recall opening reaches the player: ' + open.text);
});

// --- Oswin's idle block (round 202) ---------------------------------------
//
// src/oswinidle.js is pure and tested on its own; these tests pin the seam that
// decides *when* the block reaches the player. Oswin is the trader the player
// deals with most -- the oil, the lantern quest, the marker, the debt, the
// favour and the night round all run through his stall -- so the block has to
// survive on every terminal node, not only the fresh one.

const OSWIN_IDLE_LABELS = ['The debt', 'The favour', 'The lane', 'The toll', 'The guard', 'What do you sell?'];

test('Oswin\'s fresh node offers the idle small talk beside the standing choices', () => {
  const state = createInitialState();
  const labels = startConversation(state, 'oswin').choices.map((c) => c.label);
  for (const idle of OSWIN_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `fresh Oswin offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Do you have lantern oil?'),
    'the oil question survives: ' + labels.join(' | '));
  assert.ok(labels.includes('Ask about Halden.'), 'the Halden line survives: ' + labels.join(' | '));
  // The standing Halden question must now read the key quest: on a fresh
  // game the key is lost, so its reply keeps the old lost-key words; with
  // the quest found or done the reply changes with it.
  const freshNode = startConversation(state, 'oswin');
  const halden = freshNode.choices.find((c) => /Ask about Halden/.test(c.label));
  const reply = halden && halden.next && halden.next();
  assert.ok(reply, 'the Halden question has a next node');
  assert.match(reply.text, /Lost his gate key/i, 'a fresh game still reports the lost key: ' + reply.text);
  assert.ok(labels.includes('Leave'), 'the fresh node still offers Leave: ' + labels.join(' | '));
  // The standing sell choice and the idle block's "What do you sell?" share a
  // label, so the wiring offers it once; the goods reply lives behind the
  // standing choice, which is why the goods recall never fires.
  assert.equal(labels.filter((l) => l === 'What do you sell?').length, 1,
    'the sell question appears once, not twice: ' + labels.join(' | '));
});

test('Oswin\'s done node offers the idle small talk and Leave', () => {
  // After the lantern quest is done this is the node most players keep
  // returning to, so the idle questions have to be here.
  const state = createInitialState();
  startLanterns(state); buyOilWithPromise(state); deliverOil(state);
  const labels = startConversation(state, 'oswin').choices.map((c) => c.label);
  for (const idle of OSWIN_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `done Oswin offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Leave'), 'the done node still offers Leave: ' + labels.join(' | '));
});

test('Oswin\'s nightlight-done node offers the idle small talk and Leave', () => {
  // The night round is the other endgame state Oswin's talk reaches, and it
  // has its own terminal node with its own fixed text.
  const state = createInitialState();
  setFlag(state, 'laneEverLit', true);
  startNightLight(state); walkNightLight(state); finishNightLight(state);
  const labels = startConversation(state, 'oswin').choices.map((c) => c.label);
  for (const idle of OSWIN_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `nightlight-done Oswin offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Leave'), 'the nightlight-done node still offers Leave: ' + labels.join(' | '));
});

test('taking Oswin\'s lane idle choice remembers the topic and speaks the pure reply', () => {
  const state = createInitialState();
  const open = startConversation(state, 'oswin');
  const lane = open.choices.find((c) => c.label === 'The lane');
  assert.ok(lane, 'the lane question is offered');

  const result = applyChoice(state, 'oswin', lane);
  assert.equal(result.changed, false, 'idle small talk changes nothing');
  assert.equal(state.memory.oswin.lastTopic, 'lane', 'the topic is remembered');

  const reply = lane.next();
  assert.equal(reply.speaker, 'Oswin the Trader');
  assert.match(reply.text, /Dark, so far|light it/i,
    'the wired reply matches oswinIdle\'s dark-lane answer: ' + reply.text);
});

test('a live debt reaches Oswin\'s fresh node as the idle block\'s opening', () => {
  // Round 272: the fresh node opens on oswinIdle's own text, so the live-fact
  // opening (the debt bank) is what the player reads there, not the old
  // hand-built greeting. The nightlight-done node still opens on the debt line
  // too.
  const state = createInitialState();
  addPerk(state, 'oswin_debt');
  const open = startConversation(state, 'oswin');
  assert.ok(open.text.startsWith('My ledger still has your name in it')
    || open.text.startsWith('You owe me a promise and I have not forgotten it'),
    'the fresh node opens on the debt bank: ' + open.text);
  assert.ok(!open.text.includes('Still browsing') && !open.text.includes('Stall is open'),
    'the old hand-built greeting is gone: ' + open.text);
  assert.ok(open.choices.some((c) => /The debt/.test(typeof c === 'string' ? c : c.label)),
    'the debt topic is still offered');
});

test('Oswin\'s fresh node opens on the idle ladder, tier by tier (round 272)', () => {
  // Round 272 removed the last hand-built opening in the cast: the fresh node
  // now opens on oswinIdle's ladder, so every fact the pure module ranks —
  // favour, lit lane, remembered topic, the dusk light, the generic bank —
  // is the sentence the player reads first. The old "Still browsing?" /
  // "Stall is open" pair is gone at every tier, including the recall case its
  // mem.talks > 0 arm used to own. A hostile Market still refuses before the
  // ladder ever runs, so only warm/trusted are pinned here.
  const ladder = [
    ['generic', (st) => {}, /Everything worth having is worth haggling for|Bring me a problem/],
    ['favour', (st) => { addPerk(st, 'oswin_favour'); }, /I owe you a favour|The ledger says I owe you/],
    ['lit lane', (st) => { setFlag(st, 'laneEverLit', true); setFlag(st, 'laneLanternsLit', true); }, /A lit lane is a trading lane|the lane pays me/],
    ['recall', (st) => { st.memory.oswin = { talks: 3, lastTopic: 'halden' }; }, /You asked about the guard the other day/],
    ['dusk', (st) => {}, /lanterns|dusk|gold/i]
  ];
  for (const [name, setup, pattern] of ladder) {
    const state = createInitialState();
    setup(state);
    const ctx = name === 'dusk' ? { phase: 'dusk' } : { phase: 'day' };
    const open = startConversation(state, 'oswin', ctx);
    assert.ok(open.text.length > 10, `the ${name} tier has an opening: ` + open.text);
    assert.equal(/Still browsing|Stall is open/.test(open.text), false,
      `the ${name} tier no longer shows the hand-built greeting: ` + open.text);
    assert.ok(pattern.test(open.text), `the ${name} tier opens on the module's ladder: ` + open.text);
  }
  // The dusk tier differs from the day tier on the same fresh state, which is
  // the one thing the old pair could never do.
  const dayText = startConversation(createInitialState(), 'oswin', { phase: 'day' }).text;
  const duskText = startConversation(createInitialState(), 'oswin', { phase: 'dusk' }).text;
  assert.notEqual(dayText, duskText,
    'the dusk light reaches the opening: day=' + dayText + ' dusk=' + duskText);
  // The standing greeting still rides on the module's text as a suffix.
  for (const [delta, suffix] of [[30, 'The Market are saying good things about you.'], [70, 'You have done enough for the market that nobody questions you now.']]) {
    const warm = createInitialState();
    changeReputation(warm, 'trade', delta);
    const neutral = createInitialState();
    const warmText = startConversation(warm, 'oswin').text;
    const neutralText = startConversation(neutral, 'oswin').text;
    assert.equal(warmText.startsWith(neutralText), true,
      `the idle line stays in front of the ${delta > 40 ? 'trusted' : 'warm'} greeting: ${warmText}`);
    assert.ok(warmText.endsWith(suffix), `the ${delta > 40 ? 'trusted' : 'warm'} greeting appends: ${warmText}`);
  }
});

// --- Sable's idle block (round 203) ---------------------------------------
//
// src/sableidle.js is pure and tested on its own; these tests pin the seam that
// decides *when* the block reaches the player: all three terminal Sable nodes
// (knowsKey/knowsLanterns, hasSeenTerrace, fresh/default) carry the idle
// questions, and taking one of them remembers the topic.

const SABLE_IDLE_LABELS = [
  'How stands the fourth map?',
  'Which hour do you draw best?',
  'Anyone else draw maps?',
  'What happens to the old maps?'
];

test('Sable\'s fresh node offers the idle small talk beside the standing choices', () => {
  const state = createInitialState();
  const labels = startConversation(state, 'sable').choices.map((c) => c.label);
  for (const idle of SABLE_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `fresh Sable offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Why four maps?'), 'the standing Why four maps? survives');
  assert.ok(labels.includes('Leave'), 'the fresh node still offers Leave');
  // The idle menu was designed as new ground: only its four labels are checked
  // against the standing ones — Why four maps? is a standing label by design.
  const standing = ['Why four maps?', 'How do I get up on the terrace?', 'Show me what you are drawing.', 'What do you know about the people here?'];
  for (const idle of SABLE_IDLE_LABELS) {
    assert.ok(!standing.includes(idle), `idle label duplicates a standing choice: ${idle}`);
  }
});

test('Sable\'s hasSeenTerrace node offers the idle small talk and Leave', () => {
  const state = createInitialState();
  visitTerrace(state);
  const labels = startConversation(state, 'sable').choices.map((c) => c.label);
  for (const idle of SABLE_IDLE_LABELS) {
    assert.ok(labels.includes(idle), `terrace-seen Sable offers "${idle}": ` + labels.join(' | '));
  }
  assert.ok(labels.includes('Why four maps?'), 'the standing Why four maps? survives');
  assert.ok(labels.includes('Leave'), 'the terrace-seen node still offers Leave');
});

test('taking a Sable idle choice remembers the topic and speaks the pure reply', () => {
  const state = createInitialState();
  const open = startConversation(state, 'sable');
  const hours = open.choices.find((c) => c.label === 'Which hour do you draw best?');
  assert.ok(hours, 'the hours question is offered');

  const result = applyChoice(state, 'sable', hours);
  assert.equal(result.changed, false, 'idle small talk changes nothing');
  assert.equal(state.memory.sable.lastTopic, 'hours', 'the topic is remembered');

  const reply = hours.next();
  assert.equal(reply.speaker, 'Sable the Cartographer');
  assert.match(reply.text, /Dusk\. Everything goes gold for about a minute/,
    'the wired reply matches sableIdle\'s hours answer: ' + reply.text);
});

test('the live errand stage speaks in the opening and again when the errand question is taken', () => {
  // Round 270: Sable's three nodes now open on sableIdle's text the way
  // Halden's do (round 269), so the live errand stage is the opening itself —
  // the owed readings sentence — and the errand question replays the same
  // fact. Before this the node text was hand-built and only the reply spoke
  // the stage.
  const state = createInitialState();
  visitTerrace(state);
  startMaps(state);
  const open = startConversation(state, 'sable');
  // sableIdle has two owed-readings variants ("You still owe me…" and "…are
  // still missing"); either is the live stage, so the test pins the sheet list
  // rather than one variant's wording.
  assert.match(open.text, /day, dusk, night and dawn readings/,
    'the opening itself names the readings owed, in sheet order: ' + open.text);
  assert.equal(/So you made it up here|have been up on the terrace/.test(open.text), false,
    'the old hand-built terrace greeting is no longer the opening: ' + open.text);
  const errand = open.choices.find((c) => c.label === 'How stands the fourth map?');
  assert.ok(errand, 'the errand question is offered');
  const reply = errand.next();
  assert.match(reply.text, /You still owe me the day, dusk, night and dawn readings/,
    'the live errand stage is the wired reply: ' + reply.text);
  // And the owed list shrinks as sheets come in: with day in hand the sentence
  // must say so.
  recordMapReading(state, 'day', null);
  const later = startConversation(state, 'sable');
  const again = later.choices.find((c) => c.label === 'How stands the fourth map?');
  assert.match(again.next().text, /You still owe me the dusk, night and dawn readings/,
    'the live stage updates with the sheet in hand: ' + again.next().text);
});

test('the lane nodes open on the idle text and append the Market standing greeting', () => {
  // Wren's tail node (ledger and arrears both done) and Cob's whole node
  // open on the pure idle modules' text, and that text must carry the
  // faction standing the pure module cannot know. Neutral standing appends
  // nothing; warm/cold/trusted/hostile each append their own sentence. The
  // check is structural, not a pinned wording: the neutral text must be a
  // strict prefix and the warm text must add exactly one suffix sentence,
  // so the greeting can never arrive detached from the idle opening.
  const tiers = [
    ['warm', 30, 'The Market are saying good things about you.'],
    ['cold', -40, 'Word travels, and the market have been careful around you since.'],
    ['trusted', 70, 'You have done enough for the market that nobody questions you now.'],
    ['hostile', -90, 'Every trader in this plaza has heard of you, and none of it is kind.']
  ];

  // Cob's node: reachable from any state, and his idle text varies with
  // the seeded rng, so the greeting must append after whatever the block
  // produced rather than replace it.
  for (const [tier, delta, suffix] of tiers) {
    const neutral = createInitialState();
    const warm = createInitialState();
    changeReputation(warm, 'trade', delta);
    const neutralText = startConversation(neutral, 'cob').text;
    const warmText = startConversation(warm, 'cob').text;
    assert.equal(/saying good things|careful around you|heard of you|nobody questions/.test(neutralText), false,
      `cob at neutral (${tier}) keeps the plain idle line: ` + neutralText);
    assert.equal(warmText.startsWith(neutralText), true,
      `cob at ${tier} keeps the idle line in front of the greeting: ${warmText}`);
    assert.equal(warmText.endsWith(suffix), true,
      `cob at ${tier} appends the Market greeting: ${warmText}`);
  }

  // Wren's tail node: reached when the ledger, the arrears and (since round
  // 284) the Lane Wake are done, so the player has been everywhere; the
  // greeting rides on the idle opening the same way.
  for (const [tier, delta, suffix] of tiers) {
    const neutral = createInitialState();
    neutral.quests.ledger = 'done';
    neutral.quests.arrears = 'done';
    neutral.quests.laneWake = 'done';
    const warm = createInitialState();
    warm.quests.ledger = 'done';
    warm.quests.arrears = 'done';
    warm.quests.laneWake = 'done';
    changeReputation(warm, 'trade', delta);
    const neutralText = startConversation(neutral, 'wren').text;
    const warmText = startConversation(warm, 'wren').text;
    assert.equal(/saying good things|careful around you|heard of you|nobody questions/.test(neutralText), false,
      `wren tail at neutral (${tier}) keeps the plain idle line: ` + neutralText);
    assert.equal(warmText.startsWith(neutralText), true,
      `wren tail at ${tier} keeps the idle line in front of the greeting: ${warmText}`);
    assert.equal(warmText.endsWith(suffix), true,
      `wren tail at ${tier} appends the Market greeting: ${warmText}`);
  }
});

test('Pip’s done node keeps the idle opening and appends the Market greeting', () => {
  // Pip's cheer errand is done, so her node opens on the pure idle block.
  // The standing greeting belongs on the opening the way it does for every
  // other idle-driven node; at warm the suffix sentence arrives after the
  // idle text, not in place of it.
  const fresh = createInitialState();
  fresh.quests.cheer = 'done';
  const neutralText = startConversation(fresh, 'pip').text;
  assert.equal(/saying good things|careful around you|heard of you|nobody questions/.test(neutralText), false,
    'pip at neutral keeps the plain idle line: ' + neutralText);

  const warm = createInitialState();
  warm.quests.cheer = 'done';
  changeReputation(warm, 'trade', 30);
  const warmText = startConversation(warm, 'pip').text;
  assert.equal(warmText.startsWith(neutralText), true,
    'pip at warm keeps the idle line in front of the greeting: ' + warmText);
  assert.equal(warmText.endsWith('The Market are saying good things about you.'), true,
    'pip at warm appends the Market greeting: ' + warmText);
});

test('Sable’s pre-terrace opening appends the Keepers standing greeting', () => {
  // Round 214: the pre-terrace opening (a lantern or key quest started,
  // terrace not yet seen) kept its note without the greeting. Neutral
  // standing appends nothing; warm/cold/trusted/hostile each append the
  // keepers one, and the neutral note stays a strict prefix.
  const neutral = createInitialState();
  startLanterns(neutral);
  const neutralText = startConversation(neutral, 'sable').text;
  assert.ok(neutralText.startsWith('You have been busy. '), 'the pre-terrace opening keeps its note: ' + neutralText);
  assert.equal(/saying good things|have been careful|have heard of you|nobody questions/.test(neutralText), false,
    'neutral keeps the plain pre-terrace line: ' + neutralText);

  for (const [delta, suffix] of [[30, 'The Keepers are saying good things about you.'], [-40, 'Word travels, and the keepers have been careful around you since.'], [70, 'You have done enough for the keepers that nobody questions you now.'], [-90, 'Every Keeper in this plaza has heard of you, and none of it is kind.']]) {
    const warm = createInitialState();
    startLanterns(warm);
    changeReputation(warm, 'keepers', delta);
    const warmText = startConversation(warm, 'sable').text;
    assert.ok(warmText.startsWith(neutralText), `the pre-terrace note stays a prefix at delta ${delta}: ${warmText}`);
    assert.ok(warmText.endsWith(suffix), `the warm text ends with the keepers greeting: ${warmText}`);
  }
});

test('Mara’s lantern-done opening appends the Keepers standing greeting', () => {
  // Round 215: the done node (oil delivered) opened on the plain line
  // "The north lantern burns steady now. You did that." while offering the
  // idle block — the last Mara opening without the greeting. Neutral
  // standing appends nothing; warm/cold/trusted/hostile each append the
  // keepers one, and the neutral line stays a strict prefix.
  const neutral = createInitialState();
  startLanterns(neutral);
  buyOilWithCoins(neutral);
  deliverOil(neutral);
  const neutralText = startConversation(neutral, 'mara').text;
  assert.ok(neutralText.startsWith('The north lantern burns steady now. You did that.'), 'the done opening keeps its line: ' + neutralText);
  assert.equal(/saying good things|have been careful|have heard of you|nobody questions/.test(neutralText), false,
    'neutral keeps the plain done line: ' + neutralText);

  // deliverOil itself grants +20 keepers standing, so the deltas are offset
  // to land on the intended tier after that grant: warm 30→50, cold -60→-40,
  // trusted 70→90, hostile -90→-70.
  for (const [delta, suffix] of [[30, 'The Keepers are saying good things about you.'], [-60, 'Word travels, and the keepers have been careful around you since.'], [70, 'You have done enough for the keepers that nobody questions you now.'], [-90, 'Every Keeper in this plaza has heard of you, and none of it is kind.']]) {
    const warm = createInitialState();
    startLanterns(warm);
    buyOilWithCoins(warm);
    deliverOil(warm);
    changeReputation(warm, 'keepers', delta);
    const warmText = startConversation(warm, 'mara').text;
    assert.ok(warmText.startsWith(neutralText), `the done line stays a prefix at delta ${delta}: ${warmText}`);
    assert.ok(warmText.endsWith(suffix), `the warm text ends with the keepers greeting: ${warmText}`);
  }
});

test('Oswin’s six hand-built openings append the Market standing greeting', () => {
  // Round 216: Oswin's talk has six hand-built openings that appended no
  // greeting while the fresh, nightlight-done and sell nodes already did. Each
  // now appends standingGreeting(state, 'oswin') after its opening text, which
  // stays a strict prefix; at neutral standing the suffix is '', so a fresh
  // player sees no change. The done branch is reached by paying coins (no
  // debt arm, no market grant) so +30 lands cleanly at warm. Oswin refuses
  // below neutral (refusal.js) except while the lantern quest is open, so
  // the night and done branches only append at warm/trusted (above neutral);
  // the oil branches append at all four tiers.
  const allTiers = [
    ['warm', 30, 'The Market are saying good things about you.'],
    ['cold', -40, 'Word travels, and the market have been careful around you since.'],
    ['trusted', 70, 'You have done enough for the market that nobody questions you now.'],
    ['hostile', -90, 'Every trader in this plaza has heard of you, and none of it is kind.']
  ];
  const servedTiers = allTiers.filter(([tier]) => tier === 'warm' || tier === 'trusted');
  const setups = [
    ['oil trade', (st) => { startLanterns(st); }, allTiers],
    ['oil carried', (st) => { startLanterns(st); buyOilWithCoins(st); }, allTiers],
    ['night lit', (st) => { setFlag(st, 'laneEverLit', true); setFlag(st, 'laneLanternsLit', true); startNightLight(st); }, servedTiers],
    ['night dark', (st) => { setFlag(st, 'laneEverLit', true); startNightLight(st); }, servedTiers],
    ['walked', (st) => { setFlag(st, 'laneEverLit', true); setFlag(st, 'laneLanternsLit', true); startNightLight(st); walkNightLight(st); }, servedTiers],
    ['done', (st) => { startLanterns(st); buyOilWithCoins(st); deliverOil(st); }, servedTiers]
  ];
  for (const [name, setup, tiers] of setups) {
    const neutralText = startConversation((() => { const st = createInitialState(); setup(st); return st; })(), 'oswin').text;
    assert.equal(/saying good things|careful around you|heard of you|nobody questions/.test(neutralText), false,
      `oswin ${name} at neutral keeps the plain line: ` + neutralText);
    for (const [tier, delta, suffix] of tiers) {
      const moved = createInitialState();
      setup(moved);
      changeReputation(moved, 'trade', delta);
      const movedText = startConversation(moved, 'oswin').text;
      if (tier === 'warm') {
        assert.equal(movedText.startsWith(neutralText), true,
          `oswin ${name} at warm keeps the line in front of the greeting: ${movedText}`);
      }
      assert.equal(movedText.endsWith(suffix), true,
        `oswin ${name} at ${tier} appends the Market greeting: ${movedText}`);
    }
  }
});

// Round 241: Sable's pre-terrace note about Halden's key follows the key
// errand. The started note is the original sentence; found and done say where
// the key is now instead of sending the player to the grass.
test('Sable\'s pre-terrace key note follows the key errand through started, found and done', () => {
  const openWith = (setup) => {
    const st = createInitialState();
    startLanterns(st);
    setup(st);
    const open = startConversation(st, 'sable');
    const choice = open.choices.find((c) => c.label === 'What did you say about the key?');
    return { open, text: open.text, reply: choice && typeof choice.next === 'function' ? choice.next().text : null };
  };
  const started = openWith((st) => { startKey(st); });
  const found = openWith((st) => { startKey(st); pickUpKey(st); });
  const done = openWith((st) => { startKey(st); pickUpKey(st); returnKey(st); });

  // The pre-terrace opening speaks the lantern note first (the key note is the
  // second note), so the key sentence is reached through the "What did you say
  // about the key?" choice, which replays it verbatim.
  for (const [name, r] of [['started', started], ['found', found], ['done', done]]) {
    assert.ok(r.reply && r.reply.length > 0, `${name}: the key note is present`);
  }
  assert.equal(started.reply, KEY_NOTE_STARTED);
  assert.match(started.reply, /will be in the grass/);

  assert.equal(found.reply, KEY_NOTE_FOUND);
  assert.notEqual(found.reply, KEY_NOTE_STARTED);
  assert.match(found.reply, /grass/);
  assert.match(found.reply, /Halden/);
  assert.equal(/pack|pocket|carrying/i.test(found.reply), false, 'no pack claim: ' + found.reply);
  assert.equal(/gate (is|stands) open|stands open/i.test(found.reply), false, 'no open-gate claim: ' + found.reply);

  assert.equal(done.reply, KEY_NOTE_DONE);
  assert.notEqual(done.reply, KEY_NOTE_STARTED);
  assert.notEqual(done.reply, KEY_NOTE_FOUND);
  assert.match(done.reply, /key back|key is back/i);
  assert.match(done.reply, /gate stands open|gate is open/i);
  assert.equal(/look (down|for)|go looking/i.test(done.reply), false, 'no grass search: ' + done.reply);
  assert.equal(new Set([KEY_NOTE_STARTED, KEY_NOTE_FOUND, KEY_NOTE_DONE]).size, 3);
});

test('Sable\'s key note is total on junk and throwing quest tables', () => {
  const noteFor = (make) => {
    const st = createInitialState();
    startLanterns(st);
    const state = make(st);
    try {
      const open = startConversation(state, 'sable');
      const choice = open.choices.find((c) => c.label === 'What did you say about the key?');
      return { text: open.text, has: !!choice, reply: choice ? choice.next().text : null };
    } catch (e) {
      return { threw: String(e && e.message) };
    }
  };
  const withKey = (key) => (st) => { st.quests.key = key; return st; };

  // A fresh state has no key note at all.
  const fresh = noteFor((st) => st);
  assert.equal(fresh.has, false, 'no key note without the errand: ' + fresh.text);
  assert.equal(fresh.text.includes('key'), false, 'fresh Sable does not mention the key: ' + fresh.text);

  // Junk non-empty values keep the old "she knows" behaviour.
  for (const junk of ['DONE', 'exploded', 9]) {
    const r = noteFor(withKey(junk));
    assert.equal(r.threw, undefined, `junk ${JSON.stringify(junk)} does not throw`);
    assert.equal(r.reply, KEY_NOTE_STARTED, `junk ${JSON.stringify(junk)} falls back to the started note`);
  }
  // A null or missing row is no errand.
  for (const [name, make] of [['null key', withKey(null)], ['missing key', (st) => { delete st.quests.key; return st; }],
    ['null quests', (st) => { st.quests = null; return st; }], ['array quests', (st) => { st.quests = []; return st; }]]) {
    const r = noteFor(make);
    assert.equal(r.threw, undefined, `${name} does not throw`);
    assert.equal(r.has, false, `${name} offers no key note: ` + JSON.stringify(r));
    assert.equal(/NaN|undefined/.test(r.text), false, `${name} emits no NaN/undefined`);
  }
  // Throwing getters degrade to no note, never throw out of the conversation.
  const throwingRow = noteFor((st) => { Object.defineProperty(st.quests, 'key', { get() { throw new Error('boom'); } }); return st; });
  assert.equal(throwingRow.threw, undefined, 'throwing key getter does not throw');
  assert.equal(throwingRow.has, false, 'throwing key getter offers no note');
  const throwingTable = noteFor((st) => { Object.defineProperty(st, 'quests', { get() { throw new Error('boom'); } }); return st; });
  assert.equal(throwingTable.threw, undefined, 'throwing quests getter does not throw');
  assert.equal(throwingTable.has, false, 'throwing quests getter offers no note');
});

// --- Round 274: the last two hand-built openings open on the pure modules ---
test('Mara’s oil-carried node opens on maraOilOpening (first visit and back again)', () => {
  const first = createInitialState();
  startLanterns(first);
  buyOilWithCoins(first);
  const firstText = startConversation(first, 'mara').text;
  // At neutral standing the greeting is empty, so the opening is the bank line alone.
  assert.ok([
    'That flask is Oswin’s, no mistake. You have the oil. Hand it over?',
    'Oswin’s flask, and the north wick still guttering. Hand it over?'
  ].includes(firstText), firstText);
  assert.doesNotMatch(firstText, /came back|Back again/);

  const back = createInitialState();
  startLanterns(back);
  buyOilWithCoins(back);
  back.memory.mara = { talks: 2, lastTopic: null, opinion: 0 };
  const backText = startConversation(back, 'mara').text;
  assert.match(backText, /Hand it over/);
  assert.notEqual(backText, firstText);
  // Back-again is deterministic for the same save.
  assert.equal(startConversation(back, 'mara').text, backText);
  // The node keeps its delivery choice and the Keepers greeting still appends.
  const node = startConversation(back, 'mara');
  assert.ok(node.choices.some((c) => /lantern oil/i.test(c.label)));
  const warm = createInitialState();
  startLanterns(warm);
  buyOilWithCoins(warm);
  changeReputation(warm, 'keepers', 30);
  assert.ok(startConversation(warm, 'mara').text.endsWith('The Keepers are saying good things about you.'));
});

test('Wren’s fresh ledger-missing node opens on wrenMissingLedger (plain, dues, back again)', () => {
  const plain = createInitialState();
  changeReputation(plain, 'trade', 30);
  const plainText = startConversation(plain, 'wren').text;
  assert.match(plainText, /ledger is missing/);
  assert.doesNotMatch(plainText, /dues are|Back again/);

  const dues = createInitialState();
  changeReputation(dues, 'trade', 30);
  setFlag(dues, 'dues_paid', true);
  const duesText = startConversation(dues, 'wren').text;
  assert.match(duesText, /dues are (?:now )?entered/);
  assert.doesNotMatch(duesText, /Back again/);
  assert.notEqual(duesText, plainText);

  // At neutral standing Wren refuses the ledger offer, so the back-again
  // state needs the Market's trust to reach the node at all.
  const back = createInitialState();
  changeReputation(back, 'trade', 30);
  back.memory.wren = { talks: 2, lastTopic: null, opinion: 0 };
  const backText = startConversation(back, 'wren').text;
  assert.match(backText, /Back again\./);
  assert.notEqual(backText, plainText);
  assert.equal(startConversation(back, 'wren').text, backText);
  // The offer survives on the node and the standing greeting still appends.
  for (const state of [plain, dues]) {
    const node = startConversation(state, 'wren');
    assert.ok(node.choices.some((c) => /look for it/i.test(c.label)));
    assert.ok(node.text.endsWith('The Market are saying good things about you.'), node.text);
  }
  const warmBack = createInitialState();
  changeReputation(warmBack, 'trade', 30);
  warmBack.memory.wren = { talks: 2, lastTopic: null, opinion: 0 };
  const warmBackNode = startConversation(warmBack, 'wren');
  assert.ok(warmBackNode.choices.some((c) => /look for it/i.test(c.label)));
  assert.ok(warmBackNode.text.endsWith('The Market are saying good things about you.'), warmBackNode.text);
});

// Round 286: Cob the Lane Porter's porter round goes through his own node:
// offer once Wren's wake is walked, a reminder while it is started, a report
// while it is checked, and the plain idle block everywhere else.
test('Cob offers the porter round once the lane wake is done, and taking it starts it', () => {
  const state = createInitialState();
  state.quests.laneWake = 'done';
  const open = startConversation(state, 'cob');
  assert.match(open.text, /crates?/i);
  assert.match(open.text, /first day after a dawn/i);
  assert.doesNotMatch(open.text, /saying good things|careful around you|heard of you|nobody questions/,
    'neutral standing appends no greeting: ' + open.text);
  const accept = open.choices.find((c) => /walk your crates/i.test(c.label));
  assert.ok(accept, 'the offer is offered: ' + open.choices.map((c) => c.label).join(' | '));
  assert.ok(open.choices.some((c) => c.label === 'Leave'), 'Leave is offered');
  const coinsBefore = coins(state);
  const result = applyChoice(state, 'cob', accept);
  assert.equal(result.changed, true, result.message);
  assert.equal(state.quests.porterRound, 'started');
  assert.equal(hasItem(state, 'porter_slip'), true, 'the slip is in the pack');
  assert.equal(coins(state), coinsBefore, 'taking the round pays nothing');
  assert.equal(state.memory.cob.lastTopic, 'porter_round_started');
  const reply = accept.next();
  assert.match(reply.text, /first day after a dawn/i, 'the reply repeats the hour: ' + reply.text);
});

test('Cob reminds while the porter round is started, and offers the report only when it is checked', () => {
  const started = createInitialState();
  started.quests.laneWake = 'done';
  started.quests.porterRound = 'started';
  started.inventory.push('porter_slip');
  const reminder = startConversation(started, 'cob');
  assert.match(reminder.text, /first day after a dawn/i);
  assert.deepEqual(reminder.choices.map((c) => c.label), ['Leave'], 'the reminder offers only Leave');

  // A started round cannot be handed in: the report is only offered at checked.
  const notYet = startConversation(started, 'cob');
  assert.equal(notYet.choices.some((c) => /crates are standing/i.test(c.label)), false);

  const checked = createInitialState();
  checked.quests.laneWake = 'done';
  checked.quests.porterRound = 'checked';
  checked.inventory.push('porter_slip');
  const report = startConversation(checked, 'cob');
  const hand = report.choices.find((c) => /crates are standing/i.test(c.label));
  assert.ok(hand, 'the report is offered: ' + report.choices.map((c) => c.label).join(' | '));
  assert.match(hand.label, /\(2 coins\)/);
  assert.ok(report.choices.some((c) => /not yet/i.test(c.label)), 'Not yet is offered');
  const coinsBefore = coins(checked);
  const result = applyChoice(checked, 'cob', hand);
  assert.equal(result.changed, true, result.message);
  assert.equal(checked.quests.porterRound, 'done');
  assert.equal(coins(checked), coinsBefore + 2, 'Cob pays two coins at the close');
  assert.equal(hasItem(checked, 'porter_slip'), false, 'the slip goes back to Cob');
  assert.equal(checked.flags.porterroundPaid, true);
  assert.match(hand.next().text, /two coins/i);
});

test('Cob keeps his idle block when the porter round is not his to offer', () => {
  const fresh = createInitialState();
  const open = startConversation(fresh, 'cob');
  assert.equal(open.choices.some((c) => /walk your crates|crates are standing/i.test(c.label)), false);
  assert.ok(open.choices.length >= 4, 'the idle block is still the four-choice node: ' + open.choices.length);
  const done = createInitialState();
  done.quests.laneWake = 'done';
  done.quests.porterRound = 'done';
  const tail = startConversation(done, 'cob');
  assert.equal(tail.choices.some((c) => /walk your crates|crates are standing/i.test(c.label)), false);
  assert.ok(tail.choices.length >= 4, 'after the round the idle block is back');
});

test('Cob writes a second slip only when a live round lost the first', () => {
  // A started round holding its slip: the plain reminder, no re-issue choice.
  const started = createInitialState();
  started.quests.laneWake = 'done';
  started.quests.porterRound = 'started';
  started.inventory.push('porter_slip');
  const reminder = startConversation(started, 'cob');
  assert.deepEqual(reminder.choices.map((c) => c.label), ['Leave'], 'with the slip, only Leave');

  // The slip went missing: the reminder node offers a second one, and taking it
  // puts the slip back and leaves the started round where it was.
  const lost = createInitialState();
  lost.quests.laneWake = 'done';
  lost.quests.porterRound = 'started';
  const openLost = startConversation(lost, 'cob');
  const again = openLost.choices.find((c) => /lost your slip/i.test(c.label));
  assert.ok(again, 'the re-issue choice is offered: ' + openLost.choices.map((c) => c.label).join(' | '));
  const reissued = applyChoice(lost, 'cob', again);
  assert.equal(reissued.changed, true, reissued.message);
  assert.equal(hasItem(lost, 'porter_slip'), true, 'the new slip is in the pack');
  assert.equal(lost.quests.porterRound, 'started', 'the round is not advanced');
  assert.equal(lost.memory.cob.lastTopic, 'porter_round_reissued');
  assert.match(again.next().text, /another scrap/i);
  assert.equal(startConversation(lost, 'cob').choices.some((c) => /lost your slip/i.test(c.label)), false,
    'once the slip is back the plain reminder returns');

  // A checked round that lost the slip can still be reported, but only after
  // the slip is written again; the re-issue is offered alongside the report.
  const checked = createInitialState();
  checked.quests.laneWake = 'done';
  checked.quests.porterRound = 'checked';
  const openChecked = startConversation(checked, 'cob');
  assert.ok(openChecked.choices.some((c) => /lost your slip/i.test(c.label)), 'checked round offers the re-issue');
  const report = openChecked.choices.find((c) => /crates are standing/i.test(c.label));
  assert.ok(report, 'the report is still on the node');
  const refused = applyChoice(checked, 'cob', report);
  assert.equal(refused.changed, false, 'without the slip the report pays nothing');
  assert.equal(checked.quests.porterRound, 'checked');
  assert.equal(coins(checked), coins(createInitialState()), 'no coins without the slip');
  const back = applyChoice(checked, 'cob', openChecked.choices.find((c) => /lost your slip/i.test(c.label)));
  assert.equal(back.changed, true, back.message);
  assert.equal(hasItem(checked, 'porter_slip'), true);
  const paid = applyChoice(checked, 'cob', startConversation(checked, 'cob').choices.find((c) => /crates are standing/i.test(c.label)));
  assert.equal(paid.changed, true, paid.message);
  assert.equal(checked.quests.porterRound, 'done');
});
