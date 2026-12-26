// Round 220 browser check: the fountain speaks a look cue, and Mara's fountain
// reply follows the wick trim.
//
// Round 219 gave the fountain a look interaction but no cue, making it the
// only silent interactable; and Mara's fountain reply stayed fixed even though
// the basin now shows the trimmed lamps. This boots the real game and checks
// through the real page:
//   1. the new 'look' cue plays through api.audio.play and the cue log records it;
//   2. interacting at the fountain actually requests the look cue;
//   3. Mara's idle 'The fountain' reply is the fixed line on an untrimmed save
//      and the reflection line once wicksTrimmed is set, through the real dialogue;
//   4. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round220.mjs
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
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();

// The collider holds the player 2.15 m from the centre; stand a stride north.
const AT_FOUNTAIN = () => {
  const a = window.amazingAdventure;
  a.player.placeAt(0, -2.4, 0, 0);
  return true;
};

// Stand one stride south of Mara, the way the round-2 suite does.
const AT_MARA = () => {
  const a = window.amazingAdventure;
  const mara = a.npcs.find((n) => n.id === 'mara');
  a.player.placeAt(mara.group.position.x, mara.group.position.z + 1.4, Math.PI, 0);
  return [mara.group.position.x, mara.group.position.z];
};

const cueNames = (page) => page.evaluate(() => window.amazingAdventure.audio.cueLog().entries.map((e) => e.name));

const openMara = async (page) => {
  await page.evaluate(AT_MARA);
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(600);
};

const pickChoice = async (page, pattern) => {
  return page.evaluate(async (source) => {
    const re = new RegExp(source, 'i');
    const buttons = [...document.querySelectorAll('#dialogue-choices button')];
    const index = buttons.findIndex((b) => re.test(b.textContent));
    if (index < 0) return { ok: false, labels: buttons.map((b) => b.textContent.trim()) };
    buttons[index].click();
    await new Promise((r) => setTimeout(r, 300));
    const d = window.amazingAdventure.getDialogue();
    return { ok: true, text: d?.text ?? null, choices: d?.choices ?? [] };
  }, pattern.source);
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
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // --- 1. the look cue plays and is recorded in the cue log -----------------
  const cue = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.audio.clearCueLog();
    let ok = false;
    try { ok = a.audio.play('look') !== false; } catch { ok = false; }
    const entries = a.audio.cueLog().entries.map((e) => e.name);
    return { ok, entries };
  });
  check('the look cue plays without erroring and reaches the cue log',
    cue.ok === true && cue.entries.includes('look'), cue);

  // --- 2. interacting at the fountain requests the look cue ------------------
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await sleep(200);
  await page.evaluate(AT_FOUNTAIN);
  await sleep(500);
  await page.evaluate(() => window.amazingAdventure.audio.clearCueLog());
  const afterLook = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const hit = a.touch.interact();
    return {
      hit,
      entries: a.audio.cueLog().entries.map((e) => e.name)
    };
  });
  await sleep(300);
  check('interacting at the fountain requests the look cue',
    afterLook.hit === true && afterLook.entries.includes('look'), afterLook);

  // --- 3. Mara's fountain reply follows the trim ----------------------------
  // The save is still fresh here (no quest is done), so Mara's idle node owns
  // the opening and offers 'The fountain' among its choices.
  await page.evaluate(AT_MARA);
  await sleep(300);
  await page.keyboard.press('KeyE');
  await sleep(600);
  const mazeOpen = await page.evaluate(() => {
    const a = window.amazingAdventure;
    return { open: a.isDialogueOpen(), choices: a.getDialogue()?.choices ?? [] };
  });
  check('Mara opens her idle talk and offers the fountain choice',
    mazeOpen.open === true && mazeOpen.choices.some((c) => /fountain/i.test(c)),
    mazeOpen);

  const fixedReply = await pickChoice(page, /The fountain$/);
  check("Mara's fountain reply is the fixed line on an untrimmed save",
    fixedReply.ok === true && /peace between them/.test(fixedReply.text || '') && !/four lamps float/.test(fixedReply.text || ''),
    fixedReply);

  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.flags.wicksTrimmed = true;
    a.setState(s);
  });
  await sleep(200);
  await openMara(page);
  const trimmedReply = await pickChoice(page, /The fountain$/);
  check("Mara's fountain reply speaks the reflection once the wicks are trimmed",
    trimmedReply.ok === true && /four lamps float in its water/.test(trimmedReply.text || '') &&
    /burning steady/.test(trimmedReply.text || '') && !/lane/i.test(trimmedReply.text || ''),
    trimmedReply);
  await page.keyboard.press('Escape');
  await sleep(200);

  await page.evaluate(AT_FOUNTAIN);
  await sleep(400);
  await page.screenshot({ path: resolve(pwDir, 'round220-fountain-cue.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round220-fountain-cue.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round220-fountain-cue.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 220 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
