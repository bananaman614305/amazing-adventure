/**
 * loopfreeze — the guard for the per-frame world update.
 *
 * Why this exists: the render loop runs every rAF callback whether or not
 * anything on screen can move. While a conversation or the touch pause sheet
 * owns the frame, the player is frozen, the camera is held, and the dialogue
 * sheet sits over the canvas — yet the loop still ran the whole world update:
 * clock advance and phase sync, sun/moon/stars/clouds/weather repaints, NPC
 * paths, area and audio fades, step sounds, and the adaptive controllers'
 * frame-time sampling. On the weakest phones the suite profiles, a long
 * conversation was the most expensive thing in the game: the machine painted
 * a frozen world at full cost while a dialogue box hid most of it.
 *
 * Round 199 pauses the world, not the render. A frame that no UI state can
 * act on still calls `renderer.render(scene, camera)` — the dialogue sheet
 * must stay composited over a stable scene — but every call that advances
 * the world (clock, phase, sky, clouds, NPCs, audio fades, steps, map and
 * hint checks) is skipped, and the adaptive controllers are not fed a
 * frozen machine's frame time. When the conversation closes, the next frame
 * resumes the world at the same clock it paused on.
 *
 * The decision is the same question guidedsteer's canSteer asks, minus the
 * guided-walk requirement: should this frame advance the world? The module
 * is pure: no Three.js, no DOM, no clock reads, no randomness. Every export
 * is total — inputs are coerced with `Boolean()` so junk, `NaN` or missing
 * arguments can never throw and never produce `NaN`.
 */

/**
 * Whether this frame should advance the world.
 *
 * The world advances only when nothing owns the frame: the player is not
 * frozen, the dialogue element is hidden, and the touch pause sheet is
 * hidden. A conversation or pause freezes the player and holds the camera,
 * so no input, movement, audio or phase change can be valid while one is
 * open — but the frame still renders so the sheet stays composited.
 *
 * @param {*} playerFrozen - whether `player.frozen` is set.
 * @param {*} dialogueOpen - whether the dialogue element is visible.
 * @param {*} pauseOpen - whether the touch pause sheet is visible.
 * @returns {boolean} true only when the world may advance this frame.
 */
export function canAdvanceWorld(playerFrozen, dialogueOpen, pauseOpen) {
  return !Boolean(playerFrozen) && !Boolean(dialogueOpen) && !Boolean(pauseOpen);
}

/**
 * A single decision snapshot: whether the world advances, and the same
 * snapshot the frame loop consults for the adaptive controllers.
 *
 * Kept as one export so main.js makes one guarded read per frame instead of
 * re-deriving the predicate at three call sites, and so the frame's render
 * call and the frame's update calls always agree about the mode. The
 * controllers must see the same frozen verdict the world update did: a
 * paused machine's frame time says nothing about the hardware.
 *
 * @param {*} playerFrozen - whether `player.frozen` is set.
 * @param {*} dialogueOpen - whether the dialogue element is visible.
 * @param {*} pauseOpen - whether the touch pause sheet is visible.
 * @returns {{ advance: boolean, frozen: boolean }} `advance` for the world
 *   update, `frozen` (its negation) for the render and controller skip.
 */
export function frameMode(playerFrozen, dialogueOpen, pauseOpen) {
  const advance = canAdvanceWorld(playerFrozen, dialogueOpen, pauseOpen);
  return { advance, frozen: !advance };
}
