// Dialogue and quests are data. Each NPC exposes `talk(state, ctx)` which
// returns a node: { speaker, text, choices }. A choice can run an action
// (`do`) and then either jump to another node (`next`) or close the dialogue.
//
// Keeping this pure makes the story testable without a browser: see
// tests/dialogue.test.mjs, which walks every branch.

import {
  questStatus,
  hasItem,
  coins,
  getFlag,
  startLanterns,
  buyOilWithCoins,
  buyOilWithPromise,
  deliverOil,
  startKey,
  returnKey,
  startCheer,
  tellPipAboutLanterns,
  startToll,
  collectToll,
  waiveToll,
  finishToll,
  startLedger,
  hearLedgerRumour,
  recoverLedger,
  returnLedger,
  ledgerUnlocked,
  LEDGER_REWARD,
  TOLL_COST,
  ARREARS_REWARD,
  REFUSAL_RULES,
  arrearsUnlocked,
  startArrears,
  deliverArrears,
  finishArrears,
  reissueArrearsMark,
  nightLightUnlocked,
  startNightLight,
  walkNightLight,
  finishNightLight,
  wicksUnlocked,
  startWicks,
  finishWicks,
  tallyUnlocked,
  startTally,
  finishTally,
  remember,
  buyOswinWare,
  OSWIN_WARES,
  ITEMS,
  redeemKeeperPromise,
  redeemTraderMarker,
  redeemOswinFavour,
  KEEPER_PROMISE_REWARD,
  TRADER_MARKER_REWARD,
  OSWIN_FAVOUR_REWARD,
  hasPerk
} from './state.js';
import { pipnoteEligible, startPipnote, deliverPipnote, finishPipnote } from './pipnote.js';
import { lanewakeEligible, startLanewake, finishLanewake, LANEWAKE_REWARD } from './lanewake.js';
import { porterroundEligible, startPorterround, finishPorterround, reissuePorterSlip, PORTERROUND_REWARD } from './porterround.js';
import { npcTier, FACTIONS, NPC_FACTION } from './factions.js';
import { refusalFor, refusalHint, refusalShortfallReply } from './refusal.js';
import { JOBS, work } from './repair.js';
import { jobDoneReply, tollPromptLine, workMenuIntro } from './joblines.js';
import { workBoard, workSlip, WORK_BOARD_INTRO } from './workboard.js';
import { canVouchForYou, wrenVouchesForYou, vouchReached, vouchGain, LANE_VOUCH_REWARD, LANE_VOUCH_WARM_FLOOR } from './lanevouch.js';
import { standingLabel } from './choicelabel.js';
// The wick round's window phrase has one owner (round 196): the offer, the
// reminder and the not-yet line all quote it, so none of them can promise a
// narrower hour than trimWicks enforces.
// Pip's stairs answer is exported so the done node's "why not go up" line can
// read the same two live facts (cheer seen, gate open) the idle block honours,
// instead of a fixed line denying the climb the node itself celebrated.
import { seenTerrace, terraceReactions } from './terrace.js';
import { mapsUnlocked, startMaps, drawMaps, finishMaps, missingReadings } from './fourthmap.js';
import { ledgerStatus, collectClue, hasClue, clueCount, allCluesLine, clueReply } from './ledgerclues.js';
import {
  wrenIdle, wrenMissingLedger, wrenRefusalOpening, wrenVouchRefusedReply, wrenVouchKnotOpening, wrenVouchSpentReply, wrenEarnTrustReply, wrenTrustRestReply,
  wrenLookReply, wrenProblemReply, wrenLettersOpening, wrenRumourReply,
  wrenDeductionHintReply, wrenBookedOpening, wrenWhereAgainReply, wrenRecoveredOpening,
  wrenArrearsOfferOpening, wrenCarryReply, wrenWhyNotSendReply, wrenArrearsStartedOpening,
  wrenDeliveredReceiptOpening, wrenDeliveredNoteOpening, wrenDeliveredNothingOpening,
  wrenArrearsDoneReceiptReply, wrenArrearsDoneNoteReply,
  wrenWakeOfferOpening, wrenWakeReply, wrenWakeStartedOpening, wrenWakeWalkedOpening, wrenWakeDoneReply
} from './wrenidle.js';
import {
  cobIdle,
  cobPorterOfferOpening, cobPorterReply, cobPorterStartedOpening,
  cobPorterCheckedOpening, cobPorterDoneReply
} from './cobidle.js';
import {
  whyNotGoUpReply, pipIdle, pipWatchedOpening, pipRibbonReply, pipNoteCarriedReply,
  pipNoteReminderReply, pipNoteDoneReply, pipWhoLightsReply, pipStartedOpening,
  pipWhyWallReply, pipHookReply, pipHookPleaseReply
} from './pipidle.js';
import {
  haldenIdle, haldenKeyFoundOpening, haldenKeyReturnedReply, haldenKeyWorthReply,
  haldenKeyStartedOpening, haldenWhyNotSearchReply, haldenKeyLostReply, haldenKeyCratesReply,
  haldenPlazaReply, haldenNoOtherKeyReply, haldenTallyOfferReply, haldenTallyStartedReply,
  haldenTallyWalkedDoneReply, haldenTallyWalkedNotYetReply, haldenTollPitch,
  haldenTollCollectedReply, haldenTollWaivedFavourReply, haldenTollWaivedNoFavourReply,
  haldenTollSettledReply, haldenTollWaiveReply, haldenRefusalFlavour
} from './haldenidle.js';
import {
  maraIdle, maraOilOpening, maraArrearsPouchOpening, maraArrearsPaidReply, maraArrearsForgivenReply,
  maraMarkLostOpening, maraMarkNoteOpening, maraMarkReceiptOpening, maraFreshMarkReply,
  maraPipNoteOpening, maraPipNoteReply, maraOilReply, maraPromiseReply, maraWicksStartReply,
  maraWicksStartedReply, maraWicksNotYetReply, maraWicksDoneReply, maraWhoKeepsReply,
  maraLanternsStartedOpening, maraWhereOswinReply, maraLanternsHookReply, maraWhyNobodyReply,
  maraWhoAreYouReply, maraAskOswinReply
} from './maraidle.js';
import {
  oswinIdle, haldenReply, oswinOilTradeOpening, oswinOilCarriedOpening,
  oswinNightLitOpening, oswinNightDarkOpening, oswinWalkedOpening,
  oswinNightDoneOpening, oswinLanternDoneOpening,
  oswinSellOpening, oswinAlreadyOwnedReply, oswinBoughtReply, oswinCannotAffordReply,
  oswinWherePostReply, oswinOilPitchReply, oswinNightOfferOpening, oswinNightOfferReply,
  oswinNightAgainReply, oswinNightSettledReply, oswinNightNotYetReply, oswinRefusalFlavour
} from './oswinidle.js';
import {
  sableIdle, sableNotes, KEY_NOTE_STARTED as SABLE_KEY_NOTE_STARTED, KEY_NOTE_FOUND as SABLE_KEY_NOTE_FOUND, KEY_NOTE_DONE as SABLE_KEY_NOTE_DONE,
  sableMapsOfferOpening, sableMapsStartedReply, sableMapsDoneReply, sableMapsNotYetReply,
  sableMapsOwedReply, sableMapsAllInReply, sableMapsProgressReply, sableTerraceReply,
  sableDrawingReply, sableWhyFourMapsReply, sableWhereSeeAllReply, sableFavouriteHourReply,
  sablePeopleReply
} from './sableidle.js';

/**
 * A one-line greeting suffix that reflects how the NPC's faction currently
 * sees the player. Returns '' at neutral so ordinary lines stay unchanged.
 */
function standingGreeting(state, npcId) {
  const tier = npcTier(state, npcId).id;
  const faction = FACTIONS[NPC_FACTION[npcId]];
  if (!faction) return '';
  switch (tier) {
    case 'hostile':
      return ` Every ${faction.member} in this plaza has heard of you, and none of it is kind.`;
    case 'cold':
      return ` Word travels, and the ${faction.collective} have been careful around you since.`;
    case 'warm':
      return ` ${faction.name} are saying good things about you.`;
    case 'trusted':
      return ` You have done enough for the ${faction.collective} that nobody questions you now.`;
    default:
      return '';
  }
}

const node = (speaker, text, choices = []) => ({ speaker, text, choices });

/**
 * Builds the node shown when an NPC will not deal with the player. It always
 * names the faction and says what would help, so the Standing panel is
 * discoverable from the refusal itself rather than being a hidden system.
 */
