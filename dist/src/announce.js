// Screen-reader support, as a pure module with no DOM dependency so it can be
// tested in Node.
//
// The game is first-person and visual: almost everything it tells you -- the
// plaza around you, who is nearby, what you can interact with, that a quest
// moved on -- is rendered to a canvas or a toast that fades after three seconds.
// A screen-reader user currently gets silence, which makes the game unplayable
// rather than merely awkward.
//
// The rule this module follows: only announce things the game actually knows to
// be true. No invented descriptions of scenery we do not track.

import { AREAS, areaAt, laneLanternsShouldGlow } from './areas.js';
import { questStatus } from './state.js';
import { carriedItems, standingSummary } from './statechanges.js';
// The same favour sentence the journal panel shows, so the two cannot disagree.
import { owedPerks } from './perks.js';
// The time sentence names the hour and the day phase, and the lane lanterns
// burning when the world has them lit; round 217 wires it into the describe key.
import { timeSentence } from './timeannounce.js';
import { weatherSentence } from './weatherannounce.js';
// Round 257: the spoken sentence for the roofed lane floor, from the same
// covered wetness the covered deck's finish is painted with (src/raincover.js).
import { groundSentence } from './groundannounce.js';
// Round 266: whether a lane position is under the canopy or in an open end,
// the same rule the weather and ground sentences read.
import { laneOpen } from './laneends.js';
// Round 259: the spoken sentence for the soaked open paving on the plaza,
// from the same open-sky wetness the plaza floor's finish is painted with.
import { pavingSentence } from './pavingannounce.js';
// Round 260: the spoken sentence for the standing rainwater in the plaza's
// hollows, from the same open-sky wetness the puddle field reads.
import { puddleSentence } from './puddleannounce.js';
// Round 258: the spoken sentence for the lane canopy's dripping eaves, from
// the same drip intensity the visible bead field draws from.
import { eaveSentence } from './eaveannounce.js';
// Which phase the clock is in, so the lane-lit flag is read against the same
// phase the world paints from, rather than trusting a bare "it is dark" test.
import { phaseAt } from './daynight.js';
// The Fourth Map's progress sentence, the same one the written journal appends
// (round 225). It lives in mapjournal.js so the describe key and the journal
// panel can never disagree about which readings are still owed.
import { mapsProgressLine } from './mapjournal.js';

/** The spoken name of an area, or a neutral phrase for being outside them. */
export function areaName(areaId) {
  const area = AREAS.find((candidate) => candidate.id === areaId);
  return area ? area.name : 'the open ground';
}

/**
 * The one line of context a blind player needs on entering an area: where they
 * are, and anything true about what is there.
 *
 * Round 266: the lane's entry line calls the whole lane "a covered corridor",
 * but the canopy only spans its middle (laneceiling.js): the gate approach and
 * the far dark end are open sky. A player entering through the gate is in fact
 * standing on the open gate strip at that moment, so the entry line named a
 * roof that is not over them. When the caller passes the player's position as
 * `point`, a spot at an open end of the lane (laneends.js laneOpen, the same
 * rule the rain, damp and eave readings use) says so after the corridor line;
 * a spot under the canopy, a missing or junk point, and every other area keep
 * the old string byte-identical.
 */
export function areaAnnouncement(state, areaId, point) {
  const name = areaName(areaId);
  if (areaId === 'plaza') {
    return `${name}. An open courtyard with a fountain at the centre. Shops and people stand around it.`;
  }
  if (areaId === 'lane') {
    let open = false;
    try {
      open = laneOpen(areaId, point);
    } catch (e) {
      open = false;
    }
    if (open) {
      return `${name}. A corridor of stalls running north from the gate. Here you stand out in the open, with no canopy overhead.`;
    }
    return `${name}. A covered corridor of stalls running north from the gate.`;
  }
  return `${name}. Beyond the walls, nothing is marked.`;
}

/**
 * Announce the nearest thing the player can use. Kept separate from the visual
 * hint so both are derived from the same interactable, and cannot disagree.
 */
export function interactableAnnouncement(interactable) {
  if (!interactable) return '';
  return `You can ${interactable.label}.`;
}

/**
 * Quest changes are the main source of progression, and they were entirely
 * silent. Only report a change that actually happened, by comparing before and
 * after rather than guessing from a single state.
 */
export function questChanges(before, after) {
  const changes = [];
  for (const questId of Object.keys(after.quests || {})) {
    const from = before.quests?.[questId] ?? 'none';
    const to = after.quests?.[questId] ?? 'none';
    if (from === to) continue;
    if (to === 'done') {
      changes.push({ questId, kind: 'done', text: `Quest complete: ${questTitle(questId)}.` });
    } else if (from === 'none') {
      changes.push({ questId, kind: 'started', text: `New quest: ${questTitle(questId)}.` });
    } else {
      changes.push({ questId, kind: 'progress', text: `${questTitle(questId)}: ${to.replace(/_/g, ' ')}.` });
    }
  }
  return changes;
}

/**
 * Titles come from the same table the journal uses, so the spoken name and the
 * written name can never drift apart.
 */
