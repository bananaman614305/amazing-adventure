// Unit tests for the pure game logic: quests, inventory, coins and saves.
// Run with `npm test` (node:test, no dependencies).
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createInitialState, questStatus, setQuestStep, advanceQuest, startLanterns, buyOilWithCoins, buyOilWithPromise, deliverOil, startKey, pickUpKey, returnKey, startCheer, watchLanterns, tellPipAboutLanterns, addCoins, coins, addItem, hasItem, removeItem, inventoryItems, journalEntries, questCounts, remember, memoryFor, serialize, deserialize, createSaveStore, SAVE_KEY, startToll, collectToll, waiveToll, finishToll, startLedger, hearLedgerRumour, recoverLedger, returnLedger, QUEST_ORDER, CHORE_ORDER, QUESTS,
  startWicks, trimWicks, finishWicks, startTally, walkTally, finishTally, getFlag,
  buyOswinWare, OSWIN_WARES, redeemKeeperPromise, redeemTraderMarker, redeemOswinFavour, KEEPER_PROMISE_REWARD, TRADER_MARKER_REWARD, OSWIN_FAVOUR_REWARD, hasPerk, addPerk, duesSettleTheBook
} from '../src/state.js';
import { reputation } from '../src/factions.js';

test('new state starts with no quests and 6 coins', () => {
  const state = createInitialState();
  assert.equal(questStatus(state, 'lanterns'), 'none');
  assert.equal(coins(state), 6);
  assert.deepEqual(inventoryItems(state), []);
  assert.deepEqual(journalEntries(state), []);
  assert.deepEqual(questCounts(state), { active: 0, done: 0 });
});

test('setQuestStep rejects unknown quests', () => {
  const state = createInitialState();
  assert.throws(() => setQuestStep(state, 'nope', 'started'), /unknown quest/);
});

test('advanceQuest only fires from the expected step', () => {
  const state = createInitialState();
  assert.equal(advanceQuest(state, 'key', 'started', 'found'), false);
  assert.equal(questStatus(state, 'key'), 'none');
  setQuestStep(state, 'key', 'started');
  assert.equal(advanceQuest(state, 'key', 'started', 'found'), true);
  assert.equal(questStatus(state, 'key'), 'found');
});

test('lanterns: paying with coins spends 4 and grants oil', () => {
  const state = createInitialState();
  startLanterns(state);
  const result = buyOilWithCoins(state);
  assert.equal(result.changed, true);
  assert.equal(coins(state), 2);
  assert.equal(hasItem(state, 'lantern_oil'), true);
  assert.equal(questStatus(state, 'lanterns'), 'oil_bought');
  assert.equal(state.perks.oswin_debt, undefined);
});

test('lanterns: buying oil twice is rejected', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithCoins(state);
  assert.equal(buyOilWithCoins(state).changed, false);
  assert.equal(coins(state), 2);
});

test('lanterns: the promise branch creates a debt instead of spending coins', () => {
  const state = createInitialState();
  startLanterns(state);
  assert.equal(buyOilWithPromise(state).changed, true);
  assert.equal(coins(state), 6);
  assert.equal(state.perks.oswin_debt, true);
  assert.equal(hasItem(state, 'lantern_oil'), true);
});

test('lanterns: cannot trade before starting the quest', () => {
  const state = createInitialState();
  assert.equal(buyOilWithCoins(state).changed, false);
  assert.equal(buyOilWithPromise(state).changed, false);
  assert.equal(coins(state), 6);
});

test('lanterns: cannot afford oil with too few coins', () => {
  const state = createInitialState();
  startLanterns(state);
  state.flags.coins = 3;
  assert.equal(buyOilWithCoins(state).changed, false);
  assert.equal(hasItem(state, 'lantern_oil'), false);
  assert.equal(questStatus(state, 'lanterns'), 'started');
});

test('lanterns: delivering oil pays 3 coins and grants the promise', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  assert.equal(deliverOil(state).changed, true);
  assert.equal(questStatus(state, 'lanterns'), 'done');
  assert.equal(hasItem(state, 'lantern_oil'), false);
  assert.equal(hasItem(state, 'keeper_promise'), true);
  assert.equal(coins(state), 9);
  assert.equal(deliverOil(state).changed, false, 'cannot deliver twice');
});

