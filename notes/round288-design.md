# Round 288 — A Coin the Plaza Can See

Round 287 gave the plaza fountain its second answer: one coin, tossed once
(`src/fountainwish.js`). The basin showed the coin from then on, but the water
was the only place that knew. Round 288 makes the toss a fact the plaza can
tell: the look into the fountain says the coin is there, the keeper answers it
when asked about the fountain, and the square's own talkers remark on it by
day. A spent coin the world remembers only as a mesh is a coin the world can
unsee; this round makes it a fact the plaza itself can witness.

- `src/fountain.js`: the look branches on `fountainWish` — the one flag the
  coin module writes, read defensively like the rest of the module's hostile-
  state handling. Daylight gets `WISHED_DAY_LINE` (the coin among your face
  and the daylight), dusk and night get `WISHED_DUSK_LINE` (the coin catching
  the lantern light). The wished dusk line deliberately does not read the wick
  glow: the coin catches the light either way, and a water that can show
  trimmed flames need not choose between two truths. The round-255 rain rule
  is untouched: a wet clock appends its sentence after the wished line, and a
  two-argument call stays byte-identical to before.
- `src/maraidle.js`: the fountain reply grows a third state. The trimmed wicks
  outrank the coin — Mara's line for the water keeps the trim it knows about,
  and the coin is never spoken beside it. The toss alone earns
  `FOUNTAIN_WISHED_REPLY` ("There is a brass coin in its water now. I saw it
  settle."): no quest, no phase and no other errand moves the answer, so a
  player who has never trimmed a wick still hears of the coin. The
  hostile-flags guard reads the coin the same way it reads the trim: a throwing
  getter cannot claim one.
- `src/ambient.js`: a new day-time script, `fountain_coin`, and its rung on the
  ladder. It sits below `bunting_taut` (a repair matters more than a coin) and
  above the road beyond the gate (whose rumour is older than both), and only
  by day, like the hitch — the coin is the plaza's quietest event and stale by
  dusk when the lamps are the story. The reachability guard in
  `tests/ambient.test.mjs` walks it from a fresh plaza with only the flag set,
  the same way the hitch and the lane wake are walked.
- No Three.js anywhere in the round; the mesh from round 287 is the whole
  visual. No manifest change: every edited file already ships. The browser
  check (`scripts/test-round288.mjs`) spends the coin through the same
  `api.fountainWish.perform()` the player uses, then walks the whole story in
  the shipped page: the look says the coin at noon, a wet clock still rains on
  the wished line, Mara's "The fountain" reply names it in the real dialogue
  UI, the plaza pair overhear the wished-coin script by day (and not by dusk
  or night), and the wish is still one-time — the refused toss leaves the coin
  in the basin and the look the only fountain answer.

Tests: `tests/fountain.test.mjs` gains the wished bank (day/night shared line,
day reads only the flag, the wished dusk line keeps off the wick glow, the rain
sentence still appends, hostile states never claim a coin, determinism). 
`tests/maraidle.test.mjs` gains the wished reply (the toss alone earns it at
every phase, the trim outranks it, a cleared or hostile flag restores the
fixed line). `tests/ambient.test.mjs` walks `fountain_coin` into reachability
and pins the ladder: above the road, below the hitch, below every errand, day
only, strict-true flag, hostile getter safe, real three-line exchange with
distinct opening and pair-selector parity.