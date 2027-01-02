# Round 272 — Oswin's fresh node opens on oswinIdle's ladder

Why: rounds 269 and 270 gave Halden and Sable the opening on their idle module's
text; a survey of `src/dialogue.js` found Oswin's fresh/default node (lines
629–648 before this round) was the last one still opening on a hand-built line.
Its `idleChoices(oswinIdle(state, idleRng(state, 'oswin'), ctx.phase), ...)`
computed the whole live-fact ladder — debt, favour, lit lane, recalled topic,
dusk lanterns, generic bank — and threw the text away, opening on
"Still browsing? Everything is for sale twice over." or "Stall is open.
Everything worth having is worth haggling for." instead. So a player who had
never helped Oswin never heard any of the ladder text, and the `mem.talks > 0`
arm owned a recall-like line the pure module could never emit.

Change: `src/dialogue.js` — the default node now builds one `idle` object,
opens on `` `${idle.node.text}${standingGreeting(state, 'oswin')}` `` and feeds
the same object to `idleChoices`. The unused `mem` local in `talk` was removed
along with the hand-built pair. No other Oswin branch changed: the oil, night,
walked and done nodes are hand-built for reasons that still hold (open
transactions, the night-order gate, the lantern-done payoff).

Note on one earlier pin: the round-216 test "a live debt reaches Oswin's fresh
node as the idle block's opening" asserted the fresh node kept the hand-built
greeting (it was written to show the debt was *not* observed there). It now
asserts the opposite — the debt bank opens the fresh node — and a second test
pins the rest of the ladder (favour, lit lane, recall, dusk) on the fresh node.

Tests: `tests/dialogue.test.mjs` gains "Oswin's fresh node opens on the idle
ladder, tier by tier (round 272)" — generic, favour, lit lane, recall, dusk,
no hand-built pair at any tier, dusk differs from day, warm/trusted greeting
still appends. `scripts/test-round272.mjs` checks the pure ladder in the
served bundle, then the live fresh opening, a live favour swap, the live dusk
opening (clock 75), the surviving standing choices and idle topics, screenshot
bytes only, no page errors. 7/7 PASS.

Not split across subagents: a single dialogue-node wiring plus its tests; no
independent second part.
