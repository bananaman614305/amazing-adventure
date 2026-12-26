// Round 218 browser check: the dusk idle and the ending stop assuming a lit lane.
//
// Round 218 splits the dusk lantern beat in src/duskidle.js on the world's
// own rule (`laneLanternsShouldGlow`): a fresh save at dusk has a dark lane, so
// the beat must say the plaza's lamps are up and the lane is dark; only with
// `laneLanternsLit` set do the lines count a lit lane. The same rule now feeds
// the epilogue's lantern and exit clauses (src/endingtime.js). This script
// boots the real game and checks both through the real page:
//   1. the pure module's bank split on a fresh vs lit state at dusk and night;
//   2. Pip's real dialogue opening at dusk with a dark lane speaks the dark
//      bank, and with the flag set speaks the lit bank;
//   3. the DOM ending at day, at dusk/night on a dark lane and at night with
//      the lane lit shows the matching clauses;
//   4. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round218.mjs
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

// Pip's day routine is (-4.6, -6.2) by the southwest lamp post; stand a stride
// east of it (TALK_RANGE is 2.6).
const WALK_TO_PIP = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(-2.0, -6.2, 0, 0);
  return true;
};
const openDialogue = () => {
  const a = window.amazingAdventure;
  const d = a.getDialogue();
  return { open: a.isDialogueOpen(), speaker: d?.speaker ?? null, text: d?.text ?? null };
};

// Every lane-lit line in src/duskidle.js and the two lane-dark lines, so the
// page checks can tell the banks apart without re-importing the bank arrays.
const LIT_RE = /every one of the four|Gold for about a minute|I count them every dusk/;
const DARK_RE = /plaza, and the lane dark|the market lane staying dark/;

const finishStory = (page) => page.evaluate(async () => {
  const a = window.amazingAdventure;
  const s = JSON.parse(JSON.stringify(a.getState()));
  const { QUEST_ORDER } = await import('./src/state.js');
  for (const id of QUEST_ORDER) s.quests[id] = 'done';
  a.setState(s);
  a.refreshHUD();
  await new Promise((r) => setTimeout(r, 200));
  return document.getElementById('epilogue').hidden;
});

const readEnding = (page) => page.evaluate(() => ({
  hidden: document.getElementById('epilogue').hidden,
  opening: document.getElementById('epilogue-opening').textContent,
  closing: document.getElementById('epilogue-closing').textContent
}));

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

  await page.evaluate(async () => {
    const d = await import('./src/duskidle.js');
    window.__r218 = { lanternOpening: d.lanternOpening, lanternsAlight: d.lanternsAlight };
  });

  // --- 1. the pure module's bank split on a fresh vs lit state -------------
  const banks = await page.evaluate(() => {
    const { lanternOpening } = window.__r218;
    const drain = (state, phase) => {
      const out = [];
      for (let i = 0; i < 512; i += 1) out.push(lanternOpening(state, phase, () => i / 512));
      return [...new Set(out)];
    };
    const fresh = { flags: {} };
    const lit = { flags: { laneLanternsLit: true } };
    return {
      duskFresh: drain(fresh, 'dusk'),
      duskLit: drain(lit, 'dusk'),
      nightFresh: drain(fresh, 'night'),
      dayLit: drain(lit, 'day')
    };
  });
  const allDark = (a) => a.length > 0 && a.every((l) => DARK_RE.test(l) && !LIT_RE.test(l));
  const allLit = (a) => a.length > 0 && a.every((l) => LIT_RE.test(l) && !DARK_RE.test(l));
  check('a fresh save at dusk deals only the lane-dark lines',
    allDark(banks.duskFresh), banks.duskFresh);
  check('a lit lane at dusk deals only the lane-lit lines',
    allLit(banks.duskLit), banks.duskLit);
  check('a fresh save at night deals only the lane-dark lines',
    allDark(banks.nightFresh), banks.nightFresh);
  check('day deals the lane-dark lines even with the flag set',
    allDark(banks.dayLit), banks.dayLit);

  // --- 2. Pip's real dialogue opening at dusk, lane dark vs lit -------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const state = a.getState();
    if (state && state.flags) state.flags.laneLanternsLit = false;
    a.setClock(87);
  });
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const pipDark = await page.evaluate(openDialogue);
  check('at dusk with a dark lane Pip\'s opening speaks the lane-dark bank',
    pipDark.open === true && DARK_RE.test(pipDark.text || '') && !LIT_RE.test(pipDark.text || ''),
    pipDark.text);

  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.getState().flags.laneLanternsLit = true;
    a.setClock(87);
  });
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const pipLit = await page.evaluate(openDialogue);
  check('at dusk with the lane lit Pip\'s opening speaks the lane-lit bank',
    pipLit.open === true && LIT_RE.test(pipLit.text || '') && !DARK_RE.test(pipLit.text || ''),
    pipLit.text);
  await page.keyboard.press('Escape');
  await sleep(200);

  // --- 3. the DOM ending at day, night dark, night lit ----------------------
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await finishStory(page);
  const day = await readEnding(page);
  check('a day ending says the lanterns are out until dusk and good light',
    day.hidden === false && /The lanterns are out until dusk/.test(squash(day.opening))
      && /while the light is still good/.test(squash(day.closing)), day);

  await page.evaluate(() => document.getElementById('epilogue-close').click());
  await sleep(150);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.getState().flags.laneLanternsLit = false;
    a.setClock(150);
  });
  await sleep(150);
  await page.evaluate(() => document.getElementById('ending-open').click());
  await sleep(250);
  const nightDark = await readEnding(page);
  check('a night ending on a dark lane says the lane is dark and walks out in the dark',
    nightDark.hidden === false && /The lane is dark/.test(squash(nightDark.opening))
      && /in the dark/.test(squash(nightDark.closing))
      && !/lanterns are lit|under the lanterns/i.test(squash(nightDark.opening) + squash(nightDark.closing)),
    nightDark);

  await page.evaluate(() => document.getElementById('epilogue-close').click());
  await sleep(150);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.getState().flags.laneLanternsLit = true;
    a.setClock(150);
  });
  await sleep(150);
  await page.evaluate(() => document.getElementById('ending-open').click());
  await sleep(250);
  const nightLit = await readEnding(page);
  check('a night ending on a lit lane says the lanterns are lit and walks out under them',
    nightLit.hidden === false && /The lanterns are lit/.test(squash(nightLit.opening))
      && /under the lanterns/.test(squash(nightLit.closing))
      && !/lane is dark|in the dark/i.test(squash(nightLit.opening) + squash(nightLit.closing)),
    nightLit);

  // --- 4. the pure clauses agree with the DOM at the live phase -------------
  const agree = await page.evaluate(async () => {
    const ending = await import('./src/endingtime.js');
    const a = window.amazingAdventure;
    const phase = a.environment.phase;
    const state = a.getState();
    return {
      phase,
      openingHas: document.getElementById('epilogue-opening').textContent.includes(ending.lanternClause(state, phase)),
      closingHas: document.getElementById('epilogue-closing').textContent.includes(ending.exitLightClause(state, phase))
    };
  });
  check('the pure clauses are the sentences the ending actually shows',
    agree.openingHas === true && agree.closingHas === true, agree);

  await page.screenshot({ path: resolve(pwDir, 'round218-ending-lit-lane.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round218-ending-lit-lane.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round218-ending-lit-lane.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 218 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
