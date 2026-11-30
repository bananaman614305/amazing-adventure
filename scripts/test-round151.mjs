// Round 151 browser check: overheard NPC lines now speak as they appear.
//
// The overheard panel is plain DOM that a screen reader never reads just because
// it became visible. The game now speaks each line once through #sr-live, which
// is cleared and rewritten every 1.2s by the polite queue, so this check listens
// with a MutationObserver instead of sampling one instant. The exchange is staged
// through the game's own ambient state and buildExchange so the spoken text is
// exactly what the panel renders.
// Run: node scripts/test-round151.mjs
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
    const pure = await page.evaluate(async () => {
      const mod = await import('./src/ambientannounce.js');
      return {
        named: mod.overheardAnnouncement({ speakerName: 'Mara', text: 'Halden says the toll is paid at last.' }),
        trimmed: mod.overheardAnnouncement({ speakerName: '  Mara ', text: '  Cold evening.\n' }),
        fallback: mod.overheardAnnouncement({ text: 'Cold evening.' }),
        blank: mod.overheardAnnouncement({ speakerName: 'Mara', text: '   ' }),
        dispatch: mod.ambientAnnouncement('overheard', { line: { speakerName: 'Pip', text: 'Quiet tonight.' } }),
        unknown: mod.ambientAnnouncement('nope', { line: { speakerName: 'Mara', text: 'Hi.' } })
      };
    });
    check('pure overheard wording pins the colon form and guards',
      pure.named === 'Mara: Halden says the toll is paid at last.' &&
        pure.trimmed === 'Mara: Cold evening.' &&
        pure.fallback === 'Cold evening.' && pure.blank === '' &&
        pure.dispatch === 'Pip: Quiet tonight.' && pure.unknown === '',
      pure);

    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round151Live = [];
      const record = () => window.__round151Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    await page.click('#play');
    const booted = await pollUntil(
      () => page.evaluate(() => window.amazingAdventure.getState().quests.lanterns !== undefined),
      (v) => v === true, 20000, 120
    );
    check('the game entered play', booted.ok, { ok: booted.ok });

    // Stage a real Mara/Halden exchange with the game's own builder and put the
    // player in earshot, then call the same renderAmbient the loop calls.
    const first = await page.evaluate(async () => {
      const api = window.amazingAdventure;
      const { buildExchange } = await import('./src/ambient.js');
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
      api.player.placeAt(mara.group.position.x + 1.2, mara.group.position.z + 1.2, 0, 0);
      window.__round151Mark = window.__round151Live.length;
      api.renderAmbient();
      return {
        text: lines[0].text,
        speaker: lines[0].speakerName,
        expected: `${lines[0].speakerName}: ${lines[0].text}`,
        panel: document.getElementById('overheard-lines').textContent,
        hidden: document.getElementById('overheard').hidden
      };
    });
    check('the first exchange line renders in the overheard panel',
      first.text.length > 3 && first.hidden === false && first.panel.includes(first.text), first);
    const firstMark = await page.evaluate(() => window.__round151Mark);

    const firstSpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round151Live.slice(m)
      }), firstMark),
      (v) => [v.live, ...v.history].includes(first.expected),
      20000, 120
    );
    check('the first overheard line speaks through #sr-live',
      firstSpoken.ok, { ok: firstSpoken.ok, expected: first.expected, history: firstSpoken.value?.history?.slice(-4) });

    // Rendering the same line again must not repeat its announcement.
    const markBeforeRepeat = await page.evaluate(() => window.__round151Live.length);
    await sleep(1500); // let the polite queue flush the first line
    await page.evaluate(() => window.amazingAdventure.renderAmbient());
    await sleep(1500);
    const repeat = await page.evaluate((m, expected) => ({
      before: window.__round151Live.slice(0, m).filter((t) => t === expected).length,
      after: window.__round151Live.slice(m).filter((t) => t === expected).length
    }), markBeforeRepeat, first.expected);
    check('a repeated render speaks the same line only once',
      repeat.before === 1 && repeat.after === 0, repeat);

    const third = await page.evaluate(async () => {
      const mod = await import('./src/ambientannounce.js');
      const api = window.amazingAdventure;
      api.ambient.index = 2;
      const line = api.ambient.lines[2];
      api.renderAmbient();
      return {
        expected: mod.overheardAnnouncement(line),
        panel: document.getElementById('overheard-lines').textContent
      };
    });
    const thirdSpoken = await pollUntil(
      () => page.evaluate(() => ({
        live: window.amazingAdventure.srLiveText(),
        history: [...window.__round151Live]
      })),
      (v) => [v.live, ...v.history].includes(third.expected),
      20000, 120
    );
    check('a later line in the same exchange speaks once',
      thirdSpoken.ok && third.panel.length > first.panel.length,
      { ok: thirdSpoken.ok, expected: third.expected, history: thirdSpoken.value?.history?.slice(-6) });

    // Walking away hides the panel; the conversation stays alive silently.
    await page.evaluate(() => window.amazingAdventure.player.placeAt(14, 14, 0, 0));
    const away = await pollUntil(
      () => page.evaluate(() => ({
        hidden: document.getElementById('overheard').hidden,
        lines: window.amazingAdventure.ambient.lines.length
      })),
      (v) => v.hidden === true && v.lines === 3,
      20000, 120
    );
    check('walking away hides the panel without ending the exchange',
      away.ok, away.value);

    await page.screenshot({ path: resolve(outDir, 'round151-overheard-announcement.png') });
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
