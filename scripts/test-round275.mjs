// Round 275 browser check: Oswin the Trader's six hand-built openings in
// src/dialogue.js (oil trade, oil carried, night lit, night dark, walked, and
// the done/night-done lines) now come from pure banks in src/oswinidle.js
// (`oswinOilTradeOpening`, `oswinOilCarriedOpening`, `oswinNightLitOpening`,
// `oswinNightDarkOpening`, `oswinWalkedOpening`, `oswinNightDoneOpening`), and
// every node still appends the standing greeting. Checks:
// 1. the pure banks in the served bundle (each branch's wording, the debt arm,
//    and totality on hostile input);
// 2. live neutral Oswin on the oil-trade node;
// 3. live Oswin carrying the oil;
// 4. live night order lit / dark / walked;
// 5. live night trade done (the "night trade is good" line);
// 6. live lantern quest done, lane dark: the paid-in-full line, with and
//    without the debt arm;
// 7. warm standing appends the Market greeting;
// 8. screenshot bytes only; 9. no page errors.
// Run: node scripts/test-round275.mjs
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

/**
 * Resets the live save to a fresh initial state through the page's own
 * state.js (so the field shapes are the game's, not a hand-built stub), then
 * runs `steps` (a plain list of names from state.js, with optional flag
 * assignments appended as ['flag', name, value]) and returns nothing.
 */
