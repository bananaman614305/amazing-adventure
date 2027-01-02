// Round 269 browser check: Halden's opening line names the settled toll.
// src/haldenidle.js's haldenIdle(state, rng, phase) reads the settled toll branch
// (state.outcomes.toll or the in-flight 'collected'/'waived' quest row, the same
// branch tollReply reads) and opens on it once the key quest is done.
// src/dialogue.js's done node (and the default node) now open on that idle text
// instead of a fixed line, so the opening is what the player actually reads.
// Checks: 1. the pure rule in the served bundle; 2. the live waived branch is the
// opening in the real dialogue panel; 3. the collected branch reads differently
// live; 4. clearing the branch restores the open-gate opening; 5. screenshot
// bytes only; 6. no page errors.
// Run: node scripts/test-round269.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

// Reads Halden's opening off the live node (text + choice labels), or null.
async function haldenOpening() {
  return page.evaluate(() => {
    const a = window.amazingAdventure;
    const d = a.getDialogue();
    return d && d.speaker === 'Halden the Guard'
      ? { text: d.text, choices: (d.choices || []).map((c) => (typeof c === 'string' ? c : c.label)) }
      : null;
  });
}

let page = null;
try {
  const pageErrors = [];
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('full');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  // --- 1. the pure rule in the served bundle ---------------------------------------
  const pure = await page.evaluate(async () => {
    const hi = await import('./src/haldenidle.js');
    const st = await import('./src/state.js');
    const gateOpen = () => {
      const s = st.createInitialState();
      s.quests.key = 'done';
      return s;
    };
    const waived = gateOpen();
    waived.outcomes = { toll: 'waived' };
    const collected = gateOpen();
    collected.outcomes = { toll: 'collected' };
    const inFlight = gateOpen();
    inFlight.quests.toll = 'waived';
    const junk = gateOpen();
    junk.outcomes = { toll: 7 };
    const first = () => 0;
    return {
      waived: hi.haldenIdle(waived, first, 'day').node.text,
      collected: hi.haldenIdle(collected, first, 'day').node.text,
      inFlight: hi.haldenIdle(inFlight, first, 'day').node.text,
      gate: hi.haldenIdle(gateOpen(), first, 'day').node.text,
      junk: hi.haldenIdle(junk, first, 'day').node.text,
      tollReply: hi.haldenIdle(waived, first, 'day').node.choices.find((c) => c.topic === 'toll').reply
    };
  });
  check('the served bundle: the settled toll branch is the opening once the gate is open',
    /conscience|let it go/i.test(pure.waived) && /toll/i.test(pure.collected)
      && pure.collected !== pure.waived && /conscience|let it go/i.test(pure.inFlight)
      && /gate/i.test(pure.gate) && pure.gate === pure.junk
      && /waiv/i.test(pure.tollReply),
    pure);

  // --- 2. the live waived branch is the opening -------------------------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(-9.4, 3.4, Math.PI, 0);
  });
  await sleep(400);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.getState().quests.key = 'done';
    a.getState().outcomes.toll = 'waived';
  });
  await sleep(200);
  await page.keyboard.press('E');
  await sleep(700);
  const waivedLive = await haldenOpening();
  check('the live waived branch is Halden\'s opening through the real dialogue path',
    waivedLive !== null && /conscience|let it go/i.test(waivedLive.text)
      && waivedLive.choices.some((l) => /^The toll$/.test(l)),
    waivedLive);

  // --- 3. the collected branch reads differently live -------------------------------
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(300);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.getState().outcomes.toll = 'collected';
  });
  await sleep(200);
  await page.keyboard.press('E');
  await sleep(700);
  const collectedLive = await haldenOpening();
  check('the live collected branch is Halden\'s opening and differs from the waived one',
    collectedLive !== null && /toll is in|toll is squared/i.test(collectedLive.text)
      && collectedLive.text !== waivedLive?.text,
    collectedLive);

  // --- 4. clearing the branch restores the open-gate opening -----------------------
  await page.keyboard.press('Escape').catch(() => {});
  await sleep(300);
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    delete a.getState().outcomes.toll;
  });
  await sleep(200);
  await page.keyboard.press('E');
  await sleep(700);
  const gateLive = await haldenOpening();
  check('clearing the branch restores the open-gate opening',
    gateLive !== null && /gate/i.test(gateLive.text)
      && !/conscience|let it go|toll is in/i.test(gateLive.text),
    gateLive);

  // --- 5/6. screenshot (byte size only) and page errors ----------------------------
  const shot = resolve(pwDir, 'round269-toll-opening.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round269-toll-opening.png', bytes });
  check('no page errors', pageErrors.length === 0, { pageErrors });
} catch (e) {
  lines.push(`FAIL exception ${JSON.stringify({ message: String(e?.message ?? e) })}`);
} finally {
  try { await page?.close(); } catch { /* closing is best-effort */ }
  try { await close(); } catch { /* closing is best-effort */ }
  try { await server.stop(); } catch { /* closing is best-effort */ }
}

const failed = lines.filter((l) => l.startsWith('FAIL')).length;
for (const line of lines) console.log(line);
console.log(`${lines.length - failed}/${lines.length} PASS`);
process.exitCode = failed ? 1 : 0;
