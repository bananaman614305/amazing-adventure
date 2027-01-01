// Round 274 browser check: the last two hand-built `mem.talks` openings in
// src/dialogue.js (Mara's oil-carried node and Wren's fresh ledger-missing
// node) now open on pure banks (`maraOilOpening`, `wrenMissingLedger`) and the
// standing greeting still rides on the text. Checks:
// 1. both pure banks in the served bundle (first/back, dues/plain ordering,
//    determinism, hostile input totality);
// 2. the live fresh Wren (warm standing) opens on the plain ledger line, never
//    the hand-built pair is needed — and the Market greeting endswith;
// 3. the live dues-settled Wren opens on the dues line;
// 4. the live Wren with talks reads the back-again line at the same stand;
// 5. the live Mara carrying the oil opens on the first-visit oil bank line;
// 6. the same Mara at Keepers' warm standing appends the Keepers greeting;
// 7. screenshot bytes only; 8. no page errors.
// Run: node scripts/test-round274.mjs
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

async function talkTo(page, id) {
  const placed = await page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const npc = api.npcs.find((n) => n.id === npcId);
    if (!npc) return false;
    api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
    return true;
  }, id);
  if (!placed) return null;
  await sleep(350);
  // Close any dialogue left open from the previous stand with Escape (the
  // same way a player leaves), then talk to this NPC.
  if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
    await page.keyboard.press('Escape');
    await sleep(300);
  }
  return page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const entry = api.interactables().find((e) => e.kind === 'npc' && e.npc && e.npc.id === npcId);
    if (!entry) return null;
    entry.run();
    return api.getDialogue();
  }, id);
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

  // --- 1. the pure banks in the served bundle ------------------------------------
  const pure = await page.evaluate(async () => {
    const mi = await import('./src/maraidle.js');
    const wi = await import('./src/wrenidle.js');
    const s = await import('./src/state.js');
    const f = s.createInitialState();
    s.startLanterns(f);
    s.buyOilWithCoins(f);
    const b = s.createInitialState();
    s.startLanterns(b);
    s.buyOilWithCoins(b);
    b.memory.mara = { talks: 2, lastTopic: null, opinion: 0 };
    const first = () => 0;
    const warm = s.createInitialState();
    warm.reputation.trade = 30;
    const dues = s.createInitialState();
    dues.reputation.trade = 30;
    dues.flags.dues_paid = true;
    const back = s.createInitialState();
    back.reputation.trade = 30;
    back.memory.wren = { talks: 2, lastTopic: null, opinion: 0 };
    return {
      maraFirst: mi.maraOilOpening(f, first),
      maraBack: mi.maraOilOpening(b, first),
      maraHostile: mi.maraOilOpening(null, null),
      wrenPlain: wi.wrenMissingLedger(warm, first),
      wrenDues: wi.wrenMissingLedger(dues, first),
      wrenBack: wi.wrenMissingLedger(back, first),
      wrenHostile: wi.wrenMissingLedger(null, null)
    };
  });
  check('the served bundle: both pure banks are total and order first/back, plain/dues',
    /Hand it over/.test(pure.maraFirst) && pure.maraBack !== pure.maraFirst
      && typeof pure.maraHostile === 'string' && pure.maraHostile.length > 0
      && /ledger is missing/.test(pure.wrenPlain) && !/dues are|Back again/.test(pure.wrenPlain)
      && /dues are (?:now )?entered/.test(pure.wrenDues) && pure.wrenDues !== pure.wrenPlain
      && /Back again\./.test(pure.wrenBack)
      && typeof pure.wrenHostile === 'string' && pure.wrenHostile.length > 0,
    pure);

  // --- 2. live fresh Wren at warm standing: plain ledger line + Market greeting ---
  await page.evaluate(() => { window.amazingAdventure.getState().reputation.trade = 30; });
  const dWren = await talkTo(page, 'wren');
  check('live warm Wren opens on the plain ledger line with the Market greeting',
    dWren && /ledger is missing/.test(dWren.text || '')
      && !/Back again|dues are/.test(dWren.text || '')
      && (dWren.text || '').endsWith('The Market are saying good things about you.'),
    { text: (dWren?.text || '').slice(0, 140), choices: dWren?.choices });

  // --- 3. dues-settled Wren: the dues line ---------------------------------------
  await page.evaluate(() => { window.amazingAdventure.getState().flags.dues_paid = true; });
  const dDues = await talkTo(page, 'wren');
  check('live dues-settled Wren opens on the dues line',
    dDues && /dues are (?:now )?entered/.test(dDues.text || '')
      && !/Back again/.test(dDues.text || '')
      && dDues.text !== dWren?.text,
    { text: (dDues?.text || '').slice(0, 140) });

  // --- 4. back again: the talks counter swaps Wren's opening ---------------------
  await page.evaluate(() => {
    const st = window.amazingAdventure.getState();
    st.memory.wren = { ...(st.memory.wren || {}), talks: 2 };
  });
  const dBack = await talkTo(page, 'wren');
  check('live Wren back again opens on the back-again line',
    dBack && /Back again\./.test(dBack.text || '') && dBack.text !== dDues?.text,
    { text: (dBack?.text || '').slice(0, 140) });
  const wrenLabels = dBack?.choices || [];
  check('the ledger node keeps its offer', wrenLabels.some((c) => /look for it/i.test(c)), { wrenLabels });

  // --- 5. live Mara carrying the oil: the first-visit bank line -------------------
  await page.evaluate(() => {
    const api = window.amazingAdventure;
    const st = api.getState();
    st.quests.lanterns = 'oil_bought';
    st.inventory = Array.isArray(st.inventory) ? st.inventory : [];
    if (!st.inventory.includes('lantern_oil')) st.inventory.push('lantern_oil');
  });
  const dMara = await talkTo(page, 'mara');
  check('live Mara carrying the oil opens on the first-visit bank line',
    dMara && /Hand it over\?/.test(dMara.text || '')
      && /Oswin|flask|north wick/.test(dMara.text || '')
      && !/came back|Back again/.test(dMara.text || ''),
    { text: (dMara?.text || '').slice(0, 140), choices: dMara?.choices });

  // --- 6. the same Mara at Keepers' warm standing appends the greeting -------------
  await page.evaluate(() => { window.amazingAdventure.getState().reputation.keepers = 30; });
  const dMaraWarm = await talkTo(page, 'mara');
  check('live warm Mara appends the Keepers greeting to the oil bank line',
    dMaraWarm && /Hand it over/.test(dMaraWarm.text || '')
      && (dMaraWarm.text || '').endsWith('The Keepers are saying good things about you.'),
    { text: (dMaraWarm?.text || '').slice(0, 160) });

  // --- 7. screenshot (bytes only) and page errors --------------------------------
  const shot = resolve(pwDir, 'round274-mara-oil-opening.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round274-mara-oil-opening.png', bytes });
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