test('lanterns: cannot deliver without oil', () => {
  const state = createInitialState();
  startLanterns(state);
  assert.equal(deliverOil(state).changed, false);
  assert.equal(questStatus(state, 'lanterns'), 'started');
});

test('key: pickup only while started, return pays a marker', () => {
  const state = createInitialState();
  assert.equal(pickUpKey(state).changed, false);
  startKey(state);
  assert.equal(pickUpKey(state).changed, true);
  assert.equal(hasItem(state, 'brass_key'), true);
  assert.equal(questStatus(state, 'key'), 'found');
  assert.equal(pickUpKey(state).changed, false, 'cannot pick it up twice');
  assert.equal(returnKey(state).changed, true);
  assert.equal(hasItem(state, 'brass_key'), false);
  assert.equal(hasItem(state, 'oswin_marker'), true);
  assert.equal(questStatus(state, 'key'), 'done');
  assert.equal(returnKey(state).changed, false, 'cannot return twice');
});

test('key: returning without the key is rejected', () => {
  const state = createInitialState();
  startKey(state);
  assert.equal(returnKey(state).changed, false);
  setQuestStep(state, 'key', 'found');
  assert.equal(returnKey(state).changed, false);
});

test('cheer: only counts at dusk and only once', () => {
  const state = createInitialState();
  assert.equal(watchLanterns(state, 'dusk').changed, false, 'cannot watch without starting');
  assert.equal(questStatus(state, 'cheer'), 'none');
  startCheer(state);
  assert.equal(watchLanterns(state, 'day').changed, false);
  const night = watchLanterns(state, 'night');
  assert.equal(night.changed, false);
  // The night refusal must not claim the lanterns are unlit: they burn all
  // night, so the old wording described the opposite of the scene.
  assert.doesNotMatch(night.message, /not lit/);
  assert.match(night.message, /lit already/);
  assert.equal(watchLanterns(state, 'dusk').changed, true);
  assert.equal(questStatus(state, 'cheer'), 'watched');
  assert.equal(watchLanterns(state, 'dusk').changed, false);
  assert.equal(tellPipAboutLanterns(state).changed, true);
  assert.equal(hasItem(state, 'pip_ribbon'), true);
  assert.equal(questStatus(state, 'cheer'), 'done');
  assert.equal(tellPipAboutLanterns(state).changed, false);
});

test('coins never go below zero and inventory ignores duplicates', () => {
  const state = createInitialState();
  assert.equal(addCoins(state, -100), 0);
  assert.equal(coins(state), 0);
  assert.equal(addItem(state, 'brass_key'), true);
  assert.equal(addItem(state, 'brass_key'), false);
  assert.equal(removeItem(state, 'brass_key'), true);
  assert.equal(removeItem(state, 'brass_key'), false);
  assert.throws(() => addItem(state, 'sword_of_nothing'), /unknown item/);
});

test('journal and counts track active versus completed quests', () => {
  const state = createInitialState();
  startLanterns(state);
  startKey(state);
  assert.deepEqual(questCounts(state), { active: 2, done: 0 });
  buyOilWithCoins(state);
  deliverOil(state);
  assert.deepEqual(questCounts(state), { active: 1, done: 1 });
  const entries = journalEntries(state);
  assert.equal(entries.length, 2);
  assert.equal(entries.find((e) => e.id === 'lanterns').done, true);
  assert.equal(entries.find((e) => e.id === 'key').done, false);
  assert.match(entries.find((e) => e.id === 'lanterns').text, /lanterns burn all night/);
  // Round 183: the failing lantern is the first paid quest, and its done text
  // names both the purse (3 coins, matching deliverOil's addCoins) and the
  // keeper_promise item that deliverOil adds on every purchase path.
  assert.match(entries.find((e) => e.id === 'lanterns').text, /presses three coins into your hand/);
  assert.match(entries.find((e) => e.id === 'lanterns').text, /her promise is in your pack/);
  assert.ok(hasItem(state, 'keeper_promise'), 'the promise is in the pack');
  // A completed quest must describe the finished state, not an instruction.
  assert.doesNotMatch(entries.find((e) => e.id === 'lanterns').text, /tell|waiting|should|need/i);
});

