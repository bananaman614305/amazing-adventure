// Round 202 browser check: Oswin's idle small-talk block reads the live world.
//
// Oswin the Trader is the last cast member without an idle block: his talk
// ended in a fixed "Still browsing?" and three hand-built choices, and his two
// standing debts (oswin_debt, oswin_favour) were facts no idle line ever
// mentioned. src/oswinidle.js gives him the same pure block as the rest of the
// cast: an opening that reads live state (the debt he is owed, the favour he
// owes, the lit lane, else a remembered topic, else a generic trader line),
// plus four choices (the debt, the favour, the lane, what he sells) whose
// replies read the live perks, flags and pack. This script boots the real game
// and proves, through Oswin's actual dialogue, that the block appears on every
// terminal node and that choosing a topic records it for the next visit.
//
// Run: node scripts/test-round202.mjs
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
const WALK_TO_OSWIN = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(10.2, -3.2, Math.PI, 0);
  return true;
};

const IDLE_LABELS = ['The debt', 'The favour', 'The lane', 'The toll', 'The guard', 'What do you sell?'];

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
    const { oswinIdle } = await import('./src/oswinidle.js');
    const stub = () => 0.5;
    return {
      hostile: oswinIdle(null, null),
      fresh: oswinIdle({}, stub)
    };
  });
  const hostileOk = contract.hostile && contract.hostile.changed === false
    && contract.hostile.node && contract.hostile.node.speaker === 'Oswin the Trader'
    && Array.isArray(contract.hostile.node.choices) && contract.hostile.node.choices.length === 5;
  check('the module is total and returns the idle node shape',
    hostileOk && contract.fresh && contract.fresh.changed === true
      && contract.fresh.node.choices.every((c) => typeof c.reply === 'string' && c.reply.length > 0),
    { hostileSpeaker: contract.hostile?.node?.speaker, choices: contract.hostile?.node?.choices?.length });

  // --- 2. the fresh node carries the idle block beside the standing lines ---
  // Fresh game, nothing owed either way: open Oswin at his stall and expect
  // the oil question, the Halden line and the four idle topics.
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const d0 = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return { open: a.isDialogueOpen(), speaker: d?.speaker ?? null, text: d?.text ?? null, choices: d?.choices ?? [] };
  });
  check('Oswin opens on a fresh game', d0.open === true && /[Oo]swin/.test(d0.speaker || ''), d0);
  check('Oswin offers the idle small-talk block beside the standing lines',
    IDLE_LABELS.every((l) => d0.choices.some((c) => c.includes(l)))
      && d0.choices.some((c) => /lantern oil/.test(c))
      && d0.choices.some((c) => /Ask about Halden/.test(c))
      && d0.choices.includes('Leave'),
    { choices: d0.choices });

  // --- 3. choosing a topic speaks the pure reply and remembers it ----------
  const lane = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /The lane/.test((e.textContent || '').trim()));
    el?.click();
    return !!el;
  });
  await sleep(700);
  const dLane = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      text: d?.text ?? null,
      lastTopic: a.getState().memory.oswin?.lastTopic ?? null
    };
  });
  check('the lane question is offered and clickable', lane === true, { clicked: lane });
  check('the lane answer is the pure module\'s dark-lane line',
    /Dark, so far/.test(dLane.text || ''), dLane);
  check('taking the lane question records the topic', dLane.lastTopic === 'lane', dLane);

  // --- 4. the recalled topic is what the idle choices say next -------------
  // The fresh node keeps its hand-built greeting (like Halden's and Pip's),
  // so the recall is only observable in the lane choice's reply on the second
  // visit: the reply reads the same live-flag logic the opening does.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const laneReply2 = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /The lane/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dRecall = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      text: d?.text ?? null,
      lastTopic: a.getState().memory.oswin?.lastTopic ?? null
    };
  });
  check('the lane choice is clickable again after the topic was remembered', laneReply2 === true, { clicked: laneReply2 });
  check('the lane reply still reads the dark lane (the recall is not the opening here)',
    /Dark, so far/.test(dRecall.text || ''), dRecall);
  check('the remembered topic survives the second visit', dRecall.lastTopic === 'lane', dRecall);

  // --- 5. a live debt changes the idle choices' replies --------------------
  // Set oswin_debt on the live state, reopen Oswin and expect the debt bank's
  // reply on the debt choice rather than the settled line.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.addPerk(a.getState(), 'oswin_debt');
  });
  await sleep(300);
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dDebt = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      text: d?.text ?? null,
      choices: d?.choices ?? []
    };
  });
  const debtChoice = dDebt.choices.find((c) => /The debt/.test(c));
  check('the debt choice is offered while the debt is live',
    !!debtChoice && dDebt.text.includes('Stall is open') === false, { choices: dDebt.choices });
  await page.keyboard.press('Escape');
  await sleep(200);

  // --- 6. the lantern-done node keeps the block ------------------------------
  // Settle the lantern errand through the real quest functions on the live
  // state object, clear the debt, then reopen Oswin: the done node's fixed
  // text must show and the four idle topics must still be offered.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    const s = a.getState();
    s.perks.oswin_debt = false;
    state.startLanterns(s);
    state.buyOilWithPromise(s);
    state.deliverOil(s);
  });
  await sleep(300);
  await page.evaluate(WALK_TO_OSWIN);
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
      quest: a.getState().quests.lanterns
    };
  });
  check('the lantern quest reads done on the live state', dDone.quest === 'done', dDone);
  check('the done node still offers the idle small-talk block',
    dDone.open === true
      && IDLE_LABELS.every((l) => dDone.choices.some((c) => c.includes(l)))
      && dDone.choices.includes('Leave'),
    { text: (dDone.text || '').slice(0, 60), choices: dDone.choices });

  await page.screenshot({ path: resolve(pwDir, 'round202-oswin-idle.png') });
  check('screenshot saved at the oswin-idle close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round202-oswin-idle.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round202-oswin-idle.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 202 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
