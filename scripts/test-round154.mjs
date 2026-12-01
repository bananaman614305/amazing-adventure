// Round 154 browser check: dialogue node and choice-focus announcements.
//
// The dialogue panel rebuilds its choice buttons every node and is not
// otherwise announced, so the live region carries the node sentence and the
// "Choice N of M: label" sentence when the keyboard highlight moves. The
// wording lives in src/dialogueannounce.js, so this check imports that module
// in-page and holds the real UI to the same strings rather than hard-coding a
// copy that could drift.
//
// One page, one conversation, no suite sprawl. Run: node scripts/test-round154.mjs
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

// Collapse runs of whitespace so a formatting tweak on either side cannot fail
// the check for a cosmetic reason.
const norm = (text) => String(text).replace(/\s+/g, ' ').trim();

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

  // Record every non-empty write to either live region. Node announcements are
  // urgent (sr-alert), choice focus is quiet (sr-live), so watch both.
  await page.evaluate(() => {
    window.__round154Live = [];
    const mark = (t) => { if (typeof t === 'string' && t.trim()) window.__round154Live.push(t); };
    const live = document.getElementById('sr-live');
    const alert = document.getElementById('sr-alert');
    const obs = new MutationObserver(() => { mark(live.textContent); mark(alert.textContent); });
    obs.observe(live, { childList: true, subtree: true, characterData: true });
    obs.observe(alert, { childList: true, subtree: true, characterData: true });
    window.__round154Mark = window.__round154Live.length;
  });

  try {
    await page.click('#play');
    await sleep(700);

    // Stand next to Mara. Her opening node offers three replies, so there is a
    // second choice for the highlight to move onto.
    const placed = await page.evaluate(() => {
      const { player, npcs } = window.amazingAdventure;
      const mara = npcs.find((n) => n.id === 'mara');
      if (!mara) return null;
      player.placeAt(mara.group.position.x, mara.group.position.z + 1.5, Math.PI, 0);
      return { id: mara.id, name: mara.name, x: mara.group.position.x, z: mara.group.position.z };
    });
    check('Mara is in the cast and the player is placed beside her', !!placed, placed);
    if (!placed) throw new Error('Mara not found; cannot open a multi-choice conversation');

    // Let the proximity hint settle so its announcement lands before our mark.
    await sleep(300);

    await page.evaluate(() => { window.__round154Mark = window.__round154Live.length; });
    await page.keyboard.press('KeyE');

    const opened = await pollUntil(
      () => page.evaluate(() => {
        const d = window.amazingAdventure.getDialogue();
        return {
          open: document.getElementById('dialogue').hidden === false,
          speaker: d ? d.speaker : null,
          labels: d ? d.choices : null
        };
      }),
      (v) => v && v.open && Array.isArray(v.labels) && v.labels.length >= 2,
      8000);
    check('dialogue opens on a node with at least two choices',
      opened.ok, opened.value);
    if (!opened.ok) throw new Error('dialogue did not open with two or more choices');

    // Polite announcements drain on a 1.2s cadence; give the node sentence room.
    await sleep(2500);

    // The pure module is the source of truth for the exact wording.
    const expected = await page.evaluate(async () => {
      const mod = await import('./src/dialogueannounce.js');
      const d = window.amazingAdventure.getDialogue();
      const labels = d ? d.choices : [];
      const choices = labels.map((label) => ({ label }));
      const node = { speaker: d ? d.speaker : '', text: d ? d.text : '', choices };
      return {
        hasNode: typeof mod.dialogueNodeAnnouncement === 'function',
        hasFocus: typeof mod.dialogueChoiceFocusAnnouncement === 'function',
        speaker: node.speaker,
        firstLabel: labels[0] || '',
        count: labels.length,
        nodeAnnouncement: mod.dialogueNodeAnnouncement(node),
        focus0: mod.dialogueChoiceFocusAnnouncement(choices, 0),
        focus1: mod.dialogueChoiceFocusAnnouncement(choices, 1)
      };
    });
    check('pure module exposes the dialogue announcement exports',
      expected.hasNode && expected.hasFocus && expected.nodeAnnouncement.length > 0,
      { hasNode: expected.hasNode, hasFocus: expected.hasFocus, nodeAnnouncement: expected.nodeAnnouncement });

    // --- Node announcement -------------------------------------------------
    const afterOpen = await page.evaluate(() => ({
      live: window.amazingAdventure.srLiveText(),
      alert: window.amazingAdventure.srAlertText(),
      history: window.__round154Live.slice(window.__round154Mark)
    }));
    const openTexts = [afterOpen.live, afterOpen.alert, ...afterOpen.history].filter((t) => typeof t === 'string');
    const openNormalised = openTexts.map(norm);
    check('dialogue node announcement names the speaker and first choice',
      openNormalised.some((t) => t.includes(expected.speaker) && t.includes(expected.firstLabel)),
      { speaker: expected.speaker, firstLabel: expected.firstLabel, live: afterOpen.live, alert: afterOpen.alert, history: afterOpen.history });
    check('dialogue node announcement matches the pure module wording',
      openNormalised.some((t) => t.includes(norm(expected.nodeAnnouncement))),
      { expected: expected.nodeAnnouncement, live: afterOpen.live, alert: afterOpen.alert, history: afterOpen.history });

    // --- Move the highlight down (S) --------------------------------------
    await page.evaluate(() => { window.__round154Mark = window.__round154Live.length; });
    await page.keyboard.press('KeyS');
    await sleep(2500);
    const afterDown = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('#dialogue-choices .choice')];
      const selected = buttons.findIndex((el) => el.classList.contains('selected'));
      return {
        selected,
        checked: buttons.findIndex((el) => el.getAttribute('aria-checked') === 'true'),
        live: window.amazingAdventure.srLiveText(),
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round154Live.slice(window.__round154Mark)
      };
    });
    const downTexts = [afterDown.live, afterDown.alert, ...afterDown.history].map(norm);
    check('S moves the highlight to the second choice',
      afterDown.selected === 1 && afterDown.checked === 1, afterDown);
    check('moving the highlight down announces the second choice',
      downTexts.some((t) => t.includes(norm(expected.focus1))),
      { expected: expected.focus1, live: afterDown.live, alert: afterDown.alert, history: afterDown.history });

    // --- Move the highlight back up (W) -----------------------------------
    await page.evaluate(() => { window.__round154Mark = window.__round154Live.length; });
    await page.keyboard.press('KeyW');
    await sleep(2500);
    const afterUp = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('#dialogue-choices .choice')];
      const selected = buttons.findIndex((el) => el.classList.contains('selected'));
      return {
        selected,
        checked: buttons.findIndex((el) => el.getAttribute('aria-checked') === 'true'),
        live: window.amazingAdventure.srLiveText(),
        alert: window.amazingAdventure.srAlertText(),
        history: window.__round154Live.slice(window.__round154Mark)
      };
    });
    const upTexts = [afterUp.live, afterUp.alert, ...afterUp.history].map(norm);
    check('W moves the highlight back to the first choice',
      afterUp.selected === 0 && afterUp.checked === 0, afterUp);
    check('moving the highlight up announces the first choice',
      upTexts.some((t) => t.includes(norm(expected.focus0))),
      { expected: expected.focus0, live: afterUp.live, alert: afterUp.alert, history: afterUp.history });

    // The choice count in the spoken ordinal must match the DOM.
    check('choice total in the announcement matches the rendered buttons',
      expected.count === await page.evaluate(() => document.querySelectorAll('#dialogue-choices .choice').length),
      { moduleCount: expected.count, domCount: await page.evaluate(() => document.querySelectorAll('#dialogue-choices .choice').length) });

    await page.screenshot({ path: resolve(outDir, 'round154-dialogue-announcements.png') });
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
