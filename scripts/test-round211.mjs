// Round 211 browser check: the dusk light speaks.
//
// The cheer quest sends the player to the north wall at dusk to watch the
// lanterns light the plaza, and every idle block now opens on a phase-aware
// lantern observation when the dusk light is up and no live fact and no
// remembered topic has won the opening. This script boots the real game and
// proves, through the actual dialogue nodes, that:
//   1. at dusk (clock 87, inside the dusk phase) Pip opens on a lantern
//      observation, not the generic "I run messages";
//   2. at day (clock 35) the same fresh state keeps the generic default;
//   3. the live-fact opening (the held ribbon) still outranks the dusk light;
//   4. the recalled topic still outranks the dusk light;
//   5. no page errors fire, and a screenshot is saved by byte size only.
//
// Run: node scripts/test-round211.mjs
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
  return { open: a.isDialogueOpen(), speaker: d?.speaker ?? null, text: d?.text ?? null, choices: d?.choices ?? [] };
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
  await page.click('#play').catch(() => {});
  await sleep(600);

  // --- 1. the pure module is total on the live page ------------------------
  const contract = await page.evaluate(async () => {
    const { lanternsAlight, lanternOpening } = await import('./src/duskidle.js');
    return {
      dusk: lanternsAlight('dusk'),
      night: lanternsAlight('night'),
      day: lanternsAlight('day'),
      junk: lanternsAlight(null),
      line: lanternOpening({}, 'dusk', () => 0.5)
    };
  });
  check('lanternsAlight is true at dusk and night, false at day and on junk',
    contract.dusk === true && contract.night === true && contract.day === false && contract.junk === false,
    contract);

  // --- 2. at dusk Pip opens on the lanterns --------------------------------
  // Fresh state, nothing remembered: the dusk light is the only fact to
  // remark on, so the opening is a lantern observation, not the generic line.
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dDusk = await page.evaluate(openDialogue);
  check('Pip opens a dialogue at dusk', dDusk.open === true && /[Pp]ip/.test(dDusk.speaker || ''), dDusk);
  check('at dusk Pip remarks on the lit lanterns',
    /lantern|dusk/.test(dDusk.text || '') && !/I run messages/.test(dDusk.text || ''),
    dDusk.text);

  // --- 3. at day the same fresh state keeps the generic default ------------
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(() => window.amazingAdventure.setClock(35));
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dDay = await page.evaluate(openDialogue);
  check('at day Pip keeps the generic default line',
    /I run messages|lanterns at dusk|notice things/.test(dDay.text || '') && !/lanterns have lit|lanterns are up|waiting for the dusk/.test(dDay.text || ''),
    dDay.text);

  // --- 4. the live-fact opening still outranks the dusk light --------------
  // Hand Pip's ribbon to the player through the real quest function, then
  // open the dialogue at dusk again: the held keepsake must win the opening
  // over the lantern observation. (The cheer quest is set done by the same
  // call, but the ribbon is the first live fact Pip checks.)
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.startCheer(a.getState());
    state.watchLanterns(a.getState(), 'dusk');
    state.tellPipAboutLanterns(a.getState());
  });
  await sleep(300);
  await page.evaluate(() => window.amazingAdventure.setClock(87));
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dRibbon = await page.evaluate(openDialogue);
  check('the held ribbon outranks the dusk light at dusk',
    /ribbon/i.test(dRibbon.text || ''), dRibbon.text);

  // --- 5. the recalled topic still outranks the dusk light -----------------
  // Remove the ribbon, remember a topic Pip should recall, and reopen at
  // dusk: the recall must win the opening over the lantern observation.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    state.inventory = state.inventory.filter((it) => it !== 'pip_ribbon');
    state.memory.pip = { talks: 1, lastTopic: 'trader', opinion: 0 };
  });
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dRecall = await page.evaluate(openDialogue);
  check('the recalled topic outranks the dusk light at dusk',
    /You asked whether Oswin pays me/.test(dRecall.text || ''), dRecall.text);

  // --- 6. the dusk opening is not claimed at day for a walked round --------
  // A player who only walked the lane at day must not hear the dusk line at
  // day, even with a lantern errand done: the phase owns the beat.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(() => window.amazingAdventure.setClock(35));
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = a.getState();
    state.memory.pip = { talks: 1, lastTopic: null, opinion: 0 };
  });
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dDay2 = await page.evaluate(openDialogue);
  check('at day a met player still keeps a default or back-again line, not the dusk beat',
    !/lanterns have lit|lanterns are up|waiting for the dusk|I count them every dusk/.test(dDay2.text || ''),
    dDay2.text);

  await page.screenshot({ path: resolve(pwDir, 'round211-dusk-light.png') });
  check('screenshot saved at Pip at dusk (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round211-dusk-light.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round211-dusk-light.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 211 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
