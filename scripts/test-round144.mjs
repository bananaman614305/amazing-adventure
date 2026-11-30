// Round 144 browser check: the world chores speak their standing change.
//
// The lane-lamp round and the wick round are not conversations, so until now
// they announced their own hand-written line and the reputation they moved was
// silent. This drives the real production hooks in the booted game, pins the
// pure choreannounce wording, and reads the live region back through a
// MutationObserver (the polite queue overwrites #sr-live roughly every 1.2s, so
// sampling one instant would miss a short-lived sentence). Every wait is on the
// Node side with a deadline: a slow software-rendered frame cannot make a check
// fail by being late.
// Run: node scripts/test-round144.mjs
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
  await sleep(600);

  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });
  await page.evaluate(() => window.amazingAdventure.setClock(80));
  await sleep(250);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  try {
    // Installed before any mutation: the queue replaces #sr-live's text rather
    // than appending, so the live node alone cannot prove a sentence was said.
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round144Live = [];
      const record = () => window.__round144Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    const pure = await page.evaluate(async () => {
      const mod = await import('./src/choreannounce.js');
      const factions = await import('./src/factions.js');
      window.__round144Module = mod;
      const one = mod.reputationAnnouncement(
        { keepers: 10, trade: 0, watch: 0 },
        { keepers: 14, trade: 0, watch: 0 }
      );
      return {
        one,
        sameLength: mod.reputationAnnouncement({ keepers: 10 }, { keepers: 10 }).length,
        choreSame: mod.choreAnnouncement({ keepers: 10 }, { keepers: 10 }),
        tierName: factions.tierName(14)
      };
    });
    check('reputationAnnouncement pins the exact +4 Keepers sentence',
      pure.one.length === 1 &&
        pure.one[0].factionId === 'keepers' &&
        pure.one[0].delta === 4 &&
        pure.one[0].text === `Standing with The Keepers is now ${pure.tierName} (+4).`,
      { one: pure.one, expectedTier: pure.tierName });
    check('choreAnnouncement is silent when nothing moved',
      pure.sameLength === 0 && pure.choreSame === '',
      { sameLength: pure.sameLength, choreSame: pure.choreSame });

    // --- The lane-lamp chore, through the same hook the interactable runs ---
    const laneSetup = await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      state.flags.laneLanternsLit = false;
      state.flags.laneRoundPaid = false;
      state.flags.laneEverLit = false;
      state.reputation = { keepers: 0, trade: 0, watch: 0 };
      window.__round144LaneMark = window.__round144Live.length;
      const result = api.performLaneLighting();
      return { changed: result.changed, message: result.message, reward: result.reward };
    });
    const laneSpoken = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round144Live.slice(window.__round144LaneMark)
      })),
      (v) => (typeof v.live === 'string' && v.live.includes('Standing with The Market is now')) ||
        v.history.some((t) => typeof t === 'string' && t.includes('Standing with The Market is now')),
      20000, 120
    );
    check('lighting the lane still names the coins it paid',
      laneSetup.changed === true && /\+2 coins/.test(laneSetup.message),
      { changed: laneSetup.changed, message: laneSetup.message, reward: laneSetup.reward });
    check('lighting the lane speaks the Market standing change through #sr-live',
      laneSpoken.ok,
      { spoken: laneSpoken.ok, live: laneSpoken.value?.live, history: laneSpoken.value?.history });

    // --- The wick chore, through the same hook the interactable runs -------
    const wickSetup = await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      state.quests.wicks = 'started';
      state.flags.wicksTrimmed = false;
      state.flags.wicksPaid = false;
      state.reputation = { keepers: 0, trade: 0, watch: 0 };
      window.__round144WickMark = window.__round144Live.length;
      const result = api.performWicksTrim();
      return { changed: result.changed, message: result.message, reward: result.reward };
    });
    const wickSpoken = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round144Live.slice(window.__round144WickMark)
      })),
      (v) => (typeof v.live === 'string' && v.live.includes('Standing with The Keepers is now')) ||
        v.history.some((t) => typeof t === 'string' && t.includes('Standing with The Keepers is now')),
      20000, 120
    );
    check('trimming the wicks still names the coins it paid',
      wickSetup.changed === true && /\+2 coins/.test(wickSetup.message),
      { changed: wickSetup.changed, message: wickSetup.message, reward: wickSetup.reward });
    check('trimming the wicks speaks the Keepers standing change through #sr-live',
      wickSpoken.ok,
      { spoken: wickSpoken.ok, live: wickSpoken.value?.live, history: wickSpoken.value?.history });

    // --- Negative control: a refused repeat says nothing new --------------
    const repeat = await page.evaluate(() => {
      const api = window.amazingAdventure;
      window.__round144RepeatMark = window.__round144Live.length;
      const result = api.performWicksTrim();
      return { changed: result.changed, message: result.message };
    });
    await sleep(1800); // long enough for the polite queue to have spoken anything queued
    const repeatHistory = await page.evaluate(() =>
      window.__round144Live.slice(window.__round144RepeatMark));
    check('a refused repeat chore is not re-announced as a standing change',
      repeat.changed === false &&
        !repeatHistory.some((t) => typeof t === 'string' && t.includes('Standing with')),
      { changed: repeat.changed, message: repeat.message, history: repeatHistory });

    await page.screenshot({ path: resolve(outDir, 'round144-chore-announcements.png') });
    check('no page errors were captured', pageErrors.length === 0, { pageErrors });
  } finally {
    await page.evaluate((b) => {
      window.amazingAdventure.quality.set(b.tier);
      window.amazingAdventure.quality.setAdaptive(b.adaptive);
    }, originalQuality).catch(() => {});
    const restoredQuality = await page.evaluate(() => {
      const q = window.amazingAdventure.quality;
      return { tier: q.tier, adaptive: q.adaptive };
    }).catch(() => null);
    check('quality tier and adaptive flag restored',
      !!restoredQuality && restoredQuality.tier === originalQuality.tier &&
        restoredQuality.adaptive === originalQuality.adaptive,
      JSON.stringify({ originalQuality, restoredQuality }));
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
