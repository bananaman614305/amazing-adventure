// Round 237 browser check: Wren the Toll Clerk's "What does the gate toll
// actually pay for?" answer now reads the toll errand (started / collected /
// waived; a done row reads the branch recorded in state.outcomes.toll; a done
// row with no branch gets a neutral closed line), while her five choices and
// their order stay put.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Wren's idle block still offers its five topics in order with the labels;
//   2. the gate-toll reply reads the toll row in every state, with the in-flight
//      row outranking a recorded outcome (the same order as her trader answer);
//   3. junk quest and outcome tables (null, junk values, throwing getters)
//      never throw and never emit NaN or undefined;
//   4. the wired dialogue node offers the choice, speaks the reply, remembers
//      the gate_toll topic, and the recall makes no payment claim;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round237.mjs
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
    const withToll = (status, outcome) => {
      const st = s.createInitialState();
      if (status) st.quests.toll = status;
      if (outcome !== undefined) st.outcomes = { ...st.outcomes, toll: outcome };
      return st;
    };
    const gateFor = (st) => {
      const { node } = w.wrenIdle(st, rng, 'day');
      const c = node.choices.find((x) => x.topic === 'gate_toll');
      return c ? c.reply : null;
    };
    const at = (status, outcome) => gateFor(withToll(status, outcome));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { toll: 9 } }),
      nullOutcomes: () => { const st = s.createInitialState(); st.quests.toll = 'done'; st.outcomes = null; return st; },
      junkOutcome: () => { const st = s.createInitialState(); st.quests.toll = 'done'; st.outcomes = { toll: 'teleported' }; return st; }
    })) {
      try { junk[name] = gateFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = gateFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }
    const throwingOutcomesStarted = s.createInitialState();
    throwingOutcomesStarted.quests.toll = 'started';
    throwingOutcomesStarted.outcomes = { ...throwingOutcomesStarted.outcomes, toll: 'collected' };
    Object.defineProperty(throwingOutcomesStarted, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomesStarted = gateFor(throwingOutcomesStarted); } catch (e) { junk.throwingOutcomesStarted = `THREW: ${e && e.message}`; }
    const throwingOutcomesDone = s.createInitialState();
    throwingOutcomesDone.quests.toll = 'done';
    Object.defineProperty(throwingOutcomesDone, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomesDone = gateFor(throwingOutcomesDone); } catch (e) { junk.throwingOutcomesDone = `THREW: ${e && e.message}`; }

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
      const c = open.choices.find((x) => x.label === 'What does the gate toll actually pay for?');
      wired = {
        has: !!c,
        reply: c && typeof c.next === 'function' ? (c.next() || {}).text ?? null : null
      };
      if (c) {
        d.applyChoice(st, 'wren', c);
        wired.topic = st.memory.wren?.lastTopic ?? null;
      }
      const startedState = wrenReady();
      s.setQuestStep(startedState, 'toll', 'started');
      const open2 = d.startConversation(startedState, 'wren');
      const c2 = open2.choices.find((x) => x.label === 'What does the gate toll actually pay for?');
      wired.startedReply = c2 && typeof c2.next === 'function' ? (c2.next() || {}).text ?? null : null;
      // The recall with the gate_toll topic remembered: no payment claim.
      const recalled = wrenReady();
      recalled.memory.wren = { talks: 1, lastTopic: 'gate_toll', opinion: 0 };
      wired.recall = d.startConversation(recalled, 'wren').text;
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
      closed: at('done'),
      startedCollected: at('started', 'collected'),
      startedWaived: at('started', 'waived'),
      startedJunkOutcome: at('started', 'teleported'),
      noneCollected: at('none', 'collected'),
      junk,
      wired,
      deterministic: JSON.stringify(w.wrenIdle(withToll('started'), rng, 'day')) ===
        JSON.stringify(w.wrenIdle(withToll('started'), rng, 'day')) &&
        JSON.stringify(w.wrenIdle(withToll('done', 'waived'), rng, 'day')) ===
        JSON.stringify(w.wrenIdle(withToll('done', 'waived'), rng, 'day'))
    };
  });

  check('the idle block still has its five topics in order',
    JSON.stringify(result.topics) === JSON.stringify(['lane_lanterns', 'gate_toll', 'trader_short', 'accounts', 'arrears']) &&
    result.labels.includes('What does the gate toll actually pay for?'),
    { topics: result.topics });

  check('the gate-toll reply reads the toll row in every state',
    result.fresh === 'The gate, the oil, the wick round. The toll is how the lane stays lit, and a lit lane is how the gate stays worth having.' &&
    /Oswin/.test(result.started) && /three weeks/.test(result.started) &&
    !/paid at last|waived|collected/i.test(result.started) &&
    /paid at last/i.test(result.collected) && !/waived/i.test(result.collected) &&
    /waived, not paid/i.test(result.waived) &&
    /closed/i.test(result.closed) && !/paid at last|waived|collected/i.test(result.closed) &&
    result.doneCollected === result.collected && result.doneWaived === result.waived &&
    new Set([result.fresh, result.started, result.collected, result.waived, result.closed]).size === 5,
    { fresh: result.fresh, started: result.started, collected: result.collected, waived: result.waived, closed: result.closed });

  check('the done row reads its recorded branch, the in-flight row outranks it, and junk tables never throw',
    result.doneCollected === result.collected &&
    result.doneWaived === result.waived &&
    result.startedCollected === result.started &&
    result.startedWaived === result.started &&
    result.startedJunkOutcome === result.started &&
    result.noneCollected === result.fresh &&
    Object.values(result.junk).every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|THREW/.test(r)) &&
    result.junk.nullQuests === result.fresh &&
    result.junk.junkQuests === result.fresh &&
    result.junk.nullOutcomes === result.closed &&
    result.junk.junkOutcome === result.closed &&
    result.junk.throwingQuests === result.fresh &&
    result.junk.throwingOutcomesStarted === result.started &&
    result.junk.throwingOutcomesDone === result.closed,
    { startedCollected: result.startedCollected, startedWaived: result.startedWaived, junk: result.junk });

  check('the wired Wren node offers the question, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'gate_toll' &&
    result.wired.reply === result.fresh &&
    result.wired.startedReply === result.started &&
    /toll pays for|gate, still/i.test(result.wired.recall || '') &&
    !/paid at last|waived/i.test(result.wired.recall || ''),
    result.wired);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round237-wren-toll.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 237 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
