// NPC-to-NPC conversation. Two NPCs who are near each other strike up a short
// exchange; the player can walk up and overhear it.
//
// This is deliberately deterministic: the same (state, pair, topic index)
// always yields the same lines. That keeps it testable without a browser and
// makes saves reproducible, instead of sprinkling Math.random through the sim.
//
// Outcomes are checked before quest progress in scriptKeyFor: the ledger and
// arrears quests are the game's conscience quests, and a choice the world
// never mentions reads as unremembered, so the cast speaks of the result
// (which the exchange's job is to tell the player what their choice MEANS)
// before the in-progress stages that lead up to it.

import { questStatus } from './state.js';
import { drawnCount, allReadingsSeen } from './fourthmap.js';

export const AMBIENT_RANGE = 4.5;
export const AMBIENT_CHANCE = 0.35;

// Who will talk to whom. Order matters only for determinism.
const PAIRS = [
  ['mara', 'halden'],
  ['oswin', 'pip'],
  ['mara', 'sable'],
  ['halden', 'oswin'],
  ['pip', 'sable'],
  // The lane pair (round 206): Wren kept no company before Cob moved to the
  // ledger, so she was in no pair and could never be overheard.
  ['wren', 'cob']
];

/**
 * The line bank. Each entry is (speaker index, text) with the pair's ids
 * supplied by the caller, so the same script works for any two NPCs.
 */
