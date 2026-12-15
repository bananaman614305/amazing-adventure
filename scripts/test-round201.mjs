// Round 201 browser check: Mara's idle small-talk block reads the live world.
//
// Mara is the NPC most players come back to -- the wick round, the promise and
// the lane's arrears all pass through her door -- and after rounds 188, 189 and
// 200 she was the last cast member whose every line was the current errand or a
// fixed answer. src/maraidle.js gives her the same pure idle block as the rest
// of the cast: an opening that reads live state (her promise in the pack, the
// settled arrears, the lit lanterns, else a remembered topic, else a greeting),
// plus four choices (lanterns, arrears, wicks, fountain) whose replies read the
// live quest rows. This script boots the real game and proves, through Mara's
// actual dialogue, that the block appears where it should and that choosing a
// topic records it for the next visit.
//
// Run: node scripts/test-round201.mjs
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

// Mara's day post is (3.2, 4.4); stand a stride south of it and face north.
const WALK_TO_MARA = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(3.2, 6.4, Math.PI, 0);
  return true;
};

const IDLE_LABELS = ['The lanterns', 'The arrears', 'The wicks', 'The fountain'];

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

  // --- 1. the pure module on the live page ---------------------------------
  const contract = await page.evaluate(async () => {
    const { maraIdle } = await import('./src/maraidle.js');
    const stub = () => 0.5;
    return {
      hostile: maraIdle(null, null),
      fresh: maraIdle({}, stub)
    };
  });
  const hostileOk = contract.hostile && contract.hostile.changed === false
    && contract.hostile.node && contract.hostile.node.speaker === 'Mara the Keeper'
    && Array.isArray(contract.hostile.node.choices) && contract.hostile.node.choices.length === 4;
  check('the module is total and returns the idle node shape',
    hostileOk && contract.fresh && contract.fresh.changed === true
      && contract.fresh.node.choices.every((c) => typeof c.reply === 'string' && c.reply.length > 0),
    { hostileSpeaker: contract.hostile?.node?.speaker, choices: contract.hostile?.node?.choices?.length });

  // --- 2. the default branch carries the idle block ------------------------
  // Fresh game, lanterns untouched: open Mara at her post, expect the errand
  // hook, the fixed "Who are you?" and the four idle topics.
  await page.evaluate(WALK_TO_MARA);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const d0 = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return { open: a.isDialogueOpen(), speaker: d?.speaker ?? null, text: d?.text ?? null, choices: d?.choices ?? [] };
  });
  check('Mara opens on a fresh game', d0.open === true && /[Mm]ara/.test(d0.speaker || ''), d0);
  check('Mara offers the idle small-talk block beside the lantern hook',
    IDLE_LABELS.every((l) => d0.choices.some((c) => c.includes(l)))
      && d0.choices.some((c) => /lanterns look low/.test(c))
      && d0.choices.includes('Leave'),
    { choices: d0.choices });

  // --- 3. choosing a topic speaks the pure reply and remembers it ----------
  const fountain = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /The fountain/.test((e.textContent || '').trim()));
    el?.click();
    return !!el;
  });
  await sleep(700);
  const dFountain = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      text: d?.text ?? null,
      lastTopic: a.getState().memory.mara?.lastTopic ?? null
    };
  });
  check('the fountain question is offered and clickable', fountain === true, { clicked: fountain });
  check('the fountain answer is the pure module\'s fixed line',
    /fountain was here before the lanterns/.test(dFountain.text || ''), dFountain);
  check('taking the fountain question records the topic', dFountain.lastTopic === 'fountain', dFountain);

  // --- 4. the lit-lanterns done node keeps the block -----------------------
  // Apply the lantern errand through the real quest functions on the live
  // state object, then reopen Mara: the done node's fixed text must show and
  // the four idle topics must still be offered.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    const s = a.getState();
    state.startLanterns(s);
    state.buyOilWithPromise(s);
    state.deliverOil(s);
  });
  await sleep(300);
  await page.evaluate(WALK_TO_MARA);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dDone = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      text: d?.text ?? null,
      choices: d?.choices ?? [],
      quest: a.getState().quests.lanterns,
      hasPromise: a.getState().inventory.includes('keeper_promise')
    };
  });
  check('the lantern quest reads done on the live state',
    dDone.quest === 'done' && dDone.hasPromise === true, dDone);
  check('the done node still offers the idle small-talk block',
    dDone.open === true
      && IDLE_LABELS.every((l) => dDone.choices.some((c) => c.includes(l)))
      && dDone.choices.includes('Leave'),
    { text: (dDone.text || '').slice(0, 60), choices: dDone.choices });

  await page.screenshot({ path: resolve(pwDir, 'round201-mara-idle.png') });
  check('screenshot saved at the mara-idle close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round201-mara-idle.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round201-mara-idle.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 201 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
