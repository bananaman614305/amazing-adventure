// Round 146 browser check: three interactables speak through #sr-live.
//
// The north gate (open or locked), the lane notice board, and resting on the
// bench all surface their result through a toast that fades after three seconds.
// A toast is never sent to the screen-reader live region, so a blind player
// triggers the interaction and hears nothing. This drives the real interaction
// path in the booted game and reads the live region back through a
// MutationObserver (the polite queue overwrites #sr-live roughly every 1.2s, so
// sampling one instant would miss a short-lived sentence). Every wait is on the
// Node side with a deadline.
// Run: node scripts/test-round146.mjs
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

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  try {
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round146Live = [];
      const record = () => window.__round146Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    // --- Pure wording pinned next to the live game -----------------------
    const pure = await page.evaluate(async () => {
      const mod = await import('./src/interactannounce.js');
      window.__round146Module = mod;
      return {
        gateOpen: mod.gateAnnouncement(true),
        gateLocked: mod.gateAnnouncement(false),
        rest: mod.restAnnouncement(8),
        interactGate: mod.interactAnnouncement('gate', { open: true }),
        interactUnknown: mod.interactAnnouncement('nope', {})
      };
    });
    check('pure module pins the gate and rest sentences',
      pure.gateOpen === 'The north gate stands open. The market lane is beyond.' &&
        pure.gateLocked === 'Locked. Halden keeps the brass key — and he tends to lose it.' &&
        pure.rest.includes('You rest a while') && pure.rest.includes('It is now'),
      pure);
    check('interactAnnouncement dispatches and is silent for unknown kinds',
      pure.interactGate === 'The north gate stands open. The market lane is beyond.' &&
        pure.interactUnknown === '',
      pure);

    // --- Play, so interactables announce --------------------------------
    await page.click('#play');
    await sleep(500);

    // --- Notice board speaks its text through #sr-live -------------------
    await page.evaluate(() => {
      window.amazingAdventure.player.placeAt(13.3, -22.2, -Math.PI / 2, 0);
    });
    await sleep(400);
    const noticeMark = await page.evaluate(() => {
      window.__round146NoticeMark = window.__round146Live.length;
      return window.__round146NoticeMark;
    });
    await page.evaluate(() => {
      const found = window.amazingAdventure.interactables()
        .find((i) => /notice board/i.test(i.label));
      if (found) found.run();
    });
    // Match the board's actual text, not the "You can read the notice board"
    // reach-hint: the default notice reads "A trader’s notice: “Stalls open at
    // dawn…”. Requiring that sentence proves the board's own words reached the
    // live region rather than the interactable label.
    const noticeSpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round146Live.slice(m)
      }), noticeMark),
      (v) => (typeof v.live === 'string' && /Stalls open at dawn/.test(v.live)) ||
        v.history.some((t) => typeof t === 'string' && /Stalls open at dawn/.test(t)),
      20000, 120
    );
    // store mark after the fact is too late; re-check using a fresh mark approach
    check('reading the notice board speaks through #sr-live',
      noticeSpoken.ok,
      { ok: noticeSpoken.ok, live: noticeSpoken.value?.live, history: noticeSpoken.value?.history });

    // --- Locked gate speaks ---------------------------------------------
    await page.evaluate(() => {
      window.amazingAdventure.player.placeAt(9.5, -15.6, 0, 0);
    });
    await sleep(400);
    const gateLockedMark = await page.evaluate(() => {
      window.__round146GateLockedMark = window.__round146Live.length;
      const found = window.amazingAdventure.interactables()
        .find((i) => i.kind === 'gate');
      if (found) found.run();
      return window.__round146GateLockedMark;
    });
    const gateLockedSpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round146Live.slice(m)
      }), gateLockedMark),
      (v) => (typeof v.live === 'string' && v.live.includes('Halden keeps the brass key')) ||
        v.history.some((t) => typeof t === 'string' && t.includes('Halden keeps the brass key')),
      20000, 120
    );
    check('the locked gate speaks its answer through #sr-live',
      gateLockedSpoken.ok,
      { ok: gateLockedSpoken.ok, live: gateLockedSpoken.value?.live, history: gateLockedSpoken.value?.history });

    // --- Open gate speaks -----------------------------------------------
    await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      // Open the gate by completing the key quest, then sync.
      if (!state.quests) state.quests = {};
      state.quests.key = 'done';
      api.setState(state);
      if (api.syncGate) api.syncGate();
    });
    await page.evaluate(() => {
      window.amazingAdventure.player.placeAt(9.5, -15.6, 0, 0);
    });
    await sleep(400);
    const gateOpenMark = await page.evaluate(() => {
      window.__round146GateOpenMark = window.__round146Live.length;
      const found = window.amazingAdventure.interactables()
        .find((i) => i.kind === 'gate');
      if (found) found.run();
      return window.__round146GateOpenMark;
    });
    const gateOpenSpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round146Live.slice(m)
      }), gateOpenMark),
      (v) => (typeof v.live === 'string' && v.live.includes('north gate stands open')) ||
        v.history.some((t) => typeof t === 'string' && t.includes('north gate stands open')),
      20000, 120
    );
    check('the open gate speaks its answer through #sr-live',
      gateOpenSpoken.ok,
      { ok: gateOpenSpoken.ok, live: gateOpenSpoken.value?.live, history: gateOpenSpoken.value?.history });

    // --- Bench rest speaks the new time ---------------------------------
    await page.evaluate(() => {
      window.amazingAdventure.player.placeAt(-7, 11, 0, 0);
    });
    await sleep(400);
    const benchMark = await page.evaluate(() => {
      window.__round146BenchMark = window.__round146Live.length;
      const found = window.amazingAdventure.interactables()
        .find((i) => i.kind === 'bench');
      if (found) found.run();
      return window.__round146BenchMark;
    });
    const benchSpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round146Live.slice(m)
      }), benchMark),
      (v) => (typeof v.live === 'string' && v.live.includes('You rest a while')) ||
        v.history.some((t) => typeof t === 'string' && t.includes('You rest a while')),
      20000, 120
    );
    // Negative: no 'NaN' or 'undefined' leaked into the spoken history.
    const benchHistory = await page.evaluate((m) => window.__round146Live.slice(m), benchMark);
    const leaked = benchHistory.some((t) => typeof t === 'string' && (/NaN|undefined/.test(t)));
    check('resting on the bench speaks the new time with no NaN or undefined',
      benchSpoken.ok && !leaked,
      { ok: benchSpoken.ok, leaked, live: benchSpoken.value?.live, history: benchSpoken.value?.history });

    await page.screenshot({ path: resolve(outDir, 'round146-interact-announcements.png') });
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