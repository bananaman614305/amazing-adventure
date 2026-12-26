// Round 215 browser check: Mara's lantern-done opening appends the Keepers
// standing greeting.
//
// The done node (oil delivered) opened on the plain line "The north lantern
// burns steady now. You did that." while offering the idle block — the last
// Mara opening without the greeting. This script boots the real game, walks
// the lantern quest to done (start, buy oil for coins, deliver), moves next
// to Mara and opens her dialogue: at neutral the opening keeps the plain
// line, at warm keepers standing the same line stays a prefix and the
// keepers greeting sentence is appended.
// Run: node scripts/test-round215.mjs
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

  // Walks the lantern quest to done and, later, the keepers reputation
  // delta. Plain-data mutation applied in the page.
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
      factions.changeReputation(a.getState(), 'keepers', d);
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

  // Walk the lantern quest to done so Mara's done node is live.
  await finishLanterns();
  await sleep(300);

  // --- 1. Mara at neutral keeps the plain done line -------------------------
  await page.evaluate(WALK_TO_NPC, 'mara');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const maraNeutral = await page.evaluate(openDialogue);
  check('Mara opens a dialogue with the lantern quest done', maraNeutral.open === true && /Mara/.test(maraNeutral.speaker || ''), maraNeutral.speaker);
  check('Mara at neutral keeps the plain done line',
    typeof maraNeutral.text === 'string' && maraNeutral.text.startsWith('The north lantern burns steady now. You did that.'), maraNeutral.text);
  check('Mara at neutral has no standing commentary',
    !/saying good things|have been careful|have heard of you|nobody questions/.test(maraNeutral.text || ''),
    maraNeutral.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 2. Mara at warm keepers standing appends the greeting ----------------
  // deliverOil already granted +20, so +30 lands at warm (50).
  await setStanding(30);
  await sleep(300);
  await page.evaluate(WALK_TO_NPC, 'mara');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const maraWarm = await page.evaluate(openDialogue);
  check('Mara at warm keeps the done line in front',
    typeof maraWarm.text === 'string' && maraWarm.text.startsWith('The north lantern burns steady now. You did that.'), maraWarm.text);
  check('Mara at warm ends with the Keepers greeting',
    typeof maraWarm.text === 'string' && /The Keepers are saying good things about you\.$/.test(maraWarm.text), maraWarm.text);
  await revertStanding(30);
  await sleep(300);
  await page.keyboard.press('Escape');
  await sleep(300);

  await page.screenshot({ path: resolve(pwDir, 'round215-mara-done-greeting.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round215-mara-done-greeting.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round215-mara-done-greeting.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 215 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