test('NPC memory counts talks and clamps opinion', () => {
  const state = createInitialState();
  assert.deepEqual(memoryFor(state, 'mara'), { talks: 0, lastTopic: null, opinion: 0 });
  remember(state, 'mara', { topic: 'lanterns', opinionDelta: 2 });
  remember(state, 'mara', { opinionDelta: 2 });
  const memory = memoryFor(state, 'mara');
  assert.equal(memory.talks, 2);
  assert.equal(memory.lastTopic, 'lanterns');
  assert.equal(memory.opinion, 3);
  remember(state, 'mara', { opinionDelta: -10 });
  assert.equal(memoryFor(state, 'mara').opinion, -3);
});

// --- Journal text must match the branch the player actually took -----------

test('a paid toll is never journalled as waived', () => {
  const paid = createInitialState();
  startKey(paid); pickUpKey(paid); returnKey(paid);
  startToll(paid); collectToll(paid); finishToll(paid);
  const text = journalEntries(paid).find((e) => e.id === 'toll').text;
  assert.match(text, /paid/i);
  assert.doesNotMatch(text, /waived|talked Halden into/i,
    'the paid branch must not claim the toll was waived');
});

test('a waived toll is never journalled as paid', () => {
  const waived = createInitialState();
  startKey(waived); pickUpKey(waived); returnKey(waived);
  startToll(waived); waiveToll(waived, 'warm'); finishToll(waived);
  const text = journalEntries(waived).find((e) => e.id === 'toll').text;
  assert.match(text, /waiv/i);
  assert.doesNotMatch(text, /purse/i, 'the waived branch must not claim payment');
});

test('the two ledger endings are journalled differently and truthfully', () => {
  const named = createInitialState();
  startLedger(named, 'warm'); hearLedgerRumour(named); recoverLedger(named); returnLedger(named, 'name');
  const cover = createInitialState();
  startLedger(cover, 'warm'); hearLedgerRumour(cover); recoverLedger(cover); returnLedger(cover, 'cover');
  const namedText = journalEntries(named).find((e) => e.id === 'ledger').text;
  const coverText = journalEntries(cover).find((e) => e.id === 'ledger').text;
  assert.notEqual(namedText, coverText, 'the endings read differently');
  assert.match(namedText, /name/i);
  assert.match(coverText, /kept the trader’s name out/i);
  // Neither should still be telling the player to go and fetch it.
  for (const text of [namedText, coverText]) {
    assert.doesNotMatch(text, /at her stall in the lane\.$/, 'not an unfinished instruction');
  }
});

test('every quest has truthful completion text for each of its endings', () => {
  for (const questId of QUEST_ORDER) {
    const quest = QUESTS[questId];
    const endings = quest.doneBy ? Object.keys(quest.doneBy) : ['default'];
    if (!quest.doneBy) assert.ok(quest.done, `${questId} declares completion text`);
    for (const ending of endings) {
      const text = quest.doneBy ? quest.doneBy[ending] : quest.done;
      assert.ok(text.length > 20, `${questId}/${ending} has a real sentence`);
      assert.match(text, /[.!]$/, `${questId}/${ending} ends cleanly`);
    }
    if (quest.doneBy) {
      const texts = Object.values(quest.doneBy);
      assert.equal(new Set(texts).size, texts.length, `${questId} endings are distinct`);
    }
  }
});

test('outcomes survive a save round-trip and corrupt outcomes are dropped', () => {
  const state = createInitialState();
  startKey(state); pickUpKey(state); returnKey(state);
  startToll(state); collectToll(state); finishToll(state);
  const restored = deserialize(serialize(state));
  assert.equal(restored.outcomes.toll, 'collected');
  assert.match(journalEntries(restored).find((e) => e.id === 'toll').text, /paid/i);

  const corrupt = deserialize(JSON.stringify({
    state: {
      quests: { toll: 'done', ledger: 'done' },
      outcomes: { toll: 'not-a-branch', ledger: 'cover', bogus: 'x' }
    }
  }));
  assert.equal(corrupt.outcomes.toll, undefined, 'an unknown branch is dropped');
  assert.equal(corrupt.outcomes.ledger, 'cover', 'a valid branch is kept');
  assert.equal(corrupt.outcomes.bogus, undefined, 'a branch for an unknown quest is dropped');
});

