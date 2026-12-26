// A single place to say what changed between two game states.
//
// The HUD and the screen-reader announcements both need to describe inventory
// and reputation transitions, and each used to derive those descriptions on its
// own. Keeping the wording here means the visible toast and the spoken line can
// never disagree about what was picked up, lost or earned. The module is pure:
// it reads two plain snapshots, returns fresh sentences, and never writes to
// either snapshot. That makes the transition wording testable in Node without a
// browser and safe to call from a save/load boundary, where partial or corrupt
// data must degrade to quiet defaults instead of throwing.

import { ITEMS } from './state.js';
import { FACTIONS, tierName } from './factions.js';

/**
 * Reputation is reported in story order rather than table order, so the three
 * standing lines always read Keepers, Market, Watch. The order is frozen because
 * a caller that rearranged it would silently reorder the announcements too.
 */
export const FACTION_ORDER = Object.freeze(['keepers', 'trade', 'watch']);

/** Capitalises the first letter only: `old_item` reads as `Old item`. */
function humanize(id) {
  if (typeof id !== 'string' || id.trim().length === 0) return 'something';
  const spaced = id.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Looks up a name in one of the game's own tables. An own-property check keeps
 * inherited object keys (`__proto__`, `constructor`) out of the named items,
 * and the type check means a malformed table entry is treated as unknown.
 */
function tableName(table, id) {
  if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(table, id)) return null;
  const name = table[id]?.name;
  return typeof name === 'string' && name.length > 0 ? name : null;
}

/** The item's real name, or a readable fallback for an id the game does not know. */
export function itemName(id) {
  return tableName(ITEMS, id) ?? humanize(id);
}

/** The faction's real name, or a readable fallback if the table lost an entry. */
export function factionName(id) {
  return tableName(FACTIONS, id) ?? humanize(id);
}

/** Only an object with an actual array inventory yields a carrying line. */
export function carriedItems(state) {
  const inventory = state?.inventory;
  if (!Array.isArray(inventory) || inventory.length === 0) return '';
  const names = [];
  for (const id of inventory) names.push(itemName(id));
  return `You carry ${names.join(', ')}.`;
}

/** A finite number is a score; anything else (including null) is zero. */
function finiteScore(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Reads reputation without assuming the state or its table exist. */
function reputationOf(state) {
  const reputation = state?.reputation;
  return reputation !== null && typeof reputation === 'object' ? reputation : null;
}

/** One standing sentence per faction, in the same order everywhere. */
export function standingSummary(state) {
  const reputation = reputationOf(state);
  return FACTION_ORDER
    .map((id) => `Standing with ${factionName(id)}: ${tierName(finiteScore(reputation?.[id]))}.`)
    .join(' ');
}

/** States are plain objects; arrays and primitives are malformed snapshots. */
function isState(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Inventory ids, so a missing or malformed inventory simply counts as empty. */
function inventoryOf(state) {
  return Array.isArray(state.inventory) ? state.inventory : [];
}

/** Multiset counts: duplicate ids are ordinary in a saved inventory. */
function countsOf(ids) {
  const counts = new Map();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  return counts;
}

/**
 * Ordered changes from `before` to `after`: gains, then losses, then reputation.
 *
 * Duplicates are matched by counts rather than by identity, so trading one
 * duplicate away is a single loss, not a loss of every copy. Emitting a gain for
 * the extra copies in after-inventory order, and a loss for the extra copies in
 * before-inventory order, makes the lines follow the player's own actions.
 * Reputation only speaks when a finite score really moved; it reports the new
 * tier so a crossing from Warm to Trusted reads as a change of standing, not
 * just a number.
 */
export function stateChanges(before, after) {
  if (!isState(before) || !isState(after)) return [];
  const changes = [];

  const beforeItems = inventoryOf(before);
  const afterItems = inventoryOf(after);
  const beforeCounts = countsOf(beforeItems);
  const afterCounts = countsOf(afterItems);

  const gained = new Map();
  for (const id of afterItems) {
    const seen = (gained.get(id) || 0) + 1;
    gained.set(id, seen);
    if (seen > (beforeCounts.get(id) || 0)) {
      changes.push({ kind: 'gain', text: `Picked up ${itemName(id)}.` });
    }
  }

  const lost = new Map();
  for (const id of beforeItems) {
    const seen = (lost.get(id) || 0) + 1;
    lost.set(id, seen);
    if (seen > (afterCounts.get(id) || 0)) {
      changes.push({ kind: 'loss', text: `Lost ${itemName(id)}.` });
    }
  }

  const beforeReputation = reputationOf(before);
  const afterReputation = reputationOf(after);
  for (const id of FACTION_ORDER) {
    const from = finiteScore(beforeReputation?.[id]);
    const to = finiteScore(afterReputation?.[id]);
    if (from === to) continue;
    const delta = to - from;
    // Two huge finite scores can subtract to infinity. That is not a reportable
    // change, so it is skipped rather than printed as a bogus `Infinity`.
    if (!Number.isFinite(delta)) continue;
    changes.push({
      kind: 'reputation',
      text: `Standing with ${factionName(id)} is now ${tierName(to)} (${delta > 0 ? '+' : ''}${delta}).`
    });
  }

  return changes;
}

/**
 * World flags that speak the moment they flip true, and the single sentence each
 * one speaks. These three flags gate content (Wren's ledger, Oswin's night work,
 * Sable's fourth-map errand) and previously flipped with no player-facing line;
 * the text lives here so the toast, the journal and the live region can never
 * disagree about what the flag means.
 */
const ANNOUNCED_FLAGS = Object.freeze([
  { id: 'dues_paid', text: `Oswin's dues are on Wren's book now; her ledger opens to you.` },
  { id: 'laneEverLit', text: `The lane has seen you light it; Oswin will have work for you now.` },
  { id: 'seen_terrace', text: `Sable's map errand is open — you have seen the plaza from the terrace.` }
]);

/** Flag snapshots are plain objects; arrays and primitives are malformed input. */
function isFlagSnapshot(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Named flags that went false (or absent) to true between two flags snapshots.
 *
 * A gain is reported only for a false→true crossing: a flag that was already
 * true announces nothing, so a reload or a second lighting of the lane stays
 * quiet. Each read is guarded because a saved or hand-built snapshot can carry
 * a throwing getter, and an unreadable flag is simply unknown on that side.
 */
export function flagChanges(before, after) {
  if (!isFlagSnapshot(before) || !isFlagSnapshot(after)) return [];
  const changes = [];
  for (const { id, text } of ANNOUNCED_FLAGS) {
    let from = false;
    let to = false;
    try { from = before[id] === true; } catch { /* unreadable: the flag was not true before */ }
    try { to = after[id] === true; } catch { /* unreadable: the flag is not true now */ }
    if (!from && to) changes.push({ kind: 'gain', text });
  }
  return changes;
}
