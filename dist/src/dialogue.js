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
  memoryFor,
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
  duesSettleTheBook,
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
import { npcTier, FACTIONS, NPC_FACTION } from './factions.js';
import { refusalFor, refusalHint } from './refusal.js';
import { JOBS, work } from './repair.js';
import { workBoard, workSlip, WORK_BOARD_INTRO } from './workboard.js';
import { canVouchForYou, wrenVouchesForYou, vouchReached, vouchGain, LANE_VOUCH_REWARD, LANE_VOUCH_WARM_FLOOR } from './lanevouch.js';
import { standingLabel } from './choicelabel.js';
// The wick round's window phrase has one owner (round 196): the offer, the
// reminder and the not-yet line all quote it, so none of them can promise a
// narrower hour than trimWicks enforces.
import { WICK_WINDOW_PHRASE } from './wickwindow.js';
// Pip's stairs answer is exported so the done node's "why not go up" line can
// read the same two live facts (cheer seen, gate open) the idle block honours,
// instead of a fixed line denying the climb the node itself celebrated.
import { whyNotGoUpReply } from './pipidle.js';
import { seenTerrace, terraceReactions } from './terrace.js';
import { mapsUnlocked, startMaps, drawMaps, finishMaps, missingReadings, joinList } from './fourthmap.js';
import { ledgerStatus, collectClue, hasClue, clueCount, allCluesLine } from './ledgerclues.js';
import { wrenIdle } from './wrenidle.js';
import { cobIdle } from './cobidle.js';
import { pipIdle } from './pipidle.js';
import { haldenIdle } from './haldenidle.js';
import { maraIdle } from './maraidle.js';
import { oswinIdle, haldenReply } from './oswinidle.js';
import { sableIdle } from './sableidle.js';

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
      next: () => node(name, refusal.shortfall >= 2
        ? 'Do something for the people I answer to. Words will not move me, and neither will apologies. There is always work if you are willing to do it.'
        : 'One good turn. Help someone I trust and I will hear about it soon enough. There is work, if you want it.',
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
export function workMenu(state, npcId, name, intro = '“Work is work. Pick something.”', clock = null) {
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
        ? node(name, jobDoneLine(job, state), [
            { label: 'Anything else?', next: () => workMenu(state, npcId, name, undefined, clock) },
            end('That is enough for now')
          ])
        : node(name, slip.reason, [
            { label: 'Something else?', next: () => workMenu(state, npcId, name, undefined, clock) },
            end('Leave')
          ]))
    };
  });
  return node(name, intro, [...choices, end('Leave')]);
}

/** Runs a job and folds in its time cost, which only the caller can apply. */
function doJob(state, jobId) {
  const result = work(state, jobId);
  if (!result.changed) return result;
  const bits = [result.message];
  if (result.note) bits.push(result.note);
  return { ...result, changed: true, message: bits.filter(Boolean).join(' ') };
}