test('an old save with no recorded outcome still opens a journal entry', () => {
  const legacy = deserialize(JSON.stringify({
    state: { quests: { lanterns: 'done', key: 'none', cheer: 'none', toll: 'none', ledger: 'none' } }
  }));
  const entry = journalEntries(legacy).find((e) => e.id === 'lanterns');
  assert.equal(entry.done, true);
  assert.ok(entry.text.length > 10, 'falls back to a real sentence rather than crashing');
});

test('the chores are tracked outside the spine order, and a save keeps them', () => {
  const state = createInitialState();
  // The spine is the seven quests; the chores are not part of its order.
  assert.equal(QUEST_ORDER.length, 7);
  assert.deepEqual(CHORE_ORDER, ['wicks', 'tally', 'maps', 'pipnote', 'laneWake', 'porterRound']);
  for (const id of CHORE_ORDER) {
    assert.ok(!QUEST_ORDER.includes(id), `${id} stays outside the spine`);
    assert.equal(questStatus(state, id), 'none', `${id} starts at none`);
  }

  startKey(state); pickUpKey(state); returnKey(state);
  startTally(state); walkTally(state); finishTally(state);
  setQuestStep(state, 'lanterns', 'done');
  startWicks(state); trimWicks(state, 'dusk'); finishWicks(state);

  const restored = deserialize(serialize(state));
  assert.ok(restored, 'the save parses');
  assert.equal(questStatus(restored, 'wicks'), 'done', 'the wick round survives a load');
  assert.equal(questStatus(restored, 'tally'), 'done', 'the tally survives a load');
  assert.equal(getFlag(restored, 'wicksPaid'), true, 'the paid flag survives');
  assert.equal(getFlag(restored, 'tallyPaid'), true, 'the paid flag survives');
  // Both chores are in the journal and counted, on top of the spine.
  assert.match(journalEntries(restored).find((e) => e.id === 'wicks').text, /Mara knows it/);
  assert.match(journalEntries(restored).find((e) => e.id === 'tally').text, /watch stands easier/);
  // done: the key quest (the gate opening) plus the two chores, so three.
  // The lanterns step is set to done directly and counted too, which is why
  // this pins the total rather than re-deriving it.
  assert.equal(questCounts(restored).done, 4);
  assert.deepEqual(questCounts(restored), { active: 0, done: 4 });
});

test('an unknown chore step in a save falls back to none instead of wedging', () => {
  const corrupt = deserialize(JSON.stringify({
    state: { quests: { wicks: 'double-wicked', tally: 'walked' } }
  }));
  assert.equal(questStatus(corrupt, 'wicks'), 'none', 'an unknown step is dropped');
  assert.equal(questStatus(corrupt, 'tally'), 'walked', 'a valid step is kept');
});



test('Oswin wares: buying rope spends 3 coins and grants rope once', () => {
  const state = createInitialState();
  assert.equal(OSWIN_WARES.length, 1);
  assert.equal(OSWIN_WARES[0].id, 'rope');
  assert.equal(OSWIN_WARES[0].price, 3);
  const result = buyOswinWare(state, 'rope');
  assert.equal(result.changed, true);
  assert.equal(coins(state), 3);
  assert.equal(hasItem(state, 'rope'), true);
  assert.equal(buyOswinWare(state, 'rope').changed, false, 'cannot buy twice');
  assert.equal(coins(state), 3, 'no second charge');
});

test('Oswin wares: cannot afford rope', () => {
  const state = createInitialState();
  state.flags.coins = 2;
  assert.equal(buyOswinWare(state, 'rope').changed, false);
  assert.equal(hasItem(state, 'rope'), false);
  assert.equal(coins(state), 2);
});

test('Oswin wares: unknown ware is rejected', () => {
  const state = createInitialState();
  assert.equal(buyOswinWare(state, 'sword_of_nothing').changed, false);
});

