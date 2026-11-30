// Round 153 browser check: screen-reader announcements for pause/resume and
// the sound toggle. Run: node scripts/test-round153.mjs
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

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });

  // The pure module is the source of truth for the exact wording.
  const pure = await page.evaluate(async () => {
    const mod = await import('./src/controlannounce.js');
    const kinds = ['pause', 'resume', 'sound'];
    const dispatcher = {};
    for (const k of kinds) dispatcher[k] = mod.controlAnnouncement(k, { on: true });
    const soundOff = mod.controlAnnouncement('sound', { on: false });
    const unknown = mod.controlAnnouncement('nope', {});
    return { dispatcher, soundOff, unknown, hasPause: typeof mod.pauseAnnouncement === 'function',
      hasResume: typeof mod.resumeAnnouncement === 'function',
      hasSound: typeof mod.soundAnnouncement === 'function' };
  });
  const pauseWord = pure.dispatcher.pause;
  const resumeWord = pure.dispatcher.resume;
  const soundOnWord = pure.dispatcher.sound;
  const soundOffWord = pure.soundOff;

  check('pure module exposes the expected exports',
    pure.hasPause && pure.hasResume && pure.hasSound &&
      typeof pure.dispatcher.pause === 'string' && pure.dispatcher.pause.length > 0,
    pure);

  // Install an observer that records every non-empty live-region write.
  await page.evaluate(() => {
    window.__round153Live = [];
    const mark = (t) => { if (typeof t === 'string' && t.trim()) window.__round153Live.push(t); };
    const live = document.getElementById('sr-live');
    const alert = document.getElementById('sr-alert');
    const obs = new MutationObserver(() => { mark(live.textContent); mark(alert.textContent); });
    obs.observe(live, { childList: true, subtree: true, characterData: true });
    obs.observe(alert, { childList: true, subtree: true, characterData: true });
    window.__round153Mark = window.__round153Live.length;
  });

  try {
    await page.click('#play');
    await sleep(700);

    // --- Touch pause -------------------------------------------------------
    const beforePause = await page.evaluate(() => window.__round153Live.length);
    await page.evaluate(() => window.amazingAdventure.touch.forceTouch(true));
    await page.evaluate(() => window.amazingAdventure.touch.enter());
    await sleep(300);
    await page.evaluate(() => window.amazingAdventure.touch.pause(true));
    await sleep(2500);
    const paused = await page.evaluate(() => ({
      paused: document.getElementById('touch-pause').hidden === false,
      live: window.amazingAdventure.srLiveText(),
      alert: window.amazingAdventure.srAlertText(),
      history: window.__round153Live.slice(window.__round153Mark)
    }));
    check('touch pause opens the sheet',
      paused.paused === true, paused);
    const pauseAnnounced = [paused.live, paused.alert, ...paused.history]
      .some((t) => typeof t === 'string' && t === pauseWord);
    check('touch pause announces the pause sentence',
      pauseAnnounced, { expected: pauseWord, live: paused.live, alert: paused.alert, history: paused.history });

    // --- Touch resume -----------------------------------------------------
    const beforeResume = await page.evaluate(() => window.__round153Live.length);
    await page.evaluate(() => window.amazingAdventure.touch.pause(false));
    await sleep(2500);
    const resumed = await page.evaluate(() => ({
      paused: document.getElementById('touch-pause').hidden === false,
      live: window.amazingAdventure.srLiveText(),
      alert: window.amazingAdventure.srAlertText(),
      history: window.__round153Live.slice(window.__round153Mark)
    }));
    check('touch resume closes the sheet',
      resumed.paused === false, resumed);
    const resumeAnnounced = [resumed.live, resumed.alert, ...resumed.history]
      .some((t) => typeof t === 'string' && t === resumeWord);
    check('touch resume announces the resume sentence',
      resumeAnnounced, { expected: resumeWord, live: resumed.live, alert: resumed.alert, history: resumed.history });

    // --- Sound toggle (click + KeyM) -------------------------------------
    await page.evaluate(() => { window.__round153Mark = window.__round153Live.length; });
    const initialEnabled = await page.evaluate(() => window.amazingAdventure.audio.enabled);
    await page.evaluate(() => { document.getElementById('sound-toggle').click(); });
    await sleep(2500);
    const afterClick = await page.evaluate(() => ({
      enabled: window.amazingAdventure.audio.enabled,
      live: window.amazingAdventure.srLiveText(),
      alert: window.amazingAdventure.srAlertText(),
      history: window.__round153Live.slice(window.__round153Mark)
    }));
    const expectedClickWord = afterClick.enabled ? soundOnWord : soundOffWord;
    const clickAnnounced = [afterClick.live, afterClick.alert, ...afterClick.history]
      .some((t) => typeof t === 'string' && t === expectedClickWord);
    check('sound toggle click changes state and announces',
      afterClick.enabled !== initialEnabled && clickAnnounced,
      { initialEnabled, afterClick, expected: expectedClickWord });

    // Restore and announce again via KeyM.
    await page.evaluate(() => { window.__round153Mark = window.__round153Live.length; });
    await page.keyboard.press('KeyM');
    await sleep(2500);
    const afterKey = await page.evaluate(() => ({
      enabled: window.amazingAdventure.audio.enabled,
      live: window.amazingAdventure.srLiveText(),
      alert: window.amazingAdventure.srAlertText(),
      history: window.__round153Live.slice(window.__round153Mark)
    }));
    const expectedKeyWord = afterKey.enabled ? soundOnWord : soundOffWord;
    const keyAnnounced = [afterKey.live, afterKey.alert, ...afterKey.history]
      .some((t) => typeof t === 'string' && t === expectedKeyWord);
    check('KeyM toggles sound and announces',
      keyAnnounced, { expected: expectedKeyWord, afterKey });

    // No duplicate: the last two announcements must differ.
    const lastTwo = await page.evaluate(() => window.__round153Live.slice(-2));
    check('sound announcements are not duplicated back-to-back',
      !(lastTwo.length === 2 && lastTwo[0] === lastTwo[1]),
      { lastTwo });

    // Restore original sound state.
    await page.evaluate((on) => window.amazingAdventure.audio.setEnabled(on), initialEnabled);
    await page.evaluate(() => window.amazingAdventure.syncSoundToggle?.());

    await page.screenshot({ path: resolve(outDir, 'round153-control-announcements.png') });
    check('no page errors were captured', pageErrors.length === 0, { pageErrors });
  } finally {
    await page.evaluate((b) => {
      window.amazingAdventure.quality.set(b.tier);
      window.amazingAdventure.quality.setAdaptive(b.adaptive);
    }, originalQuality).catch(() => {});
    // Leave sound in a sane state.
    await page.evaluate(() => {
      try { window.amazingAdventure.audio.setEnabled(true); window.amazingAdventure.syncSoundToggle?.(); } catch (e) {}
    }).catch(() => {});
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