async function resetAnd(page, steps) {
  await page.evaluate(async (plan) => {
    const s = await import('./src/state.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else if (step[0] === 'rep') { st.reputation = st.reputation || {}; st.reputation[step[1]] = step[2]; }
      else if (step[0] === 'perk') s.addPerk(st, step[1], true);
      else s[step[0]](st);
    }
  }, steps);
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
    const oi = await import('./src/oswinidle.js');
    const s = await import('./src/state.js');
    // 0.1 picks the first variant of a two-entry bank, so the checks compare
    // against the original hand-built wording verbatim.
    const mid = () => 0.1;

    const trade = s.createInitialState();
    s.startLanterns(trade);
    const tradeDebt = s.createInitialState();
    s.startLanterns(tradeDebt);
    tradeDebt.perks.oswin_debt = true;

    const carried = s.createInitialState();
    s.startLanterns(carried);
    s.buyOilWithCoins(carried);

    const lit = s.createInitialState();
    s.setFlag(lit, 'laneEverLit', true);
    s.setFlag(lit, 'laneLanternsLit', true);
    s.startNightLight(lit);
    const dark = s.createInitialState();
    s.setFlag(dark, 'laneEverLit', true);
    s.startNightLight(dark);
    const walked = s.createInitialState();
    s.setFlag(walked, 'laneEverLit', true);
    s.setFlag(walked, 'laneLanternsLit', true);
    s.startNightLight(walked);
    s.walkNightLight(walked);
    const nightDone = s.createInitialState();
    s.setFlag(nightDone, 'laneEverLit', true);
    s.setFlag(nightDone, 'laneLanternsLit', true);
    s.startNightLight(nightDone);
    s.walkNightLight(nightDone);
    s.finishNightLight(nightDone);

    // The lantern quest done with a dark lane is the node that speaks the
    // paid-in-full pair; the night-trade-done node is the "night trade is
    // good" line. Both are covered.
    const paid = s.createInitialState();
    s.startLanterns(paid);
    s.buyOilWithCoins(paid);
    s.deliverOil(paid);
    const paidDebt = s.createInitialState();
    s.startLanterns(paidDebt);
    s.buyOilWithPromise(paidDebt);
    s.deliverOil(paidDebt);

    return {
      trade: oi.oswinOilTradeOpening(trade, mid),
      tradeDebt: oi.oswinOilTradeOpening(tradeDebt, mid),
      carried: oi.oswinOilCarriedOpening(carried, mid),
      lit: oi.oswinNightLitOpening(lit, mid),
      dark: oi.oswinNightDarkOpening(dark, mid),
      walked: oi.oswinWalkedOpening(walked, mid),
      nightDone: oi.oswinNightDoneOpening(nightDone, mid),
      paid: oi.oswinLanternDoneOpening(paid, mid),
      paidDebt: oi.oswinLanternDoneOpening(paidDebt, mid),
      hostile: [
        oi.oswinOilTradeOpening(null, null),
        oi.oswinOilCarriedOpening(null, null),
        oi.oswinNightLitOpening(null, null),
        oi.oswinNightDarkOpening(null, null),
        oi.oswinWalkedOpening(null, null),
        oi.oswinNightDoneOpening(null, null)
      ]
    };
  });
  check('pure: oil trade has the four-coin line and the promise arm',
    /Lantern oil\? The good stuff\. Four coins/.test(pure.trade) && !/another promise/.test(pure.trade)
      && /another promise/.test(pure.tradeDebt),
    { trade: pure.trade, tradeDebt: pure.tradeDebt });
  check('pure: oil carried, night lit/dark/walked and the done arms keep their wording',
    /carry/.test(pure.carried) && /post/.test(pure.lit) && /Dawn/.test(pure.dark)
      && /walked the round/.test(pure.walked) && /night trade is good/.test(pure.nightDone)
      && pure.paid.startsWith('Paid in full.') && pure.paidDebt.startsWith('There you are.'),
    { carried: pure.carried, lit: pure.lit, dark: pure.dark, walked: pure.walked, nightDone: pure.nightDone, paid: pure.paid, paidDebt: pure.paidDebt });
  check('pure: all six are total on hostile input',
    pure.hostile.every((t) => typeof t === 'string' && t.length > 0), { hostile: pure.hostile });

  // --- 2. live oil trade (neutral) ------------------------------------------------
  await resetAnd(page, [['startLanterns']]);
  const dTrade = await talkTo(page, 'oswin');
  check('live neutral Oswin opens on the oil-trade line',
    dTrade && /Lantern oil\? The good stuff\. Four coins/.test(dTrade.text || '')
      && !/another promise/.test(dTrade.text || '')
      && !/saying good things|careful around|heard of you|nobody questions/.test(dTrade.text || ''),
    { text: (dTrade?.text || '').slice(0, 140) });

  // --- 3. live oil carried --------------------------------------------------------
  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins']]);
  const dCarried = await talkTo(page, 'oswin');
  check('live Oswin carrying the oil opens on the oil-carried line',
    dCarried && (dCarried.text || '').startsWith('The oil is yours to carry.'),
    { text: (dCarried?.text || '').slice(0, 140) });

  // --- 4. live night order: lit, dark, walked -------------------------------------
  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins'], ['deliverOil'],
    ['flag', 'laneEverLit', true], ['flag', 'laneLanternsLit', true], ['startNightLight']]);
  const dLit = await talkTo(page, 'oswin');
  check('live Oswin with the lit lane points at the post',
    dLit && /the post is at the far end/.test(dLit.text || ''),
    { text: (dLit?.text || '').slice(0, 140) });

  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins'], ['deliverOil'],
    ['flag', 'laneEverLit', true], ['flag', 'laneLanternsLit', false], ['startNightLight']]);
  const dDark = await talkTo(page, 'oswin');
  check('live Oswin after dawn opens on the dawn line',
    dDark && /Dawn put your lanterns out/.test(dDark.text || ''),
    { text: (dDark?.text || '').slice(0, 140) });

  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins'], ['deliverOil'],
    ['flag', 'laneEverLit', true], ['flag', 'laneLanternsLit', true], ['startNightLight'], ['walkNightLight']]);
  const dWalked = await talkTo(page, 'oswin');
  check('live Oswin with a walked round opens on the walked line',
    dWalked && /You walked the round/.test(dWalked.text || ''),
    { text: (dWalked?.text || '').slice(0, 140) });

  // --- 5. live night trade done ---------------------------------------------------
  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins'], ['deliverOil'],
    ['flag', 'laneEverLit', true], ['flag', 'laneLanternsLit', true], ['startNightLight'], ['walkNightLight'], ['finishNightLight']]);
  const dNightDone = await talkTo(page, 'oswin');
  check('live Oswin with the night trade done opens on the night-trade line',
    dNightDone && /The night trade is good this week\. You made it good\./.test(dNightDone.text || ''),
    { text: (dNightDone?.text || '').slice(0, 140) });

  // --- 6. live lantern quest done with a dark lane: paid in full / debt -----------
  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins'], ['deliverOil']]);
  const dPaid = await talkTo(page, 'oswin');
  check('live Oswin paid in full, no debt, opens on the plain done line',
    dPaid && (dPaid.text || '').startsWith('Paid in full.') && !/saying good things/.test(dPaid.text || ''),
    { text: (dPaid?.text || '').slice(0, 140) });

  await resetAnd(page, [['startLanterns'], ['buyOilWithPromise'], ['deliverOil']]);
  const dPaidDebt = await talkTo(page, 'oswin');
  check('live Oswin paid in full with the debt still open opens on the debt line',
    dPaidDebt && (dPaidDebt.text || '').startsWith('There you are. My ledger still has your name in it.'),
    { text: (dPaidDebt?.text || '').slice(0, 140) });

  // --- 7. warm standing appends the Market greeting -------------------------------
  await resetAnd(page, [['startLanterns'], ['buyOilWithCoins'], ['deliverOil'], ['rep', 'trade', 30]]);
  const dWarm = await talkTo(page, 'oswin');
  check('live warm Oswin keeps the done line in front and appends the Market greeting',
    dWarm && (dWarm.text || '').startsWith('Paid in full.')
      && (dWarm.text || '').endsWith('The Market are saying good things about you.'),
    { text: (dWarm?.text || '').slice(0, 160) });

  // --- 8. screenshot (bytes only) and page errors ---------------------------------
  const shot = resolve(pwDir, 'round275-oswin-openings.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round275-oswin-openings.png', bytes });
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
