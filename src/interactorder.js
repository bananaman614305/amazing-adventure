// Which interactable the E hint names when more than one is in reach.
//
// Before this module the list was sorted by distance alone, and that was wrong
// in a way nobody noticed until Round 169 put a work spot next to a quest item.
// The lane's barrel stands at (6.9, -24.4) with a 1.4 m radius plus the 0.9 m
// help slack, so its reach swallows the nook 1.6 m away where the toll ledger
// lies (7.6, -25.0). A player standing between them, at the spot the desktop
// suite uses, was 1.06 m from the barrel and 1.40 m from the ledger, so the
// hint read "E — lend a hand at the barrel" and the ledger could not be taken
// at all: pressing E lent a hand instead. The ledger is a one-time quest item;
// the barrel stays lendable forever and answers "already helped" after its one
// use. A thing that stays available must never hide a thing that can be missed.
//
// So the ordering is: one-shot pickups first, everything else by distance.
// Deliberately *not* a full priority table. Putting NPCs above the notice board
// would break the lane's own hint (Wren stands 1.9 m from the board, inside her
// 2.6 m talk range), and there is no reason to rank a gate above a bench. Only
// the one distinction that has a real failure behind it is encoded here.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total -- a malformed entry is skipped rather than thrown on,
// a non-finite distance sorts last instead of producing NaN, and the input
// array is never mutated.

/**
 * The kinds whose world object disappears once used. A saved pick-up cannot be
 * repeated, so it outranks everything that can.
 */
export const ONE_SHOT_KINDS = Object.freeze(['key', 'ledger']);

/**
 * How early a kind sorts: 0 for a one-shot pickup, 1 for anything else. Junk
 * kinds (missing, non-string, empty) are treated as ordinary, because an entry
 * whose kind this module cannot read is not evidence of a one-shot pickup.
 */
export function interactPriority(kind) {
  if (typeof kind !== 'string') return 1;
  return ONE_SHOT_KINDS.includes(kind) ? 0 : 1;
}

/**
 * A finite, non-negative distance, or Infinity when the entry does not carry
 * one. Infinity sorts the entry last but keeps it in the list rather than
 * dropping an interaction the player may still need; and arithmetic on it can
 * never produce NaN for a caller that prints the list.
 */
function readDistance(entry) {
  let raw;
  try {
    raw = entry.distance;
  } catch (e) {
    return Infinity;
  }
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return Infinity;
  return n;
}

/** A kind read from an entry without letting a hostile getter throw. */
function readKind(entry) {
  try {
    return entry.kind;
  } catch (e) {
    return undefined;
  }
}

/**
 * The interactable list in the order the hint should consider it: one-shot
 * pickups first, then by distance, nearest first. Ties keep the order they were
 * handed in, so the caller's construction order is the last word rather than an
 * accident of the sort implementation.
 *
 * Returns a new array; `list` is not touched. A non-array (or an array holding
 * null/undefined) yields an empty list or skips the hole instead of throwing,
 * because this runs every frame from the render loop.
 */
export function orderInteractables(list) {
  const items = Array.isArray(list) ? list : [];
  const ranked = [];
  items.forEach((entry, index) => {
    // Arrays are objects, but an array is never an interactable; a caller that
    // pushes one by mistake should not get it named by the hint.
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return;
    ranked.push({
      entry,
      index,
      priority: interactPriority(readKind(entry)),
      distance: readDistance(entry)
    });
  });
  ranked.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.distance !== b.distance) return a.distance < b.distance ? -1 : 1;
    return a.index - b.index;
  });
  return ranked.map((row) => row.entry);
}