test('Oswin wares: rope survives a save round trip', async () => {
  const state = createInitialState();
  buyOswinWare(state, 'rope');
  const { serialize, deserialize } = await import('../src/state.js');
  const reloaded = deserialize(serialize(state));
  assert.equal(hasItem(reloaded, 'rope'), true);
  assert.equal(coins(reloaded), 3);
});

test('favours: redeeming Mara’s word pays 2 coins, +10 Keepers, spends the token', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  deliverOil(state);
  assert.equal(hasItem(state, 'keeper_promise'), true, 'promise granted');
  const beforeCoins = coins(state);
  const beforeStanding = reputation(state, 'keepers');
  const result = redeemKeeperPromise(state);
  assert.equal(result.changed, true);
  assert.equal(hasItem(state, 'keeper_promise'), false, 'token spent');
  assert.equal(coins(state), beforeCoins + KEEPER_PROMISE_REWARD.coins);
  assert.equal(reputation(state, 'keepers'), beforeStanding + KEEPER_PROMISE_REWARD.delta);
  assert.equal(redeemKeeperPromise(state).changed, false, 'cannot redeem twice');
});

test('favours: redeeming Oswin’s marker pays 2 coins, +10 Market, spends the token', () => {
  const state = createInitialState();
  startKey(state);
  pickUpKey(state);
  returnKey(state);
  assert.equal(hasItem(state, 'oswin_marker'), true, 'marker granted');
  const beforeCoins = coins(state);
  const beforeStanding = reputation(state, 'trade');
  const result = redeemTraderMarker(state);
  assert.equal(result.changed, true);
  assert.equal(hasItem(state, 'oswin_marker'), false, 'token spent');
  assert.equal(coins(state), beforeCoins + TRADER_MARKER_REWARD.coins);
  assert.equal(reputation(state, 'trade'), beforeStanding + TRADER_MARKER_REWARD.delta);
  assert.equal(redeemTraderMarker(state).changed, false, 'cannot redeem twice');
});

test('favours: redeeming without the token is refused', () => {
  const state = createInitialState();
  assert.equal(redeemKeeperPromise(state).changed, false);
  assert.equal(redeemTraderMarker(state).changed, false);
  assert.equal(redeemOswinFavour(state).changed, false);
});

// --- Round 185: Oswin's standing favour becomes spendable ------------------
// The perk set by waiving the toll or by covering in the ledger is now a real,
// one-time reward: redeemOswinFavour clears the perk, pays its coins and Market
// standing, and a second call is a no-op.

test('favours: redeeming Oswin’s standing favour pays 3 coins, +10 Market, clears the perk', () => {
  const state = createInitialState();
  addPerk(state, 'oswin_favour', true);
  const beforeCoins = coins(state);
  const beforeStanding = reputation(state, 'trade');
  const result = redeemOswinFavour(state);
  assert.equal(result.changed, true);
  assert.equal(hasPerk(state, 'oswin_favour'), false, 'the perk is spent');
  assert.equal(coins(state), beforeCoins + OSWIN_FAVOUR_REWARD.coins);
  assert.equal(reputation(state, 'trade'), beforeStanding + OSWIN_FAVOUR_REWARD.delta);
  assert.equal(redeemOswinFavour(state).changed, false, 'cannot redeem twice');
});

test('favours: the standing favour is set by the ledger cover path too', () => {
  const state = createInitialState();
  // Walk the ledger to recovered, then cover: cover grants the perk.
  startLedger(state, 'warm');
  hearLedgerRumour(state);
  recoverLedger(state);
  returnLedger(state, 'cover');
  assert.equal(hasPerk(state, 'oswin_favour'), true, 'cover grants the perk');
  const result = redeemOswinFavour(state);
  assert.equal(result.changed, true);
  assert.equal(hasPerk(state, 'oswin_favour'), false, 'the perk is spent');
});

