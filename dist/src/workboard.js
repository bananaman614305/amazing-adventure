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
// Everything here is pure: no Three.js, no DOM, no clock, no Math.random. Every
// export is total, so a malformed job list or state degrades to an empty board
// rather than throwing.

import { JOBS, canWork, payFor } from './repair.js';
import { FACTIONS } from './factions.js';

/** The slips the board posts, in reading order. Frozen so a caller cannot
 *  reorder the board by mutating the returned list. */
export const WORK_BOARD_ORDER = Object.freeze(['sweep', 'carry', 'drill']);

/** A short sentence describing a job's cost. Time is always the vaguest cost,
 *  so it is named last and in plain words. */
export function workCostLabel(job) {
  if (!job || typeof job !== 'object' || !job.cost) return 'costs nothing but time';
  const bits = [];
  if (Number.isFinite(job.cost.coins) && job.cost.coins > 0) {
    bits.push(`${job.cost.coins} coin${job.cost.coins === 1 ? '' : 's'}`);
  }
  if (job.cost.time) bits.push('the rest of the hour');
  return bits.length ? `costs ${bits.join(' and ')}` : 'costs nothing but time';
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
export function workSlip(job, state) {
  if (!job || typeof job.id !== 'string') return null;
  // Direct callers may hand in junk state too; the same empty-state fallback
  // as workBoard keeps this export total.
  const safeState = state && typeof state === 'object' && state.flags && typeof state.flags === 'object'
    ? state
    : { flags: { coins: 0 }, reputation: {} };
  const allowed = canWork(job, safeState);
  const faction = workFaction(job);
  const pay = payFor(job, safeState);
  const cost = workCostLabel(job);
  const factionName = faction ? faction.name : 'Someone';
  const label = allowed.ok
    ? `${job.title} (${cost}) — ${factionName} +${pay}`
    : `${job.title} — ${allowed.reason}`;
  return {
    id: job.id,
    title: job.title,
    cost,
    pay,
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
export function workBoard(state) {
  const safeState = state && typeof state === 'object' && state.flags && typeof state.flags === 'object'
    ? state
    : { flags: { coins: 0 }, reputation: {} };
  const slips = [];
  for (const id of WORK_BOARD_ORDER) {
    const slip = workSlip(JOBS[id], safeState);
    if (slip) slips.push(slip);
  }
  return slips;
}

/** The board's opening line. Kept here so the dialogue and the browser check
 *  quote the same sentence instead of drifting apart. */
export const WORK_BOARD_INTRO =
  'Tacked to the board are three slips, each with a job and what it pays. Nobody is watching who takes one down.';
