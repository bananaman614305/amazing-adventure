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

/** A finite index, truncated to an integer, or -1 for junk. */
function safeIndex(value) {
  return Number.isFinite(value) ? Math.trunc(value) : -1;
}

/**
 * The lines that became audible since the caller last spoke, as a batch.
 *
 * The exchange keeps advancing while the player is out of earshot, so the
 * caller cannot only look at the current line when it renders again: every line
 * from the last spoken index through `throughIndex` still owes the player its
 * words. Returning them as a batch lets the caller announce them in order and
 * take the returned cursor in one step, instead of each side keeping a second,
 * drifting copy of "what has been said".
 *
 * `canSpeak` is the gate: while the player cannot hear, the cursor must not move,
 * or a line that elapsed offscreen would be lost forever. Blank or broken lines
 * inside the pending range are consumed silently so one malformed line cannot
 * wedge the queue; the cursor still advances past them. Junk indexes and
 * non-array line lists are guarded so a hand-edited state can never turn into
 * an `undefined` announcement or an exception in the frame loop.
 */
export function ambientAnnouncementBatch(payload) {
  const p = payload && typeof payload === 'object' ? payload : {};
  const spoken = safeIndex(read(p, 'spokenIndex'));
  const lines = Array.isArray(read(p, 'lines')) ? read(p, 'lines') : [];
  const result = { texts: [], spokenIndex: spoken };
  const through = safeIndex(read(p, 'throughIndex'));
  if (!lines.length || through < 0 || through < spoken + 1) return result;
  const last = Math.min(through, lines.length - 1);
  if (!read(p, 'canSpeak')) return result;
  const from = Math.max(0, spoken + 1);
  for (let i = from; i <= last; i++) {
    const text = overheardAnnouncement(read(lines, i));
    if (text) result.texts.push(text);
  }
  result.spokenIndex = last;
  return result;
}
