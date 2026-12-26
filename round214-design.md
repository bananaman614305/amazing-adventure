# Round 214 design — Sable's pre-terrace opening appends the standing greeting

The survey walked every Sable node and found the standing-greeting pattern
holding on four of the six opening sites: the terrace-seen openings,
the no-terrace fallback openings, and the "You again."/first-visit
variants all append `standingGreeting(state, 'sable')`. One site broke it.

## The gap

The pre-terrace, pre-terrace-visit opening — the branch that runs when
`knowsKey || knowsLanterns` (a lantern quest or key quest started) but
`!hasSeenTerrace` — read:

```
: `You have been busy. ${notes[0]}`;
```

That is the only Sable opening that appends no greeting. It is a
hand-built opening (not an idle block's text), but the rule from
rounds 213 and earlier is uniform: wherever the node opens, the
faction's standing suffix rides on the opening text, because the
greeting reflects the faction, which the caller owns. At neutral
standing the greeting is the empty string, so a fresh player sees no
change; at moved standing the keepers' words now ride after the note.

## The fix

One site in `src/dialogue.js` now appends the greeting:

- pre-terrace opening: `` `You have been busy. ${notes[0]}${standingGreeting(state, 'sable')}` ``

The idle text stays a strict prefix and exactly one suffix sentence is
appended, matching every other Sable opening.

## Tests

`tests/dialogue.test.mjs` gains one test: with a lantern quest started
but no terrace visit, the Sable pre-terrace opening keeps its neutral
idle note and, at warm keepers standing, the neutral text stays a
strict prefix and the warm text ends with the keepers greeting
("The Keepers are saying good things about you.").

## Checks

- `node --test tests/dialogue.test.mjs`
- Full unit suite, desktop/mobile browser suites once each this round.
- Trusted release verifications, prepare, review, advance toward PR.