const SCRIPTS = {
  arrears_paid: [
    ['a', 'The pouch reached Mara. The lane’s books balance at last.'],
    ['b', 'Every coin of it. Not a copper short, they say.'],
    ['a', 'Then the shortfall the Watch was asking about is closed.']
  ],
  arrears_forgiven: [
    ['a', 'Mara wrote the debt off. A keeper’s note changed hands, did you hear?'],
    ['b', 'I heard. The Watch will have their own question about that shortfall.'],
    ['a', 'Some debts are paid in ink, not coin.']
  ],
  // Round 231: the two in-flight steps, so the passers-by talk about the lane's
  // own debt while it is being walked rather than after it is old news.
  arrears_started: [
    ['a', 'The lane’s arrears pouch went south with the newcomer. Three weeks of it, in one bag.'],
    ['b', 'Mara signs for it at the fountain, or nobody does.'],
    ['a', 'Either way, the column will finally have an ending.']
  ],
  arrears_delivered: [
    ['a', 'Mara has signed for the arrears. Her mark is going back north to Wren.'],
    ['b', 'So the column closes, and the lane owes nobody but itself.'],
    ['a', 'For a week, maybe. Then the book starts again.']
  ],
  ledger_named: [
    ['a', 'The newcomer named the trader to Wren. The Watch is pleased.'],
    ['b', 'Pleased, and the Market side is poorer for it.'],
    ['a', 'Honesty and good standing rarely share a purse.']
  ],
  ledger_covered: [
    ['a', 'The newcomer covered for the trader. Oswin’s favour was earned by it, they say.'],
    ['b', 'A dear word, that. The Watch’s book is one line thinner for it.'],
    ['a', 'Some covers cost more than the debt they hide.']
  ],
  ledger_recovered: [
    ['a', 'The ledger was found behind the barrel, then. A name is on a page of it.'],
    ['b', 'The quarter is being asked about. Somebody will have to answer for it.'],
    ['a', 'Somebody always does.']
  ],
  toll_collected: [
    ['a', 'Halden says the toll is paid at last.'],
    ['b', 'Paid by someone. Not by the man who owed it, I hear.'],
    ['a', 'That is between the Watch and Oswin’s purse.']
  ],
  toll_waived: [
    ['a', 'The toll was waived, then. On whose word?'],
    ['b', 'On a good word. You could stand to hear one now and then.'],
    ['a', 'Words are cheap. Ledgers are not.']
  ],
  toll_done: [
    ['a', 'The toll business is settled. Finally.'],
    ['b', 'Settled the way you wanted it settled, you mean.']
  ],
  // Round 232: while the toll is in flight the lane has something newer to
  // say than the returned key or the lanterns. The started lines name the
  // errand and claim no outcome -- who pays is still the player's call.
  toll_started: [
    ['a', 'Halden has put the gate toll to the newcomer, I hear.'],
    ['b', 'Three weeks of it, and Oswin counting the coins twice.'],
    ['a', 'Somebody pays, and it will not be the man who owes it.']
  ],
  oswin_debt: [
    ['a', 'Oswin still has that promise in his ledger.'],
    ['b', 'He never lets one go. Somebody should tell the newcomer.'],
    ['a', 'Somebody just did.']
  ],
  oswin_favour: [
    ['a', 'Oswin owes a favour now. That is rarer than a dry night.'],
    ['b', 'Mark it. He will not forget it, and neither will I.']
  ],
  lanterns_done: [
    ['a', 'The north lantern has not guttered once since it was filled.'],
    ['b', 'One flask. That is all it ever needed.'],
    ['a', 'It needed someone to carry it.']
  ],
  lanterns_pending: [
    ['a', 'The north lantern is still low.'],
    ['b', 'I know. I am not the one who can fix it.'],
    ['a', 'Someone will. Someone always does.']
  ],
  key_done: [
    ['a', 'The gate key turned up, then.'],
    ['b', 'In the grass, of all places. Where else would it be?'],
    ['a', 'Where else.']
  ],
  // Round 245: the key errand has two steps before it is done, and until now
  // the pair had nothing to say about either -- a player who had just been
  // sent to look for Halden's key, or who was carrying it back, heard the
  // generic weather lines as if the errand did not exist. Each step gets its
  // own exchange so the gossip never claims more than the state it is in:
  // key_started has the key still lost, key_found has it off the grass but
  // not yet in Halden's hand, and neither says the gate is open.
  key_started: [
    ['a', 'Halden’s gate key is still missing, I hear.'],
    ['b', 'He lost it on his own rounds. That is the whole story.'],
    ['a', 'Then someone will have to find it for him.']
  ],
  key_found: [
    ['a', 'Someone has found Halden’s key, by the sound of it.'],
    ['b', 'Found is not returned. It is still shut until he has it in his hand.'],
    ['a', 'Then it is only half done.']
  ],
  // The lane's bunting lanterns are the player's to light, so the cast should
  // notice whether somebody walked the round. Both lines have to exist: a
  // comment only on the lit lane would let the dark lane go unremarked, and the
  // dark lane is the state the player is meant to fix.
  lane_lit: [
    ['a', 'Sky is turning and the bunting is already burning.'],
    ['b', 'I never tire of that minute.'],
    ['a', 'Somebody walked the round. That is all it ever took.']
  ],
  lane_dark: [
    ['a', 'The lane lanterns are still dark.'],
    ['b', 'Then go and light them, or stop complaining about the dark.'],
    ['a', 'Somebody has to be first.']
  ],
  // The wick round (round 221): the plaza lanterns Wren's wick route tends are
  // trimmed and burn steady through dusk and night. These lines are about the
  // PLAZA lamps only. They must never mention the lane as lit, because this
  // script is chosen only when the lane flag is clear, and the lamp glow the
  // dialogue describes is the same `wickGlow` effect the player actually sees
  // on the plaza lamps at night.
  wicks_trimmed: [
    ['a', 'The plaza lamps are burning steady tonight.'],
    ['b', 'Somebody trimmed the wicks and checked every flame.'],
    ['a', 'The square looks better for it. It was gloomy without.']
  ],
  // The lane hand-over, for the pair that actually works the lane (round 206 —
  // Wren and Cob). A toll clerk and a porter talk gate and lanterns because
  // those are the two things their shift is made of.
  shift_change: [
    ['a', 'I will take the gate torch; you mind the ledger.'],
    ['b', 'The Watch changes at midnight. Do not let them catch you nodding.'],
    ['a', 'The Watch changes at midnight is why I nod.']
  ],
  // Sable's fourth-map errand (round 225): the terrace readings are a day-time
  // topic, because dusk and night are already taken by the lane lines above.
  // The owed script is shared by every partial state, so it says sheets are
  // missing without naming one: the missing set changes from player to player
  // and the line has to stay true for all of them.
  maps_owed: [
    ['a', 'The newcomer has been up on the terrace, watching the light.'],
    ['b', 'Watching, and still short of what Sable asked them to see.'],
    ['a', 'Some sheets are in hand. Not all of them yet.']
  ],
  maps_hand: [
    ['a', 'All four readings are in hand now, they say.'],
    ['b', 'Then they are taking them down to Sable at her table.'],
    ['a', 'She will want to hear what changed between the four.']
  ],
  maps_done: [
    ['a', 'Sable has drawn the fourth map from the newcomer’s eyes.'],
    ['b', 'Four readings, one sheet. I did not think she would finish it.'],
    ['a', 'She finished it the day somebody looked for her.']
  ],
  // The last four quests the cast had never gossiped about (round 226): Pip's
  // note, the lantern favour that opens it, Halden's gate tally and Oswin's
  // night order. Like the map scripts they are day-time talk, chosen below the
  // dusk and night lane lines. Only the done state is scripted: each is the
  // closing line of a small errand, and an in-progress script for a chore with
  // no visible world change (a walk the watch only counts) would be guessing
  // at what the pair could see.
  pipnote_done: [
    ['a', 'The note reached Mara by the fountain. She read it twice, laughing.'],
    ['b', 'And the newcomer carried her laughter back to Pip, I hear.'],
    ['a', 'Pip has not stopped smiling since. Two coins well spent.']
  ],
  cheer_done: [
    ['a', 'Pip’s favour is done. The newcomer watched the lanterns light from the north wall.'],
    ['b', 'At dusk, when the ring comes on. That is the minute Pip wanted told.'],
    ['a', 'The green ribbon was on their sleeve after. Pip gives nothing lightly.']
  ],
  tally_done: [
    ['a', 'Halden has his gate count. The newcomer walked out and back.'],
    ['b', 'A walk the watch can point to is worth more than a promise.'],
    ['a', 'Halden counted two coins into their hand without a grumble. Almost.']
  ],
  nightlight_done: [
    ['a', 'Oswin’s lamp round is walked. The lane lanterns burn over the market.'],
    ['b', 'He paid for the light, then. That is rarer than a dry night.'],
    ['a', 'Rare enough he will remember who walked it.']
  ],
  // Round 284: Wren's dawn round, the last chore and the last errand in the
  // lane. Done-only like the other errands with no visible world change: the
  // pair hear of the walk after it happens, not while the lane is still quiet.
  lanewake_done: [
    ['a', 'Wren’s dawn round is walked. The newcomer watched the lane open, shutter by shutter.'],
    ['b', 'At first light, before the rest of us were up. The stalls were open on time, I hear.'],
    ['a', 'Two coins for it, and Wren has stopped frowning at the books.']
  ],
  // Round 286: Cob's porter round, the last small errand in the lane. Done-only
  // like the lane wake: the pair hear of the count after it is handed in, and
  // the lines name the crates so the porter's own work is what is being talked
  // about, not a repeat of Wren's dawn.
  porterround_done: [
    ['a', 'Cob’s crate round is walked. The newcomer counted every stack down the lane.'],
    ['b', 'On the first day after a dawn, no less. He stacked them himself, and they were all still standing.'],
    ['a', 'Two coins from the Watch for it, and Cob has stopped carrying the tally in his head alone.']
  ],
  // Round 268: the lane's middle bunting hangs square now that Oswin's rope
  // strings it taut (the round-267 hitch, `laneBuntingHitched`). It is day-time
  // news, like the road beyond the gate: something the pair can see from the
  // plaza the morning after, and stale by dusk when the lamps are the story.
  // It sits above beyond_gate (a fresh repair is newer than rumour about the
  // road) and below every errand, so a chore in flight still owns the floor.
  bunting_taut: [
    ['a', 'The middle of the lane bunting hangs square at last. Somebody tied it up proper.'],
    ['b', 'A rope from Oswin’s stall, I would wager. He does not give rope away for nothing.'],
    ['a', 'Whoever it was, the pennants hang straight now instead of flapping at our heads. Small mercies.']
  ],
  // Round 288: a coin tossed into the fountain (round 287's one-time wish) is
  // the plaza's quietest event, and so day-time news: the pair can see it from
  // any bench in the square, and it is stale by dusk when the lamps are the
  // story. It is the least consequential rung on the ladder, so it sits below
  // bunting_taut (a repair matters more than a coin) and above the road, whose
  // rumour is older than both.
  fountain_coin: [
    ['a', 'There is a brass coin in the fountain. Somebody made a wish of it.'],
    ['b', 'Half the square would make that wish. The water keeps what it is given.'],
    ['a', 'Half the square made it with somebody else’s copper. Wishes are cheap; coins are not.']
  ],
  // Round 294: Wren's vouch (round 171, `laneVouched`) is day-time news like the
  // coin and the hitch: the toll clerk's word is a thing the lane hears about
  // before the plaza sees any change. It is the quietest rung of the three — a
  // word is less than a coin in a fountain and far less than a repaired strand —
  // so it sits below fountain_coin and above the road beyond the gate. The lines
  // claim only what the vouch does: the cord handed over, Wren's word, and the
  // Market's regard; no coins change hands and no rival is slighted.
  lane_vouched: [
    ['a', 'Wren spoke for the newcomer up and down the lane, I hear.'],
    ['b', 'She does not give her word cheaply. Somebody handed her the lane’s cord for it.'],
    ['a', 'Then the lane owes them a good word now, and Wren has put their name in the book.']
  ],
  // Round 234: what the pair fall back on once the lane has been walked and no
  // errand is news — the road beyond the gate. It is the shared ladder's own
  // day-time hum, so it is written for any pair: rumour, a dry answer, and a
  // shrug that treats the road as weather. Kept loose on purpose — these are
  // not claims about this plaza and stay true whatever the player has done to
  // it. Chosen only after the lane has been lit at least once (`laneEverLit`),
  // because before that there is nothing past the gate the pair could be
  // talking about, and the generic lines are the honest fallback.
  beyond_gate: [
    ['a', 'They say there are more lanes past the gate, if you walk far enough.'],
    ['b', 'And more gates, past those, each with a guard who thinks his is the only one.'],
    ['a', 'Let him. We have our own weather to worry about.']
  ],
  night: [
    ['a', 'Quiet tonight.'],
    ['b', 'Quiet is good. Quiet means the gate is holding.'],
    ['a', 'Quiet means nobody has noticed anything yet.']
  ],
  default: [
    ['a', 'Cold evening.'],
    ['b', 'Warmer than last week.'],
    ['a', 'Everything is warmer than last week.']
  ]
};

