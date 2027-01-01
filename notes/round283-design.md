# Round 283 — Begin again

A player who has started the story had no way back to the first morning short
of clearing site data. The game now offers "Begin again" once there is progress
to lose:

- `src/restart.js` (pure) owns the wording, the two-press arming rule and
  `hasProgress(state)` (any quest moved, any item, perk, outcome or memory, or
  a purse that has left the fresh six). `restartOffer(state, armed)` returns
  `{ show, armed, label }`.
- `src/main.js` shows the control on the start overlay (`#begin-again`) and in
  the journal's ending section (`#ending-begin-again`). The first press only
  arms the label into a confirmation; the second press clears the save store,
  resets the state to `createInitialState()`, clock to 8 and the player to the
  spawn (0, 13, yaw 0), resets the once-per-session ending flag and re-syncs
  the pickups and phase. With no progress the press does nothing.
- `window.amazingAdventure.restart` exposes `hasProgress`, `offer`, `press`.
- Unit tests: `tests/restart.test.mjs` (10 tests). Browser check:
  `scripts/test-round283.mjs` 8/8 PASS.
