// The work board's pure decision layer: which slips are posted, what each one
// costs, what it pays at the player's current standing, and whether the player
// can take it right now.
//
// The board is deliberately not a second economy. It reuses repair.js's JOBS,
// canWork and payFor, so a job offered on the board is the same job an NPC can
// offer and a change to one changes the other. What this module adds is the
// presentation decision: a stable slip order, a readable cost sentence, and a
// posted/affordable state the UI can render without re-deriving the rules.
//
// The cost and pay sentences used to quote numbers the action then recomputed:
// a slip said "+8" while changeReputation clamped at the reputation ceiling,
// and a time job said "the rest of the hour" while the rest jumps the clock to
// the start of the next phase (main.js restOnBench), which can be most of the
// day. choicelabel owns the arithmetic and the day-night math, so the slip can
// only say what the action will pay.
//
// Everything here is pure: no Three.js, no DOM, no clock, no Math.random. Every
// export is total, so a malformed job list or state degrades to an empty board
// rather than throwing.

import { JOBS, canWork, payFor } from './repair.js';
import { FACTIONS } from './factions.js';
import { reputation } from './factions.js';
import { jobCostLabel, appliedGain } from './choicelabel.js';

/** The slips the board posts, in reading order. Frozen so a caller cannot
 *  reorder the board by mutating the returned list. */
export const WORK_BOARD_ORDER = Object.freeze(['sweep', 'carry', 'drill']);

/**
 * A short sentence describing a job's cost, built from the same labels the
 * action honours. Coins are exact. A time cost names the phase the rest really
 * lands in once a clock is passed in (the work rest runs `nextPhaseStart`), and
 * keeps the old honest no-claim shape without one: "the rest of the hour" was
 * up to seven in-world hours wrong, so the fallback says no duration at all.
 */
export function workCostLabel(job, clock) {
  return jobCostLabel(job, clock);
}

/** The faction a job belongs to, or null when it names an unknown one. */
export function workFaction(job) {
  if (!job || typeof job.factionId !== 'string') return null;
  return FACTIONS[job.factionId] || null;
}

/**
 * One board slip. `available` is the canWork decision, `pay` is what the job
 * pays at the current standing, and `label` is the exact sentence the UI shows.
 * A slip the player cannot take stays on the board with its reason, because a
 * job that silently vanished would look like a bug rather than a rule.
 */
export function workSlip(job, state, clock) {
  if (!job || typeof job.id !== 'string') return null;
  // Direct callers may hand in junk state too; the same empty-state fallback
  // as workBoard keeps this export total.
  const safeState = state && typeof state === 'object' && state.flags && typeof state.flags === 'object'
    ? state
    : { flags: { coins: 0 }, reputation: {} };
  const allowed = canWork(job, safeState);
  const faction = workFaction(job);
  // The pay the slip can promise is the payFor amount clamped against the
  // player's current score -- the same clamp changeReputation applies inside
  // work() -- so at the ceiling the slip says "+1" and never "+8".
  const pay = payFor(job, safeState);
  const gain = appliedGain(reputation(safeState, job.factionId), pay);
  const cost = workCostLabel(job, clock);
  const factionName = faction ? faction.name : 'Someone';
  const label = allowed.ok
    ? `${job.title} (${cost}) — ${factionName} +${gain}`
    : `${job.title} — ${allowed.reason}`;
  return {
    id: job.id,
    title: job.title,
    cost,
    pay: gain,
    factionId: typeof job.factionId === 'string' ? job.factionId : null,
    factionName,
    available: allowed.ok === true,
    reason: allowed.reason || '',
    label
  };
}

/** The whole board, in WORK_BOARD_ORDER order. Unknown ids are skipped. A
 *  malformed state is replaced with an empty one, so every paid job reads as
 *  unaffordable instead of throwing inside the reputation helpers. */
export function workBoard(state, clock) {
  const safeState = state && typeof state === 'object' && state.flags && typeof state.flags === 'object'
    ? state
    : { flags: { coins: 0 }, reputation: {} };
  const slips = [];
  for (const id of WORK_BOARD_ORDER) {
    const slip = workSlip(JOBS[id], safeState, clock);
    if (slip) slips.push(slip);
  }
  return slips;
}

/** The board's opening line. Kept here so the dialogue and the browser check
 *  quote the same sentence instead of drifting apart. */
export const WORK_BOARD_INTRO =
  'Tacked to the board are three slips, each with a job and what it pays. Nobody is watching who takes one down.';
