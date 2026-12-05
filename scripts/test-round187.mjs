// Round 187 browser check: the flags speak, and the spent rewards stop lying.
//
// Part A gave three silent world flags a spoken line the moment they flip
// (`flagChanges` in src/statechanges.js, announced from withAnnouncements,
// performLaneLighting and checkTerraceView). Part B made five journal/epilogue
// lines read on the live state instead of claiming a spent reward is still
// held. This script drives the real booted page so the announcements, the
// journal text and the epilogue are what is under test:
//
//   1. The journal reads on the live rewards: after the Keeper's promise,
//      the trader's marker and Oswin's favour are spent, the done lines say so
//      in the past tense instead of "in your pack".
//   2. `dues_paid` speaks when the toll is paid out of the player's purse
//      (collectToll runs under withAnnouncements).
//   3. `laneEverLit` speaks when the lane lanterns are lit
//      (performLaneLighting announces the flag change).
//   4. `seen_terrace` speaks the first time the player stands on the terrace
//      (checkTerraceView announces it beside the scenic line).
//   5. The epilogue's waived-toll line reads on the live favour.
//
// Announce mechanics matter here: a flag gain is urgent, so it lands in the
// alert region and overwrites whatever was there; a chore message is polite,
// so it queues and the polite drain replaces the live region every 1200 ms.
// Every spoken check below therefore polls both regions until the expected
// sentence appears (or the poll budget runs out), instead of reading once.
//
// The checks run in an order the shared save can afford: the lantern oil costs
// 4 of the 6 starting coins and the toll costs 5, so the spend-flow runs
// before the toll is paid and both fit. The lane round pays rather than costs,
// and the terrace and epilogue checks mutate no purse at all.
//
// Run: node scripts/test-round187.mjs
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

// The strings this round's checks assert, exactly as src/statechanges.js and
// src/state.js hold them.
const DUES_PAID_LINE = `Oswin's dues are on Wren's book now; her ledger opens to you.`;
const LANE_EVER_LIT_LINE = `The lane has seen you light it; Oswin will have work for you now.`;
const SEEN_TERRACE_LINE = `Sable's map errand is open — you have seen the plaza from the terrace.`;
const PROMISE_SPENT = 'her promise was kept';
const MARKER_SPENT = 'the trader’s marker in your pack was good for one favour, and you spent it';
const FAVOUR_SPENT_LEDGER = 'the favour it bought you was called in';
const EPILOGUE_SPENT = 'paid the favour back grudgingly';

// Reads both spoken regions. The alert region is overwritten by each urgent
// announcement, so a queued-for-alert sentence can vanish behind the next one;
// reading both is the only way to catch a gain that landed between polls.
const readSpoken = (page) => page.evaluate(() => ({
  alert: window.amazingAdventure.srAlertText(),
  live: window.amazingAdventure.srLiveText()
}));

