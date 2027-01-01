// The work-board outcome lines and Halden's toll prompt, lifted out of
// dialogue.js so the last plain-string job lines sit in seeded two-entry banks
// like every other spoken line in the game. Keeping them pure means a unit
// test can hold each bank to its contract without a browser: the first entry
// of every bank is the original literal verbatim, so any dialogue test or
// saved text that matches the original keeps holding, and the second says the
// same thing in the same voice with no new facts, so a repeat visit does not
// always read identically. The caller owns the seed (dialogue.js builds one
// per NPC talk count); this module never reads a clock or touches a global rng.

/**
 * A single draw in [0, 1) from the caller's rng for the job outcome banks. A
 * missing, throwing or non-finite draw yields 0.5, the midpoint, which on a
 * two-entry bank picks the second variant: deterministic, in range, and never
 * leaks NaN into a choice to index with. The caller owns the generator; this
 * is the only place randomness is touched.
 */
function roll(rng) {
  if (typeof rng !== 'function') return 0.5;
  let value;
  try {
    value = rng();
  } catch {
    return 0.5;
  }
  return Number.isFinite(value) ? value : 0.5;
}

/** Picks a bank entry from one draw, clamped so a bad draw cannot index out. */
function pick(bank, rng) {
  const index = Math.floor(roll(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}

// First entry of each bank is the original jobDoneLine literal verbatim; the
// second restates it for the same speaker without adding a fact the original
// did not state. The unknown-job default covers any other id, null or a
// non-string, because the dialogue must never print 'undefined' for a stale id.
const JOB_DONE_BANKS = {
  sweep: [
    'You sweep the steps until the stone shows through. Mara nods once, which from her is a speech.',
    'You sweep the steps until the stone shows through. Mara gives a single nod — from her, that is a speech.'
  ],
  carry: [
    'You haul crates until your arms ache. Oswin counts coins into your hand without looking up.',
    'You haul crates until your arms ache. Oswin counts out the coins into your hand without ever looking up.'
  ],
  drill: [
    'Halden puts you through the paces twice. By the end he is correcting your stance instead of ignoring you.',
    'Halden runs you through the paces twice. By the end he is fixing your stance instead of ignoring you.'
  ],
  default: [
    'You work until the job is done.',
    'You keep at the job until it is finished.'
  ]
};

/**
 * The line the work board shows when a job finishes. `jobId` picks the bank;
 * anything that is not a known string id falls back to the default bank rather
 * than throwing, so a stale job can never break the dialogue.
 */
export function jobDoneReply(jobId, rng) {
  const bank = typeof jobId === 'string' && Object.hasOwn(JOB_DONE_BANKS, jobId)
    ? JOB_DONE_BANKS[jobId]
    : JOB_DONE_BANKS.default;
  return pick(bank, rng);
}

// Halden's toll prompt. The first entry is the original template verbatim; the
// second says the same thing in the same guard's voice. Cost is interpolated
// only after a finiteness guard so a junk value can never render 'NaN coins'.
function tollRoll(rng) {
  if (typeof rng !== 'function') return 0;
  let value;
  try {
    value = rng();
  } catch {
    return 0;
  }
  return Number.isFinite(value) ? value : 0;
}

/**
 * Halden's toll prompt for a given cost. A non-finite or non-number cost is
 * read as 0 so the sentence stays well-formed; a hostile rng yields 0 and thus
 * the original first variant. One draw from `rng` picks the bank entry, clamped
 * so an out-of-range draw cannot index away from the bank.
 */
export function tollPromptLine(cost, rng) {
  const coins = typeof cost === 'number' && Number.isFinite(cost) ? cost : 0;
  const bank = [
    `The toll. ${coins} coins, or a good reason why not.`,
    `The toll stands at ${coins} coins — or give me a good reason why not.`
  ];
  const index = Math.floor(tollRoll(rng) * bank.length);
  return bank[Math.min(bank.length - 1, Math.max(0, index))];
}

// The line every shopkeeper's work menu opens with when no other intro is
// given. The work board supplies its own, so this only ever greets a player
// who took a refusal's "Show me the work." First entry is the original.
const WORK_MENU_INTRO_LINES = [
  '“Work is work. Pick something.”',
  '“Work is work. Choose a job.”'
];

/** The default work-menu intro line, chosen by one seeded draw. */
export function workMenuIntro(rng) {
  return pick(WORK_MENU_INTRO_LINES, rng);
}
