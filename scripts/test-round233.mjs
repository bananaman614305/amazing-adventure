// Round 233 browser check: Wren's "Is Oswin short again?" answer now reads the
// gate toll row (owed / in flight / collected / waived, plus the recorded
// branch on a done row), while her five choices and their order stay put.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Wren's idle block still offers its five topics in order;
//   2. the trader reply reads the toll row in every state and a done row reads
//      the branch recorded in state.outcomes.toll, with a done row that lost
//      its outcome described as closed, never as paid or waived;
//   3. junk quest and outcome tables (null, junk values, throwing getters)
//      never throw and never emit NaN or undefined;
//   4. the wired dialogue node on the terminal Wren state offers the choice,
//      speaks the reply and remembers the trader_short topic;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round233.mjs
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

  const result = await page.evaluate(async () => {
    const w = await import('/src/wrenidle.js');
    const d = await import('/src/dialogue.js');
    const s = await import('/src/state.js');
    const rng = () => 0.5;
    const withQuests = (quests, outcomes) => {
      const st = s.createInitialState();
      Object.assign(st.quests, quests || {});
      if (outcomes) st.outcomes = { ...outcomes };
      return st;
    };
    const traderFor = (st) => {
      const { node } = w.wrenIdle(st, rng, 'day');
      const c = node.choices.find((x) => x.topic === 'trader_short');
      return c ? c.reply : null;
    };
    const at = (status, outcome) => traderFor(withQuests({ toll: status }, outcome ? { toll: outcome } : {}));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { toll: 9 } }),
      nullOutcomes: () => { const st = s.createInitialState(); st.quests.toll = 'done'; st.outcomes = null; return st; },
      junkOutcome: () => { const st = s.createInitialState(); st.quests.toll = 'done'; st.outcomes = { toll: 'teleported' }; return st; }
    })) {
      try { junk[name] = traderFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = traderFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }
    const throwingOutcomes = s.createInitialState();
    throwingOutcomes.quests.toll = 'done';
    Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomes = traderFor(throwingOutcomes); } catch (e) { junk.throwingOutcomes = `THREW: ${e && e.message}`; }

    // The wired dialogue node: Wren's idle block sits on the terminal node.
    const wrenReady = () => {
      const st = s.createInitialState();
      s.setQuestStep(st, 'ledger', 'done');
      s.setQuestStep(st, 'arrears', 'done');
      return st;
    };
    let wired = null;
    try {
      const st = wrenReady();
      const open = d.startConversation(st, 'wren');
      const c = open.choices.find((x) => x.label === 'Is Oswin short again?');
      wired = {
        has: !!c,
        reply: c && typeof c.next === 'function' ? (c.next() || {}).text ?? null : null
      };
      if (c) {
        d.applyChoice(st, 'wren', c);
        wired.topic = st.memory.wren?.lastTopic ?? null;
      }
      // The wired block also reads a started toll through the same module.
      const startedState = wrenReady();
      s.setQuestStep(startedState, 'toll', 'started');
      const open2 = d.startConversation(startedState, 'wren');
      const c2 = open2.choices.find((x) => x.label === 'Is Oswin short again?');
      wired.startedReply = c2 && typeof c2.next === 'function' ? (c2.next() || {}).text ?? null : null;
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    return {
      topics: w.wrenIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.topic),
      labels: w.wrenIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.label),
      fresh: at('none'),
      started: at('started'),
      collected: at('collected'),
      waived: at('waived'),
      doneCollected: at('done', 'collected'),
      doneWaived: at('done', 'waived'),
      doneNoOutcome: at('done'),
      startedJunkOutcome: traderFor(withQuests({ toll: 'started' }, { toll: 9 })),
      junk,
      wired,
      deterministic: JSON.stringify(w.wrenIdle(withQuests({ toll: 'started' }), rng, 'day')) ===
        JSON.stringify(w.wrenIdle(withQuests({ toll: 'started' }), rng, 'day'))
    };
  });

  check('the idle block still has its five topics in order',
    JSON.stringify(result.topics) === JSON.stringify(['lane_lanterns', 'gate_toll', 'trader_short', 'accounts', 'arrears']) &&
    result.labels.includes('Is Oswin short again?'),
    { topics: result.topics });

  check('the trader reply reads the toll row in every state',
    /short of something/i.test(result.fresh) &&
    /gate toll/i.test(result.started) && /Halden/.test(result.started) &&
    /Short no longer|is paid/.test(result.collected) &&
    /Waived, not paid/i.test(result.waived) &&
    !/Short no longer/.test(result.waived) &&
    !/Short no longer|Waived, not paid/.test(result.started) &&
    result.doneCollected === result.collected &&
    result.doneWaived === result.waived &&
    /toll column has closed/i.test(result.doneNoOutcome) &&
    !/Short no longer|Waived, not paid/.test(result.doneNoOutcome) &&
    new Set([result.fresh, result.started, result.collected, result.waived, result.doneNoOutcome]).size === 5,
    { fresh: result.fresh, started: result.started, collected: result.collected, waived: result.waived, doneNoOutcome: result.doneNoOutcome });

  check('a started row beats a junk outcome, and junk tables never throw',
    /gate toll/i.test(result.startedJunkOutcome) &&
    Object.values(result.junk).every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|THREW/.test(r)) &&
    /short of something/i.test(result.junk.nullQuests) &&
    /short of something/i.test(result.junk.junkQuests) &&
    /toll column has closed/i.test(result.junk.nullOutcomes) &&
    /toll column has closed/i.test(result.junk.junkOutcome) &&
    /toll column has closed/i.test(result.junk.throwingOutcomes),
    { startedJunkOutcome: result.startedJunkOutcome, junk: result.junk });

  check('the wired Wren node offers the trader question, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'trader_short' &&
    /short of something/i.test(result.wired.reply || '') && /gate toll/i.test(result.wired.startedReply || ''),
    result.wired);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round233-wren-short.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 233 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
