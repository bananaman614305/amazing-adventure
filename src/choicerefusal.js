// The shape of a refusal: one classifier for every choice result in the game.
//
// Dialogue handlers return `{ changed, message }`, and main.js has to turn a
// `changed: false` result into either a neutral no-op or a refusal sound. For
// years it did that with a text regex — match "nothing for you", "will not",
// "need 3 coins" and so on — and the regex missed real refusals: the work board
// hands out slips whose refusal sentences ("There is no work here.",
// "They could not think better of you...") say none of the magic words, so the
// player heard the friendly "choose" chime instead of the "refuse" chime when
// the game said no.
//
// The regex was a proxy for a fact that is already in the result's shape: every
// refusal the game builds returns `changed: false` WITH a message, and every
// neutral no-op returns `changed: false` with an empty one. That invariant is
// the contract — this module is the one place that states it, so the two sides
// cannot drift apart. Kept pure so the rule is unit-testable and cannot change
// under different dialogue runs.

/**
 * Classify a choice result into the cue main.js plays for it.
 *
 * The contract, verified against every `{ changed, message }` producer in
 * src/: a refusal is exactly an unchanged result that still has something to
 * say; an unchanged result with an empty message is a no-op (the player asked
 * for something that simply was not there), and a changed result is always a
 * success of one kind or another. Any result that does not match this shape —
 * junk, a missing message, a non-object — is treated as a no-op rather than a
 * refusal, because a sound cue must never be the thing that throws.
 *
 * Returns 'refuse' | 'quest' | 'work' | 'choose' | 'neutral', so the caller
 * can map the classifier straight onto the audio cues without re-reading the
 * rules.
 */
export function classifyChoiceResult(result) {
  if (!result || typeof result !== 'object') return 'neutral';
  const changed = result.changed === true;
  const message = typeof result.message === 'string' ? result.message : '';
  if (changed && /Quest (started|complete)/.test(message)) return 'quest';
  if (changed && /Reputation:/.test(message)) return 'work';
  if (!changed && message !== '') return 'refuse';
  if (changed) return 'choose';
  return 'neutral';
}
