// How the controls are named to the player, on the device that player holds.
//
// Three separate spots were telling a phone about a keyboard. The interaction
// hint strip drew a bold E over a thumb button that says Talk, because
// refreshHint never asked what device it was on and re-unhid the strip every
// frame after touch mode had hidden it once. Guided travel promised "press G or
// any movement key to stop" when the stop control on a phone is the Take me
// button under the thumb. And the use-key sentences kept their own private copy
// of the device rule. One module decides those words, so the strip, the spoken
// announcement and the tracker cannot drift into three accounts of the same
// controls.
//
// The rule is deliberately narrow: a keyboard device is the default, because
// the game still boots into keyboard mode on a laptop and because junk input
// should read as the conservative choice rather than inventing a touch screen.
// Only the exact string 'touch' selects the thumb-button wording.
//
// Pure by construction: no Three.js, no DOM, no clock reads, no Math.random.
// Every export is total: junk device values read as the keyboard, a missing or
// non-string label reads as '' (no hint) rather than 'undefined', and every
// property read goes through a guard so a throwing getter cannot escape into a
// UI event.

import { distancePhrase, sentenceCase } from './compass.js';

/** A property read that cannot be sprung by a throwing getter or proxy. */
function read(source, key) {
  if (!source || (typeof source !== 'object' && typeof source !== 'function')) return undefined;
  try {
    return source[key];
  } catch (e) {
    return undefined;
  }
}

/** A usable label: a non-empty trimmed string, or '' for everything else. */
function labelOf(source) {
  const raw = read(source, 'label');
  return typeof raw === 'string' ? raw.trim() : '';
}

/** How to name the interaction control on the device in hand. */
export function useAction(device) {
  return device === 'touch' ? 'tap Use' : 'press E';
}

/** Whether the device is driven by a thumb rather than a keyboard. */
export function isTouch(device) {
  return device === 'touch';
}

/**
 * What the keyboard hint strip should show, as `{ key, label }`, or null when
 * the device has no keyboard to press. On touch the thumb button is the
 * control, and its label already says what it will do; a strip above it naming
 * E is not just redundant, it is wrong.
 *
 * Returns null for a blank label on every device: an empty prompt is worse than
 * no prompt, and the caller hides the strip either way.
 */
export function interactionHint(options) {
  const device = read(options, 'device');
  const label = labelOf(options);
  if (device === 'touch' || !label) return null;
  return { key: 'E', label };
}

/**
 * The sentence a guided walk speaks as it starts. The stop instruction has to
 * name a control the player actually has: G and the movement keys on a
 * keyboard, the Take me button on touch, which toggles the walk off. The
 * distance phrase comes from the compass module so the walk and the compass
 * describe the same distance in the same words.
 *
 * An empty label returns '' rather than a sentence about "": the caller only
 * ever asks with a real target, and a sentence with a hole in it should not be
 * spoken at all.
 */
export function travelStartLine(options) {
  const device = read(options, 'device');
  const label = labelOf(options);
  if (!label) return '';
  const raw = read(options, 'distance');
  const distance = typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
  const stop = device === 'touch'
    ? 'tap Take me again to stop'
    : 'press G or any movement key to stop';
  return sentenceCase(`${label} is ${distancePhrase(distance)}. Walking there now; ${stop}.`);
}