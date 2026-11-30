// The spoken form of a line the player overhears two NPCs exchange.
//
// Overheard lines appear in a small DOM panel that a screen reader does not read
// just because it changed. The visible panel renders every line up to the current
// one each time, but the live region should speak each line only once, so the
// wording belongs here rather than being duplicated at the announcement call.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random. The
// export is total: malformed or hand-edited line data is guarded rather than
// thrown, and a line without usable words is silently skipped by returning an
// empty string.

/**
 * Reads a property without letting a hostile getter escape. A missing or throwing
 * property is indistinguishable from an absent one, which is the safe answer:
 * never interpolate 'undefined' or NaN into something a screen reader will say.
 */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** Returns a trimmed string, or '' for anything that cannot be spoken. */
function spoken(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The sentence to send to the live region for one overheard line. The caller
 * holds the "already spoken" index; this function only decides the wording.
 */
export function overheardAnnouncement(line) {
  const name = spoken(read(line, 'speakerName')) || spoken(read(line, 'speakerId'));
  const text = spoken(read(line, 'text'));
  if (!text) return '';
  return name ? `${name}: ${text}` : text;
}

/**
 * Dispatcher used by tests and any future callers that carry a kind with their
 * payload. Unknown kinds are silent: inventing words for an event the game did
 * not describe would be worse than saying nothing.
 */
export function ambientAnnouncement(kind, payload) {
  if (kind !== 'overheard') return '';
  const line = read(payload, 'line');
  return overheardAnnouncement(line === undefined ? payload : line);
}
