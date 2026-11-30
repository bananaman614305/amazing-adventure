// Round 143 browser check: inventory and reputation changes must be spoken by
// the same production path that already announces quests and coins. The pure
// statechanges module is imported in-page to pin its exact wording, then
// withAnnouncements() is driven with controlled inventory and reputation edits
// and the live region is read back. The polite queue clears and replaces
// #sr-live about every 1.2s, so a MutationObserver remembers every assignment
// and bounded polls wait for the sentence instead of sampling one lucky instant.
// Run: node scripts/test-round143.mjs
import { resolve } from 'node:path';
import { startServer, launchBrowser, screenshotDir, waitForBoot } from './browser.mjs';

const outDir = await screenshotDir();
const server = await startServer();
const { browser, close } = await launchBrowser();

const lines = [];
let runError = null;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Polling lives on the Node side so a slow software-rendered frame cannot miss
// a short-lived live-region message; every wait has a deadline and a small,
// fixed interval rather than a long unbounded sleep.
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

  // Adaptive's default varies by host: observe it now and put it back verbatim.
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    if (a.quality.setAdaptive) a.quality.setAdaptive(false);
    if (a.quality.set) a.quality.set('full');
  });
  await page.evaluate(() => window.amazingAdventure.setClock(20));
  await sleep(250);

  const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

  try {
    // Installed before any mutation: the queue overwrites #sr-live instead of
    // appending, so the current text alone cannot prove a sentence was spoken.
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round143Live = [];
      const record = () => window.__round143Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    const pure = await page.evaluate(async () => {
      const mod = await import('./src/statechanges.js');
      window.__round143Module = mod;
      const before = { inventory: [], reputation: { keepers: 10, trade: 0, watch: 0 } };
      const after = { inventory: ['brass_key'], reputation: { keepers: 30, trade: 0, watch: 0 } };
      const lost = { inventory: [], reputation: { keepers: 30, trade: 0, watch: 0 } };
      return {
        factionOrder: [...mod.FACTION_ORDER],
        beforeCarried: mod.carriedItems(before),
        afterCarried: mod.carriedItems(after),
        summary: mod.standingSummary(after),
        changes: mod.stateChanges(before, after),
        lossChanges: mod.stateChanges(after, lost)
      };
    });

    check('FACTION_ORDER is Keepers, Market, Watch',
      JSON.stringify(pure.factionOrder) === JSON.stringify(['keepers', 'trade', 'watch']),
      { factionOrder: pure.factionOrder });
    check('carriedItems is quiet when empty and names brass_key when held',
      pure.beforeCarried === '' && pure.afterCarried === 'You carry Brass Key.',
      { before: pure.beforeCarried, after: pure.afterCarried });
    check('standingSummary gives the exact three-faction sentence',
      pure.summary === 'Standing with The Keepers: Warm. Standing with The Market: Neutral. Standing with The Watch: Neutral.',
      { summary: pure.summary });
    const expectedChanges = [
      { kind: 'gain', text: 'Picked up Brass Key.' },
      { kind: 'reputation', text: 'Standing with The Keepers is now Warm (+20).' }
    ];
    check('stateChanges emits the exact pickup and reputation entries',
      JSON.stringify(pure.changes) === JSON.stringify(expectedChanges),
      { changes: pure.changes, expected: expectedChanges });
    check('stateChanges emits the exact loss entry',
      JSON.stringify(pure.lossChanges) === JSON.stringify([{ kind: 'loss', text: 'Lost Brass Key.' }]),
      { lossChanges: pure.lossChanges });

    // Controlled state, never the game's starting inventory: the announcement
    // must come from the diff inside withAnnouncements, not from boot progress.
    await page.evaluate(() => {
      const state = window.amazingAdventure.getState();
      state.inventory = [];
      state.reputation = { keepers: 10, trade: 0, watch: 0 };
    });
    await page.evaluate(() => {
      const api = window.amazingAdventure;
      window.__round143PickupMark = window.__round143Live.length;
      api.withAnnouncements(() => { api.getState().inventory = ['brass_key']; });
    });
    const pickup = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round143Live.slice(window.__round143PickupMark)
      })),
      (v) => typeof v.live === 'string' && v.live.includes('Picked up Brass Key.'),
      20000, 120
    );
    check('withAnnouncements speaks a pickup through #sr-live', pickup.ok,
      { spoken: pickup.ok, live: pickup.value?.live, history: pickup.value?.history });

    const expectedReputation = 'Standing with The Keepers is now Warm (+20).';
    await page.evaluate(() => {
      window.amazingAdventure.getState().reputation = { keepers: 10, trade: 0, watch: 0 };
    });
    await page.evaluate(() => {
      const api = window.amazingAdventure;
      window.__round143RepMark = window.__round143Live.length;
      api.withAnnouncements(() => { api.getState().reputation.keepers = 30; });
    });
    const reputation = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round143Live.slice(window.__round143RepMark)
      })),
      (v) => (typeof v.live === 'string' && v.live.includes(expectedReputation)) ||
        v.history.some((t) => typeof t === 'string' && t.includes(expectedReputation)),
      20000, 120
    );
    check('withAnnouncements speaks the reputation change', reputation.ok,
      { spoken: reputation.ok, expected: expectedReputation,
        live: reputation.value?.live, history: reputation.value?.history });

    const described = await page.evaluate(() => {
      const api = window.amazingAdventure;
      return {
        text: api.describe(),
        summary: window.__round143Module.standingSummary(api.getState()),
        inventory: [...api.getState().inventory]
      };
    });
    const text = typeof described.text === 'string' ? described.text : '';
    const namesFromSummary = ['The Keepers', 'The Market', 'The Watch'].filter((n) => described.summary.includes(n));
    check('describe() includes carried items and a faction from standingSummary',
      text.includes('You carry Brass Key.') && namesFromSummary.length > 0 &&
        namesFromSummary.some((n) => text.includes(n)),
      { description: text, summary: described.summary, inventory: described.inventory, namesFromSummary });

    await page.screenshot({ path: resolve(outDir, 'round143-announcements.png') });
    check('no page errors were captured', pageErrors.length === 0, { pageErrors });
  } finally {
    // Restore even if a check throws, then report the observed values rather
    // than assuming the boot tier and adaptive flag were the defaults.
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
