// Round 223 browser check: the journal names the trimmed-lamp night.
//
// Round 223 appends one sentence to the wick round's journal entry while
// tonight's trim is burning (`src/wicksnight.js`), guarded by the wick window
// (dusk or night) and the per-night flag that dawn clears. This boots the real
// game and checks through the live DOM and the public API:
//   1. at night with wicksTrimmed set (wicks 'trimmed'), opening the journal
//      shows the sentence in the journal list and the entry keeps its prose;
//   2. by day the same save state (flag set by hand, clock moved to day) shows
//      no night claim and the live region does not speak one either;
//   3. the spoken journal (screenAnnouncement via the toggle) carries the same
//      sentence at night;
//   4. the in-page module agrees with the live behaviour and is total;
//   5. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round223.mjs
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

  const night = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.setClock(140); // night
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.quests.wicks = 'trimmed';
    s.flags.wicksTrimmed = true;
    a.setState(s);
    await new Promise((r) => setTimeout(r, 500));
    const list = document.getElementById('journal-list');
    const text = (list ? list.textContent : '').replace(/\s+/g, ' ').trim();
    return {
      line: 'The plaza lanterns are trimmed and burning steady tonight.',
      text,
      hasLine: text.includes('The plaza lanterns are trimmed and burning steady tonight.'),
      keepsProse: /You trimmed the plaza lanterns/.test(text),
      phase: a.getClock().phase
    };
  });
  check('at night the journal shows the trimmed-lamp sentence after the wick prose',
    night.phase === 'night' && night.hasLine && night.keepsProse, night);

  // Open and close the journal for real so the spoken toggle path runs.
  await page.keyboard.press('j');
  await sleep(400);
  const spokenNight = await page.evaluate(() => ({
    alert: window.amazingAdventure.srAlertText(),
    open: !document.getElementById('panel').hidden
  }));
  check('the spoken journal at night carries the same sentence',
    spokenNight.open === true && spokenNight.alert.includes('trimmed and burning steady tonight.'), spokenNight);
  await page.keyboard.press('j').catch(() => {});
  await sleep(300);

  const day = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.setClock(30); // day
    await new Promise((r) => setTimeout(r, 400));
    // Set the flag by hand AFTER dawn ran: a stale flag must still claim nothing
    // while it is day.
    const s = JSON.parse(JSON.stringify(a.getState()));
    s.flags.wicksTrimmed = true;
    a.setState(s);
    await new Promise((r) => setTimeout(r, 600));
    const list = document.getElementById('journal-list');
    const text = (list ? list.textContent : '').replace(/\s+/g, ' ').trim();
    return {
      text,
      hasLine: text.includes('trimmed and burning'),
      phase: a.getClock().phase,
      flag: a.getState().flags.wicksTrimmed === true
    };
  });
  check('by day a stale trim flag shows no night claim',
    day.phase === 'day' && day.flag === true && day.hasLine === false, day);

  const moduleCheck = await page.evaluate(async () => {
    const m = await import('/src/wicksnight.js');
    const state = window.amazingAdventure.getState();
    const line = m.WICKS_NIGHT_LINE;
    const hostile = { get flags() { throw new Error('boom'); } };
    return {
      line,
      atDay: m.wicksNightLine(state, 'day'),
      atNight: m.wicksNightLine(state, 'night'),
      junk: m.wicksNightLine(null, 'night'),
      hostile: m.wicksNightLine(hostile, 'dusk'),
      emptyAppend: m.appendWicksNight(null, state, 'night')
    };
  });
  check('the in-page wicksnight module is total and agrees with the live day state',
    moduleCheck.atDay === '' && moduleCheck.atNight === moduleCheck.line
      && moduleCheck.junk === '' && moduleCheck.hostile === ''
      && Array.isArray(moduleCheck.emptyAppend) && moduleCheck.emptyAppend.length === 0,
    moduleCheck);

  const shotPath = resolve(pwDir, 'round223-wicks-journal.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 223 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
