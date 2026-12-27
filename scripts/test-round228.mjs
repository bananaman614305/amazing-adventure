// Round 228 browser check: the lane's notice board and the ending's books
// clause now say what the player actually did.
//
// This boots the real game and checks, through the real modules loaded in the
// page and the public describe path:
//   1. noticeText in the page reads the late outcomes: ledger named/covered,
//      arrears paid/forgiven, night round walked, and standing still outranks them;
//   2. the live notice-board interactable announces the late line through
//      noticeAnnouncement on a state where the arrears were paid;
//   3. buildEpilogue's opening books clause follows the recorded arrears
//      outcome: paid says straight books, forgiven says shortfall written off,
//      no record says closed for the season;
//   4. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round228.mjs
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

  const result = await page.evaluate(async () => {
    const a = await import('/src/areas.js');
    const s = await import('/src/state.js');
    const ia = await import('/src/interactannounce.js');
    const e = await import('/src/epilogue.js');

    const late = (patch = {}) => {
      const st = s.createInitialState();
      st.outcomes = { ...(patch.outcomes || {}) };
      Object.assign(st.quests, patch.quests || {});
      Object.assign(st.flags, patch.flags || {});
      return st;
    };
    const paidState = late({ outcomes: { arrears: 'pay' } });
    const finished = (outcomes) => {
      const st = s.createInitialState();
      for (const id of s.QUEST_ORDER) st.quests[id] = 'done';
      st.outcomes = { ...outcomes };
      return st;
    };

    return {
      noticeFresh: a.noticeText(s.createInitialState(), 'neutral'),
      noticePaid: a.noticeText(paidState, 'warm'),
      noticeForgiven: a.noticeText(late({ outcomes: { arrears: 'forgive' } }), 'warm'),
      noticeNamed: a.noticeText(late({ outcomes: { ledger: 'name' } }), 'warm'),
      noticeCovered: a.noticeText(late({ outcomes: { ledger: 'cover' } }), 'warm'),
      noticeNight: a.noticeText(late({ quests: { nightlight: 'done' } }), 'warm'),
      noticeHostile: a.noticeText(paidState, 'hostile'),
      announced: ia.noticeAnnouncement(paidState, 'warm'),
      openingPaid: e.buildEpilogue(finished({ arrears: 'pay' })).opening,
      openingForgiven: e.buildEpilogue(finished({ arrears: 'forgive' })).opening,
      openingBare: e.buildEpilogue(finished({})).opening,
      live: (() => {
        const api = window.amazingAdventure;
        const st = typeof api?.getState === 'function' ? api.getState() : null;
        return Boolean(st && st.quests && st.quests.lanterns !== undefined);
      })()
    };
  });

  check('the notice board reads each late outcome',
    /Stalls open at dawn/.test(result.noticeFresh) &&
    /paid in full/i.test(result.noticePaid) &&
    /written off/i.test(result.noticeForgiven) &&
    /named/i.test(result.noticeNamed) &&
    /No names were sold/i.test(result.noticeCovered) &&
    /lanterns are burning again/i.test(result.noticeNight),
    { fresh: result.noticeFresh, paid: result.noticePaid, forgiven: result.noticeForgiven, night: result.noticeNight });
  check('standing still outranks the late notice and the announce path agrees',
    /escorted/.test(result.noticeHostile) && result.announced === result.noticePaid,
    { hostile: result.noticeHostile, announced: result.announced });
  check('the ending opening books clause follows the arrears outcome',
    /straight as they have been in a month/.test(result.openingPaid) &&
    /shortfall written off/.test(result.openingForgiven) &&
    !/straight as they have been in a month/.test(result.openingForgiven) &&
    /closed for the season/.test(result.openingBare),
    { paid: result.openingPaid, forgiven: result.openingForgiven });
  check('the live game exposes its state for the check', result.live, { live: result.live });

  const shotPath = resolve(pwDir, 'round228-notice-ending.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 228 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
