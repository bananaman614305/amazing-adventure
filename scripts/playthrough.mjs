// A complete playthrough, driven the way a player drives it: taking dialogue
// choices, picking things up, watching the wall at dusk, carrying marks back and
// forth. Every other test in this project sets quest state directly, so a quest
// chain could be impossible to finish and every suite would still pass. This is the
// check that the game can actually be completed, and that the ending can be reached.
//
// It is a script rather than a fuzz: the goal is to prove the authored chains
// connect, not to explore every branch.

import {
  createInitialState, questStatus, coins, hasItem,
  pickUpKey, returnKey, startCheer, watchLanterns, tellPipAboutLanterns,
  startToll, collectToll, waiveToll, finishToll,
  startLedger, hearLedgerRumour, recoverLedger, returnLedger,
  startArrears, deliverArrears, reissueArrearsMark, finishArrears,
  nightLightUnlocked, startNightLight, questCounts,
  startWicks, trimWicks, finishWicks, startTally, walkTally, finishTally
} from '../src/state.js';
import { lightLaneLanterns, laneLanternsAtDawn } from '../src/areas.js';
import { startConversation, applyChoice } from '../src/dialogue.js';
import { visitTerrace } from '../src/terrace.js';
import { mapReadingAt, recordMapReading } from '../src/fourthmap.js';
import { walkLanewake } from '../src/lanewake.js';
import { checkPorterround } from '../src/porterround.js';
import { buildEpilogue, storyComplete } from '../src/epilogue.js';
import { reputation, tierFor } from '../src/factions.js';

/** Take the first dialogue choice whose label matches, failing loudly if absent. */
function talk(state, npcId, matcher, log) {
  const node = startConversation(state, npcId);
  if (!node) throw new Error(`no conversation with ${npcId}`);
  const index = node.choices.findIndex((choice) => matcher.test(choice.label));
  if (index === -1) {
    throw new Error(`${npcId}: nothing matching ${matcher}; offered: ${node.choices.map((c) => c.label).join(' | ')}`);
  }
  const result = applyChoice(state, npcId, node.choices[index]);
  log(`${npcId}: ${result.message}`);
  return result;
}

/**
 * Play the whole game. Throws if any step is unavailable, so a broken chain fails
 * this script rather than silently leaving a quest unfinished.
 */
