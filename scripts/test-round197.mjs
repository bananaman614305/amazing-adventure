// Round 197 browser check: the north wall answers at night, and it tells the
// truth when it does.
//
// Round 196's audit left one dusk-only surface: Pip's favour. Its guard is
// dusk-only on purpose — the lanterns light once — but the wall was silent at
// night, so a player who climbed it late got nothing and concluded the place
// was broken. src/state.js now refuses at night with "The lanterns are lit
// already...", and checkDuskWatch speaks that refusal once per night instead
// of meeting the player with silence. The unit suite pins the sentence; this
// script drives the real booted page so the behaviour is what is under test:
//
//   1. The state module's night refusal is truthful (never claims unlit) and
//      the dusk acceptance still works.
//   2. Standing on the terrace at night with the favour started speaks the
//      refusal, once, and leaves the quest where it was.
//   3. A second visit the same night is silent (the refusal does not spam).
//   4. A day visit is silent (nothing is offered or refused in daylight).
//   5. The dusk visit still accepts the favour exactly as before.
//
// Toasts last 3.2 s, so each "is it silent" probe waits past that before
// reading the stack; a refusal check polls both the toast stack and the live
// regions because the toast is the sighted cue and the live region the
// spoken one.
//
// Run: node scripts/test-round197.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

const DAY_CLOCK = 40;
const DUSK_CLOCK = 80;
const NIGHT_CLOCK = 150;

const NIGHT_REFUSAL = 'The lanterns are lit already.';
const DUSK_ACCEPTED = 'You watched the lanterns light up from the wall.';
// A toast lives 3.2 s; the silence probes wait a little past that so an old
// toast cannot be mistaken for a new one.
const TOAST_LIFETIME = 3600;

const readToasts = (page) => page.evaluate(() =>
  [...document.querySelectorAll('#toast-stack > *')].map((t) => t.textContent.trim()));
const readSpoken = (page) => page.evaluate(() => ({
  alert: window.amazingAdventure.srAlertText(),
  live: window.amazingAdventure.srLiveText()
}));

async function waitForToast(page, needle, timeoutMs = 8000) {
  const start = Date.now();
  let toasts = await readToasts(page);
  while (!toasts.some((t) => t.includes(needle))) {
    if (Date.now() - start > timeoutMs) break;
    await sleep(150);
    toasts = await readToasts(page);
  }
  return toasts;
}

async function waitForSpoken(page, needle, timeoutMs = 8000) {
  const start = Date.now();
  let regions = await readSpoken(page);
  while (!regions.alert.includes(needle) && !regions.live.includes(needle)) {
    if (Date.now() - start > timeoutMs) break;
    await sleep(150);
    regions = await readSpoken(page);
  }
  return regions;
}

const putOnTerrace = (page) => page.evaluate(() => {
  const a = window.amazingAdventure;
  const t = a.TERRACE || { minX: -6, maxX: 6, minZ: -16.5, maxZ: -13.2, height: 1.2 };
  a.player.position.set(
    (t.minX + t.maxX) / 2,
    (t.height || 1.2) + 0.05,
    (t.minZ + t.maxZ) / 2
  );
});

const setClock = (page, seconds) => page.evaluate((v) => {
  window.amazingAdventure.setClock(v);
}, seconds);