/**
 * True when the save remembers at least one lamp round. A hand-edited save can
 * carry a throwing getter for `flags`, and dialogue runs on the frame the
 * player clicks: a throw here would wedge the conversation, so a bad shape
 * reads as "never lit" and the ladder falls through to the generic lines.
 */
function laneEverLit(state) {
  try {
    return state?.flags?.laneEverLit === true;
  } catch {
    return false;
  }
}

/** True when the player has hitched the lane bunting taut, read defensively like laneEverLit. */
function laneBuntingHitched(state) {
  try {
    return state?.flags?.laneBuntingHitched === true;
  } catch {
    return false;
  }
}

/** True when a coin lies in the fountain from round 287's one-time wish, read defensively like laneEverLit. */
function fountainCoinTossed(state) {
  try {
    return state?.flags?.fountainWish === true;
  } catch {
    return false;
  }
}

/** True when Wren has vouched for the player (round 171's one-time flag), read defensively like laneEverLit. */
function laneVouched(state) {
  try {
    return state?.flags?.laneVouched === true;
  } catch {
    return false;
  }
}

/** Picks which script a pair should use, from world state and phase. */
export function scriptKeyFor(state, phase) {
  // Outcomes outrank quest progress and the toll ladder: the ledger and
  // arrears are the conscience quests, and what the cast says about the
  // player's choice is the exchange's job. Ordering inside them: arrears is
  // the later quest and its outcome (the lane's debt to Mara) is the
  // freshest talk, so it sits highest; within ledger, the settled outcome
  // (named/covered) outranks the in-hand drama (recovered).
  //
  // Note: both the toll waiver and covering the ledger grant oswin_favour,
  // and the ladder below returns oswin_favour before reaching the toll
  // keys. That is correct for the waiver path, but the covered-ledger lines
  // must be keyed off state.outcomes.ledger === 'cover' ONLY — never off
  // the perk — or the waiver walk would be the only way to hear them. With
  // an outcome set, these checks sit above the toll checks, so after cover
  // the cast tells the ledger story instead of waiver gossip.
  if (state.outcomes?.arrears === 'pay') return 'arrears_paid';
  if (state.outcomes?.arrears === 'forgive') return 'arrears_forgiven';
  // Round 231: the in-flight arrears steps sit between the settled outcomes and
  // the ledger keys -- a recorded outcome still outranks them, and the arrears
  // errand is the later, fresher news so it stays above the ledger's own
  // in-hand drama. Delivered outranks started: the mark coming back north is
  // the newer half of the same errand.
  if (questStatus(state, 'arrears') === 'delivered') return 'arrears_delivered';
  if (questStatus(state, 'arrears') === 'started') return 'arrears_started';
  if (state.outcomes?.ledger === 'name') return 'ledger_named';
  if (state.outcomes?.ledger === 'cover') return 'ledger_covered';
  if (questStatus(state, 'ledger') === 'recovered') return 'ledger_recovered';
  if (questStatus(state, 'toll') === 'collected') return 'toll_collected';
  if (questStatus(state, 'toll') === 'waived') return 'toll_waived';
  if (questStatus(state, 'toll') === 'done') return 'toll_done';
  // Round 232: the in-flight step sits below the two settled branches (the
  // row only carries one at a time) and above the perks: the errand the
  // newcomer was handed is fresher news than an old promise in Oswin's book.
  if (questStatus(state, 'toll') === 'started') return 'toll_started';
  if (state.perks?.oswin_debt) return 'oswin_debt';
  if (state.perks?.oswin_favour) return 'oswin_favour';
  // The trimmed plaza lamps (round 221) are noticed at dusk and night, the only
  // phases where the trim visibly glows (`wickGlow` in src/lamps.js scales the
  // lamp light only then; by day the trim is invisible and the day lines fall
  // through to the default). This sits ABOVE the lane lines so a trimmed plaza
  // is heard, but only when the lane flag is clear: `lane_lit` and `lane_dark`
  // must never be shadowed, because the lane is the player's own round and the
  // wicks_trimmed lines are about the plaza lamps, not the lane. A lit lane
  // therefore still gets lane_lit; an unlit lane still gets lane_dark at dusk
  // and the quiet-night lines at night.
  if ((phase === 'dusk' || phase === 'night')
    && state.flags?.wicksTrimmed === true
    && !state.flags?.laneLanternsLit) {
    return 'wicks_trimmed';
  }
  // Once there is actually something to see in the lane, the cast talks about
  // that instead of the generic sky. Dusk is when the round is walked, so a lit
  // lane is remarked on then; by full night an unlit lane has stopped being news
  // and the pair fall back to the quiet-night lines.
  if (phase === 'dusk') return state.flags?.laneLanternsLit ? 'lane_lit' : 'lane_dark';
  if (phase === 'night') return state.flags?.laneLanternsLit ? 'lane_lit' : 'night';
  // Sable's fourth-map errand (round 225) sits below the dusk and night lane
  // lines so the lane keeps precedence at those hours, and above the lantern
  // ladder so the errand is heard by day while it is still news. The done
  // outcome outranks the in-progress sheet states, and the sheet states only
  // appear once the errand is started: before that a player with no sheets and
  // no quest is not "owing" anything.
  if (questStatus(state, 'maps') === 'done') return 'maps_done';
  if (questStatus(state, 'maps') === 'started') {
    if (allReadingsSeen(state)) return 'maps_hand';
    if (drawnCount(state) >= 1) return 'maps_owed';
  }
  // The last four done outcomes (round 226). They sit directly below the map
  // block so the errand the player just finished is still the freshest talk
  // while the map errand is closed, and above the lantern ladder so a player
  // who has moved on to the late chores hears about them by day. Pip's note
  // outranks the cheer favour it follows, because it is the later errand and
  // its lines already name the ribbon.
  // Round 284: the lane wake is the last chore, so it outranks pipnote above
  // it and is the freshest thing the pair can talk about while it is closed.
  if (questStatus(state, 'porterRound') === 'done') return 'porterround_done';
  if (questStatus(state, 'laneWake') === 'done') return 'lanewake_done';
  if (questStatus(state, 'pipnote') === 'done') return 'pipnote_done';
  if (questStatus(state, 'cheer') === 'done') return 'cheer_done';
  if (questStatus(state, 'tally') === 'done') return 'tally_done';
  if (questStatus(state, 'nightlight') === 'done') return 'nightlight_done';
  if (questStatus(state, 'lanterns') === 'done') return 'lanterns_done';
  if (questStatus(state, 'lanterns') === 'started' || questStatus(state, 'lanterns') === 'oil_bought') return 'lanterns_pending';
  // Round 268: the hitched bunting is day-time news, so it sits directly above
  // the road beyond the gate and below every errand rung. A hostile flags
  // getter is read behind its own try/catch so the conversation never wedges.
  if (phase === 'day' && laneBuntingHitched(state)) return 'bunting_taut';
  // Round 288: the wished coin is day-time news, the quietest rung on the
  // ladder: below bunting_taut (a repair matters more than a coin) and above
  // the road, whose rumour is older than both. Only by day, like the hitch.
  if (phase === 'day' && fountainCoinTossed(state)) return 'fountain_coin';
  // Round 294: Wren's vouch is day-time news too, the quietest rung of the
  // three flag-keyed day lines: a spoken word outranks the road's old rumour
  // but not a coin in the fountain or a repair in the lane.
  if (phase === 'day' && laneVouched(state)) return 'lane_vouched';
  // Round 234: the road beyond the gate is the day-time fallback once the lane
  // has been walked at least once (`laneEverLit`, set by the lamp round). It
  // sits above the returned key because a lit lane is fresher news than the
  // key that opened it, and below every errand rung so a chore still has the
  // floor. An unlit lane keeps the old fallback, `default`.
  if (laneEverLit(state)) return 'beyond_gate';
  // Round 245: the in-flight key steps sit beside key_done, below the lit
  // lane because a walked lane is fresher news than the key that opened it,
  // and above the generic fallback. found outranks started: having the key
  // off the grass is the newer half of the same errand.
  if (questStatus(state, 'key') === 'found') return 'key_found';
  if (questStatus(state, 'key') === 'started') return 'key_started';
  if (questStatus(state, 'key') === 'done') return 'key_done';
  return 'default';
}

