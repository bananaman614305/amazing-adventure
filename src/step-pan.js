// Pure stereo placement for a footstep heard from somewhere else in the square.
//
// Today every footstep is mixed straight into the master bus, so a villager
// walking past the player's left ear and one walking past the right ear sound
// identical: the only spatial cue is loudness, from npcStepGainScale. That is
// enough to tell "near" from "far" but it cannot tell "that way" from "the other
// way", and the square's crowd reads as a blob in front of the player rather
// than as people moving around them. This module answers one question, purely:
// given where the listener stands and which way they face, how far to the right
// or left is this sound?
//
// The answer is a stereo pan in [-1, 1], negative left, matching the Web Audio
// StereoPannerNode convention audio.js feeds it to. It is the sine of the angle
// between the listener's facing and the source: a sound exactly beside you pans
// hard, one dead ahead or behind stays centred. That is deliberate — using the
// raw side offset in metres would make a distant sound three metres to the right
// pan as hard as a near one, which is the opposite of what an ear expects. Using
// the sine keeps the answer scale-free, so a step 30 metres into the lane pans
// the same as one 3 metres into it at the same bearing, and loudness alone
// carries the distance.
//
// Two corrections matter. First, a sound at the listener's own feet has no
// meaningful bearing — the angle is undefined at zero distance and numerically
// wild just above it — so pan fades to centre inside STEP_PAN_NEAR. Second, the
// pan is widened by STEP_PAN_WIDTH rather than being a bare sine: a 45-degree
// off-axis step then reads at 0.71 of hard pan instead of being pinned to the
// edge, which leaves the centre of the field uncrowded when several villagers
// walk at once.
//
// Coordinates match src/player.js and src/compass.js: yaw 0 faces -Z, and the
// right-hand direction is (cos yaw, -sin yaw), which is the same basis the
// player's strafe input uses. No Three.js, no DOM, no clock, no randomness.
// Every export is total: junk, missing, NaN and Infinity inputs return a finite,
// frozen result and never throw.

/** Pan at or beyond this lateral weight is clamped to hard left/right. */
export const STEP_PAN_WIDTH = 1;

/** Metres inside which the pan fades linearly to centre. */
export const STEP_PAN_NEAR = 0.9;

function finite(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  if (!Number.isFinite(value)) return 0;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * Total. `listener` and `source` are `{ x, z }` world points (either may be
 * missing or junk, in which case it is the origin); `yaw` is the listener's
 * facing in radians, with anything non-finite treated as 0 (facing -Z).
 *
 * Returns a frozen `{ pan, side, distance, lateral }`:
 *  - `pan` — the value to hand a StereoPannerNode, always finite and inside
 *    [-STEP_PAN_WIDTH, STEP_PAN_WIDTH], negative left, positive right.
 *  - `side` — the metres the source lies to the listener's right (negative for
 *    left); this is the raw projection, so callers can report it as evidence.
 *  - `distance` — the flat (x,z) distance in metres, always >= 0.
 *  - `lateral` — `side / distance`, the sine of the bearing, 0 when the source
 *    sits exactly on the listener.
 */
export function stepPan(listener, source, yaw) {
  const lx = finite(listener && listener.x, 0);
  const lz = finite(listener && listener.z, 0);
  const sx = finite(source && source.x, lx);
  const sz = finite(source && source.z, lz);
  const heading = finite(yaw, 0);
  const dx = sx - lx;
  const dz = sz - lz;
  const distance = Math.hypot(dx, dz);
  // The listener's right-hand unit vector, from the same yaw basis player.js
  // strafes with: right = (cos yaw, -sin yaw).
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  const side = dx * rightX + dz * rightZ;
  const lateral = distance > 0 ? side / distance : 0;
  // Inside STEP_PAN_NEAR the bearing is not meaningful (the sound is at the
  // listener), so fade toward centre; beyond it the full lateral weight applies.
  const near = clamp(distance / STEP_PAN_NEAR, 0, 1);
  const pan = clamp(lateral * near * STEP_PAN_WIDTH, -STEP_PAN_WIDTH, STEP_PAN_WIDTH);
  return Object.freeze({ pan, side, distance, lateral });
}
