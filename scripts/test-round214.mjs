// Round 214 browser check: Sable's pre-terrace opening appends the Keepers
// standing greeting.
//
// The pre-terrace opening (a lantern or key quest started, terrace not yet
// seen) read "You have been busy. <note>" without the greeting, while every
// other Sable opening appended standingGreeting(state, 'sable'). This
// script boots the real game, starts the lantern quest without visiting the
// terrace, moves next to Sable and opens her dialogue: at neutral the
// opening keeps the plain note, at warm keepers standing the same note
// stays a prefix and the keepers greeting sentence is appended.
// Run: node scripts/test-round214.mjs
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

  // Sets the lantern quest (so the pre-terrace branch is live) and, later,
  // the keepers reputation delta. Plain-data mutation applied in the page.
  const startLanterns = async () => {
    await page.evaluate(async () => {
      const a = window.amazingAdventure;
      const state = a.getState();
      const stateMod = await import('./src/state.js');
      stateMod.startLanterns(state);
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

  // Start the lantern quest; the terrace is not visited in this check.
  await startLanterns();
  await sleep(300);

  // --- 1. Pre-terrace Sable at neutral keeps the plain note ----------------
  await page.evaluate(WALK_TO_NPC, 'sable');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const sableNeutral = await page.evaluate(openDialogue);
  check('Sable opens a dialogue with the lantern quest started', sableNeutral.open === true && /Sable/.test(sableNeutral.speaker || ''), sableNeutral.speaker);
  check('pre-terrace Sable at neutral keeps the plain pre-terrace note',
    typeof sableNeutral.text === 'string' && sableNeutral.text.startsWith('You have been busy. '), sableNeutral.text);
  check('pre-terrace Sable at neutral has no standing commentary',
    !/saying good things|have been careful|have heard of you|nobody questions/.test(sableNeutral.text || ''),
    sableNeutral.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 2. Pre-terrace Sable at warm keepers standing appends the greeting --
  await setStanding(30);
  await sleep(300);
  await page.evaluate(WALK_TO_NPC, 'sable');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const sableWarm = await page.evaluate(openDialogue);
  check('pre-terrace Sable at warm ends with the Keepers greeting',
    typeof sableWarm.text === 'string' && /The Keepers are saying good things about you\.$/.test(sableWarm.text), sableWarm.text);
  await revertStanding(30);
  await sleep(300);
  await page.keyboard.press('Escape');
  await sleep(300);

  await page.screenshot({ path: resolve(pwDir, 'round214-preterrace-greeting.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round214-preterrace-greeting.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round214-preterrace-greeting.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 214 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
