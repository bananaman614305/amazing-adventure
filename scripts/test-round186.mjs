// Round 186 browser check: the pack's favours are visible and spoken.
//
// Rounds 183-185 made the journal name every reward. This round takes the last
// thing a player could hold and never see — the perks (`oswin_debt`, the promise
// given for oil, and `oswin_favour`, what Oswin owes after a covered ledger or a
// waived toll) — and puts them in the journal panel and in the live region.
//
// The unit suite pins the pure wording (`src/perks.js`). This script drives the
// real booted game so the panel DOM, the HUD refresh and the announcement path
// are what is under test:
//
//   1. A fresh game holds no favours: the panel says "None yet." and its
//      `dataset.count` is "0".
//   2. Covering for Oswin in Wren's ledger grants `oswin_favour`; the panel
//      lists "Oswin’s Favour", matches `perks.perkItems(state)` name for name,
//      and the grant is spoken through `withAnnouncements`, the same wrapper
//      `choose()` puts around every dialogue choice.
//   3. Calling the favour in through Oswin's real dialogue spends it; the panel
//      returns to "None yet.", and the loss is both named by `perks.perkChanges`
//      and polled out of the polite live region (a queued announcement drains
//      one sentence every 1200 ms, so the check waits for it rather than
//      assuming it landed within one fixed sleep).
//   4. With the ledger path spent, the game's other real route to the favour
//      (key → toll → waive) is walked again, then `buyOilWithPromise` puts the
//      debt in the pack. With both held the panel lists them in `PERK_ORDER`:
//      "Promise to Oswin" before "Oswin’s Favour".
//   5. A save + reload keeps both favours on the panel, and the screenshot is
//      saved and measured by byte size only — no visual inspection is claimed.
//
// Run: node scripts/test-round186.mjs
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

