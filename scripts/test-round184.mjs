// Round 184 browser check: three dialogue/journal gaps closed in the shipped
// page. Each is a small lie the UI used to tell — advice with no way to act on
// it, a hint you could not re-hear, a quest that hid the item it grants.
//
//   1. MARA'S DOOR SETTLES THE DEBT. Mara's done node used to tell an indebted
//      player "Settle it when you can" while only Oswin's nodes offered the
//      settlement. The same `settleDebtChoice` is now spread into her node, and
//      the refusal is spoken in her voice, not Oswin's.
//   2. WREN REPEATS THE BARREL HINT. The booked node was vouch + Leave only,
//      so a player who forgot the hint had no way to re-hear it without
//      leaving. It now leads with "Where was it again?" and changes no state.
//   3. THE KEY'S JOURNAL NAMES ITS REWARD. `returnKey` grants the trader's
//      marker and clears any debt, but the done text stopped at the open gate.
//      It now names the marker, and the text survives a real save + reload.
//
// The unit suite pins the strings and the branch logic; this script drives the
// real booted game so the dialogue nodes and the journal panel are what is
// under test.
//
// Run: node scripts/test-round184.mjs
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

// The three shipped strings this round's checks assert, exactly as the page's
// own module graph holds them. The dialogue labels and the journal text are
// rendered verbatim, so an exact match (or `includes`) is the proof.
const SETTLE_LABEL = 'Settle the debt — 4 coins.';
const WREN_REASK_LABEL = 'Where was it again?';
const WREN_REASK_TEXT = 'Wren sighs and points. “Barrels. Far wall. Do not make me say it twice.”';
const MARA_REFUSAL = 'Mara glances at your purse. “Four coins. He can wait a while yet — but not forever.”';
const OSWIN_REFUSAL = 'Oswin taps the ledger. “Four coins. I can wait.”';
const KEY_CLAUSE = 'He vouched for you with Oswin — the trader’s marker in your pack is good for one favour.';

