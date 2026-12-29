// Round 243 browser check: the terrace answers back.
//
// The north terrace is the game's one landmark viewpoint — Pip's dusk watch
// and Sable's four readings both happen on this slab — yet until round 243
// standing up there and pressing use answered "Nothing close enough to use",
// the same dead end the fountain had before round 219. This boots the real
// game and checks, through the real page:
//   1. standing on the slab, the nearest interactable is the terrace railing,
//      labelled 'look out over the plaza';
//   2. pressing E speaks the day line to the live region and toasts the same
//      sentence, and that line never claims lamps are burning or the gate is
//      open;
//   3. at dusk the line speaks of the four plaza lamps, untrimmed bank, and
//      the trimmed-wick wording appears only when the wicks are trimmed;
//   4. a lit lane adds the lane clause and a returned key adds the open gate
//      at dusk, and both disappear again when the flags are cleared;
//   5. in daylight a lit lane is never mentioned, and the day line stays the
//      same trimmed or not;
//   6. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round243.mjs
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
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();

// The slab centre is where the railing answers; the player stands there the
// way a real one does after climbing the ramp.
const AT_TERRACE = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(0, -14.5, 0, 0);
  return true;
};

const nearest = (page) => page.evaluate(() => {
  const list = window.amazingAdventure.interactables();
  return list[0] ? { kind: list[0].kind, label: list[0].label, distance: list[0].distance } : null;
});

const pressUse = async (page, expect) => {
  // The live region is a polite queue that holds each sentence ~1.2 s so a
  // reader can finish it. On the terrace the queue is longer than at the
  // fountain — the first climb announces its own scenic line, the arrival
  // prompt follows — so a fixed sleep reads whatever is draining at that
  // moment, not the answer. Instead: read the toast early (it lives ~3 s),
  // then poll the live region until the expected sentence actually lands,
  // bounded so a wrong answer still fails with evidence rather than hanging.
  await page.keyboard.press('E');
  await sleep(400);
  const toast = await page.evaluate(() => {
    const toasts = [...document.querySelectorAll('.toast')].map((el) => el.textContent);
    return toasts[toasts.length - 1] ?? null;
  });
  const deadline = Date.now() + 9000;
  let live = '';
  while (Date.now() < deadline) {
    live = await page.evaluate(() => window.amazingAdventure.srLiveText());
    if (expect ? expect.test(live) : Boolean(live)) break;
    await sleep(300);
  }
  const alert = await page.evaluate(() => window.amazingAdventure.srAlertText());
  return { toast, live, alert };
};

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
  await sleep(500);

  // --- 1. the railing is the nearest interactable on the slab ---------------
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(200);
  await page.evaluate(AT_TERRACE);
  await sleep(900); // let the first-climb toast and announcement drain
  const atSlab = await nearest(page);
  check('standing on the terrace slab the railing is the nearest interactable',
    atSlab && atSlab.kind === 'terrace' && atSlab.label === 'look out over the plaza' &&
    Number.isFinite(atSlab.distance),
    atSlab);

  // --- 2. pressing E speaks the same sentence as the toast, day line --------
  const day = await pressUse(page, /daylight/i);
  check('E at the railing in daylight toasts and announces the day line',
    /daylight/i.test(day.toast || '') && squash(day.live) === squash(day.toast) &&
    !/lamp/i.test(day.live || '') && !/trimmed/i.test(day.live || '') && !/gate/i.test(day.live || ''),
    { toast: day.toast, live: squash(day.live).slice(0, 160) });

  // --- 3. dusk: plaza lamps burning; trimmed wording only when trimmed ------
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(300);
  await page.evaluate(AT_TERRACE);
  await sleep(400);
  const dusk = await pressUse(page, /four plaza lamps are burning/i);
  check('at dusk the railing speaks of the plaza lamps, untrimmed bank',
    /four plaza lamps are burning/i.test(dusk.live || '') && !/trimmed/i.test(dusk.live || '') &&
    !/lane/i.test(dusk.live || '') && !/gate/i.test(dusk.live || ''),
    { live: squash(dusk.live).slice(0, 160) });

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.wicksTrimmed = true;
    a.setState(s);
    a.setClock(87);
  });
  await sleep(300);
  await page.evaluate(AT_TERRACE);
  await sleep(400);
  const trimmed = await pressUse(page, /trimmed flames steady and bright/i);
  check('with the wicks trimmed the railing says the trimmed flames are steady and bright',
    /trimmed flames steady and bright/i.test(trimmed.live || ''),
    { live: squash(trimmed.live).slice(0, 160) });

  // A trimmed wick in daylight is indistinguishable from an untrimmed one.
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(300);
  await page.evaluate(AT_TERRACE);
  await sleep(400);
  const dayTrimmed = await pressUse(page, /daylight/i);
  check('trimmed wicks do not change the day line',
    squash(dayTrimmed.live) === squash(day.live),
    { live: squash(dayTrimmed.live).slice(0, 160) });

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.wicksTrimmed = false;
    s.quests.wicks = 'none';
    a.setState(s);
    a.setClock(87);
  });
  await sleep(200);

  // --- 4. a lit lane adds the lane clause and a done key adds the open gate -
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.laneLanternsLit = true;
    s.quests.key = 'done';
    a.setState(s);
  });
  await sleep(300);
  await page.evaluate(AT_TERRACE);
  await sleep(400);
  const lit = await pressUse(page, /north gate stands open/i);
  check('a lit lane adds the lane clause and a returned key adds the open gate at dusk',
    /lane’s lanterns are burning/i.test(lit.live || '') && /north gate stands open/i.test(lit.live || ''),
    { live: squash(lit.live).slice(0, 200) });

  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.laneLanternsLit = false;
    a.setState(s);
  });
  await sleep(300);
  await page.evaluate(AT_TERRACE);
  await sleep(400);
  const dark = await pressUse(page, /north gate stands open/i);
  check('a dark lane loses the lane clause while the open gate stays',
    !/lane/i.test(dark.live || '') && /north gate stands open/i.test(dark.live || ''),
    { live: squash(dark.live).slice(0, 200) });

  // --- 5. in daylight a lit lane is never mentioned -----------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.laneLanternsLit = true;
    a.setState(s);
    a.setClock(10);
  });
  await sleep(300);
  await page.evaluate(AT_TERRACE);
  await sleep(400);
  const dayLitLane = await pressUse(page, /daylight/i);
  check('daylight never mentions the lane, lit or not',
    !/lane/i.test(dayLitLane.live || '') && /daylight/i.test(dayLitLane.live || ''),
    { live: squash(dayLitLane.live).slice(0, 160) });

  // --- 6. a player who has not climbed is not offered the view ------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -8.0, 0, 0);
  });
  await sleep(400);
  const offSlab = await page.evaluate(() => window.amazingAdventure.interactables()
    .filter((e) => e.kind === 'terrace').length);
  check('a player at the foot of the ramp is not offered the railing',
    offSlab === 0, { terraceEntries: offSlab });

  // --- 7. screenshot and page errors --------------------------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -14.5, 0, 0);
    a.setClock(87);
  });
  await sleep(400);
  await page.screenshot({ path: resolve(pwDir, 'round243-terrace-railing.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round243-terrace-railing.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round243-terrace-railing.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 243 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