// The shipped strings this round's checks assert, exactly as src/perks.js holds
// them (curly apostrophes included).
const FAVOUR_NAME = 'Oswin’s Favour';
const DEBT_NAME = 'Promise to Oswin';
const FAVOUR_GAINED = 'Oswin owes you a favour now.';
const FAVOUR_LOST = 'Oswin’s favour is spent.';
const FAVOUR_CHOICE_PREFIX = 'Call in Oswin’s favour';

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

  // Opens the journal the way the game does. `toggleJournal` is not part of the
  // public API, and the desktop J key is gated behind `if (!player.enabled)`
  // (pointer lock, which headless Chrome never grants), so the reliable real
  // path here is the phone button's click handler — it calls the very same
  // toggleJournal. If neither exists, fall back to unhiding #panel and calling
  // the exported HUD refresh, and the check reports that the direct fallback
  // was used.
  const openJournal = () => page.evaluate(() => {
    const a = window.amazingAdventure;
    const panel = document.getElementById('panel');
    let via = 'already-open';
    if (panel.hidden) {
      if (typeof a.toggleJournal === 'function') {
        a.toggleJournal();
        via = 'api-toggle';
      } else {
        const button = document.getElementById('touch-journal');
        if (button) { button.click(); via = 'touch-journal-click'; }
      }
    }
    // The handler (or a previous refresh) may still leave it hidden if touch
    // mode changed; the direct fallback exists so the checks never depend on
    // pointer lock or on a visible button. It is reported in `via` so a check
    // could tell the real toggle from the fallback.
    if (panel.hidden) { panel.hidden = false; via = 'direct-fallback'; }
    a.refreshHUD();
    return { hidden: panel.hidden, via };
  });

  // The favours panel as the player reads it, plus the module's own answer for
  // the same state, so an `includes` is exact rather than structural.
  const readFavours = () => page.evaluate(() => {
    const a = window.amazingAdventure;
    const list = document.getElementById('favours-list');
    const items = a.perks.perkItems(a.getState()).map((item) => ({ name: item.name, description: item.description }));
    return {
      text: (list?.textContent || '').replace(/\s+/g, ' ').trim(),
      count: list?.dataset?.count ?? null,
      shown: [...(list?.querySelectorAll('.item-name') || [])].map((el) => el.textContent.trim()),
      muted: Boolean(list?.querySelector('.muted')),
      items,
      panelHidden: document.getElementById('panel').hidden
    };
  });

  // --- 1. A fresh game has no favours -------------------------------------
  const opened = await openJournal();
  const empty = await readFavours();
  check('the journal opens and a fresh game’s favours list is exactly "None yet." with count 0',
    opened.hidden === false
      && empty.text === 'None yet.'
      && empty.count === '0'
      && empty.muted === true
      && empty.shown.length === 0,
    { opened, text: empty.text, count: empty.count, muted: empty.muted });

  // --- 2. Covering for Oswin grants the favour, visible and spoken --------
  //
  // `startLedger(state,'warm')` is how Wren's dialogue enters the branch. The
  // returned ledger is covered, not named, which is the branch that sets the
  // perk. `withAnnouncements` is the wrapper main.js's choose() uses, so the
  // gain goes through the production announcement path in this same tick.
  const grant = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLedger, hearLedgerRumour, recoverLedger, returnLedger } = await import('./src/state.js');
    const s = a.getState();
    const before = { perks: { ...(s.perks || {}) } };
    const start = startLedger(s, 'warm');
    const rumour = hearLedgerRumour(s);
    const recover = recoverLedger(s);
    const cover = a.withAnnouncements(() => returnLedger(s, 'cover'));
    return {
      start: start?.changed,
      rumour: rumour?.changed,
      recover: recover?.changed,
      finish: cover?.changed,
      status: s.quests?.ledger || null,
      outcome: s.outcomes?.ledger || null,
      favour: s.perks?.oswin_favour === true,
      gained: a.perks.PERKS.oswin_favour.gained,
      changes: a.perks.perkChanges(before, s).map((c) => c.text)
    };
  });
  check('covering for Oswin in the ledger walks to done and grants the favour',
    grant.start === true && grant.rumour === true && grant.recover === true
      && grant.finish === true && grant.status === 'done'
      && grant.outcome === 'cover' && grant.favour === true,
    grant);

  // Read the spoken regions before the journal is refreshed: opening the panel
  // itself announces, and would overwrite the alert region.
  await sleep(300);
  const spokenGain = await page.evaluate(() => ({
    alert: window.amazingAdventure.srAlertText(),
    live: window.amazingAdventure.srLiveText()
  }));
  check('the granted favour is spoken: withAnnouncements puts its gained sentence in the alert region',
    spokenGain.alert.includes(FAVOUR_GAINED),
    { alert: spokenGain.alert, live: spokenGain.live, expected: FAVOUR_GAINED, perkChanges: grant.changes });

  await openJournal();
  const afterGrant = await readFavours();
  const grantNamesMatch = JSON.stringify(afterGrant.shown) === JSON.stringify(afterGrant.items.map((i) => i.name));
  check('the panel lists Oswin’s Favour with count 1, matching perkItems name for name',
    afterGrant.text.includes(FAVOUR_NAME)
      && afterGrant.count === '1'
      && grantNamesMatch
      && afterGrant.items.length === 1
      && afterGrant.text.includes(afterGrant.items[0].description),
    { text: afterGrant.text, count: afterGrant.count, shown: afterGrant.shown, module: afterGrant.items.map((i) => i.name) });

  // --- 3. Calling the favour in spends it, and the panel says so -----------
  //
  // The real dialogue offers the choice; applying it is the one-time spend.
  // Wrapping it in withAnnouncements mirrors choose(), so the loss is queued
  // for the polite live region exactly as a player would hear it.
  const spend = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const s = a.getState();
    const before = { perks: { ...(s.perks || {}) } };
    const node = startConversation(s, 'oswin');
    const choice = (node?.choices || []).find((c) => c.label.startsWith('Call in Oswin’s favour'));
    const result = choice ? a.withAnnouncements(() => applyChoice(s, 'oswin', choice)) : null;
    return {
      offered: Boolean(choice),
      label: choice?.label || null,
      changed: result?.changed ?? null,
      favourAfter: s.perks?.oswin_favour === true,
      lost: a.perks.PERKS.oswin_favour.lost,
      changes: a.perks.perkChanges(before, s).map((c) => c.text)
    };
  });
  check('Oswin offers the favour while it is owed and applying the choice spends it',
    spend.offered === true && spend.changed === true && spend.favourAfter === false,
    { label: spend.label, changed: spend.changed, favourAfter: spend.favourAfter });

  // A spent favour is a polite announcement, so it waits behind whatever the
  // queue already holds — the polite drain puts one sentence every 1200 ms. Poll
  // instead of guessing one sleep, and require the region itself: the pure diff
  // below proves the change was seen, but only the region proves it was spoken.
  const readSpoken = () => page.evaluate(() => ({
    alert: window.amazingAdventure.srAlertText(),
    live: window.amazingAdventure.srLiveText()
  }));
  let spokenLoss = await readSpoken();
  for (let i = 0; i < 40; i += 1) {
    if (spokenLoss.alert.includes(FAVOUR_LOST) || spokenLoss.live.includes(FAVOUR_LOST)) break;
    await sleep(250);
    spokenLoss = await readSpoken();
  }
  const lossInLive = spokenLoss.alert.includes(FAVOUR_LOST) || spokenLoss.live.includes(FAVOUR_LOST);
  const lossInChanges = spend.changes.includes(FAVOUR_LOST);
  check('the spent favour is spoken into a live region and seen by perkChanges',
    lossInChanges && lossInLive,
    { alert: spokenLoss.alert, live: spokenLoss.live, changes: spend.changes, expected: FAVOUR_LOST });

  await openJournal();
  const afterSpend = await readFavours();
  check('after calling the favour in the panel is back to "None yet." with count 0',
    afterSpend.text === 'None yet.' && afterSpend.count === '0' && afterSpend.items.length === 0,
    { text: afterSpend.text, count: afterSpend.count, module: afterSpend.items });

  // --- 4. Both favours held, in PERK_ORDER --------------------------------
  //
  // The ledger cover above cannot be replayed once that quest is done, so the
  // favour is re-earned through the game's other real branch: Halden's key, the
  // toll, and waiving it at Warm trust. Buy the oil on a promise after that —
  // the key walk would settle the debt early if it came second.
  const bothHeld = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const {
      startKey, pickUpKey, returnKey, startToll, waiveToll, startLanterns, buyOilWithPromise
    } = await import('./src/state.js');
    const s = a.getState();
    startKey(s); pickUpKey(s); returnKey(s);
    startToll(s);
    const waive = waiveToll(s, 'warm');
    startLanterns(s);
    const promise = buyOilWithPromise(s);
    return {
      waive: waive?.changed,
      promise: promise?.changed,
      perks: { ...(s.perks || {}) },
      order: a.perks.PERK_ORDER,
      expected: a.perks.PERK_ORDER
        .filter((id) => s.perks?.[id] === true)
        .map((id) => a.perks.PERKS[id].name)
    };
  });
  check('the toll waiver re-earns the favour and the oil-on-promise puts the debt in the pack',
    bothHeld.waive === true && bothHeld.promise === true
      && bothHeld.perks.oswin_debt === true && bothHeld.perks.oswin_favour === true,
    { waive: bothHeld.waive, promise: bothHeld.promise, perks: bothHeld.perks, order: bothHeld.order });

  await openJournal();
  const both = await readFavours();
  const debtBeforeFavour = both.text.indexOf(DEBT_NAME) !== -1
    && both.text.indexOf(DEBT_NAME) < both.text.indexOf(FAVOUR_NAME);
  check('with both held the panel lists Promise to Oswin before Oswin’s Favour, as PERK_ORDER says',
    both.count === '2'
      && both.text.includes(DEBT_NAME) && both.text.includes(FAVOUR_NAME)
      && debtBeforeFavour
      && JSON.stringify(both.shown) === JSON.stringify(bothHeld.expected),
    { shown: both.shown, expected: bothHeld.expected, order: bothHeld.order, text: both.text });

  // --- 5. Save, reload, and the favours are still on the panel -------------
  await page.evaluate(() => window.amazingAdventure.save());
  await sleep(400);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(400);
  await continueIfShown();
  await sleep(600);

  const reopened = await openJournal();
  const afterReload = await readFavours();
  const reloadNames = afterReload.items.map((i) => i.name);
  check('after the reload the panel still lists both favours, matching perkItems and the saved count',
    reopened.hidden === false
      && afterReload.text.includes(DEBT_NAME) && afterReload.text.includes(FAVOUR_NAME)
      && afterReload.count === String(afterReload.items.length)
      && afterReload.count === '2'
      && JSON.stringify(afterReload.shown) === JSON.stringify(reloadNames)
      && afterReload.text.indexOf(DEBT_NAME) < afterReload.text.indexOf(FAVOUR_NAME),
    { count: afterReload.count, shown: afterReload.shown, module: reloadNames, text: afterReload.text });

  const shotPath = resolve(pwDir, 'round186-favours-panel.png');
  await page.screenshot({ path: shotPath });
  const shotSize = statSync(shotPath).size;
  check('screenshot saved with the favours panel open (byte size only; no visual inspection claimed)',
    shotSize > 1000, { size: shotSize });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 186 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