function refusalNode(state, npcId, name, flavour, clock = null) {
  const refusal = refusalFor(state, npcId, REFUSAL_RULES);
  if (!refusal) return null;
  return node(name, `${flavour} ${refusalHint(refusal)}`, [
    {
      label: 'What would change your mind?',
      next: () => node(name, refusalShortfallReply(refusal.shortfall, idleRng(state, npcId)),
        [
          // The clock goes on into the work menu: the refusal path offers the
          // same time-cost jobs as the work board, so without it a refused
          // player's jobs could only say "the rest of this time" while the
          // board named the phase. Same jobs everywhere means the same price.
          { label: 'Show me the work.', next: () => workMenu(state, npcId, name, undefined, clock) },
          end('Leave')
        ])
    },
    end('Leave')
  ]);
}

/**
 * The repeatable way back up. Every job costs something real — coins, or a
 * stretch of the day — so reputation cannot be farmed by pressing a button in
 * one place. Each job also nudges a rival faction down, which is what keeps the
 * choice of who to work for meaningful.
 */
export function workMenu(state, npcId, name, intro = null, clock = null) {
  // No caller-supplied intro means an NPC's own work menu: draw the default
  // greeting from the seeded bank instead of a fixed literal.
  const opening = intro === null || intro === undefined ? workMenuIntro(idleRng(state, npcId)) : intro;
  // The board and the NPCs read the same slips, so a job's price and pay can
  // never drift between the two. The board posts in reading order; an NPC
  // offers whatever JOBS contains, which is the same set today. The clock is
  // threaded through so a time job names the phase the rest really lands in;
  // without one the cost sentence makes no duration claim at all.
  const slips = npcId === null
    ? workBoard(state, clock)
    : Object.values(JOBS).map((job) => workSlip(job, state, clock)).filter(Boolean);
  const choices = slips.map((slip) => {
    const job = JOBS[slip.id];
    return {
      label: slip.label,
      // A job the player cannot afford stays visible but does nothing, so the
      // reason is the feedback rather than a silently missing option.
      do: () => (slip.available ? doJob(state, slip.id) : { changed: false, message: slip.reason }),
      next: () => (slip.available
        ? node(name, jobDoneReply(job.id, idleRng(state, npcId)), [
            { label: 'Anything else?', next: () => workMenu(state, npcId, name, undefined, clock) },
            end('That is enough for now')
          ])
        : node(name, slip.reason, [
            { label: 'Something else?', next: () => workMenu(state, npcId, name, undefined, clock) },
            end('Leave')
          ]))
    };
  });
  return node(name, opening, [...choices, end('Leave')]);
}

/** Runs a job and folds in its time cost, which only the caller can apply. */
function doJob(state, jobId) {
  const result = work(state, jobId);
  if (!result.changed) return result;
  const bits = [result.message];
  if (result.note) bits.push(result.note);
  return { ...result, changed: true, message: bits.filter(Boolean).join(' ') };
}

const say = (text) => ({ label: text, do: () => ({}) });
const end = (label) => ({ label, end: true });

// Closing out Oswin's ledger is offered anywhere he is owed money, so a player
// who changes their mind can still make good on the promise.
// `via` is who is holding the conversation, not who is owed: the same choice is
// offered at Oswin's stall and (since round 184) at Mara's door, and a refusal
// spoken in Oswin's voice while standing in front of Mara is the exact kind of
// mismatch this round exists to remove. Only the refusal line varies; the debt
// is Oswin's either way.
const settleDebtChoice = (state, via = 'oswin') => ({
  label: 'Settle the debt — 4 coins.',
  do: () => {
    if (coins(state) < 4) {
      return {
        changed: false,
        message: via === 'mara'
          ? 'Mara glances at your purse. “Four coins. He can wait a while yet — but not forever.”'
          : 'Oswin taps the ledger. “Four coins. I can wait.”'
      };
    }
    state.flags.coins = coins(state) - 4;
    state.perks.oswin_debt = false;
    return { changed: true, message: 'Debt settled with Oswin.', topic: 'settled' };
  }
});

/**
 * The debt-settlement option, or nothing when Oswin is not owed. Spread into
 * every Oswin node that can be reached while a promise is open, because a
 * permanent night-order gate sits above those nodes: without this, an unpaid
 * promise could be buried under an offer the player keeps saying yes to and
 * never become payable again.
 */
const debtChoices = (state, via = 'oswin') => (state.perks.oswin_debt ? [settleDebtChoice(state, via)] : []);

// Oswin's marker is a one-time favour he owes. It is offered wherever he is
// reachable, and spending it consumes the token so it cannot be farmed. The gain
// in the label is the applied gain at the player's current Market standing, so a
// capped player is promised the number redeemTraderMarker will actually add.
const markerChoice = (state) => (hasItem(state, 'oswin_marker') ? [{
  label: `Call in Oswin’s marker — ${TRADER_MARKER_REWARD.coins} coins, ${standingLabel([{ factionId: TRADER_MARKER_REWARD.factionId, delta: TRADER_MARKER_REWARD.delta }], { trade: FACTIONS.trade.name }, state).label}`,
  do: () => redeemTraderMarker(state),
  next: () => node('Oswin the Trader', 'Oswin turns the token over in his hand, then sets it aside. “A deal is a deal. Do not ask again — I only give one of these.”')
}] : []);

// The standing favour is the perk the toll waiver and the ledger cover leave
// behind. Round 185 gave it a spend action because the journal and the epilogue
// already described it as a debt: an NPC who says "he owes you a favour" and then
// has no way to pay it is the same lie the last two rounds were about. It sits
// beside the marker choice, so a player holding both is offered both. The gain
// is the applied gain at the player's current standing, for the same reason as
// the marker's label.
const favourChoice = (state) => (hasPerk(state, 'oswin_favour') ? [{
  label: `Call in Oswin’s favour — ${OSWIN_FAVOUR_REWARD.coins} coins, ${standingLabel([{ factionId: OSWIN_FAVOUR_REWARD.factionId, delta: OSWIN_FAVOUR_REWARD.delta }], { trade: FACTIONS.trade.name }, state).label}`,
  do: () => redeemOswinFavour(state),
  next: () => node('Oswin the Trader', 'Oswin winces, but he pays. “There. Now we are square, and I will thank you not to mention it again.”')
}] : []);

// Oswin's stall has one priced item: a coil of rope. Buying it spends coins and
// grants a permanent item, with no restock and no dawn reset, so it cannot be
// farmed into coins or standing. The node is offered wherever the old "What do
// you sell?" dead-end used to be.
function oswinSellNode(state) {
  // Round 276: the pitch and the three purchase answers are seeded banks, so
  // the stall's wording is unit-testable; the draw is taken per node visit.
  const r = idleRng(state, 'oswin');
  const choices = OSWIN_WARES.map((ware) => {
    const owned = hasItem(state, ware.id);
    const affordable = coins(state) >= ware.price;
    const label = owned
      ? `${ITEMS[ware.id].name} — already yours`
      : `Buy ${ITEMS[ware.id].name} — ${ware.price} coins (you have ${coins(state)})`;
    return {
      label,
      do: () => (owned
        ? { changed: false, message: 'You already carry that.' }
        : buyOswinWare(state, ware.id)),
      next: () => node('Oswin the Trader', owned
        ? oswinAlreadyOwnedReply(r)
        : affordable
          ? oswinBoughtReply(ware.price, r)
          : oswinCannotAffordReply(r))
    };
  });
  return node('Oswin the Trader', oswinSellOpening(r), [
    ...choices,
    ...markerChoice(state),
    ...favourChoice(state),
    ...debtChoices(state),
    end('Leave')
  ]);
}

// Every action returns { changed, message }; dialogue wrappers just remember the
// topic so NPCs can react next time you speak to them.

