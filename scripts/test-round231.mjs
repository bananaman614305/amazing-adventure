// Round 231 browser check: Wren's accounts answer now reads the ledger errand,
// and the lane's passers-by talk about the in-flight arrears steps.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Wren's idle block still offers its five choices in order;
//   2. the accounts reply reads the ledger outcome (named / covered) and the
//      in-flight steps (started / booked / recovered), and each keeps its own
//      wording and stays off the settled words;
//   3. a recorded outcome outranks the in-flight step;
//   4. junk quest and outcome tables (null, junk values, throwing getters)
//      never throw and fall back to "Balanced.";
//   5. the ambient scripts for the two in-flight arrears steps exist, are
//      three-line a/b/a exchanges that name their object and claim no outcome,
//      and scriptKeyFor picks them below a recorded outcome and above the
//      ledger in-hand drama;
//   6. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round231.mjs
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
    const a = await import('/src/ambient.js');
    const s = await import('/src/state.js');
    const rng = () => 0.5;
    const withQuests = (quests, outcomes) => {
      const st = s.createInitialState();
      Object.assign(st.quests, quests || {});
      st.outcomes = { ...(outcomes || {}) };
      return st;
    };
    const accountsFor = (st) => {
      const { node } = w.wrenIdle(st, rng, 'day');
      const c = node.choices.find((x) => x.topic === 'accounts');
      return c ? c.reply : null;
    };
    const at = (status, outcome) => accountsFor(withQuests({ ledger: status }, outcome ? { ledger: outcome } : {}));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { ledger: 9 } }),
      nullOutcomes: () => { const st = s.createInitialState(); st.outcomes = null; return st; },
      junkOutcome: () => { const st = s.createInitialState(); st.outcomes = { ledger: 'teleported' }; return st; }
    })) {
      try { junk[name] = accountsFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = accountsFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }
    const throwingOutcomes = s.createInitialState();
    Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomes = accountsFor(throwingOutcomes); } catch (e) { junk.throwingOutcomes = `THREW: ${e && e.message}`; }

    // Ambient walk to the in-flight arrears steps through the real errands.
    const walk = (finish) => {
      const st = s.createInitialState();
      s.startLedger(st, 'warm'); s.hearLedgerRumour(st); s.recoverLedger(st); s.returnLedger(st, 'name');
      s.startArrears(st);
      const started = a.scriptKeyFor(st, 'day');
      if (finish) {
        s.deliverArrears(st, 'pay');
        const deliveredWithOutcome = a.scriptKeyFor(st, 'day');
        delete st.outcomes.arrears;
        return { started, deliveredWithOutcome, deliveredNoOutcome: a.scriptKeyFor(st, 'day') };
      }
      return { started, ledgerKeyBeforeArrears: null };
    };

    return {
      topics: w.wrenIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.topic),
      labels: w.wrenIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.label),
      started: at('started'),
      booked: at('booked'),
      recovered: at('recovered'),
      named: at('done', 'name'),
      covered: at('done', 'cover'),
      doneNoOutcome: at('done'),
      recoveredNamedWins: accountsFor(withQuests({ ledger: 'recovered' }, { ledger: 'name' })),
      bookedJunkOutcome: accountsFor(withQuests({ ledger: 'booked' }, { ledger: 9 })),
      junk,
      scripts: { started: a.SCRIPTS.arrears_started, delivered: a.SCRIPTS.arrears_delivered },
      walk: walk(true),
      // The ledger's in-hand drama is older news than the arrears step.
      ledgerRecoveredKey: (() => {
        const st = s.createInitialState();
        s.startLedger(st, 'warm'); s.hearLedgerRumour(st); s.recoverLedger(st);
        return a.scriptKeyFor(st, 'day');
      })(),
      deterministic: JSON.stringify(w.wrenIdle(withQuests({ ledger: 'recovered' }), rng, 'day')) ===
        JSON.stringify(w.wrenIdle(withQuests({ ledger: 'recovered' }), rng, 'day'))
    };
  });

  check('the idle block still has five choices in order',
    JSON.stringify(result.topics) === JSON.stringify(['lane_lanterns', 'gate_toll', 'trader_short', 'accounts', 'arrears']) &&
    result.labels.includes('How are the accounts?'),
    { topics: result.topics });

  const inflight = [result.started, result.booked, result.recovered];
  check('the accounts reply reads the in-flight ledger steps',
    /walked off|missing/i.test(result.started) && /barrels/i.test(result.booked) && /name/i.test(result.booked) &&
    /holding|hand|carry/i.test(result.recovered) &&
    new Set(inflight).size === 3 &&
    inflight.every((r) => !/balanced|named|no names/i.test(r)),
    { started: result.started, booked: result.booked, recovered: result.recovered });

  check('the accounts reply reads the settled ledger outcomes',
    /balanced/i.test(result.named) && /named/i.test(result.named) &&
    /balanced/i.test(result.covered) && /no names/i.test(result.covered) && !/named in/i.test(result.covered) &&
    /balanced/i.test(result.doneNoOutcome) && !/named|no names/i.test(result.doneNoOutcome) &&
    new Set([...inflight, result.named, result.covered, result.doneNoOutcome]).size === 6,
    { named: result.named, covered: result.covered, done: result.doneNoOutcome });

  check('a recorded outcome outranks the in-flight step',
    /named/i.test(result.recoveredNamedWins) && !/holding|carry/i.test(result.recoveredNamedWins) &&
    /barrels/i.test(result.bookedJunkOutcome),
    { recoveredNamed: result.recoveredNamedWins, bookedJunkOutcome: result.bookedJunkOutcome });

  const junkOk = Object.values(result.junk).every((r) => typeof r === 'string' && /balanced/i.test(r) && r.length > 20 && !/NaN|undefined/.test(r));
  check('junk and throwing tables never throw and fall back to Balanced.', junkOk, result.junk);

  const scriptOk = (script, pattern, extra) => {
    if (!Array.isArray(script) || script.length !== 3) return false;
    if (JSON.stringify(script.map((l) => l[0])) !== JSON.stringify(['a', 'b', 'a'])) return false;
    if (!script.every((l) => typeof l[1] === 'string' && l[1].length > 10 && !/paid in full|written off|forgiven|\bpaid\b/i.test(l[1]))) return false;
    const joined = script.map((l) => l[1]).join(' ');
    return pattern.test(joined) && (!extra || extra.test(joined));
  };
  check('the ambient scripts for the in-flight arrears steps are well-formed',
    scriptOk(result.scripts.started, /pouch/i) && scriptOk(result.scripts.delivered, /mark/i, /Wren|column/i) &&
    JSON.stringify(result.scripts.started) !== JSON.stringify(result.scripts.delivered),
    { started: result.scripts.started, delivered: result.scripts.delivered });

  check('scriptKeyFor picks the in-flight arrears steps in the right order',
    result.walk.started === 'arrears_started' &&
    result.walk.deliveredWithOutcome === 'arrears_paid' &&
    result.walk.deliveredNoOutcome === 'arrears_delivered' &&
    result.ledgerRecoveredKey === 'ledger_recovered',
    result.walk);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round231-accounts-and-arrears-talk.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 231 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
