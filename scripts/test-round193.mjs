// Round 193 browser check: every priced choice says what the action will pay.
//
// The defect this round exists for is the gap between a sentence and its action
// at the edges. A work slip read "+8" while the reputation ceiling let the action
// add only +1; Wren's vouch said "+5, at least 25" while vouchGain would apply +2
// at Market 98; a time job said "the rest of the hour" while the rest jumps the
// clock to the start of the next phase. This check drives the real booted page
// and, for each priced label, compares the number in the sentence with the number
// the same action applies -- the agreement the round is about.
//
// What it drives in a real page:
//   1. choicelabel.appliedGain equals changeReputation's return across the cold,
//      neutral, near-ceiling (98/99) and ceiling (100) boundaries, for both a
//      positive and a negative request.
//   2. The work board's slip label at a keepers score of 99 ends with the applied
//      gain ("+1"), and a real work() call applies exactly that.
//   3. Wren's vouch choice in a real open dialogue quotes vouchGain's own
//      preview -- the "at least 25" the label shows is the floor, and the "+N"
//      is the gain the action applies at the player's current Market score.
//   4. restCostPhrase names the phase the clock lands in at every phase and at
//      both sides of every phase boundary, matching the bench's restLabel.
//   5. The ledger's two-faction label clamps each side independently.
//   6. choicelabel and vouchGain are total on junk and a throwing getter.
//
// Run: node scripts/test-round193.mjs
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

  // 1. appliedGain agrees with the action changeReputation actually runs.
  const agree = await page.evaluate(async () => {
    const label = await import('./src/choicelabel.js');
    const factions = await import('./src/factions.js');
    const state = await import('./src/state.js');
    const rows = [];
    let agree = true;
    for (const before of [-100, -80, -40, 0, 40, 80, 98, 99, 100]) {
      for (const delta of [8, 5, 20, 2, 1, -10, -40, 0]) {
        const s = state.createInitialState();
        factions.changeReputation(s, 'keepers', before);
        const applied = label.appliedGain(factions.reputation(s, 'keepers'), delta);
        const real = factions.changeReputation(s, 'keepers', delta);
        if (applied !== real) {
          agree = false;
          rows.push({ before, delta, applied, real });
        }
      }
    }
    return { agree, mismatches: rows.slice(0, 8) };
  });
  check('appliedGain matches changeReputation across cold/neutral/98/99/100 for positive and negative requests',
    agree.agree === true, agree);

  // 2. The work board slip at a keepers score of 99 promises +1, and work() pays it.
  const slip = await page.evaluate(async () => {
    const wb = await import('./src/workboard.js');
    const factions = await import('./src/factions.js');
    const repair = await import('./src/repair.js');
    const state = await import('./src/state.js');
    const s = state.createInitialState();
    s.flags.coins = 30;
    factions.changeReputation(s, 'keepers', 99);
    const board = wb.workBoard(s, 0);
    const sweep = board.find((slip) => slip.id === 'sweep');
    const before = factions.reputation(s, 'keepers');
    const real = repair.work(s, 'sweep');
    const applied = factions.reputation(s, 'keepers') - before;
    return { label: sweep.label, pay: sweep.pay, applied, changed: real.changed };
  });
  check('the work slip at keepers 99 ends "+1" and a real work() call applies exactly +1',
    slip.pay === 1 && /\+1$/.test(slip.label) && slip.applied === 1 && slip.changed === true, slip);

  // 3. Wren's vouch label quotes vouchGain's own preview at Market 98.
  const vouch = await page.evaluate(async () => {
    const dialogue = await import('./src/dialogue.js');
    const lv = await import('./src/lanevouch.js');
    const factions = await import('./src/factions.js');
    const state = await import('./src/state.js');
    const s = state.createInitialState();
    factions.changeReputation(s, 'trade', 98);
    state.addItem(s, 'lane_favour');
    const preview = lv.vouchGain(s);
    const open = dialogue.startConversation(s, 'wren');
    const choice = open.choices.find((c) => /lane favour/i.test(c.label));
    // The number the sentence quotes, and the gain the action would apply.
    const match = choice ? choice.label.match(/Market \+(-?\d+), at least (\d+)/) : null;
    return {
      label: choice ? choice.label : null,
      quotedGain: match ? Number(match[1]) : null,
      quotedFloor: match ? Number(match[2]) : null,
      previewGain: preview ? preview.gain : null,
      floor: lv.LANE_VOUCH_WARM_FLOOR
    };
  });
  check('the vouch label at Market 98 quotes vouchGain\'s preview (+2), not the flat reward (+5)',
    vouch.quotedGain !== null && vouch.quotedGain === vouch.previewGain
      && vouch.previewGain === 2 && vouch.quotedFloor === vouch.floor, vouch);

  // 4. restCostPhrase names the phase the rest lands in, at every phase and boundary.
  const rest = await page.evaluate(async () => {
    const label = await import('./src/choicelabel.js');
    const day = await import('./src/daynight.js');
    const checks = [];
    let ok = true;
    // Sample the real cycle at fine steps and at both sides of every boundary.
    const samples = [];
    for (let t = 0; t < 180; t += 1) samples.push(t);
    for (const b of [0, 70, 105, 180]) { samples.push(b - 0.001, b); }
    for (const t of samples) {
      const phrase = label.restCostPhrase(t);
      const phase = day.phaseAt(day.nextPhaseStart(t)).label.toLowerCase();
      const matches = phrase === `the rest until ${phase}`;
      if (!matches) { ok = false; checks.push({ t, phrase, phase }); }
    }
    return { ok, samples: samples.length, mismatches: checks.slice(0, 6), junk: label.restCostPhrase(NaN), junkNull: label.restCostPhrase(null) };
  });
  check('restCostPhrase names the phase the rest lands in across the whole cycle and both sides of every boundary',
    rest.ok === true && rest.junk === 'the rest of this time' && rest.junkNull === 'the rest of this time', rest);

  // 5. The ledger's two-faction label clamps each side independently.
  const ledger = await page.evaluate(async () => {
    const label = await import('./src/choicelabel.js');
    const names = { watch: 'The Watch', trade: 'The Market' };
    // A player at Watch 99 asked for +20 gets +1; Market at 99 asked for -10
    // still pays -10 because the two clamps are independent. `current` is a
    // state-shaped object: the module reads `reputation` inside it.
    const applied = label.standingLabel(
      [{ factionId: 'watch', delta: 20 }, { factionId: 'trade', delta: -10 }],
      names,
      { reputation: { watch: 99, trade: 99 } }
    );
    // Both sides at the ceiling, positive requests.
    const bothCapped = label.standingLabel(
      [{ factionId: 'watch', delta: 20 }, { factionId: 'trade', delta: 20 }],
      names,
      { reputation: { watch: 99, trade: 100 } }
    );
    return { applied, bothCapped };
  });
  check('the ledger label clamps each faction independently: Watch +20 at 99 reads +1, Market -10 still pays -10',
    ledger.applied.label === 'The Watch +1, The Market -10'
      && ledger.applied.parts[0].gain === 1 && ledger.applied.parts[1].gain === -10
      && ledger.bothCapped.label === 'The Watch +1, The Market 0', ledger);

  // 6. The modules are total on junk and a throwing getter.
  const total = await page.evaluate(async () => {
    const label = await import('./src/choicelabel.js');
    const lv = await import('./src/lanevouch.js');
    const hostile = {};
    Object.defineProperty(hostile, 'reputation', { get() { throw new Error('boom'); } });
    const cases = {
      gainJunk: label.gainLabel(NaN, 'x'),
      gainThrowing: (() => {
        try { return label.standingLabel([{ factionId: 'trade', delta: 5 }], {}, hostile).label; }
        catch (e) { return `THREW ${e.message}`; }
      })(),
      appliedJunk: label.appliedGain(Infinity, NaN),
      jobJunk: label.jobCostLabel(null, null),
      vouchJunk: lv.vouchGain(null),
      vouchHostile: (() => {
        try { return lv.vouchGain(hostile); } catch (e) { return `THREW ${e.message}`; }
      })()
    };
    const noNaN = !/NaN|Infinity/.test(JSON.stringify(cases));
    const noThrow = !JSON.stringify(cases).includes('THREW');
    return { cases, noNaN, noThrow };
  });
  check('choicelabel and vouchGain are total: no NaN, no Infinity, no throw on junk or a hostile getter',
    total.noNaN === true && total.noThrow === true, total);

  // 7. The slip the player really reads pays the number it quotes. This drives
  //    the full public path: real state, real board, real choice, real action,
  //    then the standing line the HUD shows afterwards.
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.reputation = { keepers: 99, trade: 0, watch: 0 };
    s.flags.coins = 30;
    a.setState(s);
    a.player.placeAt(-3.4, 10.4, 0, 0);
  });
  await sleep(250);
  await page.evaluate(() => window.amazingAdventure.touch.refresh());
  await page.evaluate(() => window.amazingAdventure.touch.interact());
  await sleep(400);
  const seen = await page.evaluate(() => ({
    text: (document.getElementById('dialogue-name')?.textContent || '') + ' | '
      + (document.getElementById('dialogue-line')?.textContent || ''),
    choices: [...document.querySelectorAll('#dialogue-choices .choice')]
      .map((b) => b.getAttribute('aria-label'))
  }));
  const after = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    a.choose(0); // the first slip (choices are 0-indexed)
    await new Promise((r) => setTimeout(r, 200));
    const { reputation } = await import('./src/factions.js');
    // The rest jumps the clock to dusk, so the phase toast lands first and the
    // reputation toast second; the check wants the one carrying the payoff.
    const toasts = [...document.querySelectorAll('#toast-stack .toast')]
      .map((el) => el.textContent.replace(/\s+/g, ' ').trim());
    const message = toasts.find((t) => /Reputation:/.test(t)) || toasts[toasts.length - 1] || '';
    return { keepers: reputation(a.getState(), 'keepers'), toasts, toast: message };
  });
  check('the slip the player really reads at keepers 99 quotes +1 and the action pays +1',
    seen.text.includes('The Work Board')
      && seen.choices.some((c) => /Sweep the fountain steps \(costs the rest until dusk\) — The Keepers \+1/.test(c))
      && after.keepers === 100 && /Keepers \+1/.test(after.toast),
    { text: seen.text.slice(0, 140), choices: seen.choices.slice(0, 6), after });
  await page.evaluate(() => document.getElementById('dialogue-close')?.click() ?? null);
  await sleep(250);

  // 8. The bench's own line and the job time-cost name the same next phase.
  const bench = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { restLabel } = await import('./src/helptext.js');
    const { nextPhaseStart, phaseAt } = await import('./src/daynight.js');
    a.setClock(10); // deep in day: the old wording promised "the next hour"
    a.player.placeAt(-7, 12, 0, 0); // the bench
    await new Promise((r) => setTimeout(r, 300));
    a.touch.refresh();
    const benchLabel = a.interactables().find((i) => i.kind === 'bench')?.label ?? null;
    const expected = restLabel(10);
    const targetPhase = phaseAt(nextPhaseStart(10)).label.toLowerCase();
    return { benchLabel, expected, targetPhase, matches: benchLabel === expected && expected === `rest until ${targetPhase}` };
  });
  check('the bench line names the phase the rest lands in, not "the next hour"',
    bench.matches === true && !/hour/.test(bench.benchLabel || ''), bench);

  // The marker/favour labels must name the faction exactly once: "The Market
  // +10", never the doubled "Market The Market +10" a hard-coded prefix would
  // produce. Open Oswin's node with a marker held and read the real label.
  const oswin = await page.evaluate(async () => {
    const dialogue = await import('./src/dialogue.js');
    const { createInitialState, addItem } = await import('./src/state.js');
    const state = createInitialState();
    addItem(state, 'oswin_marker');
    const open = dialogue.startConversation(state, 'oswin');
    const marker = open.choices.find((c) => /Call in Oswin/.test(c.label));
    return { label: marker ? marker.label : null };
  });
  check('the marker label names the faction once: "The Market +10", not "Market The Market"',
    oswin.label === 'Call in Oswin’s marker — 2 coins, The Market +10' && !/Market The Market/.test(oswin.label || ''),
    oswin);

  check('no page errors during the round-193 checks', pageErrors.length === 0, pageErrors.slice(0, 5));

  await page.close();
} catch (error) {
  lines.push(`FAIL round 193 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