import { QUESTS } from './state.js';

export function questTitle(questId) {
  return QUESTS[questId]?.title || questId;
}

/** Announce a coin change, with the real new total rather than a delta alone. */
export function coinAnnouncement(before, after) {
  const from = before.flags?.coins ?? 0;
  const to = after.flags?.coins ?? 0;
  if (from === to) return '';
  const delta = to - from;
  const plural = Math.abs(to) === 1 ? 'coin' : 'coins';
  return `${delta > 0 ? 'Gained' : 'Lost'} ${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'coin' : 'coins'}. You have ${to} ${plural}.`;
}

/**
 * The spoken sentence for the north gate at each step of the key errand.
 * Exported so tests and the describe key read one table; the wording follows
 * the gate hint (areas.js gateHint) rather than the spoken gate announcement,
 * because the describe key is heard as a description of the world, not as a
 * reply. `found` outranks `started` because the newer fact is the useful one.
 */
export const GATE_SENTENCES = Object.freeze({
  done: 'The north gate is open.',
  found: 'The north gate is locked. You have the brass key to return to Halden.',
  started: 'The north gate is locked. Halden has lost the brass key.',
  none: 'The north gate is locked.'
});

export function gateSentence(keyStep) {
  if (keyStep === 'done') return GATE_SENTENCES.done;
  if (keyStep === 'found') return GATE_SENTENCES.found;
  if (keyStep === 'started') return GATE_SENTENCES.started;
  return GATE_SENTENCES.none;
}

/**
 * A single summary of a whole state, for pressing a "describe where I am" key.
 * Deliberately plain: it reports state, not atmosphere. When the caller passes
 * a clock it also reports the hour, the day phase and the lane lanterns, which
 * are facts about the state rather than atmosphere.
 *
 * `options.onTerrace` adds the one thing the area name cannot say: the north
 * gallery sits inside the plaza's rectangle, so `areaAt` calls the terrace
 * "plaza" and a blind player standing up there would hear only the courtyard
 * description. Only the literal boolean true counts, read through a guard like
 * the other reads here, so a missing or hostile options object simply leaves
 * the sentence out and every existing describe string stays byte-identical.
 *
 * When the player is on the terrace with Sable's fourth-map errand open, the
 * errand's progress sentence (from mapjournal.js, the same line the journal
 * appends) follows the terrace sentence, so the describe key names the sheets
 * still owed without opening the panel.
 */
