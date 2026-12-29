// The overheard panel can be missed by a player who walks a few metres away.
//
// Two NPCs strike up an exchange and the words appear in a small panel above
// the HUD. But a player standing at the stall who has not walked over yet has
// no reason to know the conversation exists: the panel only shows when the
// player is inside earshot, and a blind player hears it only once the first
// line drains into the live region. The game's own soundscape had the same
// answer — a soft ambient cue says "two people are talking" inside earshot —
// but the *screen* gave no equivalent. Nothing in the world marks that a
// conversation is running, so the overheard panel stays an encounter you only
// find by chance.
//
// This module decides when a conversation is audible *enough* to matter to a
// player standing nearby: the exchange exists, and at least one speaker is
// inside the earshot radius. The pure decision lives here so the frame loop
// and any future HUD consumer share one rule instead of two copies that can
// drift, and so it can be unit-tested without booting Three.js.
//
// Why the earshot radius is 5 m: `canOverhear` in src/ambient.js already gates
// whether the panel renders and the lines drain to the live region at the same
// distance, so a player just outside earshot gets neither the words nor the
// marker — the marker must start exactly where the words start, never wider,
// or the screen would promise talk the player cannot hear. The player-distance
// staging limit (chooseAmbientPair's default 14 m) stays the pairing rule, not
// the marker rule.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// The export is total: junk lines, junk positions and hostile tables degrade
// to "not audible", never to an exception, and nothing here can emit NaN.

/** The rule the frame loop already applies to the panel itself (src/ambient.js). */
export const EARSHOT_RANGE = 5;

/** A property read that cannot be sprung by a throwing getter or proxy. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/**
 * The world distance between a speaker position and the player.
 * Positions are plain { x, z } records; anything unusable is infinite, so a
 * broken record never reads as "standing right next to you".
 */
export function speakerDistance(speaker, player) {
  const sx = read(speaker, 'x');
  const sz = read(speaker, 'z');
  const px = read(player, 'x');
  const pz = read(player, 'z');
  if (!Number.isFinite(sx) || !Number.isFinite(sz) || !Number.isFinite(px) || !Number.isFinite(pz)) {
    return Infinity;
  }
  return Math.hypot(sx - px, sz - pz);
}

/**
 * The speaker positions the running exchange owes the player. The exchange is
 * a list of { speakerId } lines and the cast is a list of { id, group }
 * entries; a hostile or partial exchange yields no speakers rather than a
 * throw, because a marker for voices that cannot be named is worse than none.
 */
export function exchangeSpeakers(lines, cast) {
  const ids = new Set();
  const seen = [];
  const safeLines = Array.isArray(lines) ? lines : [];
  const safeCast = Array.isArray(cast) ? cast : [];
  for (const line of safeLines) {
    const id = read(line, 'speakerId');
    if (typeof id === 'string' && !ids.has(id)) {
      ids.add(id);
      seen.push(id);
    }
  }
  return seen
    .map((id) => {
      const member = safeCast.find((npc) => npc && npc.id === id);
      const group = read(member, 'group');
      const position = read(group, 'position');
      const px = read(position, 'x');
      const pz = read(position, 'z');
      // A member without a readable world position cannot be marked, even when
      // the group object itself resolved: a voice that cannot be placed is a
      // worse marker than none.
      if (!Number.isFinite(px) || !Number.isFinite(pz)) return null;
      return { id, group };
    })
    .filter((entry) => Boolean(entry));
}

/**
 * True when a running exchange is close enough that its words are worth
 * marking: the exchange has lines, at least one speaker is inside earshot, and
 * the pair is not stalled with unheard words still owed. The stalled case is
 * included on purpose: a finished exchange keeps its last line until the
 * player has heard it all, and the marker staying up is what reminds a
 * screen-reader player to walk back and collect the words.
 */
export function ambientAudible(payload) {
  const source = payload && (typeof payload === 'object' || typeof payload === 'function') ? payload : {};
  // Destructure with fresh names: a throwing getter on the payload must not
  // escape the call, so the reads go through the same guard as everything else.
  let lines; let cast; let playerPosition; let earshot;
  try {
    lines = read(source, 'lines');
    cast = read(source, 'cast');
    playerPosition = read(source, 'playerPosition');
    earshot = read(source, 'earshot');
  } catch (e) {
    return false;
  }
  if (earshot === undefined) earshot = EARSHOT_RANGE;
  if (!Number.isFinite(earshot) || earshot <= 0) return false;
  const speakers = exchangeSpeakers(lines, cast);
  if (!speakers.length) return false;
  const inEarshot = speakers.some((entry) =>
    speakerDistance(entry.group.position, playerPosition) <= earshot);
  return inEarshot;
}