const mara = {
  id: 'mara',
  name: 'Mara the Keeper',
  talk(state, ctx) {
    const status = questStatus(state, 'lanterns');
    const arrears = questStatus(state, 'arrears');
    // Round 279: Mara's reply wording is drawn from seeded banks per visit.
    const mr = () => idleRng(state, 'mara');

    // The arrears arrive from the lane, so Mara is the far end of a walk the
    // player has to actually make. Paying in full and forgiving the debt lead
    // to different reputations, and to a different note carried back north.
    if (arrears === 'started' && hasItem(state, 'arrears_pouch')) {
      return node(
        'Mara the Keeper',
        maraArrearsPouchOpening(mr()),
        [
          {
            label: 'She did. Here is the full amount.',
            do: () => deliverArrears(state, 'pay'),
            next: () => node('Mara the Keeper', maraArrearsPaidReply(mr()))
          },
          {
            label: 'She did. But the lane cannot pay this.',
            do: () => deliverArrears(state, 'forgive'),
            next: () => node('Mara the Keeper', maraArrearsForgivenReply(mr()))
          },
          end('Not yet')
        ]
      );
    }

    if (arrears === 'delivered') {
      const holding = hasItem(state, 'keeper_note') || hasItem(state, 'keeper_receipt');
      return node(
        'Mara the Keeper',
        !holding
          ? maraMarkLostOpening(mr())
          : hasItem(state, 'keeper_note')
            ? maraMarkNoteOpening(mr())
            : maraMarkReceiptOpening(mr()),
        [
          // Never leave the player holding a quest they cannot finish.
          ...(!holding ? [{
            label: 'Take a fresh mark.',
            do: () => reissueArrearsMark(state),
            next: () => node('Mara the Keeper', maraFreshMarkReply(mr()))
          }] : []),
          // The idle block lives on every terminal node, not only the done
          // branch: this node is where a player who has just handed over the
          // pouch sits while walking a mark back north, and it had no small talk.
          ...idleChoices(maraIdle(state, idleRng(state, 'mara'), ctx.phase), 'Mara the Keeper'),
          end('Leave')
        ]
      );
    }

    // Pip's note is the cheer quest's follow-up: the only delivery in the
    // game a child asks you to make, so it is answered before the oil trade
    // and the promise both live on. Mara must be able to take it in hand, and
    // the note must actually leave the pack or the errand would be a button
    // that pays twice.
    const pipnote = questStatus(state, 'pipnote');
    if (pipnote === 'note_carried' && hasItem(state, 'pip_note')) {
      return node(
        'Mara the Keeper',
        maraPipNoteOpening(mr()),
        [
          {
            label: 'It is Pip’s. They asked me to carry it.',
            do: () => ({ ...deliverPipnote(state), topic: 'pip_note_delivered', opinion: 1 }),
            next: () => node('Mara the Keeper', maraPipNoteReply(mr()))
          },
          { label: 'Not yet.', end: true }
        ]
      );
    }

    if (status === 'oil_bought' && hasItem(state, 'lantern_oil')) {
      return node(
        'Mara the Keeper',
        // Round 274: the wording lives in maraidle.js so the pure module owns
        // every line Mara opens with; the back-again arm still follows talks.
        // The standing greeting appends here like every other Mara opening.
        `${maraOilOpening(state, idleRng(state, 'mara'))}${standingGreeting(state, 'mara')}`,
        [
        {
          label: 'Here — the lantern oil.',
          do: () => ({ ...deliverOil(state), topic: 'delivered', opinion: 1 }),
          next: () => node('Mara the Keeper', maraOilReply(mr()))
        },
          { label: 'Not yet.', end: true }
        ]
      );
    }

    if (status === 'done') {
      const wicks = questStatus(state, 'wicks');
      // Mara's promise pays a Keepers gain, and Keepers standing is easy to be
      // near the ceiling when the promise is called in: delivering the oil alone
      // is +20, the arrears round +10, the wick round and the map sheets +4 each.
      // The label was the last one still quoting the nominal delta, so at Keepers
      // 96 it promised "+10" and paid "+4". It now quotes the applied gain from
      // `standingLabel`, exactly like Oswin's marker and favour two nodes above.
      const choices = [
        ...(hasItem(state, 'keeper_promise') ? [{
          label: `Call in Mara’s word — ${KEEPER_PROMISE_REWARD.coins} coins, ${standingLabel([{ factionId: KEEPER_PROMISE_REWARD.factionId, delta: KEEPER_PROMISE_REWARD.delta }], { keepers: FACTIONS.keepers.name }, state).label}`,
          do: () => redeemKeeperPromise(state),
          next: () => node('Mara the Keeper', maraPromiseReply(mr()))
        }] : []),
        ...debtChoices(state, 'mara'),
        { label: 'Who keeps the lanterns usually?', next: () => node('Mara the Keeper', maraWhoKeepsReply(mr())) },
        { label: 'Ask about Oswin.', next: () => node('Mara the Keeper', maraAskOswinReply(state.perks.oswin_debt, mr())) }
      ];
      if (wicks === 'none' && wicksUnlocked(state)) {
        choices.unshift({
          label: 'Anything else need doing?',
          do: () => startWicks(state),
          next: () => node('Mara the Keeper', maraWicksStartReply(mr()))
        });
      }
      if (wicks === 'started') {
        choices.unshift({
          label: 'About the wick round.',
          next: () => node('Mara the Keeper', maraWicksStartedReply(mr()))
        });
      }
      if (wicks === 'trimmed') {
        choices.unshift({
          label: 'The wick round is walked.',
          do: () => finishWicks(state),
          next: () => node('Mara the Keeper', questStatus(state, 'wicks') === 'done'
            ? maraWicksDoneReply(mr())
            : maraWicksNotYetReply(mr()))
        });
      }
      choices.push(...idleChoices(maraIdle(state, idleRng(state, 'mara'), ctx.phase), 'Mara the Keeper'));
      choices.push(end('Leave'));
      return node('Mara the Keeper', `The north lantern burns steady now. You did that.${standingGreeting(state, 'mara')}`, choices);
    }

    if (status === 'started') {
      return node(
        'Mara the Keeper',
        maraLanternsStartedOpening(mr()),
        [
          { label: 'Where is Oswin’s stall?', next: () => node('Mara the Keeper', maraWhereOswinReply(mr())) },
          end('Leave')
        ]
      );
    }

    // The idle block owns the opening on the fresh node the way Pip's does: its
    // text reads live state and the remembered topic, and the standing greeting
    // is appended here because factions are not the pure module's business. The
    // errand hook and the fixed "Who are you?" answer stay above it, and Leave
    // stays below.
    const idle = maraIdle(state, idleRng(state, 'mara'), ctx.phase);
    return node(
      'Mara the Keeper',
      `${idle.node.text}${standingGreeting(state, 'mara')}`,
      [
        {
          label: 'The lanterns look low. What is wrong?',
          do: () => ({ ...startLanterns(state), topic: 'lanterns', opinion: 1 }),
          next: () => node('Mara the Keeper', maraLanternsHookReply(mr()), [
            { label: 'I will find some oil.', end: true },
            { label: 'Four nights of guttering and nobody noticed?', next: () => node('Mara the Keeper', maraWhyNobodyReply(mr())) }
          ])
        },
        { label: 'Who are you?', next: () => node('Mara the Keeper', maraWhoAreYouReply(mr())) },
        ...idleChoices(idle, 'Mara the Keeper'),
        end('Leave')
      ]
    );
  }
};

/**
 * The settle choice: the one place that hands over the night-order coins.
 * The payout runs as the choice's action, so the dialogue walker (and every
 * test that drives it) goes through the same `finishNightLight()` call the
 * player's click runs -- it must not fire as a side effect of building a node.
 * `finishNightLight()` refuses anything but a walked round, so this choice is
 * also safe to offer from a branch that turns out to be stale.
 */
function nightLightSettleChoice(state) {
  return {
    label: 'Settle the night order.',
    do: () => finishNightLight(state),
    next: () => (questStatus(state, 'nightlight') === 'done'
      ? node('Oswin the Trader', oswinNightSettledReply(idleRng(state, 'oswin')), [ end('Leave') ])
      : node('Oswin the Trader', oswinNightNotYetReply(idleRng(state, 'oswin')), [ end('Leave') ]))
  };
}