export function describeState(state, areaId, interactable, clockSeconds, options = {}) {
  let firstSpot = null;
  try {
    firstSpot = Boolean(options) && options.spot ? options.spot : null;
  } catch (e) {
    firstSpot = null;
  }
  const parts = [areaAnnouncement(state, areaId, firstSpot)];
  let onTerrace = false;
  let spot = null;
  try {
    onTerrace = Boolean(options) && options.onTerrace === true;
  } catch (e) {
    onTerrace = false;
  }
  // Round 262: the lane's covered readings (rain on the roof, damp floor,
  // dripping eaves) belong to the spot under the canopy, not the whole lane
  // rectangle. The caller passes the player's position as options.spot; a
  // missing or junk spot leaves every sentence's old area-only answer intact.
  try {
    spot = Boolean(options) && options.spot ? options.spot : null;
  } catch (e) {
    spot = null;
  }
  if (onTerrace) {
    parts.push('You are up on the north terrace, looking down over the plaza.');
    // Round 225: the terrace is where Sable's fourth-map readings are watched,
    // so the describe key names how many are in hand and which are still owed
    // while the player stands there with the errand open. `mapsProgressLine`
    // returns '' unless the errand is 'started' (drawn and finished maps keep
    // their own entry text), so only the open errand adds a sentence. An
    // unreadable state degrades to silence rather than breaking the key.
    let progress = '';
    try {
      progress = mapsProgressLine(state);
    } catch (e) {
      progress = '';
    }
    if (typeof progress === 'string' && progress) parts.push(progress);
  }
  // Round 246: the describe key is the last gate surface that knew only
  // "open" or "locked". While the key errand is in flight a blind player was
  // told only "locked", never that Halden has lost his key or that the key is
  // already in their pack. The step is read guarded — questStatus throws on a
  // state with no quests table — and anything unreadable keeps the plain
  // "locked" sentence, so no junk state can escape the describe key.
  let keyStep = 'none';
  try {
    keyStep = questStatus(state, 'key');
  } catch (e) {
    keyStep = 'none';
  }
  parts.push(gateSentence(keyStep));
  if (interactable) parts.push(interactableAnnouncement(interactable));
  parts.push(`You have ${state.flags?.coins ?? 0} coins.`);
  // What you are carrying and where you stand are the other two things a blind
  // player cannot see on screen; both come from statechanges.js so the spoken
  // wording matches the transition announcements. Empty parts are dropped so an
  // empty pack does not read as "You carry ." or leave a double space.
  const carried = carriedItems(state);
  if (carried) parts.push(carried);
  // Favours come from the same module as the journal's, so the describe key and
  // the panel cannot drift apart. An empty string is dropped rather than pushed,
  // so a state with no favours leaves no double space.
  const favours = owedPerks(state);
  if (favours) parts.push(favours);
  // The time goes before the standing summary, so the sentence about where the
  // player stands stays last. A missing or junk clock appends nothing rather
  // than a broken sentence, and a finite clock always yields a real sentence,
  // so nothing empty or NaN can leak into the join.
  //
  // Whether the lane lanterns are burning is the world's own answer, not "it is
  // after dusk": the lane stays dark at dusk and night until the player walks
  // the lamp round (`laneLanternsShouldGlow` in areas.js, the same rule that
  // lights the lamps and picks the dusk toast). Claiming they burn on a fresh
  // save would tell a blind player the lane is lit when it is not.
  if (Number.isFinite(clockSeconds)) {
    // A hand-built state with no flags table makes the world rule throw inside
    // getFlag; an unreadable state reads as an unlit lane rather than breaking
    // the describe key.
    let laneLit = false;
    let plazaTrimmed = false;
    try {
      laneLit = laneLanternsShouldGlow(state, phaseAt(clockSeconds).id);
    } catch (e) {
      laneLit = false;
    }
    // The same guarded read the lamps' own glow uses (src/lamps.js wickGlow):
    // only the literal true counts, so a hand-built or hostile state reads as
    // an untrimmed plaza.
    try {
      plazaTrimmed = state?.flags?.wicksTrimmed === true;
    } catch (e) {
      plazaTrimmed = false;
    }
    parts.push(timeSentence(clockSeconds, { laneLit, plazaTrimmed }));
    // Round 249: the describe key named the hour and the phase but never the
    // live weather, even though the world rains on a pulse the player can hear
    // (the rain bed) and feel (wet steps). The sentence comes from the same
    // schedule the visible field rides, so it is spoken exactly when it rains;
    // a dry sky pushes nothing (the module returns ''), keeping the dry string
    // byte-identical to before.
    let weather = '';
    try {
      // Round 254: the area name decides whether the rain is in the open or
      // on the lane's canopy roof, the same rule hudweather.js uses for the
      // HUD pill; open-ground strings are unchanged.
      weather = weatherSentence(clockSeconds, areaId, spot);
    } catch (e) {
      weather = '';
    }
    if (typeof weather === 'string' && weather) parts.push(weather);
    // Round 257: round 256 gave the covered lane floor its own damp finish
    // (floorFinishForWetness(coveredFloorWetness(seconds))) while round 254
    // taught this key the rain is on the roof, but a blind player standing
    // under the canopy was still never told about the ground underfoot. The
    // sentence comes from groundannounce.js, which asks the same covered
    // wetness the covered deck's material is painted with, so the spoken
    // damp and the visible damp cannot disagree. Open ground and a dry lane
    // push nothing, so every existing describe string stays byte-identical.
    let ground = '';
    try {
      ground = groundSentence(clockSeconds, areaId, spot);
    } catch (e) {
      ground = '';
    }
    if (typeof ground === 'string' && ground) parts.push(ground);
    // Round 258: the canopy's eave drips are visible (round 252) and audible
    // (round 253) but the describe key never named them. The sentence is
    // spoken exactly while the drip field draws beads (eaveannounce.js asks
    // the same dropsIntensity threshold dropsEnabled uses), so a dry clock, a
    // drying residue or open ground adds nothing and earlier strings stay
    // byte-identical.
    let eaves = '';
    try {
      eaves = eaveSentence(clockSeconds, areaId, spot);
    } catch (e) {
      eaves = '';
    }
    if (typeof eaves === 'string' && eaves) parts.push(eaves);
    // Round 259: rounds 257 and 258 taught the key the lane's roofed floor
    // and its eaves, but the plaza the rain actually falls on had no spoken
    // line for its wet stone even though its floor finish has read
    // surfaceWetness since round 122. pavingSentence asks the same wetness
    // and threshold the finish does, for the literal plaza area only; the
    // lane keeps its covered damp sentence and a dry plaza pushes nothing,
    // so every existing describe string stays byte-identical.
    let paving = '';
    try {
      paving = pavingSentence(clockSeconds, areaId, spot);
    } catch (e) {
      paving = '';
    }
    if (typeof paving === 'string' && paving) parts.push(paving);
    // Round 260: rounds 257-259 taught the key the lane's roofed floor, its
    // eaves and the plaza's soaked paving, but the standing puddles the plaza
    // shows once the rain passes its threshold were never named. The sentence
    // is spoken exactly while the field's own wetness rule holds
    // (surfaceWetness >= WETNESS_THRESHOLD, the same puddleRainActive reads),
    // for the literal plaza area only where all the puddles lie; the spoken
    // rule ignores the quality tier (a rendering budget, not a fact about the
    // world), and a dry clock pushes nothing so earlier strings stay
    // byte-identical.
    let puddles = '';
    try {
      puddles = puddleSentence(clockSeconds, areaId, spot);
    } catch (e) {
      puddles = '';
    }
    if (typeof puddles === 'string' && puddles) parts.push(puddles);
  }
  parts.push(standingSummary(state));
  return parts.join(' ');
}
