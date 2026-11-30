// Round 152 browser check: announcement correctness.
//
// Two defects are pinned here:
//   1. An overheard line that elapses while the player is out of earshot used to
//      be skipped forever; it must now be queued and spoken in order on return.
//   2. A dawn that resets both the lane lanterns and the wick round used to
//      announce only the lane reset; both sentences must now be spoken.
// Run: node scripts/test-round152.mjs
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

  try {
    // --- Pure wording -----------------------------------------------------
    const pure = await page.evaluate(async () => {
      const ambient = await import('./src/ambientannounce.js');
      const phase = await import('./src/phaseannounce.js');
      const lines = [
        { speakerName: 'Mara', text: 'First.' },
        { speakerName: 'Halden', text: 'Second.' },
        { speakerName: 'Mara', text: 'Third.' }
      ];
      const batch = ambient.ambientAnnouncementBatch({ lines, spokenIndex: -1, throughIndex: 2, canSpeak: true });
      const blocked = ambient.ambientAnnouncementBatch({ lines, spokenIndex: -1, throughIndex: 2, canSpeak: false });
      return {
        batchTexts: batch.texts,
        batchCursor: batch.spokenIndex,
        blockedTexts: blocked.texts,
        blockedCursor: blocked.spokenIndex,
        dawnBoth: phase.dawnAnnouncement(true, true)
      };
    });
    check('pure batch gathers unheard lines in order when it can speak',
      Array.isArray(pure.batchTexts) && pure.batchTexts.join('|') === 'Mara: First.|Halden: Second.|Mara: Third.' &&
        pure.batchCursor === 2,
      pure);
    check('pure batch leaves the cursor alone when it cannot speak',
      Array.isArray(pure.blockedTexts) && pure.blockedTexts.length === 0 && pure.blockedCursor === -1,
      pure);
    check('pure dawn wording includes both resets',
      typeof pure.dawnBoth === 'string' &&
        pure.dawnBoth.includes('have burned out and want lighting again') &&
        pure.dawnBoth.includes('wick round is walked'),
      pure);

    await page.click('#play');
    const booted = await pollUntil(
      () => page.evaluate(() => window.amazingAdventure.getState().quests.lanterns !== undefined),
      (v) => v === true, 20000, 120
    );
    check('the game entered play', booted.ok, { ok: booted.ok });

    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round152Live = [];
      // The polite queue clears the region before it writes each sentence, so a
      // mutation after that clear can be the empty string. Ignore clears: a
      // screen reader has nothing to say about them, and counting them would
      // shift the slice marks used to tell which words arrived on return.
      const record = () => {
        const text = node.textContent;
        if (text) window.__round152Live.push(text);
      };
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    // --- Stage an exchange and let it finish out of earshot ---------------
    const staged = await page.evaluate(async () => {
      const api = window.amazingAdventure;
      const { buildExchange } = await import('./src/ambient.js');
      const mod = await import('./src/ambientannounce.js');
      api.resetAmbient();
      const mara = api.npcs.find((n) => n.id === 'mara');
      const halden = api.npcs.find((n) => n.id === 'halden');
      const names = Object.fromEntries(api.npcs.map((n) => [n.id, n.name]));
      const lines = buildExchange({
        state: api.getState(), phase: api.getClock().phase,
        a: { id: mara.id }, b: { id: halden.id }, names
      });
      api.ambient.lines = lines;
      api.ambient.speakerIds = [mara.id, halden.id];
      api.ambient.index = 0;
      api.ambient.spokenIndex = -1;
      api.ambient.finished = false;
      api.ambient.timer = 0;
      // Put the player out of earshot before the first line can be heard.
      api.player.placeAt(14, 14, 0, 0);
      const expected = lines.map((l) => mod.overheardAnnouncement(l)).filter((t) => t.length > 0);
      window.__round152Expected = expected;
      window.__round152AwayMark = window.__round152Live.length;
      return { count: lines.length, expected };
    });

    // Drive the exchange to completion while the player is away.
    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => window.amazingAdventure.advanceAmbient(2.5));
    }
    await sleep(200);

    const away = await page.evaluate(() => ({
      lines: window.amazingAdventure.ambient.lines.length,
      spokenIndex: window.amazingAdventure.ambient.spokenIndex,
      finished: window.amazingAdventure.ambient.finished,
      history: window.__round152Live.slice(window.__round152AwayMark)
    }));
    const expected = staged.expected;
    const spokenWhileAway = away.history.filter((t) => expected.includes(t));
    check('an exchange that finishes out of earshot stays alive and speaks nothing',
      away.lines > 0 && away.spokenIndex === -1 && spokenWhileAway.length === 0,
      { lines: away.lines, spokenIndex: away.spokenIndex, spokenWhileAway, expected });

    // --- Return to earshot: all queued lines speak, then the exchange clears -
    const returnMark = await page.evaluate(() => {
      const api = window.amazingAdventure;
      const mara = api.npcs.find((n) => n.id === 'mara');
      api.player.placeAt(mara.group.position.x + 1.2, mara.group.position.z + 1.2, 0, 0);
      window.__round152ReturnMark = window.__round152Live.length;
      api.renderAmbient();
      return window.__round152ReturnMark;
    });

    const cleared = await pollUntil(
      () => page.evaluate(() => window.amazingAdventure.ambient.lines.length),
      (v) => v === 0, 20000, 120
    );
    // The region is deliberately slow: one sentence every 1.2 s. The exchange
    // clears as soon as the cursor reaches the last line, which is before the
    // last sentence has been written into the live region; wait for the words
    // themselves instead of asserting on a half-drained queue.
    const allSpoken = await pollUntil(
      () => page.evaluate((mark) => {
        const expected = window.__round152Expected;
        const history = window.__round152Live.slice(mark);
        return history.filter((t) => expected.includes(t));
      }, returnMark),
      (history) => JSON.stringify(history) === JSON.stringify(staged.expected),
      20000, 120
    );
    check('every unheard line is spoken in order on return',
      allSpoken.ok && JSON.stringify(allSpoken.value) === JSON.stringify(staged.expected),
      { ok: allSpoken.ok, spokenOnReturn: allSpoken.value, expected: staged.expected });

    // --- Dawn with both resets --------------------------------------------
    const dawnMark = await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      state.flags.laneLanternsLit = true;
      state.flags.wicksTrimmed = true;
      window.__round152DawnMark = window.__round152Live.length;
      api.setClock(80); // dusk first so the next move is a real phase change
      return window.__round152DawnMark;
    });
    await sleep(400);
    await page.evaluate(() => {
      window.__round152DawnMark = window.__round152Live.length;
      window.amazingAdventure.setClock(8); // dawn
    });
    const dawnSpoken = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round152Live.slice(window.__round152DawnMark)
      })),
      (v) => (typeof v.live === 'string' && v.live.startsWith('Dawn.')) ||
        v.history.some((t) => typeof t === 'string' && t.startsWith('Dawn.')),
      20000, 120
    );
    const dawnHistory = await page.evaluate(() => window.__round152Live.slice(window.__round152DawnMark));
    const dawnSaidBoth = [...dawnHistory, dawnSpoken.value?.live || '']
      .some((t) => typeof t === 'string' &&
        t.includes('burned out') && t.includes('wick round is walked'));
    check('a dawn that resets both chores speaks both sentences',
      dawnSpoken.ok && dawnSaidBoth,
      { ok: dawnSpoken.ok, dawnSaidBoth, live: dawnSpoken.value?.live, history: dawnHistory });

    await page.screenshot({ path: resolve(outDir, 'round152-announcement-correctness.png') });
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
