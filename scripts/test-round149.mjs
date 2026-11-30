// Round 149 browser check: picking up the brass key speaks its own sentence.
//
// The key pickup used `toast(result.message)` while the ledger used
// `toastAndSpeak`. A blind player therefore heard only the generic item diff
// ("Picked up Brass Key.") and never the pickup's own exact line, which is the
// same sentence the sighted player reads in the toast. This drives the real key
// handler in the booted game and reads the polite live region through an
// observer:
// the queue overwrites #sr-live roughly every 1.2s, so sampling one instant
// cannot prove a sentence was ever there. Every wait is on the Node side with a
// deadline.
// Run: node scripts/test-round149.mjs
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

  // Read the original tier before touching anything, so the finally block can
  // put the game back exactly as it found it.
  const originalQuality = await page.evaluate(() => {
    const q = window.amazingAdventure.quality;
    return { tier: q.tier, adaptive: q.adaptive };
  });

  try {
    // --- Pure wording pinned next to the live game -----------------------
    const pure = await page.evaluate(async () => {
      const mod = await import('./src/pickupannounce.js');
      return {
        trimmed: mod.keyPickupAnnouncement('  Found the Brass Key.\n'),
        fallback: mod.keyPickupAnnouncement('   '),
        nonString: mod.keyPickupAnnouncement(null),
        dispatchKey: mod.pickupAnnouncement('key', { message: 'Found the Brass Key.' }),
        dispatchUnknown: mod.pickupAnnouncement('ledger', { message: 'Found the Brass Key.' }),
        pairKey: mod.pickupToastPair('key', { message: 'Found the Brass Key.' }),
        pairUnknown: mod.pickupToastPair('nope', { message: 'Found the Brass Key.' })
      };
    });
    check('pure module pins the key fallback and trims its message',
      pure.trimmed === 'Found the Brass Key.' &&
        pure.fallback === 'The brass key is in your pack.' &&
        pure.nonString === 'The brass key is in your pack.',
      pure);
    check('pickupAnnouncement dispatches key and is silent for unknown kinds',
      pure.dispatchKey === 'Found the Brass Key.' && pure.dispatchUnknown === '',
      pure);
    check('pickupToastPair pins the exact toast and empties unknown kinds',
      pure.pairKey && pure.pairKey.toast === 'Found the Brass Key.' &&
        pure.pairKey.spoken === 'Found the Brass Key.' &&
        pure.pairUnknown && pure.pairUnknown.toast === '' && pure.pairUnknown.spoken === '',
      pure);

    // Installed before the pickup: the queue replaces #sr-live's text, so every
    // write is captured rather than only the one visible when we look.
    await page.evaluate(() => {
      const node = document.getElementById('sr-live');
      window.__round149Live = [];
      const record = () => window.__round149Live.push(node.textContent);
      record();
      new MutationObserver(record).observe(node, { childList: true, characterData: true, subtree: true });
    });

    await page.click('#play');
    await sleep(500);

    // --- Start the key quest and stand on the pickup ---------------------
    await page.evaluate(() => {
      const api = window.amazingAdventure;
      const state = api.getState();
      state.quests.key = 'started';
      api.setState(state);
      api.syncPickups();
      api.player.placeAt(7.2, 9.4, 0, 0);
      api.touch.refresh();
    });

    // Record the history length, then run the real interactable. The toast is
    // read in the same evaluate because it is removed 3.2s after it appears.
    const pickup = await page.evaluate(() => {
      const target = window.amazingAdventure.interactables().find((i) => i.kind === 'key');
      window.__round149Mark = window.__round149Live.length;
      if (!target) return { found: false, mark: window.__round149Mark };
      target.run();
      const toastTexts = Array.from(document.querySelectorAll('#toast-stack .toast'))
        .map((el) => el.textContent);
      return { found: true, mark: window.__round149Mark, toastTexts };
    });
    check('the key interactable is offered where the key lies', pickup.found === true, pickup);

    const keySpoken = await pollUntil(
      () => page.evaluate((m) => ({
        live: window.amazingAdventure.srLiveText(),
        history: window.__round149Live.slice(m),
        quest: window.amazingAdventure.getState().quests.key,
        keyVisible: window.amazingAdventure.environment.keyGroup.visible
      }), pickup.mark),
      (v) => v.quest === 'found' && v.keyVisible === false &&
        [v.live, ...v.history].some((t) => typeof t === 'string' &&
          t.includes('Found the Brass Key.')),
      20000, 120
    );
    check('picking up the key sets the quest to found and hides the key',
      keySpoken.ok && keySpoken.value?.quest === 'found' && keySpoken.value?.keyVisible === false,
      { ok: keySpoken.ok, quest: keySpoken.value?.quest, keyVisible: keySpoken.value?.keyVisible });
    check('picking up the key speaks through #sr-live',
      keySpoken.ok &&
        [keySpoken.value?.live, ...(keySpoken.value?.history ?? [])]
          .some((t) => typeof t === 'string' && t.includes('Found the Brass Key.')),
      { ok: keySpoken.ok, live: keySpoken.value?.live, history: keySpoken.value?.history?.slice(-6) });
    check('the key pickup shows the exact toast',
      Array.isArray(pickup.toastTexts) && pickup.toastTexts.includes('Found the Brass Key.'),
      { toastTexts: pickup.toastTexts });

    await page.screenshot({ path: resolve(outDir, 'round149-key-announcement.png') });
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
