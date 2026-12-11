// Round 195 browser check: Mara's promise label quotes the standing it pays.
//
// Round 195 closes the last hole in the priced-choice family round 193 opened.
// Every priced choice writes the number the action will actually apply into
// its sentence; round 193 fixed the work slips, Wren's vouch, the ledger and
// the time-cost wording. One site remained: Mara's "Call in Mara's word" label
// interpolated the reward table's raw delta ("Keepers +10") while
// `redeemKeeperPromise` applies the clamped gain. At Keepers 96 the label
// promised ten and paid four.
//
// What it drives in a real booted page (same harness as the round-193 check):
//   1. The real dialogue node for Mara, built from the real state with a
//      keeper_promise held and Keepers standing at 96, quotes the applied
//      gain ("The Keepers +4"), not the nominal "+10".
//   2. Choosing it through `applyChoice` takes Keepers to exactly 100 and the
//      state message reports "+4".
//   3. At Keepers 100 the label reads "The Keepers 0" (the ceiling eats the
//      request), and the score stays 100.
//   4. The sibling redemptions (Oswin's marker and favour) keep the same
//      single-faction shape.
//   5. No page errors.
//
// Run: node scripts/test-round195.mjs
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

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
  await sleep(500);

  // Drive the real modules in the page: build a real state via the quest
  // functions, set the standing to the interesting value, and open the real
  // Mara dialogue node. The in-page imports exercise the same code the game
  // runs, not a re-implementation.
  const mara = await page.evaluate(async () => {
    const state = await import('./src/state.js');
    const dialogue = await import('./src/dialogue.js');
    const factions = await import('./src/factions.js');

    const s = state.createInitialState();
    state.startLanterns(s);
    state.buyOilWithPromise(s);
    state.deliverOil(s);
    if (!state.hasItem(s, 'keeper_promise')) throw new Error('promise token missing');
    s.reputation.keepers = 96;

    const open = dialogue.startConversation(s, 'mara');
    const choice = open.choices.find((c) => /Call in Mara/.test(c.label));
    const before = factions.reputation(s, 'keepers');
    const result = dialogue.applyChoice(s, 'mara', choice);
    const after = factions.reputation(s, 'keepers');
    return { label: choice ? choice.label : null, before, after, changed: result.changed, message: result.message || '' };
  });

  check('at Keepers 96 the real Mara dialogue label quotes the applied gain (+4), not the nominal +10',
    mara.label === 'Call in Mara’s word — 2 coins, The Keepers +4', mara);

  check('choosing it through applyChoice pays +4: Keepers goes 96 -> 100 and the action message reports +4',
    mara.changed === true && mara.before === 96 && mara.after === 100
      && /Keepers \+4/.test(mara.message), mara);

  // At the ceiling the request is already satisfied: the label says 0 and the
  // score does not move.
  const capped = await page.evaluate(async () => {
    const state = await import('./src/state.js');
    const dialogue = await import('./src/dialogue.js');
    const factions = await import('./src/factions.js');
    const s = state.createInitialState();
    state.startLanterns(s);
    state.buyOilWithPromise(s);
    state.deliverOil(s);
    if (!state.hasItem(s, 'keeper_promise')) throw new Error('promise token missing');
    s.reputation.keepers = 100;
    const open = dialogue.startConversation(s, 'mara');
    const choice = open.choices.find((c) => /Call in Mara/.test(c.label));
    const before = factions.reputation(s, 'keepers');
    const result = dialogue.applyChoice(s, 'mara', choice);
    return { label: choice ? choice.label : null, before, after: factions.reputation(s, 'keepers'), changed: result.changed };
  });
  check('at Keepers 100 the label reads "The Keepers 0" and the score stays at 100',
    capped.label === 'Call in Mara’s word — 2 coins, The Keepers 0'
      && capped.before === 100 && capped.after === 100 && capped.changed === true, capped);

  // The sibling redemptions keep the single-faction shape.
  const siblings = await page.evaluate(async () => {
    const state = await import('./src/state.js');
    const dialogue = await import('./src/dialogue.js');
    const s = state.createInitialState();
    state.addItem(s, 'oswin_marker');
    state.addPerk(s, 'oswin_favour', true);
    const open = dialogue.startConversation(s, 'oswin');
    const marker = open.choices.find((c) => /Call in Oswin’s marker/.test(c.label));
    const favour = open.choices.find((c) => /Call in Oswin’s favour/.test(c.label));
    return { marker: marker ? marker.label : null, favour: favour ? favour.label : null };
  });
  check('the marker and favour labels keep the same shape as Mara’s ("— N coins, The X +N")',
    /^Call in .* — \d+ coins, The (Market|Keepers) \+?\d+$/.test(siblings.marker || '')
      && /^Call in .* — \d+ coins, The Market \+?\d+$/.test(siblings.favour || ''), siblings);

  check('no page errors during the round-195 checks', pageErrors.length === 0, pageErrors.slice(0, 5));

  await page.close();
} catch (error) {
  lines.push(`FAIL round 195 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
