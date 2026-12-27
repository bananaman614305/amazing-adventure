// Round 232 browser check: Oswin's idle block now offers "The toll", and the
// lane talks about the toll while it is still in flight.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Oswin's idle block still offers its choices in order, with "The toll"
//      between "The lane" and "The guard";
//   2. the toll reply reads the toll quest row in every state (fresh / started
//      / collected / waived / done+outcome) and a done row with no recorded
//      outcome is never described as settled;
//   3. the wired dialogue node carries the choice and remembers the topic;
//   4. junk quest and outcome tables (null, junk values, throwing getters)
//      never throw and fall back to the owed line;
//   5. the ambient toll_started script exists, is a three-line a/b/a
//      exchange that names the errand and claims no outcome, and scriptKeyFor
//      picks it above the returned key and below the settled toll branches;
//   6. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round232.mjs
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
    const o = await import('/src/oswinidle.js');
    const a = await import('/src/ambient.js');
    const d = await import('/src/dialogue.js');
    const s = await import('/src/state.js');
    const rng = () => 0.5;
    const withQuests = (quests, outcomes) => {
      const st = s.createInitialState();
      Object.assign(st.quests, quests || {});
      if (outcomes) st.outcomes = { ...outcomes };
      return st;
    };
    const tollFor = (st) => {
      const { node } = o.oswinIdle(st, rng, 'day');
      const c = node.choices.find((x) => x.topic === 'toll');
      return c ? c.reply : null;
    };
    const at = (status, outcome) => tollFor(withQuests({ toll: status }, outcome ? { toll: outcome } : {}));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { toll: 9 } }),
      nullOutcomes: () => { const st = s.createInitialState(); st.outcomes = null; return st; },
      junkOutcome: () => { const st = s.createInitialState(); st.outcomes = { toll: 'teleported' }; return st; }
    })) {
      try { junk[name] = tollFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = tollFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }
    const throwingOutcomes = s.createInitialState();
    Object.defineProperty(throwingOutcomes, 'outcomes', { get() { throw new Error('boom'); } });
    try { junk.throwingOutcomes = tollFor(throwingOutcomes); } catch (e) { junk.throwingOutcomes = `THREW: ${e && e.message}`; }

    // The wired dialogue node: does the live node carry "The toll" and record it.
    let wired = null;
    try {
      const open = d.startConversation(s.createInitialState(), 'oswin');
      const c = open.choices.find((x) => x.label === 'The toll');
      wired = {
        labels: open.choices.map((x) => x.label),
        has: !!c,
        reply: c && typeof c.next === 'function' ? (c.next() || {}).text ?? null : null
      };
      if (c) {
        const st = s.createInitialState();
        const node2 = d.startConversation(st, 'oswin');
        const c2 = node2.choices.find((x) => x.label === 'The toll');
        d.applyChoice(st, 'oswin', c2);
        wired.topic = st.memory.oswin?.lastTopic ?? null;
      }
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    // The ambient walk: key returned, toll raised, then collected.
    const state = s.createInitialState();
    s.startKey(state); s.pickUpKey(state); s.returnKey(state);
    const keyDoneKey = a.scriptKeyFor(state, 'day');
    s.startToll(state);
    const startedKey = a.scriptKeyFor(state, 'day');
    const owed = s.createInitialState();
    s.startKey(owed); s.pickUpKey(owed); s.returnKey(owed);
    s.startToll(owed); owed.perks.oswin_debt = true;
    const owedKey = a.scriptKeyFor(owed, 'day');
    s.collectToll(state);
    const collectedKey = a.scriptKeyFor(state, 'day');
    s.finishToll(state);
    const doneKey = a.scriptKeyFor(state, 'day');

    return {
      topics: o.oswinIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.topic),
      labels: o.oswinIdle(s.createInitialState(), rng, 'day').node.choices.map((c) => c.label),
      fresh: at('none'),
      started: at('started'),
      collected: at('collected'),
      waived: at('waived'),
      doneCollected: at('done', 'collected'),
      doneWaived: at('done', 'waived'),
      doneNoOutcome: at('done'),
      startedJunkOutcome: tollFor(withQuests({ toll: 'started' }, { toll: 9 })),
      junk,
      wired,
      scripts: { toll_started: a.SCRIPTS.toll_started },
      walk: { keyDoneKey, startedKey, owedKey, collectedKey, doneKey },
      deterministic: JSON.stringify(o.oswinIdle(withQuests({ toll: 'started' }), rng, 'day')) ===
        JSON.stringify(o.oswinIdle(withQuests({ toll: 'started' }), rng, 'day'))
    };
  });

  check('the idle block offers the toll after the lane and before the guard',
    JSON.stringify(result.topics) === JSON.stringify(['debt', 'favour', 'lane', 'toll', 'halden', 'night', 'goods']) &&
    JSON.stringify(result.labels) === JSON.stringify(['The debt', 'The favour', 'The lane', 'The toll', 'The guard', 'The night round', 'What do you sell?']),
    { topics: result.topics });

  check('the toll reply reads the in-flight and settled toll states',
    /gate toll|Halden keeps that count/i.test(result.fresh) &&
    /Halden has put the toll in your hands|three weeks/i.test(result.started) &&
    /Paid at last|column with the Watch is closed/i.test(result.collected) &&
    /Waived|owe you a favour/i.test(result.waived) &&
    result.collected === result.doneCollected &&
    result.waived === result.doneWaived &&
    /gate toll|Halden keeps that count/i.test(result.doneNoOutcome) &&
    !/Paid at last|Waived/i.test(result.doneNoOutcome) &&
    !/Paid at last|Waived/i.test(result.started) &&
    new Set([result.fresh, result.started, result.collected, result.waived]).size === 4,
    { fresh: result.fresh, started: result.started, collected: result.collected, waived: result.waived, doneNoOutcome: result.doneNoOutcome });

  check('a started row beats a junk outcome, and junk tables never throw',
    /Halden has put the toll in your hands|three weeks/i.test(result.startedJunkOutcome) &&
    Object.values(result.junk).every((r) => typeof r === 'string' && /gate toll|Halden keeps that count/i.test(r) && r.length > 20 && !/NaN|undefined|THREW/.test(r)),
    { startedJunkOutcome: result.startedJunkOutcome, junk: result.junk });

  check('the wired Oswin node offers The toll, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'toll' &&
    /gate toll|Halden keeps that count/i.test(result.wired.reply || ''),
    result.wired);

  const script = result.scripts.toll_started;
  const scriptOk = Array.isArray(script) && script.length === 3 &&
    JSON.stringify(script.map((l) => l[0])) === JSON.stringify(['a', 'b', 'a']) &&
    script.every((l) => typeof l[1] === 'string' && l[1].length > 10 &&
      !/paid in full|written off|forgiven|\bcollected\b|\bwaived\b/i.test(l[1])) &&
    /toll/i.test(script.map((l) => l[1]).join(' ')) && /Halden/i.test(script.map((l) => l[1]).join(' '));
  check('the ambient toll_started script is well-formed and claims no outcome', scriptOk, { script });

  check('scriptKeyFor picks toll_started below the returned key and under the settled branches',
    result.walk.keyDoneKey === 'key_done' &&
    result.walk.startedKey === 'toll_started' &&
    result.walk.owedKey === 'toll_started' &&
    result.walk.collectedKey === 'toll_collected' &&
    result.walk.doneKey === 'toll_done',
    result.walk);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round232-oswin-toll-talk.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 232 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