try {
  const pageErrors = [];
  const page = await browser.newPage();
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
  });
  await page.click('#play').catch(() => {});
  await sleep(600);

  const continueIfShown = async () => {
    const visible = await page.evaluate(() => {
      const el = document.getElementById('continue');
      return Boolean(el) && el.hidden === false;
    });
    if (visible) { await page.click('#continue'); await sleep(500); }
  };

  // The journal text through the very function refreshHUD renders from, and the
  // journal panel's own DOM, so a check can assert both the module view and
  // what a player actually reads after a reload.
  const journalText = async (questId) => page.evaluate(async (id) => {
    const a = window.amazingAdventure;
    const { journalEntries } = await import('./src/state.js');
    const entries = journalEntries(a.getState());
    const entry = entries.find((e) => e.id === id);
    return entry ? entry.text.replace(/\s+/g, ' ').trim() : '';
  }, questId);
  const journalDom = () => page.evaluate(() =>
    (document.getElementById('journal-list')?.textContent || '').replace(/\s+/g, ' ').trim());

  const saveAndReload = async () => {
    await page.evaluate(() => window.amazingAdventure.save());
    await sleep(400);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await waitForBoot(page);
    await sleep(400);
    await continueIfShown();
    await sleep(600);
  };

  // --- 1. Mara's door settles the debt ------------------------------------
  //
  // The real player path: the lanterns quest is started, the oil is bought on
  // a promise (which creates oswin_debt the way the game does), the oil is
  // delivered so Mara's node is her done node and pays 3 coins. Then her own
  // dialogue must offer the settlement and applying it must clear the debt and
  // spend exactly 4.
  const maraOpen = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLanterns, buyOilWithPromise, deliverOil } = await import('./src/state.js');
    const { startConversation } = await import('./src/dialogue.js');
    const s = a.getState();
    const start = startLanterns(s);
    const oil = buyOilWithPromise(s);
    const delivered = deliverOil(s);
    const node = startConversation(s, 'mara');
    return {
      start: start.changed,
      oil: oil.changed,
      delivered: delivered.changed,
      debtBefore: s.perks?.oswin_debt === true,
      coinsBefore: s.flags?.coins,
      labels: (node?.choices || []).map((c) => c.label)
    };
  });
  check('the lanterns quest is walked on a promise, leaving Oswin owed',
    maraOpen.start === true && maraOpen.oil === true && maraOpen.delivered === true && maraOpen.debtBefore === true,
    maraOpen);
  check('Mara’s done node offers the debt settlement',
    maraOpen.labels.includes(SETTLE_LABEL),
    { labels: maraOpen.labels });

  const maraSettle = await page.evaluate(async (label) => {
    const a = window.amazingAdventure;
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    const node = startConversation(s, 'mara');
    const choice = node.choices.find((c) => c.label === label);
    const coinsBefore = s.flags?.coins;
    const result = applyChoice(s, 'mara', choice);
    const after = startConversation(s, 'mara');
    return {
      changed: result?.changed,
      message: result?.message || '',
      debtAfter: s.perks?.oswin_debt === true,
      coinsBefore,
      coinsAfter: s.flags?.coins,
      stillOffered: (after?.choices || []).some((c) => c.label === label)
    };
  }, SETTLE_LABEL);
  check('applying Mara’s settlement clears the debt and spends exactly 4 coins',
    maraSettle.changed === true
      && maraSettle.debtAfter === false
      && maraSettle.coinsAfter === maraSettle.coinsBefore - 4,
    maraSettle);
  check('once the debt is paid Mara no longer offers the settlement',
    maraSettle.stillOffered === false,
    { stillOffered: maraSettle.stillOffered });

  // The refusal path: a fresh debtor, on this same page, with a light purse.
  // Set the debt back through the game's own module (the settle already spent
  // the real one), keep the lanterns done so Mara's node is reachable, and set
  // the purse to 2 — under the 4-coin price. The label must still be offered
  // and applying it must refuse in Mara's voice, not Oswin's.
  const maraRefuse = await page.evaluate(async (label) => {
    const a = window.amazingAdventure;
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    s.perks.oswin_debt = true;
    s.flags.coins = 2;
    const node = startConversation(s, 'mara');
    const choice = node.choices.find((c) => c.label === label);
    const result = choice ? applyChoice(s, 'mara', choice) : { changed: null, message: '' };
    return {
      offered: Boolean(choice),
      changed: result?.changed,
      message: result?.message || '',
      debtAfter: s.perks?.oswin_debt === true,
      coinsAfter: s.flags?.coins
    };
  }, SETTLE_LABEL);
  check('a light purse still sees the offer, and Mara refuses it in her own voice',
    maraRefuse.offered === true
      && maraRefuse.changed === false
      && maraRefuse.message === MARA_REFUSAL
      && maraRefuse.message !== OSWIN_REFUSAL
      && maraRefuse.debtAfter === true
      && maraRefuse.coinsAfter === 2,
    maraRefuse);

  // And Oswin still refuses in his own voice at his own stall, so the shared
  // helper did not quietly change the speaker everywhere.
  const oswinRefuse = await page.evaluate(async (label) => {
    const a = window.amazingAdventure;
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    s.perks.oswin_debt = true;
    s.flags.coins = 2;
    const node = startConversation(s, 'oswin');
    const choice = node.choices.find((c) => c.label === label);
    const result = choice ? applyChoice(s, 'oswin', choice) : { changed: null, message: '' };
    return { offered: Boolean(choice), changed: result?.changed, message: result?.message || '' };
  }, SETTLE_LABEL);
  check('Oswin still refuses in his own voice at his own stall',
    oswinRefuse.offered === true && oswinRefuse.changed === false && oswinRefuse.message === OSWIN_REFUSAL,
    oswinRefuse);

  // Clean the debt back off so the next section starts from a known state.
  await page.evaluate(() => { window.amazingAdventure.getState().perks.oswin_debt = false; });

  // --- 2. Wren repeats the barrel hint ------------------------------------
  //
  // Wren's ledger needs Market standing Warm (or the dues settled). Walk the
  // ledger to 'booked' through the module (start → hear the rumour), then read
  // her own node: the re-ask must lead the list, resolve to the barrel line,
  // and cost nothing.
  const wrenWalk = await page.evaluate(async (label) => {
    const a = window.amazingAdventure;
    const { startLedger, hearLedgerRumour } = await import('./src/state.js');
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    const start = startLedger(s, 'warm');
    const rumour = hearLedgerRumour(s);
    const node = startConversation(s, 'wren');
    const labels = (node?.choices || []).map((c) => c.label);
    const ask = node.choices.find((c) => c.label === label);
    const reply = ask ? ask.next() : null;
    const coinsBefore = s.flags?.coins;
    const result = ask ? applyChoice(s, 'wren', ask) : null;
    return {
      start: start?.changed,
      rumour: rumour?.changed,
      booked: s.quests?.ledger === 'booked',
      labels,
      replyText: reply?.text || '',
      changed: result?.changed,
      coinsBefore,
      coinsAfter: s.flags?.coins,
      ledgerAfter: s.quests?.ledger || null
    };
  }, WREN_REASK_LABEL);
  check('the ledger is booked (Wren has given the barrel hint)',
    wrenWalk.start === true && wrenWalk.rumour === true && wrenWalk.booked === true,
    wrenWalk);
  check('Wren’s booked node leads with the re-ask and still offers Leave',
    wrenWalk.labels.includes(WREN_REASK_LABEL) && wrenWalk.labels.includes('Leave'),
    { labels: wrenWalk.labels });
  check('the re-ask resolves to the barrel line',
    wrenWalk.replyText === WREN_REASK_TEXT,
    { replyText: wrenWalk.replyText, expected: WREN_REASK_TEXT });
  check('re-hearing the hint changes nothing (no coins, quest stays booked)',
    wrenWalk.changed === false
      && wrenWalk.coinsAfter === wrenWalk.coinsBefore
      && wrenWalk.ledgerAfter === 'booked',
    wrenWalk);

  // --- 3. The key's journal names its reward ------------------------------
  //
  // No unlock gate on the key quest, so it can run on this page. Walk it, read
  // the journal module view and the panel DOM, then a real save + reload and
  // read the panel again — the round-182 pattern, because a journal line a
  // player only sees after a reload is the one that matters.
  const keyWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startKey, pickUpKey, returnKey } = await import('./src/state.js');
    const s = a.getState();
    const start = startKey(s);
    const pick = pickUpKey(s);
    const ret = returnKey(s);
    return {
      start: start?.changed,
      pick: pick?.changed,
      finish: ret?.changed,
      status: s.quests?.key || null,
      marker: s.inventory.includes('oswin_marker'),
      keyGone: !s.inventory.includes('brass_key')
    };
  });
  check('the key quest walks start → found → done and the marker is in the pack',
    keyWalk.start === true && keyWalk.pick === true && keyWalk.finish === true
      && keyWalk.status === 'done' && keyWalk.marker === true && keyWalk.keyGone === true,
    keyWalk);

  const keyText = await journalText('key');
  check('the journal’s key entry names the trader’s marker it grants',
    keyText.includes(KEY_CLAUSE),
    { text: keyText, clause: KEY_CLAUSE });

  await page.screenshot({ path: resolve(pwDir, 'round184-key-journal.png') });
  check('screenshot saved at the key close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round184-key-journal.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round184-key-journal.png')).size });

  await saveAndReload();
  const keyDomAfter = await journalDom();
  const keyTextAfter = await journalText('key');
  check('after the reload the journal module view still names the marker',
    keyTextAfter.includes(KEY_CLAUSE),
    { text: keyTextAfter });
  check('after the reload the journal panel DOM shows the marker clause',
    keyDomAfter.includes(KEY_CLAUSE),
    { journalDom: keyDomAfter });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 184 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
