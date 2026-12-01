// What the world chores say out loud when they move the player's standing.
//
// The lane-lamp round and the wick round are not conversations: they are things
// the player does to the world at dusk, and the sentence each one produces
// already names the coins it pays. What that sentence cannot know is the
// *reputation* side of the act, because reputation is derived from a table the
// chore edits rather than something the chore has words for. A blind player
// therefore heard "+2 coins" and never heard that the Market or the Keepers now
// thought better of them.
//
// This module decides the missing sentence from the same before/after diff the
// dialogue path already uses for every other progression, so the two paths
// speak one language. It deliberately does not repeat the coin line: the
// chore's own message already said it, and two coin sentences read as two
// payments.
//
// Pure by construction: no Three.js, no DOM, no clock, no Math.random. Every
// export is total, so a malformed table produces no announcement rather than a
// throw in the middle of a chore.

import { FACTIONS, FACTION_IDS, tierFor, tierName } from './factions.js';

/**
 * One score out of a reputation table. A missing table or a missing faction
 * counts as zero, which is how the game itself reads an untouched faction. A
 * value that is present but not a finite number is treated as unusable and the
 * faction is skipped, because inventing a tier from `NaN` would be a lie.
 */
function readScore(table, factionId) {
  if (!table || typeof table !== 'object') return { ok: true, value: 0 };
  if (!Object.prototype.hasOwnProperty.call(table, factionId)) return { ok: true, value: 0 };
  const raw = table[factionId];
  if (typeof raw === 'number' && Number.isFinite(raw)) return { ok: true, value: raw };
  return { ok: false, value: 0 };
}

/**
 * The standing sentences for everything that changed between two reputation
 * tables, in the fixed Keepers/Market/Watch order the rest of the game uses.
 * Each entry is `{ factionId, delta, tier, text }`; the text is the same
 * sentence shape the dialogue path speaks, so a chore and a conversation about
 * the same gain are worded identically.
 */
export function reputationAnnouncement(before, after) {
  const changes = [];
  for (const factionId of FACTION_IDS) {
    const faction = FACTIONS[factionId];
    if (!faction) continue;
    const from = readScore(before, factionId);
    const to = readScore(after, factionId);
    if (!from.ok || !to.ok) continue;
    const delta = to.value - from.value;
    if (!Number.isFinite(delta) || delta === 0) continue;
    const tier = tierFor(to.value).id;
    changes.push({
      factionId,
      delta,
      tier,
      text: `Standing with ${faction.name} is now ${tierName(to.value)} (${delta > 0 ? '+' : ''}${delta}).`
    });
  }
  return changes;
}

/**
 * The same changes as one spoken sentence, or `''` when nothing moved. Joining
 * here rather than at the call site keeps every caller from inventing its own
 * separator and leaving a double space behind an empty result.
 */
export function choreAnnouncement(before, after) {
  return reputationAnnouncement(before, after).map((change) => change.text).join(' ');
}