function jobDoneLine(job, state) {
  switch (job.id) {
    case 'sweep':
      return 'You sweep the steps until the stone shows through. Mara nods once, which from her is a speech.';
    case 'carry':
      return 'You haul crates until your arms ache. Oswin counts coins into your hand without looking up.';
    case 'drill':
      return 'Halden puts you through the paces twice. By the end he is correcting your stance instead of ignoring you.';
    default:
      return 'You work until the job is done.';
  }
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
        ? 'Oswin taps the coil. “You already bought that one. I am not a chandler with a back room.”'
        : affordable
          ? `Oswin cuts a length and coils it. “${ware.price} coins, and it is yours. No refunds, no returns, no stories.”`
          : 'Oswin shakes his head. “Coins first. Stories are free, rope is not.”')
    };
  });
  return node('Oswin the Trader', 'Oil, rope, old keys, other people’s stories. The stories sell best. The rope is three coins — real rope, not a promise.', [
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
    const mem = memoryFor(state, 'mara');
    const arrears = questStatus(state, 'arrears');

    // The arrears arrive from the lane, so Mara is the far end of a walk the
    // player has to actually make. Paying in full and forgiving the debt lead
    // to different reputations, and to a different note carried back north.
    if (arrears === 'started' && hasItem(state, 'arrears_pouch')) {
      return node(
        'Mara the Keeper',
        'Mara looks at the pouch, then at you. “That is the lane’s money. Three weeks late and carried by a stranger. Did Wren send you?”',
        [
          {
            label: 'She did. Here is the full amount.',
            do: () => deliverArrears(state, 'pay'),
            next: () => node('Mara the Keeper', 'She counts it twice, then signs her mark on the slip and presses it into your hand. “Then we are square, and the books will say so. Take this back to her.”')
          },
          {
            label: 'She did. But the lane cannot pay this.',
            do: () => deliverArrears(state, 'forgive'),
            next: () => node('Mara the Keeper', 'Mara is quiet for a while. “Then I will write it off, and the Watch can ask me why the lanterns are short this quarter.” She hands you a folded note. “Give her this. She will not like it.”')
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
          ? 'Mara looks at your empty hands. “You have lost my mark. Very well. I will write it out again — do not lose this one.”'
          : hasItem(state, 'keeper_note')
            ? '“Give Wren the note. She will argue. Let her.”'
            : '“Take my mark back to Wren. She will want it in her own hand, not my word.”',
        [
          // Never leave the player holding a quest they cannot finish.
          ...(!holding ? [{
            label: 'Take a fresh mark.',
            do: () => reissueArrearsMark(state),
            next: () => node('Mara the Keeper', 'She presses it into your hand and closes her fingers around it. “North. Past the gate.”')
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
        'Mara squints at the paper. “In the middle of the day? Pip said it was for me. Let me see it.” She unfolds it and reads it twice, and is still smiling when she folds it back.',
        [
          {
            label: 'It is Pip’s. They asked me to carry it.',
            do: () => ({ ...deliverPipnote(state), topic: 'pip_note_delivered', opinion: 1 }),
            next: () => node('Mara the Keeper', 'She tucks the note into her sleeve. “Tell Pip their message arrived exactly as written, and a day early, which Pip will be insufferable about. Two coins for the walk.”')
          },
          { label: 'Not yet.', end: true }
        ]
      );
    }

    if (status === 'oil_bought' && hasItem(state, 'lantern_oil')) {
      return node(
        'Mara the Keeper',
        mem.talks > 0 ? 'You came back. Good. Hand it over, then.' : 'That flask is Oswin’s, no mistake. You have the oil. Hand it over?',
        [
        {
          label: 'Here — the lantern oil.',
          do: () => ({ ...deliverOil(state), topic: 'delivered', opinion: 1 }),
          next: () => node('Mara the Keeper', 'Mara holds the flask up to the lamplight and smiles for the first time. “The plaza will be bright tonight. Take this — and my word.”')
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
          next: () => node('Mara the Keeper', 'Mara nods once. “A word given is a word kept. Take this, and the plaza remembers.”')
        }] : []),
        ...debtChoices(state, 'mara'),
        { label: 'Who keeps the lanterns usually?', next: () => node('Mara the Keeper', 'I do. Twenty years of trimming wicks. My hands know the work better than my eyes do.') },
        { label: 'Ask about Oswin.', next: () => node('Mara the Keeper', state.perks.oswin_debt ? 'Oswin tells me you owe him. Settle it when you can — he remembers every debt.' : 'Oswin is honest enough, for a trader. He just never lets a favour go.') }
      ];
      if (wicks === 'none' && wicksUnlocked(state)) {
        choices.unshift({
          label: 'Anything else need doing?',
          do: () => startWicks(state),
          next: () => node('Mara the Keeper', `“The plaza lanterns want trimming ${WICK_WINDOW_PHRASE}. Walk the wick round, check every flame, and come back to me. Two coins, and the Keepers remember.”`)
        });
      }
      if (wicks === 'started') {
        choices.unshift({
          label: 'About the wick round.',
          next: () => node('Mara the Keeper', `Trim them ${WICK_WINDOW_PHRASE}, when the lanterns are lit. Come back when you have checked every one.`)
        });
      }
      if (wicks === 'trimmed') {
        choices.unshift({
          label: 'The wick round is walked.',
          do: () => finishWicks(state),
          next: () => node('Mara the Keeper', questStatus(state, 'wicks') === 'done'
            ? '“Good. The square burns steady, and I will not have to check it twice.”'
            : `“Not yet. Trim the lanterns ${WICK_WINDOW_PHRASE} first.”`)
        });
      }
      choices.push(...idleChoices(maraIdle(state, idleRng(state, 'mara'), ctx.phase), 'Mara the Keeper'));
      choices.push(end('Leave'));
      return node('Mara the Keeper', `The north lantern burns steady now. You did that.${standingGreeting(state, 'mara')}`, choices);
    }

    if (status === 'started') {
      return node(
        'Mara the Keeper',
        'Oswin sells the only good oil in the plaza. Go on — before the wick gives out.',
        [
          { label: 'Where is Oswin’s stall?', next: () => node('Mara the Keeper', 'East side, past the fountain. You cannot miss the red awning.') },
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
          next: () => node('Mara the Keeper', 'The north one has been guttering for three nights. One flask of good oil would hold it until the weather turns.', [
            { label: 'I will find some oil.', end: true },
            { label: 'Four nights of guttering and nobody noticed?', next: () => node('Mara the Keeper', 'I noticed. I have been carrying the whole plaza’s light on my own shoulders.') }
          ])
        },
        { label: 'Who are you?', next: () => node('Mara the Keeper', 'Mara. Keeper of this plaza: the lanterns, the fountain, and the peace between them.') },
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
      ? node('Oswin the Trader', 'Oswin counts six coins onto the counter. “Same time tomorrow, and the lane stays lit.”', [ end('Leave') ])
      : node('Oswin the Trader', 'Oswin taps his chit. “Not yet. Walk the round first, then we settle.”', [ end('Leave') ]))
  };
}

const oswin = {
  id: 'oswin',
  name: 'Oswin the Trader',
  talk(state, ctx) {
    const status = questStatus(state, 'lanterns');
    const mem = memoryFor(state, 'oswin');
    const nightlight = questStatus(state, 'nightlight');

    // Reputation cuts both ways: a player the Market distrusts cannot shop.
    const refused = refusalNode(state, 'oswin', 'Oswin the Trader',
      'Oswin looks up, recognises you, and goes back to folding cloth. “I have nothing for you.”',
      ctx?.clock ?? null);
    if (refused) return refused;

    // The oil trade comes first. An open order from Mara is a transaction the
    // player already agreed to, so no later offer may preempt it: the night
    // order's gate is permanent now, and letting it sit above this branch
    // stranded a player who lit the lane before taking Mara's quest with no
    // way to ever buy the oil. The night order is always still there afterwards.
    if (status === 'started') {
      // Hand-built opening, not an idle block: the standing greeting rides on the node text like the fresh and nightlight-done nodes.
      return node('Oswin the Trader', `Lantern oil? The good stuff. Four coins${state.perks.oswin_debt ? ', or another promise' : ' — or a promise I can call in later'}.${standingGreeting(state, 'oswin')}`, [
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
      // Hand-built opening, not an idle block: the standing greeting rides on the node text like the fresh and nightlight-done nodes.
      return node('Oswin the Trader', 'The oil is yours to carry. You are paying for it one way or another.' + standingGreeting(state, 'oswin'), [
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
      // Hand-built opening, not an idle block: the standing greeting rides on the node text like the fresh and nightlight-done nodes.
      return node('Oswin the Trader', 'Oswin nods at the lit lane. “Go on then — the post is at the far end. Light them and the round is yours to finish.”' + standingGreeting(state, 'oswin'), [
        { label: 'Where was the post again?', next: () => node('Oswin the Trader', 'Far end of the lane, past the barrels. You cannot miss it.') },
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }
    if (nightlight === 'started' && !getFlag(state, 'laneLanternsLit')) {
      // Hand-built opening, not an idle block: the standing greeting rides on the node text like the fresh and nightlight-done nodes.
      return node('Oswin the Trader', '“Dawn put your lanterns out. The night order stands — walk the round again after sundown.”' + standingGreeting(state, 'oswin'), [
        { label: 'Where was the post again?', next: () => node('Oswin the Trader', 'Far end of the lane, past the barrels. You cannot miss it.') },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }
    if (nightlight === 'walked') {
      // Hand-built opening, not an idle block: the standing greeting rides on the node text like the fresh and nightlight-done nodes.
      return node('Oswin the Trader', '“You walked the round and the lane is lit. A deal is a deal.”' + standingGreeting(state, 'oswin'), [
        nightLightSettleChoice(state),
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        end('Leave')
      ]);
    }
    if (nightlight === 'done') {
      return node('Oswin the Trader', `The night trade is good this week. You made it good.${standingGreeting(state, 'oswin')}`, [
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        ...debtChoices(state),
        ...idleChoices(oswinIdle(state, idleRng(state, 'oswin'), ctx.phase), 'Oswin the Trader', true),
        end('Leave')
      ]);
    }
    if (nightLightUnlocked(state)) {
      return node('Oswin the Trader', 'Oswin looks past you at the glowing lane and smiles. “There it is. A lit lane is a trading lane. I have work for someone who can keep it lit.”', [
        {
          label: 'What kind of work?',
          do: () => startNightLight(state),
          next: () => node('Oswin the Trader', '“Walk my lamp round after sundown. Light the lane lanterns, then come back and tell me it is done. Six coins, and the Market remembers.”')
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
          ? [{ label: 'Anything else need doing?', next: () => node('Oswin the Trader', '“Now that the lane is lit, yes. Come back when you want the night round.”') }]
          : [])
      ];
      // The idle small-talk block lives here too, not only on the default node:
      // the lantern quest is most players' first Oswin errand, and after it is
      // done this branch is the one they keep returning to, so the block would
      // otherwise be offered only to a player who has never helped him.
      choices.push(...idleChoices(oswinIdle(state, idleRng(state, 'oswin'), ctx.phase), 'Oswin the Trader', true));
      choices.push(end('Leave'));
      // Hand-built opening, not an idle block: the standing greeting rides on the node text like the fresh and nightlight-done nodes.
      return node(
        'Oswin the Trader',
        state.perks.oswin_debt
          ? 'There you are. My ledger still has your name in it. One favour, whenever I ask.' + standingGreeting(state, 'oswin')
          : 'Paid in full. Mara’s lanterns and my purse both thank you.' + standingGreeting(state, 'oswin'),
        choices
      );
    }

    return node(
      'Oswin the Trader',
      mem.talks > 0
        ? `Still browsing? Everything is for sale twice over.${standingGreeting(state, 'oswin')}`
        : `Stall is open. Everything worth having is worth haggling for.${standingGreeting(state, 'oswin')}`,
      [
        { label: 'Do you have lantern oil?', next: () => node('Oswin the Trader', 'Always. Bring Mara’s name and I will even be polite about the price.') },
        { label: 'Ask about Halden.', next: () => node('Oswin the Trader', haldenReply(state)) },
        ...ledgerQuestion(state, 'Oswin the Trader', 'ledger_clue_pledge'),
        { label: 'What do you sell?', next: () => oswinSellNode(state) },
        ...markerChoice(state),
        ...favourChoice(state),
        // The idle small-talk block: the same live-fact-ordered opening the unit
        // tests pin, with the five topic choices Oswin will remember. The
        // greeting stays hand-built here, like Halden's and Pip's: the opening
        // of Oswin's talk is pinned behaviour, and the block only needs to be
        // offered, not to own the first word.
        ...idleChoices(oswinIdle(state, idleRng(state, 'oswin'), ctx.phase), 'Oswin the Trader', true),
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
    const mem = memoryFor(state, 'pip');

    if (status === 'watched') {
      return node('Pip', 'Well? Did you see it? Did you stand on the wall when they lit?', [
        {
          label: 'I did. The whole plaza went gold.',
          do: () => ({ ...tellPipAboutLanterns(state), topic: 'lanterns_seen', opinion: 2 }),
          next: () => node('Pip', 'I knew it. Nobody ever goes and looks. Here — take my ribbon. It is the only thing I have that is worth anything.')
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
          next: () => node('Pip', 'A note. For Mara, by the fountain. Folded square, round handwriting, very important. Take it south and hand it over — and come back and tell me exactly how she took it.')
        });
      }
      if (noteStatus === 'note_carried') {
        noteChoices.push({
          label: 'About the note for Mara.',
          next: () => node('Pip', 'Folded square, round handwriting, fountain. You cannot miss her, and do not open it — that part is not for you.')
        });
      }
      if (noteStatus === 'delivered') {
        noteChoices.push({
          label: 'Mara has your note.',
          do: () => ({ ...finishPipnote(state), topic: 'pip_note_done', opinion: 2 }),
          next: () => node('Pip', 'I KNEW it. She laughed, did she? Read it twice? A day early, perfectly on time. Pip’s secrets are safe and Mara is insufferable, and both of those are exactly as planned.')
        });
      }
      return node('Pip', `${idle.node.text}${standingGreeting(state, 'pip')}`, [
        ...noteChoices,
        { label: 'Who lights them?', next: () => node('Pip', 'Mara. Every evening, exact as a bell. She will not let anyone else touch the wicks.') },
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
      return node('Pip', 'You have to be on the wall when the sky turns. Not before, not after.', [
        { label: 'Why the wall?', next: () => node('Pip', 'Because from the wall you see all four lanterns light at once. From down here you only see one.') },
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
          next: () => node('Pip', 'They all light at once. If you stood on the north wall when the sky turns, you would see it properly. Will you?', [
            { label: 'I will go and look.', end: true },
            { label: 'That sounds like a lot of stairs.', next: () => node('Pip', 'It is only a few. Please?') }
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

    const refused = refusalNode(state, 'halden', 'Halden the Guard',
      'Halden plants his spear and does not move aside. “Not you.”',
      ctx?.clock ?? null);
    if (refused) return refused;

    if (status === 'found' && hasItem(state, 'brass_key')) {
      return node('Halden the Guard', 'That is my key. Where — never mind. Hand it here.', [
        {
          label: 'Here it is.',
          do: () => ({ ...returnKey(state), topic: 'key_returned', opinion: 2 }),
          next: () => node('Halden the Guard', 'You are a better finder than I am a keeper. If Oswin gives you trouble, tell him I said you are square with the watch.')
        },
        { label: 'What is it worth to you?', next: () => node('Halden the Guard', 'A guard’s goodwill. Which is worth more than it sounds.', [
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
          next: () => node('Halden the Guard', 'No one, now. You found my key and brought it back — that is the only key to the gate, and it stays at my belt. But the Watch remembers what you carried it through. If Oswin has been weighing your debt or owing you a favour, that is yours to call in, not mine.', [...markerChoice(state), ...favourChoice(state)])
        },
        tollChoice(state)
      ];
      if (tally === 'none' && tallyUnlocked(state)) {
        choices.push({
          label: 'Anything else need doing?',
          do: () => startTally(state),
          next: () => node('Halden the Guard', '“The open gate wants a count. Walk out through it and back, and I will pay for the tally. Two coins, and the Watch remembers.”')
        });
      }
      if (tally === 'started') {
        choices.push({
          label: 'About the gate tally.',
          next: () => node('Halden the Guard', 'Walk out through the gate and back. I will be here with the coin.')
        });
      }
      if (tally === 'walked') {
        choices.push({
          label: 'The tally is walked.',
          do: () => finishTally(state),
          next: () => node('Halden the Guard', questStatus(state, 'tally') === 'done'
            ? '“Counted and logged. The Watch stands easier.”'
            : '“Not yet. Walk it first.”')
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
      return node('Halden the Guard', 'Any luck? I dropped it this morning, on my rounds. South-east, by the crates.', [
        { label: 'Why not search yourself?', next: () => node('Halden the Guard', 'Because I am standing here guarding. That is the whole job.') },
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
          next: () => node('Halden the Guard', 'The brass gate key. Dropped it somewhere on my rounds this morning. Find it and I will owe you.', [
            { label: 'I will look.', end: true },
            { label: 'Have you checked by the crates?', next: () => node('Halden the Guard', 'South-east crates. That is the last place I remember having it.') }
          ])
        },
        { label: 'Tell me about the plaza.', next: () => node('Halden the Guard', 'Walls are for keeping the weather out. Mostly. The rest they keep out too.') },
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

  if (status === 'none') {
    return {
      label: 'Ask about the gate toll.',
      next: () => node(
        'Halden the Guard',
        'Oswin has not paid the gate toll in three weeks. Fetch the money, or talk me into letting it go. Your choice.',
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
      next: () => node('Halden the Guard', 'Counted and logged. The Watch remembers who squares up.')
    };
  }

  if (status === 'waived') {
    return {
      label: 'Tell Halden the toll is settled.',
      do: () => ({ ...finishToll(state), topic: 'toll_settled', opinion: 0 }),
      next: () => node('Halden the Guard', hasPerk(state, 'oswin_favour')
        ? 'Waived and witnessed. You are collecting favours like a trader. Be careful whose.'
        : 'Waived and witnessed. You collected a favour like a trader — be careful whose.')
    };
  }

  return {
    label: 'About the toll.',
    next: () => node(
      'Halden the Guard',
      'The toll is settled. Do not expect me to forget which way you settled it.'
    )
  };
}

/** The actual decision: pay the Watch or side with the Market. */
function tollOptionsNode(state) {
  return node(
    'Halden the Guard',
    `The toll. ${TOLL_COST} coins, or a good reason why not.`,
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
        next: () => node('Halden the Guard', '...Fine. Put it on my conscience, not my ledger. Do not make me regret it.')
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
export const KEY_NOTE_STARTED = 'Halden’s key will be in the grass. Small brass things always are.';
export const KEY_NOTE_FOUND = 'Halden’s key is off the grass now — carry it to his post and he will open the gate.';
export const KEY_NOTE_DONE = 'Halden has his key back and the gate stands open. The lane comes and goes through it.';

/**
 * The key note Sable gives before the terrace is seen, read defensively: a
 * throwing getter or a non-object state reads as untouched (''), and only the
 * exact 'found' / 'done' steps replace the started sentence. Any other
 * non-empty value (junk, an unknown step) keeps the old "she knows" behaviour.
 */
function sableKeyNote(state) {
  let status;
  try {
    if (!state || typeof state !== 'object') return '';
    const quests = state.quests;
    if (!quests || typeof quests !== 'object') return '';
    status = quests.key;
  } catch (e) {
    return '';
  }
  if (status == null || status === '' || status === 'none') return '';
  if (status === 'found') return KEY_NOTE_FOUND;
  if (status === 'done') return KEY_NOTE_DONE;
  return KEY_NOTE_STARTED;
}

const sable = {
  id: 'sable',
  name: 'Sable the Cartographer',
  talk(state, ctx) {
    const mem = memoryFor(state, 'sable');
    const hasSeenTerrace = seenTerrace(state);
    // Round 241: Sable's pre-terrace note about Halden's key was a fixed
    // "it will be in the grass" line, said even when the key was already off
    // the grass or back with Halden. The note now follows the key errand the
    // same way Sable's terrace reaction does (round 240), read through a
    // guarded helper so a hostile quests table reads as untouched.
    const keyNote = sableKeyNote(state);
    const knowsKey = keyNote !== '';
    let knowsLanterns = false;
    try { knowsLanterns = questStatus(state, 'lanterns') !== 'none'; } catch (e) { knowsLanterns = false; }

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
        next: () => node('Sable the Cartographer', 'Sable sets her pen down. “You have been up on the terrace. Then you can do something no one else here has: watch the plaza at dawn, at day, at dusk and at night, and come back and tell me what changed. Four readings, and I will draw the fourth map from them.”', [
          {
            label: 'I will watch them.',
            do: () => startMaps(state),
            next: () => node('Sable the Cartographer', '“Then go up at each hour. Dawn is the one you will have to wait for — the sky has to come up while you are watching it, or it does not count.”')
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
            ? '“Dawn, day, dusk, night — and you saw the difference. Here. Two coins and the Keepers’ thanks. The fourth map is yours as much as mine.”'
            : '“Not yet. Watch the plaza through every reading first.”')
        });
      }
      // `joinList` so Sable names the owed readings the same way the terrace
      // hint, the recording toast and the journal do: "day, dusk, night and
      // dawn", not a bare comma list. A player who reads the journal and then
      // hears Sable should not have to work out whether the two lists match.
      const owedLine = owed.length
        ? `“You still owe me the ${joinList(owed)} reading${owed.length === 1 ? '' : 's'}. Watch it from the terrace and bring it back.”`
        : '“You have all four readings. Come down and tell me what changed between them.”';
      mapChoices.push({
        label: 'About the fourth map.',
        next: () => node('Sable the Cartographer', owedLine)
      });
    } else if (mapStatus === 'drawn') {
      mapChoices.push({
        label: 'I have all four readings.',
        do: () => finishMaps(state),
        next: () => node('Sable the Cartographer', questStatus(state, 'maps') === 'done'
          ? '“Dawn, day, dusk, night — and you saw the difference. Here. Two coins and the Keepers’ thanks. The fourth map is yours as much as mine.”'
          : '“Not yet. Watch the plaza through every reading first.”')
      });
    } else if (mapStatus === 'done') {
      mapChoices.push({
        label: 'How is the fourth map coming?',
        next: () => node('Sable the Cartographer', '“Better than the last three. You watched the light change; most people only look at it.”')
      });
    }

    if (knowsKey || knowsLanterns) {
      const notes = [];
      if (knowsLanterns) notes.push('Mara’s lantern is the north one. You can see the whole ring from up on the terrace.');
      if (knowsKey) notes.push(keyNote);
      const opening = hasSeenTerrace
        ? mem.talks > 0
          ? `You again. Back up here, are you? You have the whole ring in your head now.${standingGreeting(state, 'sable')}`
          : `So you made it up here. Now the whole ring is yours, and your errands read differently from this height.${standingGreeting(state, 'sable')}`
        : `You have been busy. ${notes[0]}${standingGreeting(state, 'sable')}`;
      return node(
        'Sable the Cartographer',
        opening,
        [
          ...reactionChoices,
          ...mapChoices,
          ...idleChoices(sableIdle(state, idleRng(state, 'sable'), ctx.phase), 'Sable the Cartographer'),
          ...(notes.length > 1 ? [{ label: 'What did you say about the key?', next: () => node('Sable the Cartographer', notes[1]) }] : []),
          { label: 'How do I get up on the terrace?', next: () => node('Sable the Cartographer', 'Ramp in the middle of the terrace wall, on the plaza side. Steep, but the view is worth the climb.') },
          { label: 'Show me what you are drawing.', next: () => node('Sable the Cartographer', 'The plaza, four times over. One for each hour the light changes. The dusk sheet is the one I keep redrawing.') },
          end('Leave')
        ]
      );
    }

    if (hasSeenTerrace) {
      const opening = mem.talks > 0
        ? `You again. Back up here, are you? You have the whole ring in your head now.${standingGreeting(state, 'sable')}`
        : `So you made it up here. Now the whole ring is yours: all four lanterns, the gate, the lane beyond.${standingGreeting(state, 'sable')}`;
      return node(
        'Sable the Cartographer',
        opening,
        [
          ...reactionChoices,
          ...mapChoices,
          ...idleChoices(sableIdle(state, idleRng(state, 'sable'), ctx.phase), 'Sable the Cartographer'),
          {
            label: 'Why four maps?',
            do: () => ({ topic: 'maps', opinion: 1 }),
            next: () => node('Sable the Cartographer', 'Because the plaza is not the same place at dawn, at noon, at dusk and at night. The lanterns redraw it every evening.', [
              { label: 'Where can I see all of it at once?', next: () => node('Sable the Cartographer', 'The north terrace. Climb the ramp in the middle of the terrace wall, from the plaza side, and you will see all four lanterns together when they light.') },
              { label: 'Which hour do you like best?', next: () => node('Sable the Cartographer', 'Dusk. Always dusk. Everything goes gold for about a minute and then it is over.') }
            ])
          },
          { label: 'What do you know about the people here?', next: () => node('Sable the Cartographer', 'Mara keeps the light. Halden keeps the gate. Oswin keeps accounts of everyone. Pip keeps secrets badly.') },
          end('Leave')
        ]
      );
    }

    return node(
      'Sable the Cartographer',
      mem.talks > 0
        ? `You again. Still no map of your own, I notice.${standingGreeting(state, 'sable')}`
        : `Mind the ink. This is the fourth map of this plaza I have drawn, and the only one that is right.${standingGreeting(state, 'sable')}`,
      [
        ...mapChoices,
        ...idleChoices(sableIdle(state, idleRng(state, 'sable'), ctx.phase), 'Sable the Cartographer'),
        {
          label: 'Why four maps?',
          do: () => ({ topic: 'maps', opinion: 1 }),
          next: () => node('Sable the Cartographer', 'Because the plaza is not the same place at dawn, at noon, at dusk and at night. The lanterns redraw it every evening.', [
            { label: 'Where can I see all of it at once?', next: () => node('Sable the Cartographer', 'The north terrace. Climb the ramp in the middle of the terrace wall, from the plaza side, and you will see all four lanterns together when they light.') },
            { label: 'Which hour do you like best?', next: () => node('Sable the Cartographer', 'Dusk. Always dusk. Everything goes gold for about a minute and then it is over.') }
          ])
        },
        { label: 'What do you know about the people here?', next: () => node('Sable the Cartographer', 'Mara keeps the light. Halden keeps the gate. Oswin keeps accounts of everyone. Pip keeps secrets badly.') },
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
    return node('Wren the Toll Clerk', 'Wren turns the cord over once and gives it back. “Not today.”');
  }
  if (questStatus(state, 'ledger') === 'none' && ledgerUnlocked(state, tier)) {
    return node(
      'Wren the Toll Clerk',
      'Wren knots the cord through her ledger and speaks your name to the stallholders, one by one. “There. The Market knows you now — which is more than I can say for my own book. My toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here suddenly cannot remember their own name.”',
      [
        {
          label: 'I could look for it.',
          do: () => startLedger(state, npcTier(state, 'wren').id),
          next: () => node('Wren the Toll Clerk', '“Then look. I want the ledger and I want the name of whoever took it.”')
        },
        end('Leave')
      ]
    );
  }
  return node(
    'Wren the Toll Clerk',
    'Wren tucks the cord into her book. “The Market will hear your name from me. That is worth more than a coin and less than a promise — spend it well.”'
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

// The three letters, each in its owner's voice. Cob's barrel letter moves like
// something heavy and unwilling; Oswin's pledge letter is the closest he comes
// to stillness; Cob's pattern letter is the one where he names the signal.
const CLUE_LINES = {
  ledger_clue_barrel: 'Cob glances at the far wall. "Barrels. Far wall. Someone moved them Tuesday night — heavy, awkward, like they did not want to be seen."',
  ledger_clue_pledge: 'Oswin goes very still. "The pledge is Oswin\'s own ink. A quarter, entered in advance, to keep the gate lit. Whoever holds the ledger holds my name."',
  ledger_clue_pattern: 'Cob spits. "Every trader here suddenly cannot remember their own name. All of them. At once. That is not coincidence, that is a signal."'
};
const clueLine = (clueId) => CLUE_LINES[clueId] || '';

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
    next: () => node(speaker, clueCount(state) >= 3 ? allCluesLine(state) : clueLine(clueId))
  }];
}

// Wren keeps the toll ledger in the market lane. She is the faction gate: her
// quest is refused below Warm Market standing, which makes the reputation built
// in the plaza the thing that opens the lane's story.
const wren = {
  id: 'wren',
  name: 'Wren the Toll Clerk',
  talk(state, ctx) {
    const mem = memoryFor(state, 'wren');
    const tier = npcTier(state, 'wren').id;
    const status = questStatus(state, 'ledger');
    const greeting = standingGreeting(state, 'wren');
    const unlocked = ledgerUnlocked(state, tier);

    if (status === 'none') {
      if (!unlocked) {
        return node(
          'Wren the Toll Clerk',
          `Wren does not look up from her book. “Market business is for people the Market trusts. Come back when it does.”${greeting}`,
          [
            { label: 'What would earn that trust?', next: () => node('Wren the Toll Clerk', 'Dues paid. Promises kept. Oswin at his stall with his accounts in order. It is not complicated, it is just slow.') },
            // The refusal used to be one dead-end question. A second, substantive
            // reply gives a new player something to go on: what the gate is for,
            // which is the lane's whole reason to exist and the thing her book funds.
            { label: 'What does the Market trust rest on?', next: () => node('Wren the Toll Clerk', 'Wren finally looks up. “Toll paid on time. Every purse in the lane enters a column. Trust is just a book that has not been cheated yet.”') },
            ...vouchChoice(state),
            end('Leave')
          ]
        );
      }
      // Arriving with the dues already settled reads differently from arriving on
      // good standing, and she is the person whose book that fact lives in.
      const opening = duesSettleTheBook(state)
        ? `Wren taps her book, where Oswin’s dues are now entered. “Your doing, that. So I will ask you: my toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here suddenly cannot remember their own name.”${greeting}`
        : `Wren runs a finger down a column of numbers. “My toll ledger is missing. A quarter of the lane’s takings, gone, and every trader here suddenly cannot remember their own name.”${greeting}`;
      return node(
        'Wren the Toll Clerk',
        mem.talks > 0
          ? `Wren marks her page. “Back again. Still nobody has owned up.”${greeting}`
          : opening,
        [
          {
            label: 'I could look for it.',
            do: () => startLedger(state, tier),
            next: () => node('Wren the Toll Clerk', '“Then look. I want the ledger and I want the name of whoever took it.”')
          },
          { label: 'That sounds like your problem.', next: () => node('Wren the Toll Clerk', '“It is everybody’s problem. The toll is how the gate stays lit and the gate is how the lane stays open.”') },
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
        letters > 0
          ? `“You have ${letters} letter${letters === 1 ? '' : 's'} already. The lane knew before I said a word — ask the people who did not want the quarter found.”`
          : '“The ledger is somewhere in this lane. Nobody here admits to anything, but nobody here is a good liar either.”',
        [
          {
            label: 'Any idea who took it?',
            do: () => hearLedgerRumour(state),
            next: () => node('Wren the Toll Clerk', 'Wren lowers her voice. “The quarter is in the ledgers by the barrels. Ask yourself who would want the page with the arrears on it. Then look behind a barrel.”')
          },
          // The deduction half of the ledger quest: Wren names the two traders
          // who hold letters and leaves the rumour as the shortcut. She says it
          // in one breath so the player knows the question exists before
          // wandering the lane; the letters themselves are gathered elsewhere.
          { label: 'How would I find it without being told?', next: () => node('Wren the Toll Clerk', 'Ask around. Cob knows the barrels, Oswin knows who would sign a quarter away. Three letters, one name — or do not bother, and I will tell you where to look.') },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (status === 'booked') {
      return node(
        'Wren the Toll Clerk',
        '“Behind the barrels by the far wall. Go and look, and do not touch anything else.”',
        [
          { label: 'Where was it again?', next: () => node('Wren the Toll Clerk', 'Wren sighs and points. “Barrels. Far wall. Do not make me say it twice.”') },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (status === 'recovered') {
      return node(
        'Wren the Toll Clerk',
        'You set the toll ledger on the stall. Wren opens it and finds the page she has been looking for. “Now. Whose name do I write?”',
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
        'Wren closes the ledger and rubs her eyes. “One thing settled, one thing not. The lane is three weeks behind to Mara in the plaza, and she will not come north to ask.”',
        [
          {
            label: 'I could carry it to her.',
            do: () => startArrears(state),
            next: () => node('Wren the Toll Clerk', 'She weighs a canvas pouch in one hand and sets it on the counter. “Count it if you like. Do not lose it. Go out the gate, south past the fountain, and give it to Mara herself.”')
          },
          { label: 'Why not send it with someone?', next: () => node('Wren the Toll Clerk', '“Because whoever carries it has to look Mara in the eye and explain why it is late. Nobody here will do that.”') },
          ...vouchChoice(state),
          end('Leave')
        ]
      );
    }

    if (arrears === 'started') {
      return node(
        'Wren the Toll Clerk',
        '“Still carrying it? Mara is south, past the gate and across the plaza. The fountain. You cannot miss her.”',
        [ ...vouchChoice(state), end('Leave') ]
      );
    }

    if (arrears === 'delivered') {
      const receipt = hasItem(state, 'keeper_receipt');
      const note = hasItem(state, 'keeper_note');
      return node(
        'Wren the Toll Clerk',
        receipt
          ? 'Wren reads Mara’s mark twice. “Paid in full. She signed it herself.” She sounds more relieved than pleased.'
          : note
            ? 'Wren reads Mara’s note and her jaw tightens. “Forgiven. So the books stay short and the Watch will want to know why.”'
            : '“You came back without anything from Mara. Go and see her before you come to me.”',
        [
          ...(receipt || note ? [{
            label: `Hand over Mara’s ${receipt ? 'receipt' : 'note'}. (${ARREARS_REWARD} coins)`,
            do: () => finishArrears(state),
            next: () => node('Wren the Toll Clerk', receipt
              ? '“Then the lane is square. Take this for the walk — and for not making me do it.”'
              : '“Then I will write it up as forgiven, and let the Watch make of it what they will. Take this.”')
          }] : []),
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
// (round 206). He has no quest of his own; his idle block is offered here so
// talking to him does something. The node opens on the same live state as his
// idle module would, with the cobIdle choices wrapped through idleChoices.
const cob = {
  id: 'cob',
  name: 'Cob the Lane Porter',
  talk(state, ctx) {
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