// Polls both regions until `needle` appears in either, returning the last read.
async function waitSpoken(page, needle, timeoutMs = 12000) {
  const start = Date.now();
  let regions = await readSpoken(page);
  while (!regions.alert.includes(needle) && !regions.live.includes(needle)) {
    if (Date.now() - start > timeoutMs) break;
    await sleep(250);
    regions = await readSpoken(page);
  }
  return regions;
}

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

  // --- 1. the journal reads on the live rewards ---------------------------
  //
  // Spend the Keeper's promise, the trader's marker and Oswin's favour in
  // turn, and confirm the journal's done lines switch to the spent variants
  // instead of claiming the rewards are still carried. This runs first because
  // the lantern oil (4 coins) and the toll (5 coins) share the 6-coin purse:
  // spending the rewards before paying the toll is what the purse allows.
  const journal = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLanterns, buyOilWithCoins, deliverOil, redeemKeeperPromise,
      redeemTraderMarker, redeemOswinFavour,
      startKey, pickUpKey, returnKey,
      startToll, collectToll, finishToll,
      startLedger, hearLedgerRumour, recoverLedger, returnLedger,
      hasItem, hasPerk, journalEntries } = await import('./src/state.js');
    const s = a.getState();
    // Lanterns: buy oil, deliver, then redeem the promise.
    startLanterns(s); buyOilWithCoins(s); deliverOil(s);
    const lanternsRedeemed = redeemKeeperPromise(s).changed;
    // Key: find, return, then redeem the marker.
    startKey(s); pickUpKey(s); returnKey(s);
    const keyRedeemed = redeemTraderMarker(s).changed;
    // Toll: pay it out of the purse, which sets dues_paid and leaves enough
    // coin story for the ledger cover below.
    startToll(s);
    const tollPaid = a.withAnnouncements(() => collectToll(s));
    finishToll(s);
    // Ledger cover grants the favour; redeem it.
    startLedger(s, 'warm'); hearLedgerRumour(s); recoverLedger(s); returnLedger(s, 'cover');
    const favourRedeemed = redeemOswinFavour(s).changed;
    const entries = journalEntries(s);
    const textOf = (id) => entries.find((e) => e.id === id)?.text || '';
    return {
      oilBought: s.quests.lanterns === 'done',
      lanternsRedeemed,
      keyRedeemed,
      tollPaid: tollPaid?.changed === true,
      favourRedeemed,
      promiseGone: hasItem(s, 'keeper_promise') === false,
      markerGone: hasItem(s, 'oswin_marker') === false,
      favourGone: hasPerk(s, 'oswin_favour') === false,
      duesPaid: s.flags?.dues_paid === true,
      lanternsText: textOf('lanterns'),
      keyText: textOf('key'),
      tollText: textOf('toll'),
      ledgerText: textOf('ledger')
    };
  });
  check('spending the promise, marker and favour switches the journal to the spent variants',
    journal.oilBought === true && journal.lanternsRedeemed === true && journal.promiseGone === true && journal.lanternsText.includes(PROMISE_SPENT)
      && journal.keyRedeemed === true && journal.markerGone === true && journal.keyText.includes(MARKER_SPENT)
      && journal.tollPaid === true && journal.duesPaid === true
      && journal.favourRedeemed === true && journal.favourGone === true
      && journal.ledgerText.includes(FAVOUR_SPENT_LEDGER)
      // The held forms claim a live debt ("owe you a favour now", "is good for
      // one favour"); the spent forms must not. The spent marker line itself
      // mentions the pack ("the marker in your pack ... you spent it"), so the
      // assertion is on the holding claim, not the word "pack".
      && !journal.lanternsText.includes('the Keepers owe you a favour now')
      && !journal.keyText.includes('is good for one favour'),
    { oilBought: journal.oilBought, lanternsRedeemed: journal.lanternsRedeemed, keyRedeemed: journal.keyRedeemed, tollPaid: journal.tollPaid, favourRedeemed: journal.favourRedeemed, lanternsText: journal.lanternsText, keyText: journal.keyText, tollText: journal.tollText, ledgerText: journal.ledgerText });

  // --- 2. dues_paid speaks when the toll is paid out of the purse ----------
  //
  // collectToll already ran under withAnnouncements in the spend flow above;
  // the flag gain was announced urgent, so it landed in the alert region and
  // must still be caught between polls.
  const duesSpoken = await waitSpoken(page, DUES_PAID_LINE);
  check('paying the toll out of the purse spoke the dues_paid line',
    journal.tollPaid === true && journal.duesPaid === true
      && (duesSpoken.alert.includes(DUES_PAID_LINE) || duesSpoken.live.includes(DUES_PAID_LINE)),
    { tollPaid: journal.tollPaid, duesPaid: journal.duesPaid, alert: duesSpoken.alert, live: duesSpoken.live, expected: DUES_PAID_LINE });

  // --- 3. laneEverLit speaks when the lane lanterns are lit -----------------
  //
  // performLaneLighting announces the flag change itself (it does not run under
  // withAnnouncements). Lighting the lane is a dusk/night chore, so drive the
  // clock to night before calling it. The day cycle wraps at 180 s, so the
  // literal "21:00" would wrap to 0 and read as day; 105 is the night boundary.
  // performLaneLighting is on the API surface (main.js exposes it), so the
  // check drives the same code the interactable does.
  const lane = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.setClock(105); // night, at the cycle's 180 s wrap
    const result = a.performLaneLighting ? a.performLaneLighting() : { changed: false, message: 'not exposed' };
    return {
      changed: result?.changed ?? false,
      message: result?.message || null,
      laneEverLit: a.getState().flags?.laneEverLit === true
    };
  });
  const laneSpoken = await waitSpoken(page, LANE_EVER_LIT_LINE);
  check('lighting the lane lanterns sets laneEverLit and speaks its line',
    lane.changed === true && lane.laneEverLit === true
      && (laneSpoken.alert.includes(LANE_EVER_LIT_LINE) || laneSpoken.live.includes(LANE_EVER_LIT_LINE)),
    { changed: lane.changed, message: lane.message, laneEverLit: lane.laneEverLit, alert: laneSpoken.alert, live: laneSpoken.live, expected: LANE_EVER_LIT_LINE });

  // --- 4. seen_terrace speaks the first time the player stands on the terrace -
  //
  // checkTerraceView runs every frame; placing the player inside the terrace
  // box trips onTerrace and flips the flag. TERRACE is on the API surface, and
  // the check drops the player at its centre so the AABB test in onTerrace
  // cannot miss.
  await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const t = a.TERRACE || { minX: -2, maxX: 2, minZ: 22, maxZ: 26 };
    a.player.position.set(
      (t.minX + t.maxX) / 2,
      t.height || 1.5,
      (t.minZ + t.maxZ) / 2
    );
  });
  const terraceSpoken = await waitSpoken(page, SEEN_TERRACE_LINE);
  const terraceFlag = await page.evaluate(() => window.amazingAdventure.getState().flags?.seen_terrace === true);
  check('standing on the terrace sets seen_terrace and speaks its line',
    terraceFlag === true
      && (terraceSpoken.alert.includes(SEEN_TERRACE_LINE) || terraceSpoken.live.includes(SEEN_TERRACE_LINE)),
    { flag: terraceFlag, alert: terraceSpoken.alert, live: terraceSpoken.live, expected: SEEN_TERRACE_LINE });

  // --- 5. the epilogue's waived-toll line reads on the live favour ---------
  //
  // The toll quest in this save was collected (paid out of purse), so the
  // waived branch line needs its outcome flipped to 'waived' to render; the
  // point under test is that a spent favour yields the spent form. The journal
  // check above spent the favour (ledger cover), so no perk is set here.
  const epilogue = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { branchLines } = await import('./src/epilogue.js');
    const s = a.getState();
    s.outcomes.toll = 'waived';
    const lines = branchLines(s);
    const waived = lines.find((l) => l.questId === 'toll' && l.outcome === 'waived');
    return { text: waived?.text || null };
  });
  check('the epilogues waived-toll line is the spent form once the favour is gone',
    epilogue.text !== null && epilogue.text.includes(EPILOGUE_SPENT) && !epilogue.text.includes('owes you a favour'),
    { text: epilogue.text, expected: EPILOGUE_SPENT });

  const shotPath = resolve(pwDir, 'round187-spent-rewards.png');
  await page.screenshot({ path: shotPath });
  const shotSize = statSync(shotPath).size;
  check('screenshot saved (byte size only; no visual inspection claimed)',
    shotSize > 1000, { size: shotSize });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 187 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
