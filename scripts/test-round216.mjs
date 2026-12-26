// Round 216 browser check: Oswin's lantern-done opening appends the Market
// standing greeting.
//
// Round 216 appends standingGreeting(state, 'oswin') to Oswin's six hand-built
// openings, the last of which is the lanterns-done node (oil delivered). This
// script boots the real game, walks the lantern quest to done (start, buy oil
// for coins, deliver), moves next to Oswin and opens his dialogue: at neutral
// the done opening keeps the plain line "Paid in full. Mara's lanterns and my
// purse both thank you." while offering the idle block, at warm trade standing
// the same line stays a prefix and the Market greeting sentence is appended.
// Run: node scripts/test-round216.mjs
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

// Place the player one stride south of the named NPC's live group position,
// so the talk key opens a real conversation with that NPC.
const WALK_TO_NPC = (id) => {
  const a = window.amazingAdventure;
  const npc = a.npcs.find((n) => n.id === id);
  if (!npc) return { missing: id };
  a.player.placeAt(npc.group.position.x, npc.group.position.z - 0.5, 0, -0.05);
  return { placed: id };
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

  // Walks the lantern quest to done. Plain-data mutation applied in the page.
  const finishLanterns = async () => {
    await page.evaluate(async () => {
      const a = window.amazingAdventure;
      const state = a.getState();
      const stateMod = await import('./src/state.js');
      stateMod.startLanterns(state);
      stateMod.buyOilWithCoins(state);
      stateMod.deliverOil(state);
    });
    await sleep(300);
  };
  const setStanding = async (delta) => {
    await page.evaluate(async (d) => {
      const a = window.amazingAdventure;
      const factions = await import('./src/factions.js');
      factions.changeReputation(a.getState(), 'trade', d);
    }, delta);
    await sleep(300);
  };
  const revertStanding = async (delta) => {
    await setStanding(-delta);
  };

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.click('#play').catch(() => {});
  await sleep(600);

  // Walk the lantern quest to done so Oswin's done node is live.
  await finishLanterns();
  await sleep(300);

  // --- 1. Oswin at neutral keeps the plain done line ------------------------
  await page.evaluate(WALK_TO_NPC, 'oswin');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const oswinNeutral = await page.evaluate(openDialogue);
  check('Oswin opens a dialogue with the lantern quest done', oswinNeutral.open === true && /Oswin/.test(oswinNeutral.speaker || ''), oswinNeutral.speaker);
  check('Oswin at neutral keeps the plain done line',
    typeof oswinNeutral.text === 'string' && oswinNeutral.text.startsWith('Paid in full.'), oswinNeutral.text);
  check('Oswin at neutral has no standing commentary',
    !/saying good things|careful around you|heard of you|nobody questions/.test(oswinNeutral.text || ''),
    oswinNeutral.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 2. Oswin at warm trade standing appends the greeting -----------------
  // buyOilWithCoins pays with coins and deliverOil grants keepers, not trade,
  // so the path grants no trade standing; +30 lands at warm.
  await setStanding(30);
  await sleep(300);
  await page.evaluate(WALK_TO_NPC, 'oswin');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const oswinWarm = await page.evaluate(openDialogue);
  check('Oswin at warm keeps the done line in front',
    typeof oswinWarm.text === 'string' && oswinWarm.text.startsWith('Paid in full.'), oswinWarm.text);
  check('Oswin at warm ends with the Market greeting',
    typeof oswinWarm.text === 'string' && /The Market are saying good things about you\.$/.test(oswinWarm.text), oswinWarm.text);
  await revertStanding(30);
  await sleep(300);
  await page.keyboard.press('Escape');
  await sleep(300);

  await page.screenshot({ path: resolve(pwDir, 'round216-oswin-done-greeting.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round216-oswin-done-greeting.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round216-oswin-done-greeting.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 216 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