const oswin = {
  id: 'oswin',
  name: 'Oswin the Trader',
  talk(state, ctx) {
    const status = questStatus(state, 'lanterns');
    const nightlight = questStatus(state, 'nightlight');

    // Reputation cuts both ways: a player the Market distrusts cannot shop.
    const refused = refusalNode(state, 'oswin', 'Oswin the Trader',
      oswinRefusalFlavour(idleRng(state, 'oswin')),
      ctx?.clock ?? null);
    if (refused) return refused;

    // The oil trade comes first. An open order from Mara is a transaction the
    // player already agreed to, so no later offer may preempt it: the night
    // order's gate is permanent now, and letting it sit above this branch
    // stranded a player who lit the lane before taking Mara's quest with no
    // way to ever buy the oil. The night order is always still there afterwards.
    if (status === 'started') {
      // Round 275: the wording lives in oswinidle.js oswinOilTradeOpening; the
      // standing greeting still rides on the text.
      return node('Oswin the Trader', `${oswinOilTradeOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`, [
        {
          label: `Pay 4 coins (you have ${coins(state)}).`,
          do: () => ({ ...buyOilWithCoins(state), topic: 'bought_oil', opinion: 1 })
        },
        {
          label: 'I will owe you one.',
          do: () => ({ ...buyOilWithPromise(state), topic: 'promised_oil', opinion: -1 })
        },
        // The oil order stays first because it is a transaction already agreed,
        // but it must not hide a debt Oswin already owes: a player who waived his
        // toll and then took Mara's quest met him at this node and was offered no
        // way to call the favour in until the oil was bought. The debts sit after
        // the oil choices, so the offer order still leads.
        ...markerChoice(state),
        ...favourChoice(state),
        { label: 'Never mind.', end: true }
      ]);
    }

    // Carrying the oil is also an open transaction, and it is the one state
    // where Oswin can call in the promise, so it is answered before any
    // optional work is offered. A carried obligation must never be hidden
    // behind something the player could also say yes to.
    if (status === 'oil_bought') {
      return node('Oswin the Trader', `${oswinOilCarriedOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`, [
        ...(state.perks.oswin_debt ? [settleDebtChoice(state)] : []),
        // A favour earned earlier is still callable here: the carried oil is an
        // open transaction, but it is not a reason to refuse a debt Oswin owes.
        ...markerChoice(state),
        ...favourChoice(state),
        end('Leave')
      ]);
    }

    // The night-light order is the round-56 payoff: Oswin only offers paid
    // work for the lane's lamp round once the lane is actually lit. The
    // offer is gated on the same flag the lanterns burn under, and dawn
    // resets it, so the night trade is a per-night opportunity.
    if (nightlight === 'started' && getFlag(state, 'laneLanternsLit')) {
      // The order is taken but its round is not walked yet: lighting the lane
      // after taking the order IS the walk, so this node only points at the post.
      return node('Oswin the Trader', `${oswinNightLitOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`, [
        { label: 'Where was the post again?', next: () => node('Oswin the Trader', oswinWherePostReply(idleRng(state, 'oswin'))) },
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }
    if (nightlight === 'started' && !getFlag(state, 'laneLanternsLit')) {
      return node('Oswin the Trader', `${oswinNightDarkOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`, [
        { label: 'Where was the post again?', next: () => node('Oswin the Trader', oswinWherePostReply(idleRng(state, 'oswin'))) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }
    if (nightlight === 'walked') {
      return node('Oswin the Trader', `${oswinWalkedOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`, [
        nightLightSettleChoice(state),
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }
    if (nightlight === 'done') {
      return node('Oswin the Trader', `${oswinNightDoneOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`, [
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        ...idleChoices(oswinIdle(state, idleRng(state, 'oswin'), ctx.phase), 'Oswin the Trader', true),
        end('Leave')
      ]);
    }
    if (nightLightUnlocked(state)) {
      return node('Oswin the Trader', oswinNightOfferOpening(idleRng(state, 'oswin')), [
        {
          label: 'What kind of work?',
          do: () => startNightLight(state),
          next: () => node('Oswin the Trader', oswinNightOfferReply(idleRng(state, 'oswin')))
        },
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }

    if (status === 'done') {
      const choices = [
        ...(state.perks.oswin_debt ? [settleDebtChoice(state)] : []),
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...(nightLightUnlocked(state)
          ? [{ label: 'Anything else need doing?', next: () => node('Oswin the Trader', oswinNightAgainReply(idleRng(state, 'oswin'))) }]
          : [])
      ];
      // The idle small-talk block lives here too, not only on the default node:
      // the lantern quest is most players' first Oswin errand, and after it is
      // done this branch is the one they keep returning to, so the block would
      // otherwise be offered only to a player who has never helped him.
      choices.push(...idleChoices(oswinIdle(state, idleRng(state, 'oswin'), ctx.phase), 'Oswin the Trader', true));
      choices.push(end('Leave'));
      // Round 275: the paid/debt pair lives in oswinidle.js oswinLanternDoneOpening.
      return node(
        'Oswin the Trader',
        `${oswinLanternDoneOpening(state, idleRng(state, 'oswin'))}${standingGreeting(state, 'oswin')}`,
        choices
      );
    }

    // Round 272: the fresh/default node opens on oswinIdle's own text, as
    // Halden's and Sable's now do; the hand-built "Still browsing?" /
    // "Stall is open" pair was the last node whose idle opening was computed
    // and dropped. The single idle object feeds both the text and the choices.
    const idle = oswinIdle(state, idleRng(state, 'oswin'), ctx.phase);
    return node(
      'Oswin the Trader',
      `${idle.node.text}${standingGreeting(state, 'oswin')}`,
      [
        { label: 'Do you have lantern oil?', next: () => node('Oswin the Trader', oswinOilPitchReply(idleRng(state, 'oswin'))) },
        { label: 'Ask about Halden.', next: () => node('Oswin the Trader', haldenReply(state)) },
        ...ledgerQuestion(state, 'Oswin the Trader', 'ledger_clue_pledge'),
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...idleChoices(idle, 'Oswin the Trader', true),
        end('Leave')
      ]
    );
  }
};

const pip = {
  id: 'pip',
  name: 'Pip',
  talk(state, ctx) {
    const status = questStatus(state, 'cheer');
    // Round 276: Pip's errand-reply wording is a seeded bank drawn per visit.
    const pr = () => idleRng(state, 'pip');
    if (status === 'watched') {
      return node('Pip', pipWatchedOpening(pr()), [
        {
          label: 'I did. The whole plaza went gold.',
          do: () => ({ ...tellPipAboutLanterns(state), topic: 'lanterns_seen', opinion: 2 }),
          next: () => node('Pip', pipRibbonReply(pr()))
        },
        { label: 'Not yet, but soon.', end: true }
      ]);
    }

    if (status === 'done') {
      // The errand is over, so the opening is Pip's idle text: it reads the
      // keepsake honestly and falls back to the last remembered topic. Round
      // 189's browser check found this node still speaking a fixed line, which
      // meant the recall never appeared even though pipIdle produced it.
      const idle = pipIdle(state, idleRng(state, 'pip'), ctx.phase);
      // Pip's note: the lantern favour's follow-up. The choice lives here, in
      // the done branch, because the errand only opens once the ribbon has
      // been handed over; before that Pip is still waiting on the wall.
      const noteStatus = questStatus(state, 'pipnote');
      const noteChoices = [];
      if (pipnoteEligible(state)) {
        noteChoices.push({
          label: 'Anything small for me to carry?',
          do: () => ({ ...startPipnote(state), topic: 'pip_note_carried', opinion: 1 }),
          next: () => node('Pip', pipNoteCarriedReply(pr()))
        });
      }
      if (noteStatus === 'note_carried') {
        noteChoices.push({
          label: 'About the note for Mara.',
          next: () => node('Pip', pipNoteReminderReply(pr()))
        });
      }
      if (noteStatus === 'delivered') {
        noteChoices.push({
          label: 'Mara has your note.',
          do: () => ({ ...finishPipnote(state), topic: 'pip_note_done', opinion: 2 }),
          next: () => node('Pip', pipNoteDoneReply(pr()))
        });
      }
      return node('Pip', `${idle.node.text}${standingGreeting(state, 'pip')}`, [
        ...noteChoices,
        { label: 'Who lights them?', next: () => node('Pip', pipWhoLightsReply(pr())) },
        // The stairs line used to flatly claim the north-wall stairs were not
        // for children, on a node whose whole premise is that the player
        // already climbed them. The reply now reads the same two live facts
        // the idle block's around-here answer reads: whether the player
        // watched the lanterns with Pip (the cheer quest) and whether the
        // gate stands open (the key quest) — an unseen gate says "not for
        // children", a seen one says the player already went up.
        { label: 'Why not go up and look yourself?', next: () => node('Pip', whyNotGoUpReply(state)) },
        ...idleChoices(idle, 'Pip'),
        end('Leave')
      ]);
    }

    if (status === 'started') {
      return node('Pip', pipStartedOpening(pr()), [
        { label: 'Why the wall?', next: () => node('Pip', pipWhyWallReply(pr())) },
        end('Leave')
      ]);
    }

      // The opening is pipIdle's: a live fact if there is one (ribbon, a finished
      // errand), else a remembered topic, else Pip's greeting. The idle block owns
      // all three, so the node uses its text rather than a second copy that could
      // drift; the standing greeting is still appended here because it reflects the
      // faction, which the pure module deliberately does not know about.
    return node(
      'Pip',
      `${pipIdle(state, idleRng(state, 'pip'), ctx.phase).node.text}${standingGreeting(state, 'pip')}`,
      [
        {
          label: 'What is so special about the lanterns?',
          do: () => ({ ...startCheer(state), topic: 'cheer', opinion: 1 }),
          next: () => node('Pip', pipHookReply(pr()), [
            { label: 'I will go and look.', end: true },
            { label: 'That sounds like a lot of stairs.', next: () => node('Pip', pipHookPleaseReply(pr())) }
          ])
        },
        ...idleChoices(pipIdle(state, idleRng(state, 'pip'), ctx.phase), 'Pip'),
        end('Leave')
      ]
    );
  }
};

const halden = {
  id: 'halden',
  name: 'Halden the Guard',
  talk(state, ctx) {
    const status = questStatus(state, 'key');
    // Round 277: Halden's reply wording is drawn from seeded banks per visit.
    const hr = () => idleRng(state, 'halden');

    const refused = refusalNode(state, 'halden', 'Halden the Guard',
      haldenRefusalFlavour(idleRng(state, 'halden')),
      ctx?.clock ?? null);
    if (refused) return refused;

    if (status === 'found' && hasItem(state, 'brass_key')) {
      return node('Halden the Guard', haldenKeyFoundOpening(hr()), [
        {
          label: 'Here it is.',
          do: () => ({ ...returnKey(state), topic: 'key_returned', opinion: 2 }),
          next: () => node('Halden the Guard', haldenKeyReturnedReply(hr()))
        },
        { label: 'What is it worth to you?', next: () => node('Halden the Guard', haldenKeyWorthReply(hr()), [
          {
            label: 'Fine. Here.',
            do: () => ({ ...returnKey(state), topic: 'key_returned', opinion: 1 })
          },
          end('Walk away')
        ]) }
      ]);
    }

    if (status === 'done') {
      const tally = questStatus(state, 'tally');
      // Round 269: the done branch used to open on one fixed line forever and
      // only append the idle block's *choices*, so the live-fact opening the
      // pure module computes (the settled toll branch, the open gate, a
      // recalled topic, the lanterns at dusk) never reached the player even
      // though the unit tests pinned it. It now opens on the idle text like
      // every other NPC's idle-opening node (Mara, Pip, Wren, Cob), with the
      // standing greeting appended because the pure module does not know tiers.
      const idle = haldenIdle(state, idleRng(state, 'halden'), ctx.phase);
      const choices = [
        {
          label: 'Who else has a key?',
          next: () => node('Halden the Guard', haldenNoOtherKeyReply(hr()), [...markerChoice(state), ...favourChoice(state)])
        },
        tollChoice(state)
      ];
      if (tally === 'none' && tallyUnlocked(state)) {
        choices.push({
          label: 'Anything else need doing?',
          do: () => startTally(state),
          next: () => node('Halden the Guard', haldenTallyOfferReply(hr()))
        });
      }
      if (tally === 'started') {
        choices.push({
          label: 'About the gate tally.',
          next: () => node('Halden the Guard', haldenTallyStartedReply(hr()))
        });
      }
      if (tally === 'walked') {
        choices.push({
          label: 'The tally is walked.',
          do: () => finishTally(state),
          next: () => node('Halden the Guard', questStatus(state, 'tally') === 'done'
            ? haldenTallyWalkedDoneReply(hr())
            : haldenTallyWalkedNotYetReply(hr()))
        });
      }
      // The idle small-talk block lives here too, not only on the default node:
      // returning the key is the first thing most players do, and after that
      // this branch is the only one they ever reach, so leaving the block out
      // would have given Halden idle chat for the first five minutes only.
      choices.push(...idleChoices(idle, 'Halden the Guard'));
      choices.push(end('Leave'));
      // The gate opens the moment the key is returned, so the idle opening
      // reads it as 'open' whenever nothing newer (a settled toll, a recall,
      // the dusk lanterns) outranks it; the old 'locked proper again' line
      // contradicted the door the player had just walked through.
      return node('Halden the Guard', `${idle.node.text}${standingGreeting(state, 'halden')}`, choices);
    }

    if (status === 'started') {
      return node('Halden the Guard', haldenKeyStartedOpening(hr()), [
        { label: 'Why not search yourself?', next: () => node('Halden the Guard', haldenWhyNotSearchReply(hr())) },
        end('Leave')
      ]);
    }

    // Round 269: the default node opens on the idle block's text too, so the
    // same live-fact ladder (key in pack, recall, dusk lanterns, generic)
    // governs the first conversation as it does every later one.
    return node(
      'Halden the Guard',
      `${haldenIdle(state, idleRng(state, 'halden'), ctx.phase).node.text}${standingGreeting(state, 'halden')}`,
      [
        {
          label: 'You look like you lost something.',
          do: () => ({ ...startKey(state), topic: 'key_lost', opinion: 1 }),
          next: () => node('Halden the Guard', haldenKeyLostReply(hr()), [
            { label: 'I will look.', end: true },
            { label: 'Have you checked by the crates?', next: () => node('Halden the Guard', haldenKeyCratesReply(hr())) }
          ])
        },
        { label: 'Tell me about the plaza.', next: () => node('Halden the Guard', haldenPlazaReply(hr())) },
        // The idle small-talk block: the same live-fact-ordered opening the unit
        // tests pin, with the four topic choices Halden will remember.
        ...idleChoices(haldenIdle(state, idleRng(state, 'halden'), ctx.phase), 'Halden the Guard'),
        end('Leave')
      ]
    );
  }
};

// --- The Market Toll dialogue -------------------------------------------
// Halden offers the toll once he trusts you with the key. Both resolutions are
// on the table at once, and the player can only take one: that is the point.

function tollChoice(state) {
  const status = questStatus(state, 'toll');
  const hr = () => idleRng(state, 'halden');

  if (status === 'none') {
    return {
      label: 'Ask about the gate toll.',
      next: () => node(
        'Halden the Guard',
        haldenTollPitch(hr()),
        [
          {
            label: 'I will get your toll.',
            do: () => ({ ...startToll(state), topic: 'toll', opinion: 1 }),
            // Stay in the conversation and offer the decision straight away.
            next: () => tollOptionsNode(state)
          },
          {
            label: 'What if I argued for him instead?',
            do: () => ({ ...startToll(state), topic: 'toll', opinion: 0 }),
            next: () => tollOptionsNode(state)
          },
          end('Later')
        ]
      )
    };
  }

  if (status === 'started') {
    return { label: 'About Oswin’s toll.', next: () => tollOptionsNode(state) };
  }

  if (status === 'collected') {
    return {
      label: 'Hand over the toll money.',
      do: () => ({ ...finishToll(state), topic: 'toll_paid', opinion: 1 }),
      next: () => node('Halden the Guard', haldenTollCollectedReply(hr()))
    };
  }

  if (status === 'waived') {
    return {
      label: 'Tell Halden the toll is settled.',
      do: () => ({ ...finishToll(state), topic: 'toll_settled', opinion: 0 }),
      next: () => node('Halden the Guard', hasPerk(state, 'oswin_favour')
        ? haldenTollWaivedFavourReply(hr())
        : haldenTollWaivedNoFavourReply(hr()))
    };
  }

  return {
    label: 'About the toll.',
    next: () => node(
      'Halden the Guard',
      haldenTollSettledReply(hr())
    )
  };
}

/** The actual decision: pay the Watch or side with the Market. */
function tollOptionsNode(state) {
  return node(
    'Halden the Guard',
    tollPromptLine(TOLL_COST, idleRng(state, 'halden')),
    [
      {
        label: `Pay it myself (${TOLL_COST} coins).`,
        do: () => ({ ...collectToll(state) })
      },
      {
        label: 'Waive it. He has had a hard season.',
        do: () => {
          // The tier is read when the choice is taken, not when it was drawn.
          const result = waiveToll(state, npcTier(state, 'halden').id);
          return { ...result, topic: result.changed ? 'toll_waived' : 'toll_refused', opinion: result.changed ? 1 : 0 };
        },
        next: () => node('Halden the Guard', haldenTollWaiveReply(idleRng(state, 'halden')))
      },
      end('Not yet')
    ]
  );
}

// Sable is the plaza's mapmaker: a quieter character whose lines change with
// what the player knows, and who explains the north terrace for new players.
// Round 241: Sable's pre-terrace key note, one line per live state of the key
// errand. The started line is the original sentence; the found line never says
// the key is still on the grass and never claims the pack holds it (the player
// may have dropped it again) or that the gate is open; the done line never
// sends the player back to the grass to look for a key Halden already holds.
export const KEY_NOTE_STARTED = SABLE_KEY_NOTE_STARTED;
export const KEY_NOTE_FOUND = SABLE_KEY_NOTE_FOUND;
export const KEY_NOTE_DONE = SABLE_KEY_NOTE_DONE;

const sable = {
  id: 'sable',
  name: 'Sable the Cartographer',
  talk(state, ctx) {
    const hasSeenTerrace = seenTerrace(state);
    // Round 277: Sable's reply wording is drawn from seeded banks per visit.
    const sr = () => idleRng(state, 'sable');
    // Round 241: Sable's pre-terrace note about Halden's key was a fixed
    // "it will be in the grass" line, said even when the key was already off
    // the grass or back with Halden. The note now follows the key errand the
    // same way Sable's terrace reaction does (round 240), read through a
    // guarded helper so a hostile quests table reads as untouched.
    const notes = sableNotes(state);

    // Sable's terrace reactions are the reward for coming back up with a task
    // in hand, so they must lead the choice list whenever the player has stood
    // on the terrace — whether or not a quest has been started. Before this
    // they hung only off the "knows nothing yet" branch below, which meant that
    // any player who had talked to Mara or Halden (i.e. almost everyone within a
    // minute of play, and always, since quest status never resets) never saw a
    // single one. Build them once here and reuse them in every opening.
    const reactionChoices = hasSeenTerrace
      ? terraceReactions(state).map(({ label: reactionLabel, line }) => ({
        label: reactionLabel,
        next: () => node('Sable the Cartographer', line)
      }))
      : [];

    // The fourth-map errand, built once here for the same reason the terrace
    // reactions are: Sable has three different openings depending on what the
    // player knows, and an errand that only appeared in one of them would be
    // invisible to almost everyone. The offer is gated on the terrace visit —
    // the whole premise is that the player has stood where all four readings
    // can be seen — and the hand-in only appears once every reading is recorded,
    // so the button never promises a sheet Sable would refuse.
    let mapStatus = 'none';
    try { mapStatus = questStatus(state, 'maps'); } catch (e) { mapStatus = 'none'; }
    const mapChoices = [];
    if (mapStatus === 'none' && mapsUnlocked(state)) {
      mapChoices.push({
        label: 'Anything you need seen?',
        next: () => node('Sable the Cartographer', sableMapsOfferOpening(sr()), [
          {
            label: 'I will watch them.',
            do: () => startMaps(state),
            next: () => node('Sable the Cartographer', sableMapsStartedReply(sr()))
          },
          end('Not yet')
        ])
      });
    } else if (mapStatus === 'started') {
      const owed = missingReadings(state);
      if (owed.length === 0) {
        // All four are in hand, so this is the moment the errand can be closed.
        // Without this branch the errand dead-ends: only `drawMaps` moves the
        // quest from 'started' to 'drawn', and nothing in the game called it,
        // so a player who did the watching had no way to hand it in. The two
        // pure steps stay separate — drawing is the act, being paid is the
        // close — and the button performs both in the order the playthrough
        // script does.
        mapChoices.push({
          label: 'I have all four readings.',
          do: () => {
            const drawn = drawMaps(state);
            if (!drawn.changed) return drawn;
            return finishMaps(state);
          },
          next: () => node('Sable the Cartographer', questStatus(state, 'maps') === 'done'
            ? sableMapsDoneReply(sr())
            : sableMapsNotYetReply(sr()))
        });
      }
      // `sableMapsOwedReply` names the owed readings through `joinList`, the
      // same way the terrace hint, the recording toast and the journal do, so
      // a player who reads the journal and then hears Sable does not have to
      // work out whether the two lists match.
      mapChoices.push({
        label: 'About the fourth map.',
        next: () => node('Sable the Cartographer', owed.length ? sableMapsOwedReply(owed, sr()) : sableMapsAllInReply(sr()))
      });
    } else if (mapStatus === 'drawn') {
      mapChoices.push({
        label: 'I have all four readings.',
        do: () => finishMaps(state),
        next: () => node('Sable the Cartographer', questStatus(state, 'maps') === 'done'
          ? sableMapsDoneReply(sr())
          : sableMapsNotYetReply(sr()))
      });
    } else if (mapStatus === 'done') {
      mapChoices.push({
        label: 'How is the fourth map coming?',
        next: () => node('Sable the Cartographer', sableMapsProgressReply(sr()))
      });
    }

    // `notes` (sableNotes(state)) is the pre-terrace fact: empty before the
    // terrace with neither errand known, so the fresh node below is taken;
    // otherwise this node is Sable's pre-terrace opening.
    if (notes.length > 0) {
      // Round 270: the opening is the idle block's, like every other NPC
      // (Mara, Pip, Halden, Wren, Cob). Before this the three Sable nodes each
      // hand-built their opening and only took sableIdle's *choices*, so the
      // live ladder the unit tests pin (the errand stage, the owed readings,
      // the offer after the terrace, the recall, the dusk light, the
      // pre-terrace notes) never reached the player's eyes. The standing
      // greeting still rides on the text because the pure module does not
      // know faction tiers. The key note stays replayable as its own question
      // when Sable has two notes to say (both errands known).
      const idle = sableIdle(state, idleRng(state, 'sable'), ctx.phase);
      return node(
        'Sable the Cartographer',
        `${idle.node.text}${standingGreeting(state, 'sable')}`,
        [
          ...reactionChoices,
          ...mapChoices,
          ...idleChoices(idle, 'Sable the Cartographer'),
          ...(notes.length > 1 ? [{ label: 'What did you say about the key?', next: () => node('Sable the Cartographer', notes[1]) }] : []),
          { label: 'How do I get up on the terrace?', next: () => node('Sable the Cartographer', sableTerraceReply(sr())) },
          { label: 'Show me what you are drawing.', next: () => node('Sable the Cartographer', sableDrawingReply(sr())) },
          end('Leave')
        ]
      );
    }

    if (hasSeenTerrace) {
      // Round 270: the terrace-seen node opens on the idle text too (the offer,
      // the errand stage, the dusk light or the generic line all outrank the
      // old fixed "So you made it up here" pair, which is kept only as the
      // generic fallback inside the pure module's TERRACE_LINES).
      const idle = sableIdle(state, idleRng(state, 'sable'), ctx.phase);
      return node(
        'Sable the Cartographer',
        `${idle.node.text}${standingGreeting(state, 'sable')}`,
        [
          ...reactionChoices,
          ...mapChoices,
          ...idleChoices(idle, 'Sable the Cartographer'),
          {
            label: 'Why four maps?',
            do: () => ({ topic: 'maps', opinion: 1 }),
            next: () => node('Sable the Cartographer', sableWhyFourMapsReply(sr()), [
              { label: 'Where can I see all of it at once?', next: () => node('Sable the Cartographer', sableWhereSeeAllReply(sr())) },
              { label: 'Which hour do you like best?', next: () => node('Sable the Cartographer', sableFavouriteHourReply(sr())) }
            ])
          },
          { label: 'What do you know about the people here?', next: () => node('Sable the Cartographer', sablePeopleReply(sr())) },
          end('Leave')
        ]
      );
    }

    // Round 270: the fresh node opens on the idle text. On a brand-new save
    // that is the "Mind the ink" / "You have been busy, but you have not been
    // up the terrace yet" pair from the pure module, and once a quest is known
    // it is the "You have been busy. <note>" sentence the old opening built.
    const idle = sableIdle(state, idleRng(state, 'sable'), ctx.phase);
    return node(
      'Sable the Cartographer',
      `${idle.node.text}${standingGreeting(state, 'sable')}`,
      [
        ...mapChoices,
        ...idleChoices(idle, 'Sable the Cartographer'),
        {
          label: 'Why four maps?',
          do: () => ({ topic: 'maps', opinion: 1 }),
          next: () => node('Sable the Cartographer', sableWhyFourMapsReply(sr()), [
            { label: 'Where can I see all of it at once?', next: () => node('Sable the Cartographer', sableWhereSeeAllReply(sr())) },
            { label: 'Which hour do you like best?', next: () => node('Sable the Cartographer', sableFavouriteHourReply(sr())) }
          ])
        },
        { label: 'What do you know about the people here?', next: () => node('Sable the Cartographer', sablePeopleReply(sr())) },
        end('Leave')
      ]
    );
  }
};

/**
 * What Wren says after she has been handed the lane favour, or after the player
 * declined to hand it over. Read after the action has run, so it can see whether
 * the Market now deals with the player; if the vouch opened the gate, her quest
 * is offered in the same breath rather than making the player close and reopen
 * the conversation to discover it.
 */
function wrenAfterVouch(state) {
  const tier = npcTier(state, 'wren').id;
  if (!vouchReached(state)) {
    return node('Wren the Toll Clerk', wrenVouchRefusedReply(idleRng(state, 'wren')));
  }
  if (questStatus(state, 'ledger') === 'none' && ledgerUnlocked(state, tier)) {
    return node(
      'Wren the Toll Clerk',
      wrenVouchKnotOpening(idleRng(state, 'wren')),
      [
        {
          label: 'I could look for it.',
          do: () => startLedger(state, npcTier(state, 'wren').id),
          next: () => node('Wren the Toll Clerk', wrenLookReply(idleRng(state, 'wren')))
        },
        end('Leave')
      ]
    );
  }
  return node(
    'Wren the Toll Clerk',
    wrenVouchSpentReply(idleRng(state, 'wren'))
  );
}

// The lane favour is the honest counterpart to the toll waive: Wren vouches for
// the player and the Market will deal with them. It is offered wherever she is
// reachable while the cord is held, for the same reason Oswin's marker is: a
// token you cannot spend where you earned it is a dead item, and the player who
// most needs the word (below Warm standing) is exactly the one she is refusing.
// canVouchForYou is the rule, so the option vanishes at the cap, after the vouch
// and when the cord is gone, instead of sitting there to be refused. The label
// quotes the action's own preview (vouchGain), not the flat reward: at Market 98
// the old "+5, at least 25" promised five and wrenVouchesForYou would apply two.
const vouchLabel = (state) => {
  const preview = vouchGain(state);
  if (!preview || !Number.isFinite(preview.gain)) return '';
  return `Hand Wren the lane favour — she speaks for you (Market +${preview.gain}, at least ${LANE_VOUCH_WARM_FLOOR})`;
};
const vouchChoice = (state) => (canVouchForYou(state).ok ? [{
  label: vouchLabel(state),
  do: () => wrenVouchesForYou(state),
  next: () => wrenAfterVouch(state)
}] : []);

// Deterministic idle variation. `talk()` takes no rng, so the seed is derived
// from the save (how many times this NPC has been spoken to) rather than the
// clock: two loads of one save show the same line, and each completed idle
// question moves to the next variant. mulberry32 is inlined because dialogue.js
// is pure and must not import a rendering module for a helper this small. The
// NPC id is part of the seed so Wren's and Pip's idle blocks walk different
// sequences from the same talk count.
function idleRng(state, npcId) {
  const talks = Number.isFinite(state?.memory?.[npcId]?.talks) ? state.memory[npcId].talks : 0;
  // Halden's salt keeps his idle block walking a different sequence from Wren's
  // and Pip's, so the same talk count gives the guard his own variant order.
  const salt = npcId === 'pip' ? 0x85ebca6b : npcId === 'halden' ? 0x243f6a88 : npcId === 'mara' ? 0x1b873593 : npcId === 'oswin' ? 0x74c14d9b : npcId === 'sable' ? 0x2545f491 : 0x9e3779b9;
  let a = (salt ^ Math.imul(talks, 2654435761)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// An NPC's idle block (wrenidle.js, pipidle.js, haldenidle.js, maraidle.js,
// oswinidle.js, sableidle.js) as dialogue choices. Each choice records its memory topic
// through the ordinary `do` path, so `applyChoice` stays the single `remember`
// site; the reply is a terminal node, like every other one-line answer, so the
// dialogue walk cannot loop. The speaker is passed in rather than hardcoded now
// that six NPCs share the wrapper. Oswin's block carries a "What do you sell?"
// topic that would duplicate the standing sell choice on his nodes, so the
// wrapper drops that one entry when the caller says the sell node is already
// on the node; every other NPC has no overlap, and the flag defaults to false.
function idleChoices(idle, speaker, hasSellNode = false) {
  return idle.node.choices
    .filter((entry) => !(hasSellNode && entry.topic === 'goods'))
    .map((entry) => ({
      label: entry.label,
      // A full result shape: applyChoice replaces the result with whatever `do`
      // returns, so the topic and the no-op outcome travel together and a caller
      // never has to read through an undefined message.
      do: () => ({ changed: false, message: '', topic: entry.topic }),
      next: () => node(speaker, entry.reply)
    }));
}

// Round 280: the three letter replies live in ledgerclues.js clueReply, drawn
// per ask so two readings of one letter do not always read alike; the speaker
// picks the salt the same way every other reply does.
const clueLine = (clueId, state, speaker) => clueReply(clueId, idleRng(state, speaker === 'Oswin the Trader' ? 'oswin' : 'cob'));

// The ledger deduction: while Wren's quest is open, Cob and Oswin each carry
// one letter that fingers the culprit. The choice only appears while the quest
// is 'started'; once the rumour route books the spot (or the ledger is in hand
// or handed in), the letters stop mattering and the question goes away.
function ledgerQuestion(state, speaker, clueId) {
  if (ledgerStatus(state) !== 'started') return [];
  if (hasClue(state, clueId)) return [];
  return [{
    label: 'Ask about the ledger.',
    do: () => ({ ...collectClue(state, clueId), topic: 'ledger_clue' }),
    // The reply names the letter. When the third one lands, the node closes on
    // the deduction line instead — allCluesLine carries the live count, so the
    // close reads "All 3 letters in hand." and nothing more.
    next: () => node(speaker, clueCount(state) >= 3 ? allCluesLine(state) : clueLine(clueId, state, speaker))
  }];
}

// Wren keeps the toll ledger in the market lane. She is the faction gate: her
// quest is refused below Warm Market standing, which makes the reputation built
// in the plaza the thing that opens the lane's story.
const wren = {
  id: 'wren',
  name: 'Wren the Toll Clerk',
  talk(state, ctx) {
    const tier = npcTier(state, 'wren').id;
    const status = questStatus(state, 'ledger');
    const greeting = standingGreeting(state, 'wren');
    // Round 278: Wren's reply wording is drawn from seeded banks per visit.
    const wr = () => idleRng(state, 'wren');
    const unlocked = ledgerUnlocked(state, tier);

    if (status === 'none') {
      if (!unlocked) {
        return node(
          'Wren the Toll Clerk',
          `${wrenRefusalOpening(wr())}${greeting}`,
          [
            { label: 'What would earn that trust?', next: () => node('Wren the Toll Clerk', wrenEarnTrustReply(wr())) },
            // The refusal used to be one dead-end question. A second, substantive
            // reply gives a new player something to go on: what the gate is for,
            // which is the lane's whole reason to exist and the thing her book funds.
            { label: 'What does the Market trust rest on?', next: () => node('Wren the Toll Clerk', wrenTrustRestReply(wr())) },
            ...vouchChoice(state),
            end('Leave')
          ]
        );
      }
      // Round 274: the three openings (back again, dues settled, plain column)
      // live in wrenidle.js wrenMissingLedger, which reads the same facts the
      // hand-built lines did; the standing greeting still rides on the text.
      return node(
        'Wren the Toll Clerk',
        `${wrenMissingLedger(state, idleRng(state, 'wren'))}${greeting}`,
        [
          {
            label: 'I could look for it.',
            do: () => startLedger(state, tier),
            next: () => node('Wren the Toll Clerk', wrenLookReply(wr()))
          },
          { label: 'That sounds like your problem.', next: () => node('Wren the Toll Clerk', wrenProblemReply(wr())) },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (status === 'started') {
      // The deduction half of the ledger quest: a player who has started
      // gathering Cob's and Oswin's letters is told the lane already knew.
      // Wren does not say which letters are missing — that is for Cob and
      // Oswin — but she stops pretending the hunt is a blank page.
      const letters = clueCount(state);
      return node(
        'Wren the Toll Clerk',
        wrenLettersOpening(letters, wr()),
        [
          {
            label: 'Any idea who took it?',
            do: () => hearLedgerRumour(state),
            next: () => node('Wren the Toll Clerk', wrenRumourReply(wr()))
          },
          // The deduction half of the ledger quest: Wren names the two traders
          // who hold letters and leaves the rumour as the shortcut. She says it
          // in one breath so the player knows the question exists before
          // wandering the lane; the letters themselves are gathered elsewhere.
          { label: 'How would I find it without being told?', next: () => node('Wren the Toll Clerk', wrenDeductionHintReply(wr())) },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (status === 'booked') {
      return node(
        'Wren the Toll Clerk',
        wrenBookedOpening(wr()),
        [
          { label: 'Where was it again?', next: () => node('Wren the Toll Clerk', wrenWhereAgainReply(wr())) },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (status === 'recovered') {
      return node(
        'Wren the Toll Clerk',
        wrenRecoveredOpening(wr()),
        [
          {
            // returnLedger applies the Watch delta first, then the Market rival
            // delta; each side is clamped independently, so the label quotes the
            // applied gains, not the typed ones -- "Watch +20, Market -10" can
            // pay +2 and -5 at the same time.
            label: `Name the trader honestly. (${standingLabel([
              { factionId: 'watch', delta: 20 },
              { factionId: 'trade', delta: -10 }
            ], { watch: FACTIONS.watch.name, trade: FACTIONS.trade.name }, state).label}, ${LEDGER_REWARD} coins)`,
            do: () => returnLedger(state, 'name')
          },
          {
            label: `Cover for the trader. (${standingLabel([
              { factionId: 'trade', delta: 20 },
              { factionId: 'watch', delta: -10 }
            ], { watch: FACTIONS.watch.name, trade: FACTIONS.trade.name }, state).label})`,
            do: () => returnLedger(state, 'cover')
          },
          ...vouchChoice(state),
          end('Not yet')
        ]
      );
    }

    // With the ledger closed, Wren has a bigger problem: the lane owes Mara.
    const arrears = questStatus(state, 'arrears');
    if (status === 'done' && arrears === 'none' && arrearsUnlocked(state)) {
      return node(
        'Wren the Toll Clerk',
        wrenArrearsOfferOpening(wr()),
        [
          {
            label: 'I could carry it to her.',
            do: () => startArrears(state),
            next: () => node('Wren the Toll Clerk', wrenCarryReply(wr()))
          },
          { label: 'Why not send it with someone?', next: () => node('Wren the Toll Clerk', wrenWhyNotSendReply(wr())) },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (arrears === 'started') {
      return node(
        'Wren the Toll Clerk',
        wrenArrearsStartedOpening(wr()),
        [ ...vouchChoice(state), end('Leave') ]
      );
    }

    if (arrears === 'delivered') {
      const receipt = hasItem(state, 'keeper_receipt');
      const note = hasItem(state, 'keeper_note');
      return node(
        'Wren the Toll Clerk',
        receipt
          ? wrenDeliveredReceiptOpening(wr())
          : note
            ? wrenDeliveredNoteOpening(wr())
            : wrenDeliveredNothingOpening(wr()),
        [
          ...(receipt || note ? [{
            label: `Hand over Mara’s ${receipt ? 'receipt' : 'note'}. (${ARREARS_REWARD} coins)`,
            do: () => finishArrears(state),
            next: () => node('Wren the Toll Clerk', receipt
              ? wrenArrearsDoneReceiptReply(wr())
              : wrenArrearsDoneNoteReply(wr()))
          }] : []),
          ...vouchChoice(state),
          end('Not yet')
        ]
      );
    }

    // Round 284: the Lane Wake, the last errand in the lane, offered once the
    // arrears are settled. It is a walk, not a payment: the player has to go
    // back into the lane in the dawn reading (the first twenty seconds of
    // daylight after a night, the same window Sable's fourth map uses) before
    // the round can be handed in, so the offer, the reminder and the report are
    // three separate openings with the walk in between.
    const wake = questStatus(state, 'laneWake');
    if (arrears === 'done' && wake === 'none' && lanewakeEligible(state)) {
      return node(
        'Wren the Toll Clerk',
        wrenWakeOfferOpening(wr()),
        [
          {
            label: 'I could walk it for you.',
            do: () => startLanewake(state),
            next: () => node('Wren the Toll Clerk', wrenWakeReply(wr()))
          },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (wake === 'started') {
      return node(
        'Wren the Toll Clerk',
        wrenWakeStartedOpening(wr()),
        [ ...vouchChoice(state), end('Leave') ]
      );
    }

    if (wake === 'walked') {
      return node(
        'Wren the Toll Clerk',
        wrenWakeWalkedOpening(wr()),
        [
          {
            label: `Tell Wren the stalls were open. (${LANEWAKE_REWARD.coins} coins)`,
            do: () => finishLanewake(state),
            next: () => node('Wren the Toll Clerk', wrenWakeDoneReply(wr()))
          },
          ...vouchChoice(state),
          end('Not yet')
        ]
      );
    }

    // The tail of Wren's talk used to be one idle question and Leave. Give her
    // the full idle block instead (the survey's thinnest NPC), keeping vouch and
    // Leave. Her opening now reads live state and her last remembered topic, so
    // repeat visits are not the same line every time.
    const idle = wrenIdle(state, idleRng(state, 'wren'), ctx.phase);
    // Cob the Lane Porter works the same stretch of lane as Wren (round 206 —
    // he was added so the ambient system could stage her an overheard
    // exchange), so his idle block belongs on Wren's node as well: talking to
    // the toll clerk is how a passer-by meets the porter. He is not a
    // conversation starter of his own — no quest or greeting block — so this
    // is the only place his lines surface.
    const cobIdleBlock = cobIdle(state, idleRng(state, 'cob'), ctx.phase);
    // The standing greeting is appended like every other idle-opening node:
    // the pure block deliberately does not know the faction tier, and the
    // faction's words must ride on the opening text.
    return node(
      'Wren the Toll Clerk',
      `${idle.node.text}${standingGreeting(state, 'wren')}`,
      [
        ...idleChoices(idle, 'Wren the Toll Clerk'),
        ...idleChoices(cobIdleBlock, 'Cob the Lane Porter'),
        ...vouchChoice(state),
        end('Leave')
      ]
    );
  }
};

// Cob the Lane Porter, the porter who works the same stretch of lane as Wren
// (round 206). His idle block is offered here so talking to him does something;
// the node opens on the same live state as his idle module would, with the
// cobIdle choices wrapped through idleChoices. Round 286 gave him a chore of
// his own — the Porter's Round — offered once Wren's lane wake is walked, with
// the same offer / reminder / report shape as Wren's wake: the act in between
// (counting the crates in the first day after a dawn) is checked by the frame
// loop, not here.
const cob = {
  id: 'cob',
  name: 'Cob the Lane Porter',
  talk(state, ctx) {
    const cr = () => idleRng(state, 'cob');
    const porter = questStatus(state, 'porterRound');
    if (porter === 'none' && porterroundEligible(state)) {
      return node(
        'Cob the Lane Porter',
        `${cobPorterOfferOpening(cr())}${standingGreeting(state, 'cob')}`,
        [
          {
            label: 'I’ll walk your crates.',
            do: () => startPorterround(state),
            next: () => node('Cob the Lane Porter', cobPorterReply(cr()))
          },
          end('Leave')
        ]
      );
    }
    // A live round whose slip somehow left the pack gets a second slip from Cob
    // instead of being stranded: the reminder and the report both need it in
    // hand, and Cob's own opening asks after it. Only offered while the slip is
    // missing, so a round in good order keeps its plain reminder and report.
    const slipMissing = (porter === 'started' || porter === 'checked') && !hasItem(state, 'porter_slip');
    const reissueChoice = () => ({
      label: 'I’ve lost your slip. Will you write another?',
      do: () => reissuePorterSlip(state),
      next: () => node('Cob the Lane Porter', 'Cob tuts, tears another scrap of stall paper from the roll, and copies the tally out again. “Mind this one. The stacks will not wait for a third.”')
    });
    if (porter === 'started') {
      return node(
        'Cob the Lane Porter',
        `${cobPorterStartedOpening(cr())}${standingGreeting(state, 'cob')}`,
        [
          ...(slipMissing ? [reissueChoice()] : []),
          end('Leave')
        ]
      );
    }
    if (porter === 'checked') {
      return node(
        'Cob the Lane Porter',
        `${cobPorterCheckedOpening(cr())}${standingGreeting(state, 'cob')}`,
        [
          ...(slipMissing ? [reissueChoice()] : []),
          {
            label: `Tell Cob the crates are standing. (${PORTERROUND_REWARD.coins} coins)`,
            do: () => finishPorterround(state),
            next: () => node('Cob the Lane Porter', cobPorterDoneReply(cr()))
          },
          end('Not yet')
        ]
      );
    }
    const idle = cobIdle(state, idleRng(state, 'cob'), ctx.phase);
    // Same as Wren's tail: the pure block does not know the faction tier, so
    // the standing greeting is appended to the idle opening text.
    return node(
      'Cob the Lane Porter',
      `${idle.node.text}${standingGreeting(state, 'cob')}`,
      [
        ...idleChoices(idle, 'Cob the Lane Porter'),
        ...ledgerQuestion(state, 'Cob the Lane Porter', 'ledger_clue_barrel'),
        ...ledgerQuestion(state, 'Cob the Lane Porter', 'ledger_clue_pattern'),
        end('Leave')
      ]
    );
  }
};

export const DIALOGUE = { mara, oswin, pip, halden, sable, wren, cob };

/** Runs a choice's action, records NPC memory and returns { changed, message }. */
export function applyChoice(state, npcId, choice) {
  let result = { changed: false, message: '' };
  if (typeof choice?.do === 'function') {
    result = choice.do() || result;
  }
  // The plaza job board is not a person, so it has no memory to update. Without
  // this guard it would invent a phantom NPC called 'job_board' in the save.
  if (npcId && DIALOGUE[npcId]) {
    remember(state, npcId, { topic: result.topic, opinionDelta: result.opinion || 0 });
  }
  return result;
}

/**
 * The plaza job board as a conversation-shaped object. It reuses the dialogue
 * UI so the board looks and behaves like every other interaction, but it grants
 * no personal opinion: the board is a notice, not a person.
 */
export const JOB_BOARD_SPEAKER = {
  id: 'job_board',
  name: 'The Work Board',
  talk(state, ctx = {}) {
    return workMenu(state, null, 'The Work Board', WORK_BOARD_INTRO, ctx.clock ?? null);
  }
};

/** Starts talking to an NPC and returns the opening node, or null. */
export function startConversation(state, npcId, ctx = {}) {
  const npc = DIALOGUE[npcId];
  if (!npc) return null;
  return npc.talk(state, ctx);
}