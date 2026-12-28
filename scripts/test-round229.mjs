// Round 229 browser check: Halden the Guard now has something to say about the
// two errands that finish through the Watch — the recovered ledger and the
// lane's arrears — and he reads the recorded outcome rather than guessing.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. the idle block has six choices, in order (gate, tally, toll, ledger,
//      arrears, walls);
//   2. the ledger reply reads state.outcomes.ledger: named vs covered vs
//      neutral, and each branch keeps its wording;
//   3. the arrears reply reads state.outcomes.arrears: paid vs forgiven vs
//      neutral;
//   4. junk states and junk outcomes never throw and always read as neutral;
//   5. the same state and rng produce the same node twice;
//   6. the recall template names the new topics;
//   7. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round229.mjs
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
    const h = await import('/src/haldenidle.js');
    const s = await import('/src/state.js');
    const rng = () => 0.5;
    const withOutcomes = (outcomes = {}) => {
      const st = s.createInitialState();
      st.outcomes = { ...outcomes };
      return st;
    };
    const replyFor = (st, topic) => {
      const { node } = h.haldenIdle(st, rng, 'day');
      const choice = node.choices.find((c) => c.topic === topic);
      return choice ? choice.reply : null;
    };

    const fresh = h.haldenIdle(withOutcomes(), rng, 'day');

    const junk = {};
    for (const [name, st] of Object.entries({
      nullState: null,
      undefinedState: undefined,
      nullOutcomes: { ...s.createInitialState(), outcomes: null },
      junkOutcomes: { ...s.createInitialState(), outcomes: { ledger: 7, arrears: null } }
    })) {
      try {
        const { node } = h.haldenIdle(st, rng, 'day');
        junk[name] = node.choices.filter((c) => c.topic === 'ledger' || c.topic === 'arrears').map((c) => c.reply);
      } catch (e) {
        junk[name] = `THREW: ${e && e.message}`;
      }
    }
    const hostile = s.createInitialState();
    Object.defineProperty(hostile, 'outcomes', { get() { throw new Error('boom'); } });
    try {
      const { node } = h.haldenIdle(hostile, rng, 'day');
      junk.throwingOutcomes = node.choices.filter((c) => c.topic === 'ledger' || c.topic === 'arrears').map((c) => c.reply);
    } catch (e) {
      junk.throwingOutcomes = `THREW: ${e && e.message}`;
    }

    const recalled = withOutcomes();
    recalled.memory.halden = { lastTopic: 'ledger' };
    const recalledLedger = h.haldenIdle(recalled, rng, 'day').node.text;

    return {
      topics: fresh.node.choices.map((c) => c.topic),
      labels: fresh.node.choices.map((c) => c.label),
      ledgerNamed: replyFor(withOutcomes({ ledger: 'name' }), 'ledger'),
      ledgerCovered: replyFor(withOutcomes({ ledger: 'cover' }), 'ledger'),
      ledgerNeutral: replyFor(withOutcomes(), 'ledger'),
      arrearsPaid: replyFor(withOutcomes({ arrears: 'pay' }), 'arrears'),
      arrearsForgiven: replyFor(withOutcomes({ arrears: 'forgive' }), 'arrears'),
      arrearsNeutral: replyFor(withOutcomes(), 'arrears'),
      doneNoOutcome: (() => {
        const st = withOutcomes();
        st.quests.ledger = 'done';
        st.quests.arrears = 'done';
        return [replyFor(st, 'ledger'), replyFor(st, 'arrears')];
      })(),
      junk,
      deterministic: JSON.stringify(h.haldenIdle(withOutcomes({ ledger: 'name', arrears: 'pay' }), rng, 'day')) ===
        JSON.stringify(h.haldenIdle(withOutcomes({ ledger: 'name', arrears: 'pay' }), rng, 'day')),
      recalledLedger,
      live: (() => {
        const api = window.amazingAdventure;
        const st = typeof api?.getState === 'function' ? api.getState() : null;
        return Boolean(st && st.quests && st.quests.lanterns !== undefined);
      })()
    };
  });

  check('the idle block has six choices in order',
    JSON.stringify(result.topics) === JSON.stringify(['gate', 'tally', 'toll', 'ledger', 'arrears', 'walls']) &&
    JSON.stringify(result.labels) === JSON.stringify(['The gate', 'The tally', 'The toll', 'The ledger', 'The arrears', 'The walls']),
    { labels: result.labels });

  check('the ledger reply reads name vs cover vs neutral',
    /named/i.test(result.ledgerNamed) && /ledger/i.test(result.ledgerNamed) &&
    /no names/i.test(result.ledgerCovered) && !/named/i.test(result.ledgerCovered) &&
    result.ledgerNeutral !== result.ledgerNamed && result.ledgerNeutral !== result.ledgerCovered &&
    !/named|no names/i.test(result.ledgerNeutral),
    { named: result.ledgerNamed, covered: result.ledgerCovered, neutral: result.ledgerNeutral });

  check('the arrears reply reads pay vs forgive vs neutral',
    /paid/i.test(result.arrearsPaid) && !/written off|forgiven/i.test(result.arrearsPaid) &&
    /written off|forgiven/i.test(result.arrearsForgiven) && !/\bpaid\b/i.test(result.arrearsForgiven) &&
    !/paid|written off|forgiven/i.test(result.arrearsNeutral),
    { paid: result.arrearsPaid, forgiven: result.arrearsForgiven, neutral: result.arrearsNeutral });

  check('a done quest with no recorded outcome reads neutral',
    result.doneNoOutcome[0] === result.ledgerNeutral && result.doneNoOutcome[1] === result.arrearsNeutral,
    { done: result.doneNoOutcome });

  const junkOk = Object.values(result.junk).every((replies) =>
    Array.isArray(replies) && replies.length === 2 && replies.every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|null/.test(r)));
  check('junk and throwing outcomes never throw', junkOk, result.junk);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  check('the recall template names the ledger topic',
    /You asked about the ledger the other day/.test(result.recalledLedger), { text: result.recalledLedger });

  check('the live game exposes its state for the check', result.live, { live: result.live });

  const shotPath = resolve(pwDir, 'round229-halden-idle.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 229 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
