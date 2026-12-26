// The favours the game records as perks, and how to say them out loud.
//
// Rounds 183-185 made the journal name every reward a quest grants. The last
// thing the player can hold and never see is a perk: `oswin_debt` (the promise
// you gave for the oil) and `oswin_favour` (what Oswin owes after a waived toll
// or a covered ledger). Both change dialogue and ambient chatter, both survive a
// save, and neither appeared anywhere in the HUD: the journal panel listed items
// and standing but not favours, so a player who was owed something had to
// remember it.
//
// This module is the single place that names a perk and the single place that
// says what changed when one is granted or spent, so the panel, the describe key
// and the live region cannot drift apart. It is pure and total: no DOM, no Three,
// no clock, no randomness, and a malformed state reads as "no favours" rather
// than throwing mid-render.

/** The perks the game can set, in the order the panel lists them. */
export const PERK_ORDER = ['oswin_debt', 'oswin_favour'];

/**
 * Each entry is written so the panel and the live region say the same thing:
 * `name` + `description` is the panel row, and `gained`/`lost` is the sentence a
 * screen reader hears at the moment the perk flips. The debt line deliberately
 * states no price, because the settlement cost lives in the dialogue and a
 * number copied here would be the first thing to go stale.
 */
export const PERKS = {
  oswin_debt: {
    name: 'Promise to Oswin',
    description: 'Oswin gave you the oil on your word. Settle it at his stall, or he will keep asking.',
    gained: 'Oswin holds your promise now.',
    lost: 'Oswin’s debt is settled.'
  },
  oswin_favour: {
    name: 'Oswin’s Favour',
    description: 'Oswin owes you one favour. Call it in at his stall, and only once.',
    gained: 'Oswin owes you a favour now.',
    lost: 'Oswin’s favour is spent.'
  }
};

/** Capitalises the first letter only: `weird_perk` reads as `Weird perk`. */
function humanize(id) {
  if (typeof id !== 'string') return 'a favour';
  // A doubled underscore (`__proto__`) leaves a doubled space, and leading or
  // trailing underscores leave the label starting with a gap. Collapse first so
  // the fallback reads as a name, not as a fragment of an id.
  const spaced = id.replace(/_/g, ' ').trim().replace(/\s+/g, ' ');
  if (spaced.length === 0) return 'a favour';
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * The perk table of a state, or null when it cannot be read. A hand-edited save
 * or a caller holding a proxy can make the property throw; a favour list that
 * throws mid-render would take the whole journal panel down, so an unreadable
 * table is treated exactly like an empty one.
 */
function perksOf(state) {
  try {
    const perks = state?.perks;
    if (perks === null || typeof perks !== 'object' || Array.isArray(perks)) return null;
    return perks;
  } catch {
    return null;
  }
}

/** A perk's real name, or a readable fallback for an id the game does not know. */
export function perkName(id) {
  if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(PERKS, id)) {
    const name = PERKS[id]?.name;
    if (typeof name === 'string' && name.length > 0) return name;
  }
  return humanize(id);
}

/**
 * The perks a state holds, as panel rows. Known perks follow PERK_ORDER so the
 * list never reorders itself when a second favour is granted; a perk id carried
 * by a hand-edited save that the table does not know is still shown, under a
 * humanised name, rather than being silently hidden from the player holding it.
 */
export function perkItems(state) {
  const perks = perksOf(state);
  if (perks === null) return [];
  const held = (id) => {
    try { return perks[id] === true; } catch { return false; }
  };
  const known = PERK_ORDER.filter(held);
  let keys = [];
  try { keys = Object.keys(perks); } catch { keys = []; }
  const unknown = keys
    .filter((id) => held(id) && !PERK_ORDER.includes(id))
    .sort();
  return [...known, ...unknown].map((id) => {
    const entry = Object.prototype.hasOwnProperty.call(PERKS, id) ? PERKS[id] : null;
    return {
      id,
      name: perkName(id),
      description: typeof entry?.description === 'string' && entry.description.length > 0
        ? entry.description
        : 'A standing favour the game does not have a description for.'
    };
  });
}

/**
 * One sentence naming the favours a state holds, or '' when it holds none. The
 * panel heading is "Favours", so the spoken form opens with the same word: a
 * blind player hears the section a sighted player sees.
 */
export function owedPerks(state) {
  const items = perkItems(state);
  if (items.length === 0) return '';
  return `Favours: ${items.map((item) => item.name).join(', ')}.`;
}

/** True only for real booleans, so a malformed perk table cannot fabricate one. */
function flag(snapshot, id) {
  const perks = perksOf(snapshot);
  if (perks === null) return false;
  try { return perks[id] === true; } catch { return false; }
}

/**
 * Ordered changes from `before` to `after`: one line per perk granted, then one
 * per perk spent, in PERK_ORDER. A perk that is merely false in both states (the
 * shape the state module leaves behind) is not a change. Unknown ids still speak
 * through a generic sentence so a save the game cannot name is not silent.
 */
export function perkChanges(before, after) {
  const changes = [];
  for (const id of PERK_ORDER) {
    const had = flag(before, id);
    const has = flag(after, id);
    if (had === has) continue;
    const entry = PERKS[id];
    const text = has ? entry.gained : entry.lost;
    changes.push({ kind: has ? 'gain' : 'loss', text });
  }
  return changes;
}
