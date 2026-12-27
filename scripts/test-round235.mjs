// Round 235 browser check: Cob the Lane Porter's "How is Wren’s book?" answer
// now reads the missing-ledger errand (started / booked / recovered, plus the
// recorded branch name / cover on a done row, and a neutral closed line when
// the branch was lost), while his four choices and their order stay put.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Cob's idle block still offers its four topics in order;
//   2. the Wren reply reads the ledger row in every state and a done row reads
//      the branch recorded in state.outcomes.ledger;
//   3. junk quest and outcome tables (null, junk values, throwing getters)
//      never throw and never emit NaN or undefined;
//   4. the wired dialogue node offers the choice, speaks the reply, remembers
//      the wren topic, and the recall no longer claims the book balances;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round235.mjs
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
    const withLedger = (status, outcome) => {
      const st = s.createInitialState();
      if (status) st.quests.ledger = status;
      if (outcome !== undefined) st.outcomes = { ...st.outcomes, ledger: outcome };
      return st;
    };
    const wrenFor = (st) => {
      const { node } = c.cobIdle(st, rng, 'day');
      const ch = node.choices.find((x) => x.topic === 'wren');
      return ch ? ch.reply : null;
    };
    const at = (status, outcome) => wrenFor(withLedger(status, outcome));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { ledger: 9 } }),
      nullOutcomes: () => { const st = s.createInitialState(); st.quests.ledger = 'done'; st.outcomes = null; return st; },
      junkOutcome: () => { const st = s.createInitialState(); st.quests.ledger = 'done'; st.outcomes = { ledger: 'teleported' }; return st; }
    })) {
      try { junk[name] = wrenFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = wrenFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }
    const throwingOutcomes = s.createInitialState();
    throwingOutcomes.quests.ledger = 'done';
    Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomes = wrenFor(throwingOutcomes); } catch (e) { junk.throwingOutcomes = `THREW: ${e && e.message}`; }

    // The wired dialogue node: Cob's idle block sits on his node.
    let wired = null;
    try {
      const st = s.createInitialState();
      st.quests.ledger = 'started';
      const open = d.startConversation(st, 'cob');
      const ch = open.choices.find((x) => x.label === 'How is Wren’s book?');
      wired = {
        has: !!ch,
        reply: ch && typeof ch.next === 'function' ? (ch.next() || {}).text ?? null : null
      };
      if (ch) {
        d.applyChoice(st, 'cob', ch);
        wired.topic = st.memory.cob?.lastTopic ?? null;
      }
      // The recall text through the wired node, with the wren topic remembered.
      const recalled = s.createInitialState();
      recalled.memory.cob = { talks: 1, lastTopic: 'wren', opinion: 0 };
      wired.recall = d.startConversation(recalled, 'cob').text;
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    return {
      topics: c.cobIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.topic),
      labels: c.cobIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.label),
      fresh: at('none'),
      started: at('started'),
      booked: at('booked'),
      recovered: at('recovered'),
      named: at('done', 'name'),
      covered: at('done', 'cover'),
      closed: at('done'),
      startedNamed: at('started', 'name'),
      startedJunkOutcome: at('started', 'teleported'),
      junk,
      wired,
      deterministic: JSON.stringify(c.cobIdle(withLedger('started'), rng, 'day')) ===
        JSON.stringify(c.cobIdle(withLedger('started'), rng, 'day'))
    };
  });

  check('the idle block still has its four topics in order',
    JSON.stringify(result.topics) === JSON.stringify(['lane_lanterns', 'gate_toll', 'crates', 'wren']) &&
    result.labels.includes('How is Wren’s book?'),
    { topics: result.topics });

  check('the Wren reply reads the ledger row in every state',
    result.fresh === 'She keeps the book straight, even when the traders will not. The ledger balances on her watch, or it does not balance.' &&
    /short one book/i.test(result.started) &&
    !/balances/i.test(result.started) && !/balances/i.test(result.booked) && !/balances/i.test(result.recovered) &&
    new Set([result.started, result.booked, result.recovered, result.named, result.covered, result.closed]).size === 6 &&
    /named/i.test(result.named) && /no names were sold/i.test(result.covered) &&
    !/named in it|no names were sold|balances/i.test(result.closed),
    { fresh: result.fresh, started: result.started, booked: result.booked, recovered: result.recovered, named: result.named, covered: result.covered, closed: result.closed });

  check('the recorded branch beats the in-flight step, and junk tables never throw',
    result.startedNamed === result.named &&
    /short one book/i.test(result.startedJunkOutcome) &&
    Object.values(result.junk).every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|THREW/.test(r)) &&
    /book straight/i.test(result.junk.nullQuests) &&
    /book straight/i.test(result.junk.junkQuests) &&
    result.junk.nullOutcomes === result.closed &&
    result.junk.junkOutcome === result.closed &&
    result.junk.throwingOutcomes === result.closed,
    { startedNamed: result.startedNamed, junk: result.junk });

  check('the wired Cob node offers the question, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'wren' &&
    /short one book/i.test(result.wired.reply || '') &&
    /You asked about Wren/.test(result.wired.recall || '') &&
    !/book balances/i.test(result.wired.recall || ''),
    result.wired);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round235-cob-ledger.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 235 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
