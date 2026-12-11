// The one place that works out what a priced choice will actually pay.
//
// Every priced choice in the game writes a number into its own sentence: the
// work board's slips quote a reputation gain, Wren's vouch says "+5, at least
// 25", Oswin's marker and favour quote their Market gain, and the ledger
// choices quote a two-faction split. Those numbers were typed next to the
// sentences and the actions computed their own, so the two could only ever
// agree by luck. They stopped agreeing at the edges, which is exactly where a
// player is reading hardest: the vouch at Market 98 promises five and pays two
// because the reputation ceiling is 100; a board slip promises "+8" at 99 and
// pays one; "Market +20, Watch -10" can pay +3 and -10 at the same time. And a
// time-cost job said "the rest of the hour" while the game jumps the clock to
// the start of the next phase, up to seven in-world hours away.
//
// So this module models the arithmetic, not the wording of any one sentence.
// `appliedGain` is the same clamp `changeReputation` applies (round, then the
// 0..100 bounds); the lane vouch's floor-and-cap order lives in lanevouch.js's
// `vouchGain`, which the vouch label quotes directly so it cannot drift. The
// callers build their sentences from these numbers, so a sentence cannot
// promise more than the action will pay. `restCostPhrase` names the phase the
// clock will land in by calling the same `nextPhaseStart` the bench and the
// work rest use.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total. Junk numbers, junk state objects and a getter that
// throws all degrade to the same conservative answer the game itself would
// give at a bad input, never to a throw or to NaN.

import { nextPhaseStart, phaseAt } from './daynight.js';
import { REPUTATION_MAX, REPUTATION_MIN, clampReputation } from './factions.js';

/**
 * A property read that cannot be sprung by a throwing getter or proxy. The
 * game's own save is plain, but this module promises totality to callers that
 * hand it a half-built state (tests, the review bench, a future load path).
 */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** A finite number, or undefined -- never NaN, never a throw. */
function finite(value) {
  if (value === null || value === undefined) return undefined;
  let n;
  try {
    n = Number(value);
  } catch (e) {
    return undefined;
  }
  return Number.isFinite(n) ? n : undefined;
}

/** The reputation score for one faction, read through the guard, 0 when unreadable. */
function scoreOf(state, factionId) {
  return clampReputation(finite(read(read(state, 'reputation'), factionId)) ?? 0);
}

/**
 * A number as the game writes deltas in its own messages: "+5", "-10", "0".
 * Whole numbers are the rule here; a score is always an integer because every
 * write goes through clampReputation, but the guard keeps a fractional caller
 * from producing "+2.5" in a sentence that the action would round.
 */
export function signed(value) {
  const n = finite(value);
  if (n === undefined) return '0';
  const whole = Math.round(n);
  return whole > 0 ? `+${whole}` : String(whole);
}

/**
 * What a reputation delta does to a score, in the order the game applies it:
 * round the request, then let an optional warm floor raise the target, then
 * clamp to the table's bounds. Returns the gain actually applied -- the number
 * `changeReputation` returns -- so callers can say exactly that. Never throws,
 * never NaN; junk reads as "no gain", which is the conservative claim.
 *
 * `floor` is the lane vouch's Warm floor. It only helps: a floor below the
 * current score or below the raised target cannot lower either, because the
 * caller's target is the larger of the two, exactly as `vouchGain` does.
 */
export function appliedGain(current, delta, floor = null) {
  const before = clampReputation(finite(current) ?? 0);
  const request = Math.round(finite(delta) ?? 0);
  const raised = before + request;
  const warm = finite(floor);
  const target = warm === undefined ? raised : Math.max(raised, Math.round(warm));
  const after = clampReputation(target);
  return after - before;
}

/**
 * The one phrase every priced choice shares when the ceiling bites. "Could not
 * think better of you" is the game's own refusal sentence for a capped vouch
 * (lanevouch.js `canVouchForYou`) and a capped job (repair.js `canWork`), so a
 * player who sees this fragment has already met the same idea elsewhere.
 */
export const CAPPED_NOTE = 'already as highly thought of as can be';

/**
 * A gain as a sentence fragment a caller can drop into its own label, plus the
 * applied number and whether the ceiling clipped the request. This is the whole
 * contract in one function: a caller that renders `label` cannot say a number
 * the action will not pay.
 *
 * - No gain: "no change" (the action would apply zero, and a choice that pays
 *   nothing should read as such rather than as "+0").
 * - Gain, not clipped: "+5".
 * - Gain, clipped: "+2 (the Market cannot think better of you -- you are
 *   already as highly thought of as can be)". The faction noun is the caller's,
 *   because only it knows whether this is the Market, the Watch or a slip.
 */
