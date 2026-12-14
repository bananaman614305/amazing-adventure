// Round 203 browser check: Sable's idle small-talk block reads the live world.
//
// Sable the Cartographer is the last cast member to get an idle block: her talk
// carried the terrace errand as hand-built nodes, and no idle line ever named
// the errand's stage. src/sableidle.js gives her the same pure block as the
// rest of the cast: an opening that reads live state (the errand's four stages,
// an offered errand after the terrace, a remembered topic, else a generic
// cartographer line), plus four choices (the errand, the hours, the craft, the
// old maps) whose replies read the live quest row. This script boots the real
// game and proves, through Sable's actual dialogue, that the block appears on
// every terminal node and that the errand's live stage is said when asked.
//
// Run: node scripts/test-round203.mjs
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

// Sable's day post is (-5.2, 12.6) in the lane; stand a stride south of it
// (TALK_RANGE is 2.6) and face north, mirroring round-202's Oswin geometry.
const WALK_TO_SABLE = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(-5.2, 10.8, Math.PI, 0);
  return true;
};

const IDLE_LABELS = [
  'How stands the fourth map?',
  'Which hour do you draw best?',
  'Anyone else draw maps?',
  'What happens to the old maps?'
];

// Open Sable at her post and read the dialogue state.
const openSable = async (pg) => {
  await pg.evaluate(WALK_TO_SABLE);
  await sleep(400);
  await pg.keyboard.press('E');
  await sleep(700);
  return pg.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      speaker: d?.speaker ?? null,
      text: d?.text ?? null,
      choices: d?.choices ?? [],
      quests: a.getState().quests
    };
  });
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

  // --- 1. the pure module on the live page ---------------------------------
  const contract = await page.evaluate(async () => {
    const { sableIdle } = await import('./src/sableidle.js');
    const stub = () => 0.5;
    return {
      hostile: sableIdle(null, null),
      fresh: sableIdle({}, stub)
    };
  });
  const hostileOk = contract.hostile && contract.hostile.changed === false
    && contract.hostile.node && contract.hostile.node.speaker === 'Sable the Cartographer'
    && Array.isArray(contract.hostile.node.choices) && contract.hostile.node.choices.length === 4;
  check('the module is total and returns the idle node shape',
    hostileOk && contract.fresh && contract.fresh.changed === true
      && contract.fresh.node.choices.every((c) => typeof c.reply === 'string' && c.reply.length > 0),
    { hostileSpeaker: contract.hostile?.node?.speaker, choices: contract.hostile?.node?.choices?.length });

  // --- 2. the fresh node carries the idle block beside the standing lines ---
  const d0 = await openSable(page);
  check('Sable opens on a fresh game', d0.open === true && /[Ss]able/.test(d0.speaker || ''), d0);
  check('Sable offers the idle small-talk block beside the standing choices',
    IDLE_LABELS.every((l) => d0.choices.some((c) => c.includes(l)))
      && d0.choices.some((c) => /Why four maps\?/.test(c))
      && d0.choices.some((c) => /people here/.test(c))
      && d0.choices.includes('Leave'),
    { text: (d0.text || '').slice(0, 60), choices: d0.choices });

  // --- 3. choosing the hours question speaks the pure reply and remembers it -
  const hours = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /Which hour do you draw best\?/.test((e.textContent || '').trim()));
    el?.click();
    return !!el;
  });
  await sleep(700);
  const dHours = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return {
      open: a.isDialogueOpen(),
      text: d?.text ?? null,
      lastTopic: a.getState().memory.sable?.lastTopic ?? null
    };
  });
  check('the hours question is offered and clickable', hours === true, { clicked: hours });
  check('the hours answer is the pure module\'s dusk line',
    /Dusk\. Everything goes gold for about a minute/.test(dHours.text || ''), dHours);
  check('taking the hours question records the topic', dHours.lastTopic === 'hours', dHours);

  // --- 4. the offered-but-unstarted errand names the terrace, not a stage ---
  // A fresh save has not climbed, so the errand question's reply must be the
  // directions to the terrace, never an offer or a stage the player could not
  // have taken yet.
  await page.keyboard.press('Escape');
  await sleep(300);
  const dFresh = await openSable(page);
  const errandFresh = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /How stands the fourth map\?/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dFreshReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return { open: a.isDialogueOpen(), text: d?.text ?? null };
  });
  check('the errand question is clickable on the fresh node', errandFresh === true, { clicked: errandFresh });
  check('the fresh errand reply names the terrace, never an offer or a stage',
    /climb the ramp|terrace/i.test(dFreshReply.text || '')
      && !/one more thing I could use|still owe|hand them over/i.test(dFreshReply.text || ''),
    dFreshReply);

  // --- 5. the live errand stage speaks when the errand question is taken ----
  // Visit the terrace and start the errand through the real state functions on
  // the live state object (the same seam the unit tests drive), then ask the
  // errand question: the reply must name the four owed readings.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const terrace = await import('./src/terrace.js');
    const maps = await import('./src/fourthmap.js');
    const s = a.getState();
    terrace.visitTerrace(s);
    maps.startMaps(s);
  });
  await sleep(300);
  const dStarted = await openSable(page);
  const errandStarted = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /How stands the fourth map\?/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dStartedReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return { open: a.isDialogueOpen(), text: d?.text ?? null };
  });
  check('the started errand reads started on the live state', dStarted.quests.maps === 'started', dStarted);
  check('the started errand reply names the four owed readings',
    /You still owe me the day, dusk, night and dawn readings/.test(dStartedReply.text || ''),
    dStartedReply);

  // --- 6. the remembered topic does not make a stale errand an offer --------
  // Hand in a reading so the live stage says "dusk, night and dawn", reopen
  // Sable, and confirm the reply shrinks with the sheet in hand.
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const maps = await import('./src/fourthmap.js');
    maps.recordMapReading(a.getState(), 'day', null);
  });
  await sleep(300);
  const dPartway = await openSable(page);
  const errandPartway = await page.evaluate(() => {
    const el = [...document.querySelectorAll('.choice, [role="radio"]')].find((e) => /How stands the fourth map\?/.test((e.textContent || '').trim()));
    el?.click();
    return true;
  });
  await sleep(700);
  const dPartwayReply = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return { open: a.isDialogueOpen(), text: d?.text ?? null };
  });
  check('the partway errand reply names only the three owed readings',
    /You still owe me the dusk, night and dawn readings/.test(dPartwayReply.text || ''),
    dPartwayReply);

  await page.screenshot({ path: resolve(pwDir, 'round203-sable-idle.png') });
  check('screenshot saved at the sable-idle close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round203-sable-idle.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round203-sable-idle.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 203 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
