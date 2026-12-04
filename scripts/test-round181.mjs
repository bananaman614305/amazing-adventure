// Round 181 browser check: every fourth-map owed list, in the shipped page,
// is worded the same way.
//
// The unit suite pins the pure strings, but the drift this round fixes was a
// call-site drift: Sable's spoken reminder and the drawMaps refusal built
// their list with a bare `join(', ')` while the terrace hint, the recording
// toast and the journal all go through `joinList` ("day, dusk, night and
// dawn"). So this script drives the *real page*, takes the errand through
// Sable's own menu, records part of it through the game's own frame loop, and
// reads the three surfaces back:
//
//   1. Sable's reminder before any reading → "the day, dusk, night and dawn
//      readings".
//   2. The journal line and Sable's reminder after two readings agree, both
//      saying "dusk and dawn" and never "dusk, dawn".
//   3. The drawMaps refusal, called in the page, names the owed readings the
//      same way.
//
// Run: node scripts/test-round181.mjs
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

// The same terrace/plaza spots the round-179/180 scripts use.
const TERRACE_X = 0;
const TERRACE_Z = -15;
const PLAZA_X = 0;
const PLAZA_Z = 0;
// Night, then day, so a climb that records takes two readings in order; both
// are real records because dawn is not involved.
const NIGHT_CLOCK = 150;
const DAY_CLOCK = 40;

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
  await sleep(600);

  const place = (x, z) => page.evaluate(({ x, z }) => {
    const stack = document.getElementById('toast-stack');
    if (stack) stack.replaceChildren();
    window.amazingAdventure.player.placeAt(x, z, 0, 0);
  }, { x, z });

  // Sable's spoken reminder, read from her own conversation: the "About the
  // fourth map." choice while the errand is open.
  const sableReminder = () => page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startConversation } = await import('./src/dialogue.js');
    const convo = startConversation(a.getState(), 'sable');
    const about = (convo?.choices || []).find((c) => /fourth map/i.test(c.label));
    const text = about && typeof about.next === 'function' ? about.next()?.text || '' : '';
    return { found: Boolean(about), text };
  });

  // The journal line the HUD and screen reader share.
  const journalLine = () => page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { mapsProgressLine } = await import('./src/mapjournal.js');
    return mapsProgressLine(a.getState());
  });

  // See the terrace (unlocks the errand), then take it through Sable's menu.
  await place(TERRACE_X, TERRACE_Z);
  await sleep(300);
  await page.evaluate(() => window.amazingAdventure.save());
  await sleep(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(400);
  const cont = await page.evaluate(() => {
    const el = document.getElementById('continue');
    return Boolean(el) && el.hidden === false;
  });
  if (cont) { await page.click('#continue'); await sleep(500); }
  await place(PLAZA_X, PLAZA_Z);
  await sleep(150);
  const accepted = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const s = a.getState();
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const offer = startConversation(s, 'sable');
    const seenChoice = (offer?.choices || []).find((c) => /need seen/i.test(c.label));
    const prompt = seenChoice && typeof seenChoice.next === 'function' ? seenChoice.next() : null;
    const accept = (prompt?.choices || []).find((c) => /I will watch them/i.test(c.label));
    const result = accept ? applyChoice(s, 'sable', accept) : null;
    return { accepted: Boolean(accept), changed: result?.changed ?? null, status: a.mapReadings().status };
  });
  check('the errand is accepted through Sable’s own menu', accepted.accepted && accepted.changed && accepted.status === 'started', accepted);

  // 1. Nothing recorded yet: Sable names all four with the joined form.
  const first = await sableReminder();
  check('Sable’s reminder names all four owed readings with the joined wording',
    first.found
      && first.text.includes('the day, dusk, night and dawn readings')
      && !/day, dusk, night, dawn/.test(first.text),
    first);

  // 2. Take two readings through the real frame loop: night, then day. Those
  //    two are taken, so what remains owed is dusk and dawn — the script asserts
  //    on the live state below rather than assuming, but the constant is written
  //    out so a change in which readings record is visible in the diff.
  await page.evaluate((c) => window.amazingAdventure.setClock(c), NIGHT_CLOCK);
  await sleep(120);
  await place(TERRACE_X, TERRACE_Z);
  await sleep(400);
  await page.evaluate((c) => window.amazingAdventure.setClock(c), DAY_CLOCK);
  await sleep(120);
  await place(PLAZA_X, PLAZA_Z);
  await sleep(120);
  await place(TERRACE_X, TERRACE_Z);
  await sleep(400);
  const readings = await page.evaluate(() => window.amazingAdventure.mapReadings());
  check('two readings were recorded by the shipped loop', readings.seen === 2, readings);
  // What is owed is read from the shipped state, not assumed: `dusk and dawn`
  // is the join of that list, and asserting the list first means a change in
  // which readings record shows up as this check failing, not as a baffling
  // wording mismatch three checks later.
  const owedExpected = ['dusk', 'dawn'];
  const owedJoined = 'dusk and dawn';
  check('the two readings taken were night and day, so dusk and dawn are owed',
    JSON.stringify(readings.missing) === JSON.stringify(owedExpected),
    { missing: readings.missing });

  const second = await sableReminder();
  const journal = await journalLine();
  check('Sable’s reminder and the journal name the same owed readings the same way',
    second.found
      && second.text.includes(`the ${owedJoined} readings`)
      && journal.includes(`Still owed: ${owedJoined}.`)
      && !/dusk, dawn/.test(second.text)
      && !/dusk, dawn/.test(journal),
    { sable: second, journal });

  // 3. The drawMaps refusal, in the page, uses the same joined wording.
  const refusal = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { drawMaps } = await import('./src/fourthmap.js');
    const result = drawMaps(a.getState());
    return { changed: result.changed, message: result.message };
  });
  check('the drawMaps refusal joins the owed readings the same way',
    refusal.changed === false
      && refusal.message.includes(`the ${owedJoined} readings`)
      && !/dusk, dawn/.test(refusal.message),
    refusal);

  await page.screenshot({ path: resolve(pwDir, 'round181-sable-reminder.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round181-sable-reminder.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round181-sable-reminder.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 181 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
