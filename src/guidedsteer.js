/**
 * guidedsteer — the guard for guided-travel steering.
 *
 * Guided travel steers every frame by writing `player.yaw`, and a yaw write
 * rotates the camera through `syncCamera()` even while `player.frozen` gates
 * only the movement velocity. Because of that, a guided walk used to keep
 * turning the camera underneath an open dialogue or the touch pause sheet,
 * and the player lurched the moment the conversation closed. The guard has to
 * block the steering itself — not just the movement — whenever a conversation
 * or the pause sheet owns the frame, so this predicate answers one question
 * from plain values: should guided travel steer on this frame?
 *
 * The module is pure: no Three.js, no DOM, no clock reads, no randomness.
 * Every export is total — inputs are coerced with `Boolean()` so junk,
 * `NaN` or missing arguments can never throw and never produce `NaN`.
 */

/**
 * Whether guided travel should steer on this frame.
 *
 * Steering is allowed only when a guided walk is in progress and no modal
 * state (player frozen, dialogue open, pause sheet open) blocks the frame.
 *
 * @param {*} guidedActive - whether a guided walk is in progress.
 * @param {*} playerFrozen - whether `player.frozen` is set.
 * @param {*} dialogueOpen - whether the dialogue element is visible.
 * @param {*} pauseOpen - whether the touch pause sheet is visible.
 * @returns {boolean} true only when steering is allowed.
 */
export function canSteer(guidedActive, playerFrozen, dialogueOpen, pauseOpen) {
  return Boolean(guidedActive)
    && !Boolean(playerFrozen)
    && !Boolean(dialogueOpen)
    && !Boolean(pauseOpen);
}