test('the toll collected done text names the dues_paid unlock of Wren’s ledger', () => {
  const state = createInitialState();
  // startToll needs the key quest done; walk the key first.
  startKey(state);
  pickUpKey(state);
  returnKey(state);
  startToll(state);
  const collect = collectToll(state);
  assert.equal(collect.changed, true, 'collectToll succeeds');
  assert.equal(getFlag(state, 'dues_paid'), true, 'the dues are on Wren’s book');
  assert.equal(duesSettleTheBook(state), true, 'the ledger unlock sees the flag');
  finishToll(state);
  const text = journalEntries(state).find((e) => e.id === 'toll').text;
  assert.ok(text.includes('dues are on Wren’s book now'), 'the done text names the dues unlock');
  assert.ok(text.includes('five coins gone'), 'the done text names the coins paid');
});

test('the cheer done text names the ribbon it grants', () => {
  const state = createInitialState();
  startCheer(state);
  watchLanterns(state, 'dusk');
  tellPipAboutLanterns(state);
  assert.equal(hasItem(state, 'pip_ribbon'), true, 'the ribbon is in the pack');
  const text = journalEntries(state).find((e) => e.id === 'cheer').text;
  assert.ok(text.includes('hands you her green ribbon'), 'the done text names the ribbon');
});

// --- Round 183: the failing lantern done text names the pay ----------------
// Mara's "three coins into your hand, and her promise is in your pack" clause
// must agree with the reward on both purchase paths: exactly 3 coins from
// deliverOil and the keeper_promise item, which deliverOil grants for both the
// coin buy and the promise buy.

test('lanterns: the done text names the pay and the promise after a coin buy', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithCoins(state);
  const before = coins(state);
  deliverOil(state);
  const text = journalEntries(state).find((e) => e.id === 'lanterns').text;
  assert.ok(text.includes('Mara presses three coins into your hand, and her promise is in your pack — the Keepers owe you a favour now.'),
    'the done clause names the purse and the token');
  assert.equal(coins(state), before + 3, 'the text matches the purse exactly');
  assert.equal(hasItem(state, 'keeper_promise'), true, 'the promise is in the pack the text promises');
});

test('lanterns: the done text names the pay and the promise after a promise buy', () => {
  const state = createInitialState();
  startLanterns(state);
  buyOilWithPromise(state);
  deliverOil(state);
  const text = journalEntries(state).find((e) => e.id === 'lanterns').text;
  assert.ok(text.includes('Mara presses three coins into your hand'),
    'the done clause names the purse on the promise branch too');
  assert.ok(text.includes('Keepers owe you a favour'), 'the favour is named either way');
  assert.equal(hasItem(state, 'keeper_promise'), true,
    'deliverOil grants the promise on both purchase paths');
  assert.equal(coins(state), 9, 'starting six, paid three: the text matches the purse');
});

test('lanterns: the paying out clause lives in the done text, not the oil step', () => {
  // The clause is a closing beat, so the journal must not read as already paid
  // while the oil is still being carried to Mara.
  const state = createInitialState();
  startLanterns(state);
  buyOilWithCoins(state);
  const text = journalEntries(state).find((e) => e.id === 'lanterns').text;
  assert.ok(!text.includes('three coins'), 'the step text stays about the oil');
});

// --- Round 183: every quest's done text accounts for its reward ------------
// The audit (round183-audit) holds that a quest's closing journal line must
// either name what the player was paid — coins, an item, or a thanks that
// matches a standing change — or be on the leave-as-is list for quests whose
// reward is purely narrative or already named. New pay clauses (wicks, tally,
// arrears, lanterns) must not silently drift from the code that pays.

test('every quest done text names its reward or is on the audit leave-as-is list', () => {
  const state = createInitialState();
  const entryFor = (id) => ({ id, ...QUESTS[id] });

  // Quests on the audit leave-as-is list: nightlight and maps already name
  // their pay. Every other quest's closing line must name its reward,
  // including the favours it grants (round 185 removed ledger/toll/cheer
  // from the list because their done lines now name them).
  const leaveAsIs = ['nightlight', 'maps'];

  for (const questId of [...QUEST_ORDER, ...CHORE_ORDER]) {
    const quest = entryFor(questId);
    if (leaveAsIs.includes(questId)) continue;
    if (quest.doneBy) {
      for (const ending of Object.values(quest.doneBy)) {
        assert.ok(/coin|favour|promise|reward|thanks|paid/i.test(ending),
          `${questId} ending must name its reward: ${ending.slice(-60)}`);
      }
    } else {
      assert.ok(/coin|favour|promise|reward|thanks|paid/i.test(quest.done),
        `${questId} done text must name its reward: ${quest.done.slice(-60)}`);
    }
  }

  // And the four round-183 clauses must render the text the player actually
  // sees for a finished quest: doneBy[outcome] where the quest branches.
  state.quests.lanterns = 'done';
  assert.ok(journalEntries(state).find((e) => e.id === 'lanterns').text.includes('three coins'));
  state.outcomes = { arrears: 'pay' };
  state.quests.arrears = 'done';
  assert.ok(journalEntries(state).find((e) => e.id === 'arrears').text.includes('Wren pays you three coins'));
  state.outcomes = { arrears: 'forgive' };
  assert.ok(journalEntries(state).find((e) => e.id === 'arrears').text.includes('still finds three coins'));
});