try {
  const pageErrors = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  // --- 1. the module's own contract on the live page ---------------------
  //
  // The same import the game's frame calls (main.js checkDuskWatch), so this
  // is not a copy of the rule: it is the rule.
  const contract = await page.evaluate(async () => {
    const { startCheer, watchLanterns, createInitialState, questStatus } = await import('./src/state.js');
    const s = createInitialState();
    startCheer(s);
    const night = watchLanterns(s, 'night');
    const day = watchLanterns(s, 'day');
    const dusk = watchLanterns(s, 'dusk');
    return {
      night: { changed: night.changed, message: night.message },
      day: { changed: day.changed, message: day.message },
      dusk: { changed: dusk.changed, message: dusk.message },
      status: questStatus(s, 'cheer')
    };
  });
  check('the night refusal is truthful: it never claims the lanterns are unlit',
    contract.night.changed === false && !/not lit/.test(contract.night.message) && /lit already/.test(contract.night.message),
    contract.night);
  check('the day refusal keeps its forward-looking wording',
    contract.day.changed === false && /not lit yet/.test(contract.day.message),
    contract.day);
  check('the dusk visit still accepts the favour',
    contract.dusk.changed === true && contract.status === 'watched',
    { dusk: contract.dusk, status: contract.status });

  // --- 2. the live walk: start the favour, climb the wall at night --------
  //
  // The favour is started on the live state the way the dialogue's own action
  // does it (startCheer is the function that action calls). The night refusal
  // must be spoken by the running game, not just by the module above.
  const start = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startCheer, questStatus } = await import('./src/state.js');
    const s = a.getState();
    const r = startCheer(s);
    return { changed: r.changed, status: questStatus(s, 'cheer') };
  });
  check('the favour is started on the live state for the wall walk',
    start.changed === true && start.status === 'started', start);

  await setClock(page, NIGHT_CLOCK);
  await sleep(250);
  // Take the player off the terrace, let a frame settle, then put them on it:
  // the refusal is the frame's reaction to arriving, which is what a player does.
  await page.evaluate(() => {
    window.amazingAdventure.player.position.set(0, 0.05, -2);
  });
  await sleep(250);
  await putOnTerrace(page);
  const nightToasts = await waitForToast(page, NIGHT_REFUSAL);
  const nightSpoken = await waitForSpoken(page, NIGHT_REFUSAL);
  const afterNight = await page.evaluate(() => window.amazingAdventure.getState().quests?.cheer || null);
  check('a night visit to the wall speaks the truthful refusal',
    nightToasts.some((t) => t.includes(NIGHT_REFUSAL))
      && (nightSpoken.live.includes('lit already') || nightSpoken.alert.includes('lit already')),
    { toasts: nightToasts, spoken: nightSpoken });
  check('the night visit leaves the favour where it was (not accepted at night)',
    afterNight === 'started', { status: afterNight });

  // --- 3. once per night --------------------------------------------------
  //
  // Stand still past a toast's lifetime: the refusal must not repeat. The
  // check reads the stack rather than trusting a timer, and the phase must
  // still be night at the end (a phase flip would reset the once-flag).
  await sleep(TOAST_LIFETIME);
  const againToasts = await readToasts(page);
  const phaseNow = await page.evaluate(() => window.amazingAdventure.environment?.phase ?? null);
  check('the refusal speaks once: standing on the wall all night stays quiet',
    !againToasts.some((t) => t.includes(NIGHT_REFUSAL)) && phaseNow === 'night',
    { toasts: againToasts, phase: phaseNow });

  // --- 4. daylight is silent ---------------------------------------------
  //
  // The wall has nothing to offer in the day and nothing to explain: the
  // favour names dusk, and a refusal here would be noise. This also proves
  // the speaking branch is gated by phase, not just by quest status.
  await setClock(page, DAY_CLOCK);
  await sleep(250);
  await page.evaluate(() => {
    window.amazingAdventure.player.position.set(0, 0.05, -2);
  });
  await sleep(250);
  await putOnTerrace(page);
  await sleep(TOAST_LIFETIME);
  const dayToasts = await readToasts(page);
  const afterDay = await page.evaluate(() => ({
    quest: window.amazingAdventure.getState().quests?.cheer || null,
    phase: window.amazingAdventure.environment?.phase ?? null
  }));
  check('a day visit to the wall is silent and leaves the favour untouched',
    !dayToasts.some((t) => t.includes(NIGHT_REFUSAL)) && !dayToasts.some((t) => t.includes(DUSK_ACCEPTED))
      && afterDay.quest === 'started' && afterDay.phase === 'day',
    { toasts: dayToasts, ...afterDay });

  // --- 5. dusk still accepts ---------------------------------------------
  //
  // The whole round must not have broken the favour. The player is already on
  // the wall, so the dusk frame is the same arrival that used to work. The
  // phase change itself toasts the dusk announcement, so the check looks for
  // the acceptance sentence specifically rather than for a lone toast.
  await setClock(page, DUSK_CLOCK);
  const duskToasts = await waitForToast(page, DUSK_ACCEPTED);
  const afterDusk = await page.evaluate(() => window.amazingAdventure.getState().quests?.cheer || null);
  check('the dusk visit still accepts the favour from the wall',
    duskToasts.some((t) => t.includes(DUSK_ACCEPTED)) && afterDusk === 'watched',
    { toasts: duskToasts, status: afterDusk });

  await page.screenshot({ path: resolve(pwDir, 'round197-night-wall.png') });
  check('screenshot saved at the night-wall close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round197-night-wall.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round197-night-wall.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 197 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
