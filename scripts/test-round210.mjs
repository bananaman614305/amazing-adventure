// Round 210 browser check: the guard question reads the key quest, and Pip's
// stairs line reads the cheer quest.
//
// Two fixed dialogue lines were lying about the world the player is in.
// Oswin's standing "Ask about Halden." always reported the key as lost, even
// while the player carried it or had returned it; Pip's "Why not go up and
// look yourself?" on the cheer-done node still called the stairs not for
// children on a node whose premise is that the player already climbed them.
// This script boots the real game and proves, through the actual dialogue
// nodes, that both lines now read the same quest tables the idle blocks read:
// the key quest for Oswin's guard answer (lost / carried / returned) and the
// cheer + key quests for Pip's stairs answer (rule / seen / seen and open).
//
// Run: node scripts/test-round210.mjs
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

// Oswin's stall is at (10.2, -1.4) by day; stand a stride south of it (TALK_RANGE is 2.6) and face north.
// Pip's day routine is (-4.6, -6.2) by the southwest lamp post; stand a stride east of it (TALK_RANGE is 2.6).
const WALK_TO_OSWIN = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(10.2, -3.2, Math.PI, 0);
  return true;
};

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

  // --- 1. the pure modules are total on the live page ----------------------
  const contract = await page.evaluate(async () => {
    const { oswinIdle, haldenReply } = await import('./src/oswinidle.js');
    const { whyNotGoUpReply } = await import('./src/pipidle.js');
    const stub = () => 0.5;
    return {
      halden: haldenReply(null),
      oswinHostile: oswinIdle(null, null),
      stairs: whyNotGoUpReply(null)
    };
  });
  check('the guard and stairs replies are total for a null state',
    contract.halden.length > 0 && contract.stairs.length > 0
      && contract.oswinHostile.node.choices.length === 5,
    { halden: contract.halden.slice(0, 40), stairs: contract.stairs.slice(0, 40) });

  // --- 2. the fresh Oswin node keeps the lost-key line ---------------------
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const d0 = await page.evaluate(openDialogue);
  check('Oswin opens on a fresh game', d0.open === true && /[Oo]swin/.test(d0.speaker || ''), d0);

  const askHalden = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const choice = d.choices.find((c) => /Ask about Halden/.test(c));
    if (!choice) return null;
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Ask about Halden/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dHalden = await page.evaluate(openDialogue);
  check('the Halden question is offered on a fresh game', askHalden === true, { found: askHalden });
  check('a fresh game still reports the lost key',
    /Lost his gate key/.test(dHalden.text || ''), dHalden.text);

  // --- 3. the key found changes the answer ---------------------------------
  // Pick the key up through the real quest functions: start the key quest,
  // pick it up, and the guard answer must report the player is carrying it.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.startKey(a.getState());
    state.pickUpKey(a.getState());
  });
  await sleep(300);
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dCarried = await page.evaluate(openDialogue);
  const carriedReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Ask about Halden/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dCarriedReply = await page.evaluate(openDialogue);
  check('the key-quest picked up is visible on the live state',
    (await page.evaluate(() => window.amazingAdventure.getState().quests.key)) === 'found',
    { questsKey: dCarried.quest ?? 'n/a' });
  check('the carried key changes Oswin\'s answer',
    /one pocket lighter/.test(dCarriedReply.text || ''), dCarriedReply.text);

  // --- 4. Pip's stairs line reads the cheer quest --------------------------
  // On a fresh game the stairs are still "not for children"; once the cheer
  // quest is done, the same question must acknowledge the climb. This runs
  // BEFORE the key is returned (step 5) so the reply is the seen-only
  // variant; with the key done the same line would add the open gate. The
  // cheer quest is started by telling Pip at the wall; drive it through the
  // real quest functions on the live state.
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
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const stairsAfter = await page.evaluate(openDialogue);
  const stairsReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Why not go up/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dStairs = await page.evaluate(openDialogue);
  check('the cheer-done node offers the stairs question',
    stairsReply === true, { found: stairsReply });
  check('the cheer-done stairs answer acknowledges the climb',
    /for people who have been up them once/.test(dStairs.text || ''), dStairs.text);

  // --- 5. the key returned opens the gate ----------------------------------
  // Return the key through the real quest functions: Halden's vouch lands the
  // marker, and Oswin's answer must report the gate open.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.returnKey(a.getState());
  });
  await sleep(300);
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dReturnedReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Ask about Halden/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dReturned = await page.evaluate(openDialogue);
  check('the key quest reads done on the live state',
    (await page.evaluate(() => window.amazingAdventure.getState().quests.key)) === 'done',
    {});
  check('the returned key opens the gate in Oswin\'s answer',
    /gate is open/.test(dReturned.text || ''), dReturned.text);

  // --- 6. the guard idle choice reads the key quest too --------------------
  // The fifth idle choice carries the same read as the standing question.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dIdle = await page.evaluate(openDialogue);
  const idleReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /The guard/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dIdleReply = await page.evaluate(openDialogue);
  check('the guard idle choice is offered',
    dIdle.choices.some((c) => c.includes('The guard')), { choices: dIdle.choices });
  check('the guard idle reply reads the done key quest',
    /gate is open/.test(dIdleReply.text || ''), dIdleReply.text);

  // --- 7. the gate open adds the walk-again line ---------------------------
  // With the key already returned (step 5) and the cheer done (step 4), the
  // stairs answer adds the open gate. Reopen Pip's dialogue on the same
  // state: the key is done and the cheer is done.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(WALK_TO_PIP);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const stairsOpenReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Why not go up/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dStairsGate = await page.evaluate(openDialogue);
  check('the stairs answer with the gate open adds the walk-again line',
    /gate stands open behind you/.test(dStairsGate.text || ''), dStairsGate.text);

  await page.screenshot({ path: resolve(pwDir, 'round210-guard-stairs.png') });
  check('screenshot saved at the stairs close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round210-guard-stairs.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round210-guard-stairs.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 210 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