export function runPlaythrough({ log = () => {}, chores = false } = {}) {
  const state = createInitialState();

  // --- 1. The Failing Lantern: buy oil, carry it back ----------------------
  talk(state, 'mara', /lanterns look low/i, log);
  talk(state, 'oswin', /lantern oil|Pay \d+ coins/i, log);
  talk(state, 'mara', /lantern oil|oil/i, log);
  require(state, 'lanterns', log);

  // --- 2. Halden's key: start it, pick it up, hand it back ------------------
  talk(state, 'halden', /lost something/i, log);
  const picked = pickUpKey(state);
  if (!picked.changed) throw new Error(`picking up the key failed: ${picked.message}`);
  log(`key: ${picked.message}`);
  const returned = returnKey(state);
  if (!returned.changed) throw new Error(`returning the key failed: ${returned.message}`);
  log(`key: ${returned.message}`);
  require(state, 'key', log);

  // --- 3. Pip's favour: watch the wall at dusk, then tell her ---------------
  talk(state, 'pip', /special about the lanterns/i, log);
  const watched = watchLanterns(state, 'dusk');
  log(`pip: ${watched.message}`);
  const told = tellPipAboutLanterns(state);
  if (!told.changed) throw new Error(`telling Pip failed: ${told.message}`);
  log(`pip: ${told.message}`);
  require(state, 'cheer', log);

  // --- 4. The market toll --------------------------------------------------
  // The toll has two resolutions and the player picks whichever they can afford:
  // pay it out of pocket, or have enough standing with the Watch to talk Halden
  // round. This run pays, because that path is available from the start -- but the
  // script checks which is actually open rather than assuming.
  const tollStarted = startToll(state);
  if (!tollStarted.changed) throw new Error(`starting the toll failed: ${tollStarted.message}`);
  log(`toll: ${tollStarted.message}`);
  const watchTier = watchTierNow(state);
  let tollStep = 'none';
  if (coins(state) >= 5) {
    const paid = collectToll(state);
    if (!paid.changed) throw new Error(`paying the toll failed: ${paid.message}`);
    tollStep = 'paid';
    log(`toll: ${paid.message}`);
  } else {
    const waived = waiveToll(state, watchTier);
    if (!waived.changed) {
      throw new Error(`cannot pay (${coins(state)} coins) and cannot waive at ${watchTier}: ${waived.message}`);
    }
    tollStep = 'waived';
    log(`toll: ${waived.message}`);
  }
  const tollDone = finishToll(state);
  if (!tollDone.changed) throw new Error(`finishing the toll failed: ${tollDone.message}`);
  log(`toll: ${tollDone.message} (${tollStep})`);
  require(state, 'toll', log);

  // --- 5. Wren's ledger: rumour, recovery, and a choice about the name -----
  const ledgerStarted = startLedger(state, tierFor(reputation(state, 'trade')).id);
  if (ledgerStarted.changed === false) throw new Error(`starting the ledger failed: ${ledgerStarted.message}`);
  log(`ledger: ${ledgerStarted.message}`);
  // Wren has to point you at the barrels before searching them means anything.
  const rumour = hearLedgerRumour(state);
  if (!rumour.changed) throw new Error(`hearing the rumour failed: ${rumour.message}`);
  log(`ledger: ${rumour.message}`);
  const recovered = recoverLedger(state);
  if (!recovered.changed) throw new Error(`recovering the ledger failed: ${recovered.message}`);
  log(`ledger: ${recovered.message}`);
  const ledgerReturned = returnLedger(state, 'name');
  if (!ledgerReturned.changed) throw new Error(`returning the ledger failed: ${ledgerReturned.message}`);
  log(`ledger: ${ledgerReturned.message}`);
  require(state, 'ledger', log);

  // --- 6. The lane's arrears: carry a pouch south, bring a mark back -------
  const arrearsStarted = startArrears(state);
  if (arrearsStarted.changed === false) throw new Error(`starting arrears failed: ${arrearsStarted.message}`);
  log(`arrears: ${arrearsStarted.message}`);
  const delivered = deliverArrears(state, 'pay');
  if (!delivered.changed) throw new Error(`delivering arrears failed: ${delivered.message}`);
  log(`arrears: ${delivered.message}`);
  const reissued = reissueArrearsMark(state);
  if (reissued.changed) log(`arrears: ${reissued.message}`);
  const arrearsDone = finishArrears(state);
  if (!arrearsDone.changed) throw new Error(`finishing arrears failed: ${arrearsDone.message}`);
  log(`arrears: ${arrearsDone.message}`);
  require(state, 'arrears', log);

  // --- 7. The Night Light: Oswin's paid round, gated on a lit lane ----------
  // Two nights: the first lighting unlocks his offer, the second walks it.
  const firstLight = lightLaneLanterns(state, 'dusk');
  if (!firstLight.changed) throw new Error(`first lane lighting failed: ${firstLight.message}`);
  log(`nightlight: ${firstLight.message}`);
  talk(state, 'oswin', /What kind of work/i, log);
  requireStep(state, 'nightlight', 'started', log);
  const dawn = laneLanternsAtDawn(state, 'day');
  if (!dawn.reset) throw new Error('dawn did not reset the lane');
  log('nightlight: dawn reset the lane');
  const secondLight = lightLaneLanterns(state, 'dusk');
  if (!secondLight.changed) throw new Error(`second lane lighting failed: ${secondLight.message}`);
  log(`nightlight: ${secondLight.message}`);
  talk(state, 'oswin', /night order/i, log);
  require(state, 'nightlight', log);

  // --- 8. The late faction chores, when the caller asks for them -----------
  // These live outside QUEST_ORDER and are optional, which is exactly why the
  // ending has to remember them deliberately. Opt-in, so the spine-only proof
  // above stays the same shape for every other test that uses it.
  if (chores) {
    talk(state, 'halden', /Anything else need doing/i, log);
    requireStep(state, 'tally', 'started', log);
    const walked = walkTally(state);
    if (!walked.changed) throw new Error(`walking the gate tally failed: ${walked.message}`);
    log(`tally: ${walked.message}`);
    talk(state, 'halden', /The tally is walked/i, log);
    require(state, 'tally', log);

    talk(state, 'mara', /Anything else need doing/i, log);
    requireStep(state, 'wicks', 'started', log);
    const trimmed = trimWicks(state, 'dusk');
    if (!trimmed.changed) throw new Error(`trimming the wick round failed: ${trimmed.message}`);
    log(`wicks: ${trimmed.message}`);
    talk(state, 'mara', /The wick round is walked/i, log);
    require(state, 'wicks', log);

    // Sable's fourth map is offered only after the terrace is reached, so the
    // player has to do what the errand is about before it exists. Record the
    // readings from real clock times through the same pure rule the frame loop
    // uses, with dawn after a watched night, then draw and hand it in.
    visitTerrace(state);
    const offer = startConversation(state, 'sable');
    const offerChoice = offer.choices.find((choice) => /Anything you need seen/i.test(choice.label));
    if (!offerChoice) {
      throw new Error(`sable: no fourth-map offer; offered: ${offer.choices.map((c) => c.label).join(' | ')}`);
    }
    const offerNode = offerChoice.next();
    const accept = offerNode.choices.find((choice) => /I will watch them/i.test(choice.label));
    if (!accept) throw new Error('sable: no acceptance to the fourth-map offer');
    const accepted = applyChoice(state, 'sable', accept);
    log(`maps: ${accepted.message}`);
    requireStep(state, 'maps', 'started', log);
    let previous = null;
    for (const seconds of [40, 80, 150, 8]) {
      const reading = mapReadingAt(seconds);
      const recorded = recordMapReading(state, reading, previous);
      if (!recorded.changed) throw new Error(`recording the ${reading} reading failed: ${recorded.message}`);
      previous = reading;
    }
    // Hand in through Sable's own menu and nothing else. Round 177 shipped a
    // soft-lock because this script called drawMaps() directly: the pure act
    // existed, so the playthrough passed, while no button in the game ever
    // reached it. If the menu loses its hand-in choice, this must fail here.
    talk(state, 'sable', /I have all four readings/i, log);
    require(state, 'maps', log);

    // Pip's note opens only after the lantern favour (the ribbon) is handed
    // over, which the spine already did in step 3 — so the note errand is
    // offered here, south to Mara, and back to Pip to close.
    talk(state, 'pip', /Anything small for me to carry/i, log);
    requireStep(state, 'pipnote', 'note_carried', log);
    talk(state, 'mara', /Pip’s/i, log);
    requireStep(state, 'pipnote', 'delivered', log);
    talk(state, 'pip', /Mara has your note/i, log);
    require(state, 'pipnote', log);

    // Round 284: Wren's dawn round opens once the arrears are settled, which
    // the spine did in step 6. The act is the dawn walk in the lane after a
    // watched night — the same pair of readings the fourth map used above, so
    // the walk is passed ('dawn', 'night') exactly as the frame loop would.
    talk(state, 'wren', /walk it for you/i, log);
    requireStep(state, 'laneWake', 'started', log);
    const woken = walkLanewake(state, 'dawn', 'night');
    if (!woken.changed) throw new Error(`walking the dawn wake failed: ${woken.message}`);
    log(`laneWake: ${woken.message}`);
    talk(state, 'wren', /stalls were open/i, log);
    require(state, 'laneWake', log);

    // Round 286: Cob's porter round opens once Wren's wake is walked. The act
    // is the day reading whose previous reading was dawn — the same pair of
    // readings the wake just used, one window later, passed as the frame loop
    // would pass them.
    talk(state, 'cob', /walk your crates/i, log);
    requireStep(state, 'porterRound', 'started', log);
    const tallied = checkPorterround(state, 'day', 'dawn');
    if (!tallied.changed) throw new Error(`checking the crates failed: ${tallied.message}`);
    log(`porterRound: ${tallied.message}`);
    talk(state, 'cob', /crates are standing/i, log);
    require(state, 'porterRound', log);
  }

  return { state, counts: questCounts(state), ended: buildEpilogue(state) };
}