/**
 * Builds a whole ambient exchange for a pair as a list of
 * { speakerId, speakerName, text } lines. Pure: no timing, no randomness.
 */
export function buildExchange({ state, phase, a, b, names, key: keyOverride }) {
  // A pair with its own script (the round-206 lane pair) passes its key; the
  // others fall back to the shared outcome ladder.
  const key = keyOverride || scriptKeyFor(state, phase);
  const script = SCRIPTS[key] || SCRIPTS.default;
  return script.map(([who, text]) => {
    const speakerId = who === 'a' ? a.id : b.id;
    return {
      speakerId,
      speakerName: names?.[speakerId] || speakerId,
      text
    };
  });
}

/** Distance helper, kept here so the pair logic has no Three.js dependency. */
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/**
 * Chooses which pair (if any) should start talking this tick.
 *
 * `npcs` is a list of { id, name, position: { x, z } }, `activeId` is whoever
 * the player is already talking to (if anyone), and `busyIds` are NPCs already
 * running an exchange. Returns { a, b, key } or null.
 */
export function chooseAmbientPair({ npcs, state, phase, playerPosition, busyIds = [], activeId = null, playerDistanceLimit = 14 }) {
  if (!npcs || npcs.length < 2) return null;
  const available = npcs.filter((npc) => !busyIds.includes(npc.id) && npc.id !== activeId);
  // Do not stage a conversation right on top of the player: they should
  // overhear it by walking over, not have it start in their face.
  const eligible = available.filter((npc) =>
    !playerPosition || distance(npc.position, playerPosition) > 2.2
  );

  for (const [aId, bId] of PAIRS) {
    const a = eligible.find((npc) => npc.id === aId);
    const b = eligible.find((npc) => npc.id === bId);
    if (!a || !b) continue;
    if (distance(a.position, b.position) > AMBIENT_RANGE) continue;
    if (playerPosition && distance(a.position, playerPosition) > playerDistanceLimit) continue;
    // A pair with its own script (the round-206 lane pair) uses that script,
    // regardless of quest outcomes; the shared ladder belongs to the rest.
    const key = aId === 'wren' && bId === 'cob'
      ? 'shift_change'
      : scriptKeyFor(state, phase);
    return { a, b, key };
  }
  return null;
}

/** True when the player is close enough to hear an exchange. */
export function canOverhear(position, playerPosition, range = 5) {
  if (!position || !playerPosition) return false;
  return distance(position, playerPosition) <= range;
}

/**
 * Two NPCs' opinions of each other drift based on how often they have talked.
 * Kept tiny and bounded so it never dominates personal opinion of the player.
 */
export function noteExchange(state, aId, bId) {
  state.ambient = state.ambient || {};
  const key = [aId, bId].sort().join('|');
  state.ambient[key] = (state.ambient[key] || 0) + 1;
  return state.ambient[key];
}

export function exchangesBetween(state, aId, bId) {
  const key = [aId, bId].sort().join('|');
  return state.ambient?.[key] || 0;
}

export { PAIRS, SCRIPTS };
