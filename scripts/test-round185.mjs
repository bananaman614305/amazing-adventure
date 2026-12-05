// Round 185 browser check: the journal names the favours it grants, and the
// standing favour can finally be spent.
//
// Round 183 fixed the journal where it lied about pay; round 184 fixed
// conversations that named a remedy they would not let you take. This round
// closes the same gap one level down: three quests granted a concrete, lasting
// favour whose closing journal line never named it, and one of those favours
// (the perk `oswin_favour`, set by waiving Oswin's toll or by covering for him
// in Wren's ledger) had no way to be called in anywhere in the game — while the
// epilogue and the ambient chatter described it as a debt Oswin would repay.
//
//   1. CHEER NAMES THE RIBBON. `tellPipAboutLanterns` puts Pip's Ribbon in the
//      pack, but the done text stopped at "has not stopped talking about it".
//   2. LEDGER COVER NAMES THE FAVOUR. `returnLedger('cover')` grants the perk;
//      the done text said only "the lane remembers that".
//   3. TOLL COLLECTED NAMES THE UNLOCK. `collectToll` sets `dues_paid`, the
//      alternate unlock for Wren's ledger quest; the done text never said the
//      dues were on her book.
//   4. THE FAVOUR IS SPENDABLE. Oswin now offers "Call in Oswin's favour — 3
//      coins, Market +10" wherever he can be reached, pays it once, and the
//      choice disappears afterwards. A save + reload keeps both the perk and
//      the journal lines honest.
//
// The unit suite pins the strings and the branch logic; this script drives the
// real booted game so the dialogue nodes and the journal panel are what is
// under test.
//
// Run: node scripts/test-round185.mjs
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