/** The player's current Watch standing, as the tier the game itself uses. */
function watchTierNow(state) {
  return tierFor(reputation(state, 'watch')).id;
}

function require(state, questId, log) {
  const status = questStatus(state, questId);
  if (status !== 'done') throw new Error(`${questId} ended as "${status}", not done`);
  log(`  ✓ ${questId} complete`);
}


function requireStep(state, questId, step, log) {
  const status = questStatus(state, questId);
  if (status !== step) throw new Error(`${questId} ended as "${status}", not ${step}`);
  log(`  ✓ ${questId} ${step}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const chores = process.argv.includes('--chores');
    const { state, counts, ended } = runPlaythrough({ log: (line) => console.log('  ' + line), chores });
    console.log(`\nquests: ${counts.done}/${counts.done + counts.active} done`);
    console.log(`coins: ${coins(state)} | items: ${state.inventory.length}`);
    console.log(`story complete: ${storyComplete(state)} | epilogue: ${ended ? ended.title : 'none'}`);
    if (ended) ended.branches.forEach((b) => console.log('  branch:', b.text.slice(0, 70)));
    if (ended) console.log(`side work remembered: ${ended.sidework.length} chore(s)`);
    process.exit(storyComplete(state) ? 0 : 1);
  } catch (error) {
    console.error('PLAYTHROUGH FAILED:', error.message);
    process.exit(1);
  }
}
