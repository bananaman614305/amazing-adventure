// Round 272 browser check: Oswin's fresh node opens on oswinIdle's ladder.
// src/dialogue.js's fresh/default node was the last hand-built opening in the
// cast — it opened on "Still browsing?"/"Stall is open." while oswinIdle's
// live-fact opening (debt, favour, lit lane, recall, dusk, generic) was
// computed for its choices and dropped. Now it opens on
// `${idle.node.text}${standingGreeting(state,'oswin')}` like Mara, Pip,
// Halden, Wren, Cob and Sable. Checks:
// 1. the pure ladder in the served bundle (generic, favour, lit lane, recall,
//    dusk, hostile-input totality);
// 2. the live fresh game opens on a ladder line, never the hand-built pair;
// 3. a live favour changes the live opening;
// 4. the dusk light changes the live opening on an otherwise fresh game;
// 5. the live node still offers the standing choices (oil, Halden, Leave) and
//    the idle topics;
// 6. screenshot bytes only; 7. no page errors.
// Run: node scripts/test-round272.mjs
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

// Oswin's stall is at (10.2, -1.4) by day; stand a stride south (TALK_RANGE 2.6).
const WALK_TO_OSWIN = () => {
  window.amazingAdventure.player.placeAt(10.2, -3.2, Math.PI, 0);
  return true;
};

// Reads Oswin's node off the live dialogue panel.
const readNode = () => window.amazingAdventure.getDialogue();

// Open the dialogue, close it first if one is already open.
async function openOswin() {
  const wasOpen = await page.evaluate(() => window.amazingAdventure.isDialogueOpen());
  if (wasOpen) {
    await page.keyboard.press('Escape');
    await sleep(300);
  }
  await page.evaluate(WALK_TO_OSWIN);
  await sleep(400);
  await page.keyboard.press('E');
  await sleep(700);
  return page.evaluate(readNode);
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
    if (q?.set) q.set('low');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // --- 1. the pure ladder in the served bundle -----------------------------------
  const pure = await page.evaluate(async () => {
    const oi = await import('./src/oswinidle.js');
    const s = await import('./src/state.js');
    const first = () => 0;
    const fresh = () => oi.oswinIdle(s.createInitialState(), first, 'day').node.text;
    const favour = (() => { const st = s.createInitialState(); st.perks.oswin_favour = true; return oi.oswinIdle(st, first, 'day').node.text; })();
    const lane = (() => { const st = s.createInitialState(); st.flags.laneEverLit = true; st.flags.laneLanternsLit = true; return oi.oswinIdle(st, first, 'day').node.text; })();
    const recall = (() => { const st = s.createInitialState(); st.memory.oswin = { talks: 2, lastTopic: 'halden' }; return oi.oswinIdle(st, first, 'day').node.text; })();
    const dusk = () => oi.oswinIdle(s.createInitialState(), first, 'dusk').node.text;
    const hostile = oi.oswinIdle(null, null);
    return {
      fresh: fresh(),
      freshB: oi.oswinIdle(s.createInitialState(), () => 0.99, 'day').node.text,
      favour, lane, recall,
      dusk: dusk(),
      hostileChanged: hostile.changed,
      hostileText: hostile.node.text,
      hostileSpeaker: hostile.node.speaker,
      hostileChoices: hostile.node.choices.length
    };
  });
  check('the served bundle: the pure ladder orders debt-free facts correctly',
    /Everything worth having|Bring me a problem/.test(pure.fresh)
      && pure.freshB !== pure.fresh
      && /I owe you a favour|The ledger says I owe you/.test(pure.favour)
      && /trading lane|the lane pays me/.test(pure.lane)
      && /You asked about the guard the other day/.test(pure.recall)
      && pure.dusk !== pure.fresh
      && pure.hostileChanged === false
      && pure.hostileSpeaker === 'Oswin the Trader'
      && pure.hostileChoices === 7,
    pure);

  // --- 2. the live fresh game opens on the ladder, not the hand-built pair ----
  const dFresh = await openOswin();
  check('live fresh Oswin opens on the idle ladder',
    dFresh && /Everything worth having|Bring me a problem/.test(dFresh.text || '')
      && !/Still browsing|Stall is open/.test(dFresh.text || ''),
    { text: (dFresh?.text || '').slice(0, 120) });

  // --- 3. a live favour changes the live opening ---------------------------------
  await page.evaluate(() => {
    window.amazingAdventure.getState().perks.oswin_favour = true;
  });
  const dFavour = await openOswin();
  check('live favour swaps the opening to the favour bank',
    dFavour && /I owe you a favour|The ledger says I owe you/.test(dFavour.text || ''),
    { text: (dFavour?.text || '').slice(0, 120) });

  // --- 4. dusk changes the live opening on an otherwise fresh game ---------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.getState().perks.oswin_favour = false;
    a.setClock(75); // dusk
  });
  await sleep(400);
  const dDusk = await openOswin();
  check('live dusk: the lantern light is the opening, not the generic bank',
    dDusk && dDusk.text !== dFresh.text
      && /lantern|gold/i.test(dDusk.text || ''),
    { text: (dDusk?.text || '').slice(0, 120), phase: await page.evaluate(() => window.amazingAdventure.environment?.phase) });

  // --- 5. the node keeps the standing choices and the idle topics ----------------
  const labels = (dDusk?.choices || []).map((c) => (typeof c === 'string' ? c : c.label));
  check('the fresh node keeps the standing choices beside the idle block',
    labels.some((l) => /lantern oil/.test(l))
      && labels.some((l) => /Ask about Halden/.test(l))
      && ['The debt', 'The favour', 'The lane', 'The toll', 'The guard'].every((t) => labels.includes(t))
      && labels.includes('Leave'),
    { labels });

  // --- 6. screenshot (bytes only) and page errors --------------------------------
  const shot = resolve(pwDir, 'round272-oswin-idle-opening.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round272-oswin-idle-opening.png', bytes });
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
