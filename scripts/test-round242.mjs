// Round 242 browser check: the lane's arrears errand — the last spine errand
// with no Sable terrace line — now gets one from the terrace, and it follows
// the errand through its live states. Started points at the walk (gate, plaza,
// fountain, Wren's pouch; never the mark or the books); delivered speaks of the
// mark going back north and leaves the column open (never claims the pack holds
// the mark); done reads the recorded pay/forgive branch, and a done row whose
// outcome was lost reads the neutral settled line.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. the terrace reaction follows arrears through started, delivered, pay,
//      forgive and a lost outcome, and all five lines differ;
//   2. a fresh state (and an unseen terrace) offers no arrears line;
//   3. Sable's live terrace node carries the same line through the real
//      startConversation path, with the short label;
//   4. junk and throwing quest/outcome tables degrade without throwing or NaN;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round242.mjs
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
    const t = await import('/src/terrace.js');
    const d = await import('/src/dialogue.js');
    const s = await import('/src/state.js');

    // Drive the arrears errand to a live state through the real state actions.
    const drive = (step, choice) => {
      const st = s.createInitialState();
      s.setQuestStep(st, 'ledger', 'done');
      s.startArrears(st);
      if (step === 'delivered' || step === 'done' || step === 'pay' || step === 'forgive') {
        s.deliverArrears(st, choice || 'pay');
      }
      if (step === 'done' || step === 'pay' || step === 'forgive') s.finishArrears(st);
      return st;
    };
    const lineFor = (step, choice, setup) => {
      const st = drive(step, choice);
      if (setup) setup(st);
      t.visitTerrace(st);
      return { state: st, line: t.terraceReaction(st, 'arrears') };
    };

    const fresh = (() => {
      const st = s.createInitialState();
      t.visitTerrace(st);
      return t.terraceReaction(st, 'arrears');
    })();
    const unseen = (() => {
      const st = drive('started');
      return t.terraceReaction(st, 'arrears');
    })();
    const started = lineFor('started');
    const delivered = lineFor('delivered');
    const pay = lineFor('pay', 'pay');
    const forgive = lineFor('forgive', 'forgive');
    const lost = lineFor('done', 'pay', (st) => { delete st.outcomes.arrears; });

    // The live Sable node at a seen terrace: the choice carries the same line.
    const liveChoice = (step, choice) => {
      const st = drive(step, choice);
      t.visitTerrace(st);
      const open = d.startConversation(st, 'sable');
      const hit = open.choices.find((c) => c.label === t.REACTION_LABELS.arrears);
      return {
        found: Boolean(hit),
        label: hit ? hit.label : null,
        reply: hit && typeof hit.next === 'function' ? hit.next().text ?? null : null,
        labels: open.choices.map((c) => c.label)
      };
    };
    const live = {
      started: liveChoice('started'),
      delivered: liveChoice('delivered'),
      pay: liveChoice('pay', 'pay'),
      forgive: liveChoice('forgive', 'forgive')
    };
    const freshNode = (() => {
      const st = s.createInitialState();
      t.visitTerrace(st);
      const open = d.startConversation(st, 'sable');
      return open.choices.map((c) => c.label);
    })();

    // Junk and hostile quest/outcome tables: never throw, never NaN.
    const junk = {};
    const tryJunk = (name, make) => {
      try {
        const st = s.createInitialState();
        const hostile = make(st);
        t.visitTerrace(st);
        const got = t.terraceReaction(hostile, 'arrears');
        junk[name] = { line: got, ok: typeof got === 'string' && !/NaN|undefined/.test(got) };
      } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    };
    tryJunk('junkUpper', (st) => { st.quests.arrears = 'DONE'; return st; });
    tryJunk('junkNumber', (st) => { st.quests.arrears = 9; return st; });
    tryJunk('nullRow', (st) => { st.quests.arrears = null; return st; });
    tryJunk('nullQuests', (st) => { st.quests = null; return st; });
    tryJunk('throwingRow', (st) => { Object.defineProperty(st.quests, 'arrears', { get() { throw new Error('boom'); } }); return st; });
    tryJunk('throwingQuests', (st) => { Object.defineProperty(st, 'quests', { get() { throw new Error('boom'); } }); return st; });
    tryJunk('doneNoOutcomes', (st) => { st.quests.arrears = 'done'; delete st.outcomes.arrears; return st; });
    tryJunk('doneNullOutcomes', (st) => { st.quests.arrears = 'done'; st.outcomes = null; return st; });
    tryJunk('doneArrayOutcomes', (st) => { st.quests.arrears = 'done'; st.outcomes = []; return st; });
    tryJunk('doneThrowingOutcome', (st) => { st.quests.arrears = 'done'; st.outcomes = { get arrears() { throw new Error('boom'); } }; return st; });
    tryJunk('doneThrowingOutcomes', (st) => { st.quests.arrears = 'done'; Object.defineProperty(st, 'outcomes', { get() { throw new Error('boom'); } }); return st; });
    tryJunk('doneJunkOutcome', (st) => { st.quests.arrears = 'done'; st.outcomes.arrears = 'sideways'; return st; });

    const list = t.terraceReactions(delivered.state);
    const entry = list.find((r) => r.quest === 'arrears');

    return {
      base: t.REACTIONS.arrears,
      deliveredLine: t.ARREARS_DELIVERED_LINE,
      payLine: t.ARREARS_DONE_PAY_LINE,
      forgiveLine: t.ARREARS_DONE_FORGIVE_LINE,
      settledLine: t.ARREARS_SETTLED_LINE,
      label: t.REACTION_LABELS.arrears,
      fresh, unseen,
      started: started.line, delivered: delivered.line, pay: pay.line, forgive: forgive.line, lost: lost.line,
      live, freshNode, junk, entry,
      deterministic: (() => {
        const a = lineFor('delivered');
        const b = lineFor('delivered');
        return a.line === b.line && JSON.stringify(t.terraceReactions(a.state)) === JSON.stringify(t.terraceReactions(b.state));
      })()
    };
  });

  const distinct = new Set([result.base, result.deliveredLine, result.payLine, result.forgiveLine, result.settledLine]).size === 5;
  check('the terrace arrears reaction follows the errand through every live state',
    result.started === result.base && result.delivered === result.deliveredLine &&
    result.pay === result.payLine && result.forgive === result.forgiveLine && result.lost === result.settledLine &&
    distinct &&
    /pouch/.test(result.started) && /fountain/.test(result.started) && /gate/.test(result.started) &&
    !/mark|balance/.test(result.started) &&
    /mark/.test(result.deliveredLine) && /Wren/.test(result.deliveredLine) &&
    !/in your pack|balance/.test(result.deliveredLine) &&
    /receipt/.test(result.payLine) && /balance/.test(result.payLine) && !/forgav|short/.test(result.payLine) &&
    /forgav/.test(result.forgiveLine) && /short/.test(result.forgiveLine) && !/balance|receipt/.test(result.forgiveLine) &&
    /closed/.test(result.settledLine) && !/balance|forgav|receipt/.test(result.settledLine),
    { started: result.started, delivered: result.delivered, pay: result.pay, forgive: result.forgive, lost: result.lost });

  check('a fresh state offers no arrears line, and an unseen terrace withholds it',
    result.fresh === '' && result.unseen === '',
    { fresh: result.fresh, unseen: result.unseen });

  check('Sable’s live terrace node carries the same line under the short label',
    result.live.started.found && result.live.started.reply === result.base &&
    result.live.delivered.found && result.live.delivered.reply === result.deliveredLine &&
    result.live.pay.found && result.live.pay.reply === result.payLine &&
    result.live.forgive.found && result.live.forgive.reply === result.forgiveLine &&
    result.live.delivered.label === result.label && result.label.length > 0 && result.label.length <= 40 &&
    result.entry && result.entry.line === result.deliveredLine && result.entry.label === result.label &&
    !result.freshNode.includes(result.label),
    { live: result.live, entry: result.entry });

  check('junk and throwing quest/outcome tables degrade without throwing or NaN',
    Object.entries(result.junk).every(([name, r]) => {
      if (typeof r === 'string') return false;
      if (!r.ok) return false;
      // A junk non-empty value keeps the base line; a null or missing row is
      // no errand; a hostile table reads as untouched; a done row with an
      // unreadable outcome reads as the neutral settled line.
      if (['junkUpper', 'junkNumber'].includes(name)) return r.line === result.base;
      if (['nullRow', 'nullQuests', 'throwingRow', 'throwingQuests'].includes(name)) return r.line === '';
      if (['doneNoOutcomes', 'doneNullOutcomes', 'doneArrayOutcomes', 'doneThrowingOutcome', 'doneThrowingOutcomes', 'doneJunkOutcome'].includes(name)) return r.line === result.settledLine;
      return false;
    }),
    result.junk);

  check('the same state produces the same reaction twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round242-arrears-terrace.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 242 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
