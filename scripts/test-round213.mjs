// Round 213 browser check: the lane nodes append the Market standing greeting.
//
// Cob's node, Wren's tail node (ledger and arrears both done) and Pip's done
// node (cheer errand done) all open on the pure idle modules' text, and all
// three NPCs belong to the Market (trade) faction. This script boots the real
// game and proves, through the actual dialogue nodes, that:
//   1. at neutral standing Cob's node opens on the idle text with no greeting;
//   2. with trade standing moved (warm/cold/trusted/hostile) the same nodes
//      append exactly the faction's one-sentence suffix after the idle line;
//   3. Wren's tail node (ledger and arrears both done) follows the same rule;
//   4. Pip's done node (cheer done) follows the same rule;
//   5. no page errors fire, and a screenshot is saved by byte size only.
//
// Run: node scripts/test-round213.mjs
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
// so the talk key opens a real conversation with that NPC. Passed with the id
// as an argument because Puppeteer serializes the function and cannot see the
// closure variable of a factory arrow.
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

  // Sets the quests/reputation the unit tests pin, on the live state. Puppeteer
  // serializes the first argument only, so the mutation is expressed in plain
  // data (faction + delta, or a quests object) and applied inside the page.
  const openNode = async (opts) => {
    await page.evaluate(async (o) => {
      const a = window.amazingAdventure;
      const factions = await import('./src/factions.js');
      if (o.faction && o.delta !== undefined) {
        factions.changeReputation(a.getState(), o.faction, o.delta);
      }
      if (o.quests) {
        const s = a.getState();
        Object.assign(s.quests, o.quests);
      }
    }, opts);
    await sleep(300);
  };

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.click('#play').catch(() => {});
  await sleep(600);

  // --- 1. Cob at neutral keeps the plain idle line --------------------------
  await page.evaluate(WALK_TO_NPC, 'cob');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const cobNeutral = await page.evaluate(openDialogue);
  check('Cob opens a dialogue at neutral', cobNeutral.open === true && /Cob/.test(cobNeutral.speaker || ''), cobNeutral.speaker);
  check('Cob at neutral has no standing commentary',
    !/saying good things|careful around you|heard of you|nobody questions/.test(cobNeutral.text || ''),
    cobNeutral.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 2. Cob with moved standing appends the Market greeting ----------------
  // Each tier is applied to the clean neutral, the node is read, then the
  // exact delta is inverted so the next tier also starts from neutral.
  const cobMoved = await (async () => {
    const results = [];
    for (const [tier, delta] of [
      ['warm', 30],
      ['cold', -40],
      ['trusted', 70],
      ['hostile', -90]
    ]) {
      await openNode({ faction: 'trade', delta });
      await page.evaluate(WALK_TO_NPC, 'cob');
      await sleep(400);
      await page.keyboard.press('E');
      await sleep(700);
      const d = await page.evaluate(openDialogue);
      await page.keyboard.press('Escape');
      await sleep(300);
      results.push({ tier, text: d.text });
      await openNode({ faction: 'trade', delta: -delta });
    }
    return results;
  })();
  const SUFFIX = {
    warm: /The Market are saying good things about you\.$/,
    cold: /Word travels, and the market have been careful around you since\.$/,
    trusted: /You have done enough for the market that nobody questions you now\.$/,
    hostile: /Every trader in this plaza has heard of you, and none of it is kind\.$/
  };
  for (const { tier, text } of cobMoved) {
    check(`Cob at ${tier} ends with the Market greeting suffix`,
      text && SUFFIX[tier].test(text), text);
  }

  // --- 3. Wren's tail node (ledger and arrears done) appends the greeting ----
  await openNode({
    quests: {
      ledger: 'done',
      arrears: 'done'
    }
  });
  await sleep(300);
  await page.evaluate(WALK_TO_NPC, 'wren');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const wrenNeutral = await page.evaluate(openDialogue);
  check('Wren opens on the idle tail node with both quests done', wrenNeutral.open === true && /Wren/.test(wrenNeutral.speaker || ''), wrenNeutral.speaker);
  check('Wren tail at neutral has no standing commentary',
    !/saying good things|careful around you|heard of you|nobody questions/.test(wrenNeutral.text || ''),
    wrenNeutral.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  await openNode({ faction: 'trade', delta: 30 });
  await sleep(300);
  await page.evaluate(WALK_TO_NPC, 'wren');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const wrenWarm = await page.evaluate(openDialogue);
  check('Wren tail at warm appends the Market greeting suffix',
    /The Market are saying good things about you\.$/.test(wrenWarm.text || ''), wrenWarm.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 4. Pip's done node (cheer done) appends the greeting ------------------
  // Undo the warm standing the wren probe left behind, or the pip neutral
  // read would actually be a warm read.
  await openNode({ faction: 'trade', delta: -30 });
  await openNode({
    quests: {
      cheer: 'done',
      ledger: 'none',
      arrears: 'none'
    }
  });
  await page.evaluate(WALK_TO_NPC, 'pip');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const pipNeutral = await page.evaluate(openDialogue);
  check('Pip opens a dialogue with the cheer errand done', pipNeutral.open === true && /Pip/.test(pipNeutral.speaker || ''), pipNeutral.speaker);
  check('Pip done at neutral has no standing commentary',
    !/saying good things|careful around you|heard of you|nobody questions/.test(pipNeutral.text || ''),
    pipNeutral.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  await openNode({ faction: 'trade', delta: 30 });
  await sleep(300);
  await page.evaluate(WALK_TO_NPC, 'pip');
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const pipWarm = await page.evaluate(openDialogue);
  check('Pip done at warm appends the Market greeting suffix',
    /The Market are saying good things about you\.$/.test(pipWarm.text || ''), pipWarm.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  await page.screenshot({ path: resolve(pwDir, 'round213-standing-greeting.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round213-standing-greeting.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round213-standing-greeting.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 213 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}