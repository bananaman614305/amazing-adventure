// Round 239 browser check: Pip's "What is beyond the gate?" answer now follows
// the key errand the way Halden's own does — fresh (key 'none') keeps the
// original locked line, 'started' repeats Halden's south-east-by-the-crates
// hint, 'found' says the key is off the grass and never claims the pack holds
// it, 'done' keeps the open line. Pip's five choices and their order stay put.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Pip's idle block still offers its five topics in order;
//   2. the gate reply reads the key row in every state (four distinct lines);
//   3. junk quest tables (null, junk values, throwing getters) never throw and
//      never emit NaN or undefined, and fall back to the fresh line;
//   4. the wired dialogue node offers the choice, speaks the reply, remembers
//      the gate topic, and the recall makes no key claim;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round239.mjs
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
    const p = await import('/src/pipidle.js');
    const d = await import('/src/dialogue.js');
    const s = await import('/src/state.js');
    const rng = () => 0.5;
    const withKey = (status) => {
      const st = s.createInitialState();
      if (status) st.quests.key = status;
      return st;
    };
    const gateFor = (st) => {
      const { node } = p.pipIdle(st, rng, 'day');
      const ch = node.choices.find((x) => x.topic === 'gate');
      return ch ? ch.reply : null;
    };
    const at = (status) => gateFor(withKey(status));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { key: 9 } }),
      junkStatus: () => ({ ...s.createInitialState(), quests: { key: 'teleported' } }),
      upperDone: () => ({ ...s.createInitialState(), quests: { key: 'DONE' } }),
      nullKey: () => ({ ...s.createInitialState(), quests: { key: null } })
    })) {
      try { junk[name] = gateFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = gateFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }

    // The wired dialogue node: Pip's idle block sits on the fresh node.
    let wired = null;
    try {
      const st = s.createInitialState();
      st.quests.key = 'started';
      const open = d.startConversation(st, 'pip');
      const ch = open.choices.find((x) => x.label === 'What is beyond the gate?');
      wired = {
        has: !!ch,
        reply: ch && typeof ch.next === 'function' ? (ch.next() || {}).text ?? null : null
      };
      if (ch) {
        d.applyChoice(st, 'pip', ch);
        wired.topic = st.memory.pip?.lastTopic ?? null;
      }
      const recalled = s.createInitialState();
      recalled.memory.pip = { talks: 1, lastTopic: 'gate', opinion: 0 };
      wired.recall = d.startConversation(recalled, 'pip').text;
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    return {
      topics: p.pipIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.topic),
      labels: p.pipIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.label),
      fresh: at('none'),
      started: at('started'),
      found: at('found'),
      done: at('done'),
      junk,
      wired,
      deterministic: JSON.stringify(p.pipIdle(withKey('found'), rng, 'day')) ===
        JSON.stringify(p.pipIdle(withKey('found'), rng, 'day')) &&
        JSON.stringify(p.pipIdle(withKey('started'), rng, 'day')) ===
        JSON.stringify(p.pipIdle(withKey('started'), rng, 'day'))
    };
  });

  check('the idle block still has its five topics in order',
    JSON.stringify(result.topics) === JSON.stringify(['ribbon', 'wall', 'gate', 'trader', 'aroundHere']) &&
    result.labels.includes('What is beyond the gate?'),
    { topics: result.topics });

  check('the gate reply reads the key row in every state',
    /locked/i.test(result.fresh) && /will not say where/i.test(result.fresh) && !/crates|grass/i.test(result.fresh) &&
    /still locked/i.test(result.started) && /south-east/i.test(result.started) && /crates/i.test(result.started) &&
    !/will not say where/i.test(result.started) &&
    /still locked/i.test(result.found) && /grass/i.test(result.found) && /Halden/.test(result.found) &&
    !/pack|pocket|carrying/i.test(result.found) && !/stands open/i.test(result.found) &&
    /^Open\./.test(result.done) && /nobody asks why/i.test(result.done) &&
    new Set([result.fresh, result.started, result.found, result.done]).size === 4,
    { fresh: result.fresh, started: result.started, found: result.found, done: result.done });

  check('junk quest tables never throw and fall back to the fresh line',
    Object.values(result.junk).every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|THREW/.test(r)) &&
    Object.values(result.junk).every((r) => r === result.fresh),
    result.junk);

  check('the wired Pip node offers the question, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'gate' &&
    result.wired.reply === result.started &&
    /You asked what is beyond the gate/i.test(result.wired.recall || '') &&
    !/key|crates|grass/i.test(result.wired.recall || ''),
    result.wired);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round239-pip-gate.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 239 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