// Round 184: the key quest pays the trader's marker, so its done text must name
// the marker instead of stopping at the open gate. The marker is granted on
// every returnKey path, so the same closing line must render whether or not the
// player walked in carrying Oswin's debt.
test('the key quest done text names the trader’s marker it grants', () => {
  const state = createInitialState();
  startKey(state);
  pickUpKey(state);
  assert.equal(returnKey(state).changed, true);

  assert.equal(questStatus(state, 'key'), 'done');
  assert.equal(hasItem(state, 'oswin_marker'), true, 'the marker is granted');
  assert.equal(hasItem(state, 'brass_key'), false, 'the key is handed back');

  const text = journalEntries(state).find((e) => e.id === 'key').text;
  assert.match(text, /trader’s marker/);
  assert.match(text, /one favour/);
  assert.ok(QUESTS.key.done.includes('trader’s marker'), 'the done string names the marker');
  assert.ok(QUESTS.key.done.includes('one favour'), 'the done string names the favour');

  // The debt path: create oswin_debt the real way (buying oil with a promise),
  // then walk the key quest. returnKey clears the debt, and the closing line is
  // unchanged because the text must not depend on which path was walked.
  const owed = createInitialState();
  startLanterns(owed);
  buyOilWithPromise(owed);
  assert.equal(owed.perks.oswin_debt, true, 'the promise buy sets the debt');
  startKey(owed);
  pickUpKey(owed);
  assert.equal(returnKey(owed).changed, true);

  assert.equal(owed.perks.oswin_debt, false, 'returnKey clears the debt');
  assert.equal(hasItem(owed, 'oswin_marker'), true);
  const owedText = journalEntries(owed).find((e) => e.id === 'key').text;
  assert.equal(owedText, text, 'the done text does not depend on the debt path');
  assert.match(owedText, /trader’s marker/);
  assert.match(owedText, /one favour/);
});

test('journal: the lanterns done line reads on the live promise, not a stale "in your pack"', () => {
  // While the Keeper's promise is held the journal keeps the original line.
  const held = createInitialState();
  startLanterns(held);
  buyOilWithCoins(held);
  deliverOil(held);
  assert.equal(questStatus(held, 'lanterns'), 'done');
  assert.equal(hasItem(held, 'keeper_promise'), true);
  const heldText = journalEntries(held).find((e) => e.id === 'lanterns').text;
  assert.match(heldText, /her promise is in your pack/);
  assert.match(heldText, /the Keepers owe you a favour now/);

  // Calling the promise in spends the item but leaves the quest done; the
  // journal must then say the promise was kept rather than still carried.
  redeemKeeperPromise(held);
  assert.equal(hasItem(held, 'keeper_promise'), false);
  assert.equal(questStatus(held, 'lanterns'), 'done');
  const spentText = journalEntries(held).find((e) => e.id === 'lanterns').text;
  assert.match(spentText, /her promise was kept/);
  assert.match(spentText, /the Keepers’ debt is settled/);
  assert.ok(!spentText.includes('in your pack'), 'the spent line does not claim a carried promise');
});

