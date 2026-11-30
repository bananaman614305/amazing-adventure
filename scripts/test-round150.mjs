// Round 150 browser check: the journal and the ending now speak when opened.
//
// Both panels are plain DOM. A sighted player sees the text appear, but a screen
// reader is not told about it. The game announces those two panels through
// #sr-alert, which is cleared and then written inside requestAnimationFrame, so
// reading its textContent at one instant can miss a sentence entirely. This
// check installs a MutationObserver on #sr-alert before the first toggle and
// inspects the history it collects. The journal is driven through both real
// inputs (KeyJ and the touch Journal button) and the ending through the real
// #ending-open button, after making the story complete with the game's own
// quest ids and outcomes.
// Run: SCREENSHOT_DIR=... node scripts/test-round150.mjs
import { resolve } from 'node:path';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function pollUntil(read, matches, timeout = 20000, interval = 120) {
  const deadline = Date.now() + timeout;
  let value = null;
  while (Date.now() < deadline) {
    value = await read();
    if (matches(value)) return { ok: true, value };
    await sleep(interval);
  }
  return { ok: false, value };
}

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  const pageErrors = [];
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });

  try {
    // --- Pure wording pinned next to the live game -----------------------
    const pure = await page.evaluate(async () => {
      const mod = await import('./src/screenannounce.js');
      const stateMod = await import('./src/state.js');
      const empty = stateMod.createInitialState();
      stateMod.startLanterns(empty);
      const story = stateMod.createInitialState();
      for (const questId of stateMod.QUEST_ORDER) story.quests[questId] = 'done';
      const epilogueMod = await import('./src/epilogue.js');
      const epilogue = epilogueMod.buildEpilogue(story);
      return {
        open: mod.journalAnnouncement(empty),
        closed: mod.journalClosedAnnouncement(),
        epilogue: mod.epilogueAnnouncement(epilogue),
        epilogueClosed: mod.epilogueClosedAnnouncement(),
        dispatch: mod.screenAnnouncement('journal', { state: empty }),
        unknown: mod.screenAnnouncement('nope', { state: empty })
      };
    });
    check('pure journal sentences are exact and dispatch matches',
      pure.open === 'Journal. 1 active quest, 0 completed. The Failing Lantern: ' +
        'Mara says the north lantern is failing. Oswin sells the only oil in the plaza.' &&
        pure.closed === 'Journal closed.' && pure.dispatch === pure.open,
      { open: pure.open, closed: pure.closed, dispatch: pure.dispatch });
    check('pure epilogue sentences include the unrecorded admission',
      pure.epilogue.startsWith('The plaza at closing.') &&
        pure.epilogue.includes('Some of what you did here was not written down, and the record of it is gone.') &&
        pure.epilogueClosed === 'Back to the plaza.' && pure.unknown === '',
      { epilogue: pure.epilogue.slice(0, 120), closed: pure.epilogueClosed, unknown: pure.unknown });

    // Capture every write, including the empty text written before the rAF.
    await page.evaluate(() => {
      const node = document.getElementById('sr-alert');
      window.__round150Alerts = [];
      const record = () => window.__round150Alerts.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    await page.click('#play');
    const started = await pollUntil(
      () => page.evaluate(() => window.amazingAdventure.getState().quests.lanterns !== undefined),
      (v) => v === true, 20000, 120
    );
    check('the game entered play', started.ok, { ok: started.ok });

    // The keyboard path: J opens, J closes, each with its exact urgent line.
    // A fresh save has no quests, so the game's real journal view speaks the
    // empty-panel sentence; the populated wording is pinned in the pure check.
    const journalSpoken = await page.evaluate(async () => {
      const api = window.amazingAdventure;
      const mod = await import('./src/screenannounce.js');
      return mod.journalAnnouncement(api.getState());
    }).catch(() => null);
    const expectedJournal = journalSpoken || 'Journal. No quests yet. Talk to the people in the plaza.';
    const openMark = await page.evaluate(() => window.__round150Alerts.length);
    await page.keyboard.press('KeyJ');
    const opened = await pollUntil(
      () => page.evaluate((m) => ({
        hidden: document.getElementById('panel').hidden,
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round150Alerts.slice(m)
      }), openMark),
      (v) => v.hidden === false && [v.alert, ...v.history].includes(expectedJournal),
      20000, 120
    );
    check('KeyJ opens the journal and announces the exact journal sentence',
      opened.ok && opened.value?.hidden === false,
      { ok: opened.ok, hidden: opened.value?.hidden, alert: opened.value?.alert, expected: expectedJournal });

    const closeMark = await page.evaluate(() => window.__round150Alerts.length);
    await page.keyboard.press('KeyJ');
    const closed = await pollUntil(
      () => page.evaluate((m) => ({
        hidden: document.getElementById('panel').hidden,
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round150Alerts.slice(m)
      }), closeMark),
      (v) => v.hidden === true && [v.alert, ...v.history].includes(pure.closed),
      20000, 120
    );
    check('KeyJ closes the journal and announces Journal closed.',
      closed.ok && closed.value?.hidden === true,
      { ok: closed.ok, hidden: closed.value?.hidden, alert: closed.value?.alert, history: closed.value?.history?.slice(-4) });

    // The touch button must use the same toggle and the same words. It can be
    // hidden by touch mode, so drive its DOM click handler directly.
    const touchMark = await page.evaluate(() => window.__round150Alerts.length);
    await page.evaluate(() => document.getElementById('touch-journal').click());
    const touched = await pollUntil(
      () => page.evaluate((m) => ({
        hidden: document.getElementById('panel').hidden,
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round150Alerts.slice(m)
      }), touchMark),
      (v) => v.hidden === false && [v.alert, ...v.history].includes(expectedJournal),
      20000, 120
    );
    check('the touch Journal button announces the same journal sentence',
      touched.ok && touched.value?.hidden === false,
      { ok: touched.ok, hidden: touched.value?.hidden, alert: touched.value?.alert, expected: expectedJournal });
    await page.evaluate(() => document.getElementById('touch-journal').click());
    await pollUntil(
      () => page.evaluate(() => document.getElementById('panel').hidden),
      (v) => v === true, 20000, 120
    );

    // Make the story complete with the game's own quest ids and outcomes, then
    // open the ending from the real UI rather than calling showEpilogue. The
    // epilogue is derived from the state, so its exact sentence is computed in
    // the page from the same pure modules as the visible panel.
    const prepared = await page.evaluate(async () => {
      const api = window.amazingAdventure;
      const state = api.getState();
      for (const questId of ['lanterns', 'key', 'cheer', 'toll', 'ledger', 'arrears', 'nightlight']) {
        state.quests[questId] = 'done';
      }
      state.outcomes = { ledger: 'name', toll: 'collected', arrears: 'pay' };
      api.setState(state);
      const epilogueMod = await import('./src/epilogue.js');
      const screenMod = await import('./src/screenannounce.js');
      const visible = epilogueMod.buildEpilogue(state);
      return {
        complete: epilogueMod.storyComplete(state),
        endingVisible: document.getElementById('ending-section').hidden === false,
        expected: screenMod.epilogueAnnouncement(visible)
      };
    });
    check('a completed save reveals the ending button',
      prepared.complete === true && prepared.endingVisible === true && prepared.expected.length > 0,
      { complete: prepared.complete, endingVisible: prepared.endingVisible, expected: prepared.expected.slice(0, 80) });

    const epilogueMark = await page.evaluate(() => window.__round150Alerts.length);
    await page.evaluate(() => document.getElementById('ending-open').click());
    const epilogueOpened = await pollUntil(
      () => page.evaluate((m) => ({
        hidden: document.getElementById('epilogue').hidden,
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round150Alerts.slice(m)
      }), epilogueMark),
      (v) => v.hidden === false && [v.alert, ...v.history].includes(prepared.expected),
      20000, 120
    );
    check('the epilogue overlay opens and speaks the exact epilogue sentence',
      epilogueOpened.ok && epilogueOpened.value?.hidden === false,
      { ok: epilogueOpened.ok, hidden: epilogueOpened.value?.hidden, alert: epilogueOpened.value?.alert?.slice(0, 80) });

    const epilogueCloseMark = await page.evaluate(() => window.__round150Alerts.length);
    await page.evaluate(() => document.getElementById('epilogue-close').click());
    const epilogueClosed = await pollUntil(
      () => page.evaluate((m) => ({
        hidden: document.getElementById('epilogue').hidden,
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round150Alerts.slice(m)
      }), epilogueCloseMark),
      (v) => v.hidden === true && [v.alert, ...v.history].includes(pure.epilogueClosed),
      20000, 120
    );
    check('closing the epilogue announces Back to the plaza.',
      epilogueClosed.ok && epilogueClosed.value?.hidden === true,
      { ok: epilogueClosed.ok, hidden: epilogueClosed.value?.hidden, alert: epilogueClosed.value?.alert });

    await page.screenshot({ path: resolve(outDir, 'round150-screen-announcements.png') });
    check('no page errors were captured', pageErrors.length === 0, { pageErrors });
  } finally {
    await page.evaluate((b) => {
      window.amazingAdventure.quality.set(b.tier);
      window.amazingAdventure.quality.setAdaptive(b.adaptive);
    }, originalQuality).catch(() => {});
    const restored = await page.evaluate(() => {
      const q = window.amazingAdventure.quality;
      return { tier: q.tier, adaptive: q.adaptive };
    }).catch(() => null);
    check('quality tier and adaptive flag restored',
      !!restored && restored.tier === originalQuality.tier && restored.adaptive === originalQuality.adaptive,
      { originalQuality, restored });
  }
} catch (e) {
  runError = e;
  lines.push(`RUN ERROR ${e.message}`);
} finally {
  await close();
  await server.stop();
}

for (const l of lines) console.log(l);
if (runError) {
  console.error(runError);
  process.exit(1);
}
const fails = lines.filter((l) => l.startsWith('FAIL'));
process.exit(fails.length ? 1 : 0);
