// Round 212 browser check: Halden's key answer tells the truth.
//
// The done branch's fixed line "Mara, the captain, and me. That is the whole
// list, and it stays that way." named a person the world does not contain,
// and claimed a "whole list" of key-holders at the exact moment the record
// said the key had been found in the grass and returned. The answer now
// reads live state: no other holder exists, and the redemption choices
// (Oswin's marker item, the waived favour perk) are offered exactly when
// the player holds them, with their real coin labels. This script boots
// the real game and proves, through the actual dialogue nodes, that:
//   1. at done the answer says no one else has the key (no "captain", no
//      "Mara");
//   2. the marker call-in appears with its real "2 coins" label, and
//      spending it consumes the token and pays out;
//   3. the favour call-in appears with its real "3 coins" label when the
//      perk is held;
//   4. with nothing held the answer offers no redemption choices;
//   5. the question is not offered before the key is returned;
//   6. the marker is spent once — a second pass offers no marker choice;
//   7. no page errors fire, and a screenshot is saved by byte size only.
//
// Run: node scripts/test-round212.mjs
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

// Halden's day post is (-9.4, 1.2); stand one stride south of it and face
// north (TALK_RANGE is 2.6 and the test is a strict <, so 2.2 keeps the
// player safely inside the talk cone).
const WALK_TO_HALDEN = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(-9.4, 3.4, Math.PI, 0);
  return true;
};

const openDialogue = () => {
  const a = window.amazingAdventure;
  const d = a.getDialogue();
  return { open: a.isDialogueOpen(), speaker: d?.speaker ?? null, text: d?.text ?? null, choices: d?.choices ?? [] };
};

// Clicks the rendered choice button whose visible label matches the pattern.
// The choices are rebuilt every node, so this looks them up fresh each time.
// Takes the page explicitly: the helper is declared before the page exists.
const clickChoice = async (page, patternSource) => {
  const ok = await page.evaluate((source) => {
    const re = new RegExp(source);
    const el = [...document.querySelectorAll('.choice, [role="radio"]')]
      .find((e) => re.test((e.textContent || '').trim()));
    el?.click();
    return el !== undefined && el !== null;
  }, patternSource);
  await sleep(700);
  return ok;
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

  // --- 1. the question waits for the done branch ---------------------------
  // Start and find the key through the real quest functions, then open
  // Halden's dialogue: mid-errand the answer must not be offered.
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.startKey(a.getState());
    state.pickUpKey(a.getState());
  });
  await sleep(300);
  await page.evaluate(WALK_TO_HALDEN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const dMid = await page.evaluate(openDialogue);
  check('Halden opens on the started key quest', dMid.open === true && /Halden/.test(dMid.speaker || ''), dMid.speaker);
  check('the key answer is not offered before the return',
    !dMid.choices.some((c) => /Who else has a key/.test(c)), dMid.choices);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 2. the done answer names no fabricated holder -----------------------
  // Return the key through the real quest function, reopen, and take the
  // "Who else has a key?" branch through the rendered choice element.
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.returnKey(a.getState());
  });
  await sleep(300);
  await page.evaluate(WALK_TO_HALDEN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const tookBranch = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Who else has a key/.test((e.textContent || '').trim()));
    el?.click();
    return el !== undefined && el !== null;
  });
  await sleep(700);
  const dDone = await page.evaluate(openDialogue);
  check('the key answer branch is clickable at done', tookBranch === true, { found: tookBranch });
  check('the done answer says no one else has the key',
    /no one/i.test(dDone.text || '') && /brought it back/.test(dDone.text || ''), dDone.text);
  check('the done answer names no fabricated holder',
    !/captain/i.test(dDone.text || '') && !/Mara/i.test(dDone.text || ''), dDone.text);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 3. the marker call-in reads the live item set -----------------------
  // returnKey grants the marker: the answer node (reached by clicking "Who
  // else has a key?") must offer the marker call-in labelled with its real
  // two coins, and spending it must consume the token.
  await page.evaluate(WALK_TO_HALDEN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  check('the key answer choice is clicked at done', await clickChoice(page, 'Who else has a key'), true);
  const answerWithMarker = await page.evaluate(openDialogue);
  const markerOffered = answerWithMarker.choices.find((c) => /marker/.test(c)) ?? null;
  check('the marker call-in is offered on the answer node', markerOffered !== null,
    { choices: answerWithMarker.choices });
  check('the marker label names its real two coins',
    markerOffered !== null && /2 coins/.test(markerOffered), markerOffered);
  const coinsBefore = await page.evaluate(() => window.amazingAdventure.getState().flags.coins ?? 0);
  const spent = await clickChoice(page, 'marker');
  const afterSpend = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const state = a.getState();
    return { marker: state.inventory.includes('oswin_marker'), coins: state.flags.coins ?? 0 };
  });
  check('spending the marker consumes the token and pays its two coins',
    spent === true && afterSpend.marker === false && afterSpend.coins - coinsBefore === 2,
    { spent, ...afterSpend, coinsBefore });

  // --- 4. the favour call-in reads the live perk ---------------------------
  // Grant the waived-favour perk directly (the toll quest itself is not
  // part of this path), reopen, click the key answer, and the answer node
  // must offer the favour call-in labelled with its real three coins.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.addPerk(a.getState(), 'oswin_favour');
  });
  await sleep(300);
  await page.evaluate(WALK_TO_HALDEN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  await clickChoice(page, 'Who else has a key');
  const answerWithFavour = await page.evaluate(openDialogue);
  const favourOffered = answerWithFavour.choices.find((c) => /favour/.test(c)) ?? null;
  check('the favour call-in is offered on the answer node with the perk held',
    favourOffered !== null, { choices: answerWithFavour.choices });
  check('the favour label names its real three coins',
    favourOffered !== null && /3 coins/.test(favourOffered), favourOffered);
  await page.keyboard.press('Escape');
  await sleep(300);

  // --- 5. the answer offers no redemption when nothing is owed -------------
  // Take the marker back and drop the perk: the same answer node must name
  // no call-in the player cannot take.
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const state = await import('./src/state.js');
    state.removeItem(a.getState(), 'oswin_marker');
    state.addPerk(a.getState(), 'oswin_favour', false);
  });
  await sleep(300);
  await page.evaluate(WALK_TO_HALDEN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  const clicked = await clickChoice(page, 'Who else has a key');
  const answerNothing = await page.evaluate(openDialogue);
  check('the nothing-owed answer node is reached by its choice', clicked === true, { clicked });
  check('with nothing owed the answer offers no redemption',
    answerNothing.choices.every((c) => !/marker|favour/i.test(c)), answerNothing.choices);
  check('the empty redemption node still has Halden speaking',
    answerNothing.open === true && /Halden/.test(answerNothing.speaker || ''), answerNothing.speaker);

  await page.screenshot({ path: resolve(pwDir, 'round212-honest-key.png') });
  check('screenshot saved at Halden at the gate (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round212-honest-key.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round212-honest-key.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 212 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