test('journal: the key done line reads on the live marker, not a stale "in your pack"', () => {
  const held = createInitialState();
  startKey(held);
  pickUpKey(held);
  returnKey(held);
  assert.equal(hasItem(held, 'oswin_marker'), true);
  const heldText = journalEntries(held).find((e) => e.id === 'key').text;
  assert.match(heldText, /the trader’s marker in your pack is good for one favour/);

  redeemTraderMarker(held);
  assert.equal(hasItem(held, 'oswin_marker'), false);
  const spentText = journalEntries(held).find((e) => e.id === 'key').text;
  assert.match(spentText, /the trader’s marker in your pack was good for one favour, and you spent it/);
  assert.ok(!spentText.includes('is good for one favour'), 'the spent line pastes the marker');
});

test('journal: the waived-toll done line reads on the live favour', () => {
  const held = createInitialState();
  startKey(held); pickUpKey(held); returnKey(held);
  startToll(held);
  waiveToll(held, 'warm');
  finishToll(held);
  assert.equal(hasPerk(held, 'oswin_favour'), true);
  const heldText = journalEntries(held).find((e) => e.id === 'toll').text;
  assert.match(heldText, /Oswin owes you a favour now/);

  redeemOswinFavour(held);
  assert.equal(hasPerk(held, 'oswin_favour'), false);
  const spentText = journalEntries(held).find((e) => e.id === 'toll').text;
  assert.match(spentText, /Oswin owed you a favour for it, and you called it in/);
  assert.ok(!spentText.includes('owes you a favour'), 'the spent line does not claim a live debt');
});

test('journal: the covered-ledger done line reads on the live favour', () => {
  const held = createInitialState();
  startLedger(held, 'warm');
  hearLedgerRumour(held);
  recoverLedger(held);
  returnLedger(held, 'cover');
  assert.equal(hasPerk(held, 'oswin_favour'), true);
  const heldText = journalEntries(held).find((e) => e.id === 'ledger').text;
  assert.match(heldText, /Oswin owes you a favour for it/);

  redeemOswinFavour(held);
  assert.equal(hasPerk(held, 'oswin_favour'), false);
  const spentText = journalEntries(held).find((e) => e.id === 'ledger').text;
  assert.match(spentText, /the favour it bought you was called in/);
  assert.ok(!spentText.includes('owes you a favour'), 'the spent line does not claim a live debt');
});

test('journal: the waived-toll step reads past tense when the favour has not been called in', () => {
  // A save with toll='waived' but no oswin_favour perk is the window after
  // the favour was called in at Oswin's stall but before the player reports
  // the toll settled to Halden, so the step line must not claim it is still
  // held (a hand-edited save could reach the same shape).
  const state = createInitialState();
  state.quests.toll = 'waived';
  const entry = journalEntries(state).find((e) => e.id === 'toll');
  assert.match(entry.text, /Oswin owed you a favour for it, and you called it in/);
  assert.ok(!entry.text.includes('owes you a favour now'));
});

test('journal: the arrears delivered step says the mark is not carried while it is gone', () => {
  // A save with arrears='delivered' but no keeper mark in the pack (a dropped
  // save, a bug, a hand-edited file) must not tell the player to carry a
  // thing they do not have.
  const state = createInitialState();
  state.quests.arrears = 'delivered';
  const entry = journalEntries(state).find((e) => e.id === 'arrears');
  assert.match(entry.text, /You no longer have her mark/);
  assert.ok(!entry.text.includes('Carry her mark back'));
  // With the mark back in hand (a re-issued save), the carrying line stands.
  const held = createInitialState();
  held.quests.arrears = 'delivered';
  held.inventory.push('keeper_note');
  const heldEntry = journalEntries(held).find((e) => e.id === 'arrears');
  assert.match(heldEntry.text, /Carry her mark back north/);
});

test('journal: spent-variant conditionals do not touch quests with no consumable grant', () => {
  // The arrears pay line (round 186) has nothing to spend, so its done text is
  // the base text either way. Set the state directly: the conditional only
  // rewrites lanterns/key/toll-waiver/ledger-cover.
  const state = createInitialState();
  state.quests.arrears = 'done';
  state.outcomes.arrears = 'pay';
  const arrearsText = journalEntries(state).find((e) => e.id === 'arrears').text;
  assert.ok(QUESTS.arrears.doneBy.pay.includes('files it with the quarter'));
  assert.equal(arrearsText, QUESTS.arrears.doneBy.pay);
});
