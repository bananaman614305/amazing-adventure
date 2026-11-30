// Round 148 browser check: four status updates speak as well as show a toast.
//
// WebGL restoration, picking up the toll ledger, touching Save now and pressing
// P all used to be invisible to a screen reader. This drives each real handler
// in the booted game and reads back #sr-live through a MutationObserver: the
// polite queue overwrites the node roughly every 1.2s, so a sampled instant
// cannot prove the sentence was ever there.
// Run: node scripts/test-round148.mjs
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
  await sleep(500);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });

  try {
    const pure = await page.evaluate(async () => {
      const mod = await import('./src/statusannounce.js');
      return {
        restored: mod.statusAnnouncement('restored'),
        save: mod.statusAnnouncement('save'),
        adaptiveOn: mod.adaptiveAnnouncement(true),
        adaptiveOff: mod.adaptiveAnnouncement(false),
        ledger: mod.ledgerAnnouncement('  You found the toll ledger tucked behind a barrel.  '),
        unknown: mod.statusAnnouncement('nope')
      };
    });
    check('pure module pins all four spoken sentences',
      pure.restored === 'The graphics are back.' && pure.save === 'Progress saved.' &&
        pure.adaptiveOn === 'Adaptive resolution on.' &&
        pure.adaptiveOff === 'Adaptive resolution off — fixed at native.' &&
        pure.ledger === 'You found the toll ledger tucked behind a barrel.' && pure.unknown === '',
      pure);

    // Installed before any status change: the queue replaces #sr-live's text.
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round148Live = [];
      const record = () => window.__round148Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });
    await page.click('#play');
    await sleep(500);

    // --- P toggles adaptive resolution ------------------------------------
    const adaptiveBefore = await page.evaluate(() => {
      window.__round148AdaptiveMark = window.__round148Live.length;
      return window.amazingAdventure.resolution.adaptive;
    });
    await page.keyboard.press('p');
    const adaptiveAny = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round148Live.slice(),
        adaptive: window.amazingAdventure.resolution.adaptive
      })),
      (v) => v.adaptive !== adaptiveBefore &&
        [v.live, ...v.history].some((t) => typeof t === 'string' && /Adaptive resolution (on|off)/.test(t)),
      20000, 120
    );
    check('pressing P speaks the new adaptive-resolution state', adaptiveAny.ok,
      { ok: adaptiveAny.ok, before: adaptiveBefore, after: adaptiveAny.value?.adaptive, history: adaptiveAny.value?.history?.slice(-6) });
    await page.keyboard.press('p'); // restore the original setting through the real key

    // --- Touch Save now button --------------------------------------------
    const saveMark = await page.evaluate(() => {
      window.amazingAdventure.touch.forceTouch(true);
      window.amazingAdventure.touch.enter();
      window.amazingAdventure.touch.pause(true);
      const mark = window.__round148Live.length;
      window.__round148SaveMark = mark;
      document.getElementById('touch-save').click();
      return mark;
    });
    const saveSpoken = await pollUntil(
      () => page.evaluate((m) => ({ live: window.amazingAdventure.srLiveText(), history: window.__round148Live.slice(m) }), saveMark),
      (v) => [v.live, ...v.history].some((t) => typeof t === 'string' && t.includes('Progress saved.')),
      20000, 120
    );
    check('touch Save now speaks through #sr-live', saveSpoken.ok,
      { ok: saveSpoken.ok, live: saveSpoken.value?.live, history: saveSpoken.value?.history });
    await page.evaluate(() => window.amazingAdventure.touch.pause(false));

    // --- Ledger pickup ----------------------------------------------------
    await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      state.quests.ledger = 'booked';
      api.setState(state);
      api.syncPickups();
      api.player.placeAt(7.6, -25.0, 0, 0);
      api.touch.refresh();
    });
    const ledgerMark = await page.evaluate(() => {
      const target = window.amazingAdventure.interactables().find((i) => i.kind === 'ledger');
      if (!target) return null;
      target.run();
      return window.__round148Live.length;
    });
    const ledgerSpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round148Live.slice(m),
        ledger: window.amazingAdventure.getState().quests.ledger
      }), ledgerMark),
      (v) => v.ledger === 'recovered' &&
        [v.live, ...v.history].some((t) => typeof t === 'string' && t.includes('tucked behind a barrel')),
      20000, 120
    );
    check('picking up the ledger speaks where it was found', ledgerSpoken.ok,
      { ok: ledgerSpoken.ok, ledger: ledgerSpoken.value?.ledger, live: ledgerSpoken.value?.live, history: ledgerSpoken.value?.history?.slice(-6) });

    // --- WebGL context restoration ---------------------------------------
    const context = await page.evaluate(async () => {
      const api = window.amazingAdventure;
      const ext = api.renderer.getContext().getExtension('WEBGL_lose_context');
      if (!ext) return { supported: false };
      window.__round148RestoreMark = window.__round148Live.length;
      ext.loseContext();
      await new Promise((r) => setTimeout(r, 250));
      ext.restoreContext();
      return { supported: true, mark: window.__round148RestoreMark };
    });
    if (context.supported) {
      const restoreSpoken = await pollUntil(
        () => page.evaluate((m) => ({
          live: window.amazingAdventure.srLiveText(),
          history: window.__round148Live.slice(m),
          hidden: document.getElementById('context-lost').hidden
        }), context.mark),
        (v) => v.hidden === true &&
          [v.live, ...v.history].some((t) => typeof t === 'string' && t.includes('graphics are back')),
        20000, 120
      );
      check('restored WebGL context speaks through #sr-live', restoreSpoken.ok,
        { ok: restoreSpoken.ok, hidden: restoreSpoken.value?.hidden, history: restoreSpoken.value?.history?.slice(-6) });
    } else {
      check('restored WebGL context speaks through #sr-live', true, { skipped: 'WEBGL_lose_context unavailable' });
    }

    await page.screenshot({ path: resolve(outDir, 'round148-status-announcements.png') });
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
      JSON.stringify({ originalQuality, restored }));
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