export function gainLabel(current, delta, factionName = 'They', floor = null) {
  const gain = appliedGain(current, delta, floor);
  const request = Math.round(finite(delta) ?? 0);
  const name = typeof factionName === 'string' && factionName.trim() ? factionName.trim() : 'They';
  // A zero gain from a nonzero request is still a clip: the choice was cut to
  // nothing by the ceiling (or the floor), and the caller may want to omit the
  // choice entirely. Only a request that was itself zero is not a clip.
  const clipped = gain !== request;
  if (gain === 0) return { gain, applied: 0, clipped, label: 'no change' };
  const label = clipped
    ? `${signed(gain)} (${name} cannot think better of you -- you are ${CAPPED_NOTE})`
    : signed(gain);
  return { gain, applied: gain, clipped, label };
}

/**
 * Every faction part of a priced choice, e.g. the ledger's "Watch +20, Market
 * -10" or Oswin's marker "Market +10". `parts` is an array of
 * `{ factionId, delta }`; `names` maps an id to the word a sentence uses
 * (factions.js `FACTIONS[id].name`). Each part is clamped independently because
 * that is what the action does: `changeReputation` is called once per faction,
 * so one capped side does not shorten the other.
 *
 * Returns `{ parts, label }` where `label` is the fragments joined with ", " in
 * input order, so a caller can write `Name the trader honestly. (${label})`.
 * A part whose faction name is unknown still renders its own gain under the
 * caller's fallback name; an empty list renders "nothing changes", an honest
 * sentence for a reward table that somehow lost its parts.
 */
export function standingLabel(parts, names, current = {}) {
  const result = [];
  const list = Array.isArray(parts) ? parts : [];
  for (const part of list) {
    const factionId = read(part, 'factionId');
    const delta = finite(read(part, 'delta')) ?? 0;
    const table = names && typeof names === 'object' ? names : {};
    const name = table[factionId] || 'They';
    const gain = appliedGain(scoreOf(current, factionId), delta);
    result.push({ factionId, gain, clipped: gain !== Math.round(delta), label: `${name} ${signed(gain)}` });
  }
  return {
    parts: result,
    label: result.length ? result.map((p) => p.label).join(', ') : 'nothing changes'
  };
}

/**
 * The cost phrase a time- or coin-priced job shows. A time cost is the only
 * cost whose amount was ever a lie: the job rest jumps the clock to the start
 * of the next phase (`nextPhaseStart`, used by repair.js's work and the bench),
 * so an hour-flavoured phrase could be seven hours wrong. Given a finite clock
 * the phrase names the phase the rest really lands in ("the rest of the day"),
 * which is the same phase `restLabel` names for the bench. Without a usable
 * clock it falls back to a phrase that makes no duration claim at all.
 *
 * Dependent clause only: callers prefix "costs ", so the sentence shape stays
 * theirs.
 */
export function restCostPhrase(clock) {
  const t = finite(clock);
  if (t === undefined) return 'the rest of this time';
  return `the rest until ${phaseAt(nextPhaseStart(t)).label.toLowerCase()}`;
}

/**
 * The cost sentence for a job, with an optional clock for the time part. This
 * is workboard.js's `workCostLabel` moved into the owning module: coins first
 * (they are exact), time last and named by the phase it costs. A job with no
 * cost still costs time -- every job does, because the clock moves when work is
 * done -- so the no-cost sentence keeps that truth: "costs the rest of the day".
 *
 * Junk jobs degrade to the no-cost sentence rather than throwing, matching the
 * old export's totality, but a clock is never invented: an unreadable cost with
 * an unreadable clock is still a true sentence because it claims no amount.
 */
export function jobCostLabel(job, clock = null) {
  const cost = read(job, 'cost');
  const bits = [];
  const coins = finite(read(cost, 'coins'));
  if (coins !== undefined && coins > 0) {
    const whole = Math.round(coins);
    bits.push(`${whole} coin${whole === 1 ? '' : 's'}`);
  }
  if (read(cost, 'time') === true) bits.push(restCostPhrase(clock));
  return bits.length ? `costs ${bits.join(' and ')}` : 'costs nothing but time';
}

/** The phase name a time cost lands the clock in, for callers that need the
 *  word alone ("dusk") rather than the whole phrase. */
export function restTargetPhase(clock) {
  const t = finite(clock);
  if (t === undefined) return null;
  return phaseAt(nextPhaseStart(t)).label.toLowerCase();
}

/** The reputation bounds this module clamps to, re-exported for tests and callers. */
export const REPUTATION_BOUNDS = Object.freeze({ min: REPUTATION_MIN, max: REPUTATION_MAX });