// The shipped strings this round's checks assert, exactly as the page's own
// module graph holds them.
const RIBBON_CLAUSE = 'hands you her green ribbon';
const LEDGER_FAVOUR_CLAUSE = 'Oswin owes you a favour for it';
const TOLL_DUES_CLAUSE = 'the dues are on Wren’s book now';
const FAVOUR_LABEL = 'Call in Oswin’s favour — 3 coins, Market +10';
const FAVOUR_REPLY = 'Oswin winces, but he pays. “There. Now we are square, and I will thank you not to mention it again.”';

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

  // --- 1. Cheer names the ribbon ------------------------------------------
  //
  // The cheer quest only counts at dusk and only after Pip has been asked, so
  // the walk passes the phase the game's own clock would. No gate blocks it.
  const cheerWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startCheer, watchLanterns, tellPipAboutLanterns } = await import('./src/state.js');
    const s = a.getState();
    const start = startCheer(s);
    const watch = watchLanterns(s, 'dusk');
    const tell = tellPipAboutLanterns(s);
    return {
      start: start?.changed,
      watch: watch?.changed,
      tell: tell?.changed,
      status: s.quests?.cheer || null,
      ribbon: s.inventory.includes('pip_ribbon')
    };
  });
  check('the cheer quest walks start → watched → done and the ribbon is in the pack',
    cheerWalk.start === true && cheerWalk.watch === true && cheerWalk.tell === true
      && cheerWalk.status === 'done' && cheerWalk.ribbon === true,
    cheerWalk);
  const cheerText = await journalText('cheer');
  check('the journal’s cheer entry names the ribbon it grants',
    cheerText.includes(RIBBON_CLAUSE),
    { text: cheerText, clause: RIBBON_CLAUSE });

  // --- 2. The ledger cover names the favour --------------------------------
  //
  // Wren's ledger needs the Market's trust to start; `startLedger(state,'warm')`
  // is how the dialogue enters that branch, and it is the real function the
  // page calls. Cover keeps Oswin's name out of the book and leaves the perk.
  const ledgerWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLedger, hearLedgerRumour, recoverLedger, returnLedger } = await import('./src/state.js');
    const s = a.getState();
    const start = startLedger(s, 'warm');
    const rumour = hearLedgerRumour(s);
    const recover = recoverLedger(s);
    const ret = returnLedger(s, 'cover');
    return {
      start: start?.changed,
      rumour: rumour?.changed,
      recover: recover?.changed,
      finish: ret?.changed,
      status: s.quests?.ledger || null,
      outcome: s.outcomes?.ledger || null,
      favour: s.perks?.oswin_favour === true
    };
  });
  check('the ledger cover branch walks to done, records the outcome and leaves Oswin owing',
    ledgerWalk.start === true && ledgerWalk.rumour === true && ledgerWalk.recover === true
      && ledgerWalk.finish === true && ledgerWalk.status === 'done'
      && ledgerWalk.outcome === 'cover' && ledgerWalk.favour === true,
    ledgerWalk);
  const ledgerText = await journalText('ledger');
  check('the journal’s ledger entry names the favour it grants',
    ledgerText.includes(LEDGER_FAVOUR_CLAUSE),
    { text: ledgerText, clause: LEDGER_FAVOUR_CLAUSE });

  // --- 3. Toll collected names the dues unlock -----------------------------
  //
  // The toll needs the key quest done first (the same guard the page enforces),
  // so this walks the key, then the toll, then finishes it. The collected
  // branch pays the toll out of the player's purse and sets dues_paid.
  const tollWalk = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startKey, pickUpKey, returnKey, startToll, collectToll, finishToll } = await import('./src/state.js');
    const s = a.getState();
    startKey(s); pickUpKey(s); returnKey(s);
    const start = startToll(s);
    const collect = collectToll(s);
    const finish = finishToll(s);
    return {
      start: start?.changed,
      collect: collect?.changed,
      finish: finish?.changed,
      status: s.quests?.toll || null,
      outcome: s.outcomes?.toll || null,
      duesPaid: s.flags?.dues_paid === true
    };
  });
  check('the toll collected branch walks to done, records the outcome and marks the dues paid',
    tollWalk.start === true && tollWalk.collect === true && tollWalk.finish === true
      && tollWalk.status === 'done' && tollWalk.outcome === 'collected' && tollWalk.duesPaid === true,
    tollWalk);
  const tollText = await journalText('toll');
  check('the journal’s toll entry names the dues now on Wren’s book',
    tollText.includes(TOLL_DUES_CLAUSE),
    { text: tollText, clause: TOLL_DUES_CLAUSE });

  await page.screenshot({ path: resolve(pwDir, 'round185-journal-favours.png') });
  check('screenshot saved at the journal close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round185-journal-favours.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round185-journal-favours.png')).size });

  // --- 4. Oswin honours the standing favour --------------------------------
  //
  // The ledger cover above left the perk set. Oswin must now offer the favour
  // choice in the real dialogue, applying it must pay exactly 3 coins and +10
  // Market, and a second conversation must not offer it again.
  const favourOpen = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startConversation } = await import('./src/dialogue.js');
    const s = a.getState();
    const node = startConversation(s, 'oswin');
    return {
      favour: s.perks?.oswin_favour === true,
      coinsBefore: s.flags?.coins,
      marketBefore: s.reputation?.trade,
      labels: (node?.choices || []).map((c) => c.label)
    };
  });
  check('Oswin offers to call in the favour while it is owed',
    favourOpen.favour === true && favourOpen.labels.includes(FAVOUR_LABEL),
    { labels: favourOpen.labels });

  const favourResult = await page.evaluate(async (label) => {
    const a = window.amazingAdventure;
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    const node = startConversation(s, 'oswin');
    const choice = (node?.choices || []).find((c) => c.label === label);
    const result = choice ? applyChoice(s, 'oswin', choice) : null;
    const next = result && typeof choice?.next === 'function' ? choice.next() : null;
    return {
      changed: result?.changed,
      message: result?.message || '',
      replyText: next?.text || '',
      coinsAfter: s.flags?.coins,
      marketAfter: s.reputation?.trade,
      favourAfter: s.perks?.oswin_favour === true
    };
  }, FAVOUR_LABEL);
  check('calling in the favour pays exactly 3 coins, +10 Market and clears the perk',
    favourResult.changed === true
      && favourResult.coinsAfter === favourOpen.coinsBefore + 3
      && favourResult.marketAfter === favourOpen.marketBefore + 10
      && favourResult.favourAfter === false,
    { before: { coins: favourOpen.coinsBefore, market: favourOpen.marketBefore }, after: favourResult });
  check('Oswin’s reply to the favour is the shipped line',
    favourResult.replyText === FAVOUR_REPLY,
    { replyText: favourResult.replyText, expected: FAVOUR_REPLY });

  const favourAgain = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startConversation } = await import('./src/dialogue.js');
    const node = startConversation(a.getState(), 'oswin');
    return (node?.choices || []).map((c) => c.label);
  });
  check('once the favour is spent Oswin no longer offers it',
    !favourAgain.includes(FAVOUR_LABEL),
    { labels: favourAgain });

  // --- 5. A save + reload keeps all of it honest ---------------------------
  //
  // A journal line a player only sees after a reload is the one that matters.
  // Save now, reload, and re-read the three entries and the spent perk.
  await saveAndReload();
  const after = {
    cheer: await journalText('cheer'),
    ledger: await journalText('ledger'),
    toll: await journalText('toll'),
    dom: await journalDom(),
    favour: await page.evaluate(() => window.amazingAdventure.getState().perks?.oswin_favour === true)
  };
  check('after the reload the cheer entry still names the ribbon',
    after.cheer.includes(RIBBON_CLAUSE), { text: after.cheer });
  check('after the reload the ledger entry still names the favour',
    after.ledger.includes(LEDGER_FAVOUR_CLAUSE), { text: after.ledger });
  check('after the reload the toll entry still names the dues',
    after.toll.includes(TOLL_DUES_CLAUSE), { text: after.toll });
  check('after the reload the journal panel DOM shows all three clauses',
    after.dom.includes(RIBBON_CLAUSE) && after.dom.includes(LEDGER_FAVOUR_CLAUSE) && after.dom.includes(TOLL_DUES_CLAUSE),
    { journalDom: after.dom.slice(0, 400) });
  check('after the reload the spent favour is still spent',
    after.favour === false, { favour: after.favour });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 185 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
