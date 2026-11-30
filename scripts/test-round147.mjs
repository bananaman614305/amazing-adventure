// Round 147 browser check: the start screen teaches the shortcuts it has.
//
// C, L, G, M and P work in src/main.js but used to be missing from the overlay,
// the manifest control string and the README, so a player had to guess them.
// This reads the real booted page to prove the overlay now lists every shortcut
// and that the host-facing manifest speaks the same words. It also drives the
// three shortcuts that were previously invisible (C, L, G) through the real key
// handlers and checks the spoken result, then restores the quality settings.
// Run: node scripts/test-round147.mjs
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
    const help = await page.evaluate(async () => {
      const mod = await import('./src/helptext.js');
      const desktop = document.getElementById('overlay-controls-desktop');
      const touch = document.getElementById('overlay-controls-touch');
      const normalize = (s) => s.replace(/\s+/g, ' ').trim();
      // textContent joins <br> lines without whitespace; add separators so the
      // comparison with the module's own lines means the same thing.
      const readable = (el) => el.innerHTML.replace(/<br\s*\/?>/gi, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      return {
        desktop: readable(desktop),
        touch: readable(touch),
        moduleDesktop: mod.desktopHelpLines().map(normalize),
        moduleTouch: mod.touchHelpLines().map(normalize),
        manifest: window.amazingAdventure.manifest.controls,
        summary: mod.helpSummary()
      };
    });

    check('the start screen lists every desktop shortcut',
      ['W A S D', 'Shift', 'E', 'J', 'C', 'L', 'G', 'M', 'P', 'Esc'].every((key) => help.desktop.includes(key)) &&
        /guided travel/.test(help.desktop) && /mute/.test(help.desktop) &&
        /adaptive resolution/.test(help.desktop) && /press again to stop/.test(help.desktop),
      { desktop: help.desktop });

    check('the overlay renders the help module lines verbatim',
      help.moduleDesktop.every((line) => help.desktop.includes(line)) &&
        help.moduleTouch.every((line) => help.touch.includes(line)),
      { desktop: help.desktop, touch: help.touch, moduleDesktop: help.moduleDesktop, moduleTouch: help.moduleTouch });

    check('the manifest controls are derived from the same module',
      help.manifest.desktop === help.summary &&
        help.manifest.touch === help.moduleTouch.join(' · ') &&
        ['G guided travel', 'M mute', 'P adaptive resolution'].every((key) => help.manifest.desktop.includes(key)),
      { manifest: help.manifest });

    await page.screenshot({ path: resolve(outDir, 'round147-controls-help.png') });

    // --- Drive the shortcuts the overlay newly advertises ------------------
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round147Live = [];
      const record = () => window.__round147Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });
    await page.click('#play');
    await sleep(500);

    await page.keyboard.press('c');
    const describe = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        alert: window.amazingAdventure.srAlertText()
      })),
      (v) => /gate is (open|locked)/.test(v.alert || '') || /gate is (open|locked)/.test(v.live || ''),
      12000, 120
    );
    check('C describes where I am through the live region', describe.ok, describe.value);

    await page.keyboard.press('l');
    const nearby = await pollUntil(
      () => page.evaluate(() => window.amazingAdventure.srLiveText()),
      (v) => typeof v === 'string' && /north|south|east|west|nearby|Nothing marked/.test(v),
      12000, 120
    );
    check('L reports what is nearby', nearby.ok, { live: nearby.value });

    await page.keyboard.press('g');
    const travel = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        alert: window.amazingAdventure.srAlertText()
      })),
      (v) => /Walking there now|press G or any movement key to stop/.test((v.alert || '') + (v.live || '')),
      12000, 120
    );
    check('G starts guided travel and says how to stop', travel.ok, travel.value);

    await page.keyboard.press('g');
    await sleep(300);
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
