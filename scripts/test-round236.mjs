// Round 236 browser check: Cob the Lane Porter's "What does the gate toll
// actually pay for?" answer now reads the toll errand (started / collected /
// waived, the recorded branch in state.outcomes.toll on a done row, and a
// neutral closed line when the branch was lost), while his four choices and
// their order stay put.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Cob's idle block still offers its four topics in order;
//   2. the gate-toll reply reads the toll row in every state and a done row
//      reads the branch recorded in state.outcomes.toll;
//   3. junk quest and outcome tables (null, junk values, throwing getters)
//      never throw and never emit NaN or undefined;
//   4. the wired dialogue node offers the choice, speaks the reply, remembers
//      the gate_toll topic, and the recall makes no payment claim;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round236.mjs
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
    const c = await import('/src/cobidle.js');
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
      const { node } = c.cobIdle(st, rng, 'day');
      const ch = node.choices.find((x) => x.topic === 'gate_toll');
      return ch ? ch.reply : null;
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
    const throwingOutcomes = s.createInitialState();
    throwingOutcomes.quests.toll = 'started';
    throwingOutcomes.outcomes = { ...throwingOutcomes.outcomes, toll: 'collected' };
    Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomesStarted = gateFor(throwingOutcomes); } catch (e) { junk.throwingOutcomesStarted = `THREW: ${e && e.message}`; }
    const throwingDone = s.createInitialState();
    throwingDone.quests.toll = 'done';
    Object.defineProperty(throwingDone, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomesDone = gateFor(throwingDone); } catch (e) { junk.throwingOutcomesDone = `THREW: ${e && e.message}`; }

    // The wired dialogue node: Cob's idle block sits on his node.
    let wired = null;
    try {
      const st = s.createInitialState();
      st.quests.toll = 'started';
      const open = d.startConversation(st, 'cob');
      const ch = open.choices.find((x) => x.label === 'What does the gate toll actually pay for?');
      wired = {
        has: !!ch,
        reply: ch && typeof ch.next === 'function' ? (ch.next() || {}).text ?? null : null
      };
      if (ch) {
        d.applyChoice(st, 'cob', ch);
        wired.topic = st.memory.cob?.lastTopic ?? null;
      }
      // The recall text through the wired node, with the gate_toll topic remembered.
      const recalled = s.createInitialState();
      recalled.memory.cob = { talks: 1, lastTopic: 'gate_toll', opinion: 0 };
      wired.recall = d.startConversation(recalled, 'cob').text;
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    return {
      topics: c.cobIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.topic),
      labels: c.cobIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.label),
      fresh: at('none'),
      started: at('started'),
      collected: at('collected'),
      waived: at('waived'),
      namedCollected: at('done', 'collected'),
      namedWaived: at('done', 'waived'),
      closed: at('done'),
      startedCollected: at('started', 'collected'),
      startedWaived: at('started', 'waived'),
      startedJunkOutcome: at('started', 'teleported'),
      junk,
      wired,
      deterministic: JSON.stringify(c.cobIdle(withToll('started'), rng, 'day')) ===
        JSON.stringify(c.cobIdle(withToll('started'), rng, 'day')) &&
        JSON.stringify(c.cobIdle(withToll('done', 'waived'), rng, 'day')) ===
        JSON.stringify(c.cobIdle(withToll('done', 'waived'), rng, 'day'))
    };
  });

  check('the idle block still has its four topics in order',
    JSON.stringify(result.topics) === JSON.stringify(['lane_lanterns', 'gate_toll', 'crates', 'wren']) &&
    result.labels.includes('What does the gate toll actually pay for?'),
    { topics: result.topics });

  check('the gate-toll reply reads the toll row in every state',
    result.fresh === 'The gate, the oil, the ladder. The toll is how the lane stays lit, and a lit lane is how the porter keeps his rounds.' &&
    /Oswin/.test(result.started) && /three weeks/.test(result.started) &&
    !/paid at last|waived|collected/i.test(result.started) &&
    /paid at last/i.test(result.collected) && !/waived/i.test(result.collected) &&
    /waived, not paid/i.test(result.waived) &&
    /closed/i.test(result.closed) && !/paid at last|waived|collected/i.test(result.closed) &&
    new Set([result.fresh, result.started, result.collected, result.waived, result.closed]).size === 5,
    { fresh: result.fresh, started: result.started, collected: result.collected, waived: result.waived, closed: result.closed });

  check('the recorded branch beats the in-flight step, and junk tables never throw',
    result.startedCollected === result.collected &&
    result.startedWaived === result.waived &&
    result.startedJunkOutcome === result.started &&
    result.namedCollected === result.collected &&
    result.namedWaived === result.waived &&
    Object.values(result.junk).every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|THREW/.test(r)) &&
    result.junk.nullQuests === result.fresh &&
    result.junk.junkQuests === result.fresh &&
    result.junk.nullOutcomes === result.closed &&
    result.junk.junkOutcome === result.closed &&
    result.junk.throwingQuests === result.fresh &&
    result.junk.throwingOutcomesStarted === result.started &&
    result.junk.throwingOutcomesDone === result.closed,
    { startedCollected: result.startedCollected, startedWaived: result.startedWaived, junk: result.junk });

  check('the wired Cob node offers the question, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'gate_toll' &&
    result.wired.reply === result.started &&
    /toll pays for|porter who carries/i.test(result.wired.recall || '') &&
    !/paid at last|waived/i.test(result.wired.recall || ''),
    result.wired);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round236-cob-toll.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 236 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
