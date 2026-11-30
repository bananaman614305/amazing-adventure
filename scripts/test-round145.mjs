// Round 145 browser check: the day boundary is spoken.
//
// Crossing into dusk or dawn changes the whole scene (lamps, lane lanterns, the
// night's chores reset), but the toast that tells a sighted player so is never
// sent to the screen-reader live region. This drives the real clock transition
// in the booted game and reads the polite live region back through a
// MutationObserver (the queue overwrites #sr-live roughly every 1.2s, so a
// single sample would miss the sentence). It also pins the pure wording and
// checks that a second crossing into a phase with no reset does not re-speak the
// dawn-reset sentence.
// Run: node scripts/test-round145.mjs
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

  // The day boundary is only announced to a player who has actually started:
  // syncPhase gates the toast and the announcement behind `started`. Click the
  // real Play button so the booted game is in the same state a player reaches.
  await page.click('#play');
  await sleep(500);

  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  try {
    // Installed before any clock move: the queue replaces #sr-live's text rather
    // than appending, so the live node alone cannot prove a sentence was said.
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round145Live = [];
      const record = () => window.__round145Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    // --- Pure wording, pinned next to the live game ----------------------
    const pure = await page.evaluate(async () => {
      const mod = await import('./src/phaseannounce.js');
      window.__round145Module = mod;
      return {
        duskLit: mod.phaseAnnouncement('dusk', { laneLanternsShouldGlow: true }),
        duskDark: mod.phaseAnnouncement('dusk', { laneLanternsShouldGlow: false }),
        dawnLane: mod.phaseAnnouncement('dawn', { dawnReset: true, wicksReset: false }),
        dawnWick: mod.phaseAnnouncement('dawn', { dawnReset: false, wicksReset: true }),
        silent: mod.phaseAnnouncement('day')
      };
    });
    check('pure module pins the dusk and dawn sentences',
      pure.duskLit === 'Dusk. The lane lanterns are burning.' &&
        pure.duskDark === 'Dusk. The plaza lamps are lit; the lane lanterns are still dark.' &&
        pure.dawnLane === 'Dawn. The lane lanterns have burned out and want lighting again tonight.' &&
        pure.dawnWick === 'Dawn. The plaza lanterns are out; the wick round is walked for tonight.',
      pure);
    check('pure module is silent for a phase with no message',
      pure.silent === '', { silent: pure.silent });

    // --- Cross into dusk: the live region must speak the transition ------
    // Jump straight to dusk from the morning start so syncPhase sees a real
    // phase change and applies the dusk branch.
    await page.evaluate(() => window.amazingAdventure.setClock(80));
    const duskSpoken = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round145Live
      })),
      (v) => (typeof v.live === 'string' && v.live.startsWith('Dusk.')) ||
        v.history.some((t) => typeof t === 'string' && t.startsWith('Dusk.')),
      20000, 120
    );
    check('crossing into dusk speaks the dusk sentence through #sr-live',
      duskSpoken.ok,
      { ok: duskSpoken.ok, live: duskSpoken.value?.live, history: duskSpoken.value?.history });

    // --- Cross into dawn with the lane lanterns alight: reset is spoken ---
    const dawnSetup = await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      state.flags.laneLanternsLit = true;
      window.__round145DawnMark = window.__round145Live.length;
      api.setClock(8);
      return { lit: state.flags.laneLanternsLit };
    });
    const dawnSpoken = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round145Live.slice(window.__round145DawnMark)
      })),
      (v) => (typeof v.live === 'string' && v.live.startsWith('Dawn.')) ||
        v.history.some((t) => typeof t === 'string' && t.startsWith('Dawn.')),
      20000, 120
    );
    check('crossing into dawn with a lit lane speaks the lane reset',
      dawnSpoken.ok &&
        dawnSpoken.value?.history.concat(dawnSpoken.value?.live || '')
          .some((t) => typeof t === 'string' && t.includes('burned out')),
      { ok: dawnSpoken.ok, live: dawnSpoken.value?.live, history: dawnSpoken.value?.history });

    // --- A later dawn with nothing to reset stays silent -------------------
    // The dawn toast/announcement only fires when a reset actually happened, so
    // a second dawn with an already-dark lane and an un-walked wick round must
    // NOT re-speak a reset (or invent a message). Silence here is correct.
    await page.evaluate(() => window.amazingAdventure.setClock(80));
    await sleep(400);
    await page.evaluate(() => {
      window.__round145PlainMark = window.__round145Live.length;
      window.amazingAdventure.setClock(8);
    });
    await sleep(1800); // long enough for the polite queue to have spoken anything queued
    const plainHistory = await page.evaluate(() =>
      window.__round145Live.slice(window.__round145PlainMark));
    const saidResetAgain = plainHistory.some((t) =>
      typeof t === 'string' && (t.includes('burned out') || t.includes('wick round is walked')));
    const saidAnything = plainHistory.some((t) => typeof t === 'string' && t.trim() !== '');
    check('a later dawn with nothing to reset does not re-speak the reset',
      !saidResetAgain,
      { saidResetAgain, saidAnything, history: plainHistory });

    await page.screenshot({ path: resolve(outDir, 'round145-phase-announcements.png') });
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