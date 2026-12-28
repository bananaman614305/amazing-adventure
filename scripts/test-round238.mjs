// Round 238 browser check: Cob the Lane Porter's "Are the crates for the
// Watch really?" answer now reads the key errand (started / found / done —
// the crates are where Halden dropped his brass key), while his four choices
// and their order stay put.
//
// This boots the real game and checks, through the real modules loaded in the
// page:
//   1. Cob's idle block still offers its four topics in order;
//   2. the crates reply reads the key row in every state (four distinct lines,
//      the found line never claims the pack holds the key);
//   3. junk quest tables (null, junk values, throwing getters) never throw and
//      never emit NaN or undefined;
//   4. the wired dialogue node offers the choice, speaks the reply, remembers
//      the crates topic, and the recall makes no key claim;
//   5. determinism, no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round238.mjs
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
    const withKey = (status) => {
      const st = s.createInitialState();
      if (status) st.quests.key = status;
      return st;
    };
    const cratesFor = (st) => {
      const { node } = c.cobIdle(st, rng(), 'day');
      const ch = node.choices.find((x) => x.topic === 'crates');
      return ch ? ch.reply : null;
    };
    const at = (status) => cratesFor(withKey(status));

    const junk = {};
    for (const [name, make] of Object.entries({
      nullQuests: () => ({ ...s.createInitialState(), quests: null }),
      junkQuests: () => ({ ...s.createInitialState(), quests: { key: 9 } }),
      junkStatus: () => ({ ...s.createInitialState(), quests: { key: 'teleported' } }),
      nullKey: () => ({ ...s.createInitialState(), quests: { key: null } })
    })) {
      try { junk[name] = cratesFor(make()); } catch (e) { junk[name] = `THREW: ${e && e.message}`; }
    }
    const throwingQuests = s.createInitialState();
    Object.defineProperty(throwingQuests, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingQuests = cratesFor(throwingQuests); } catch (e) { junk.throwingQuests = `THREW: ${e && e.message}`; }
    const startedThrowing = s.createInitialState();
    startedThrowing.quests.key = 'started';
    Object.defineProperty(startedThrowing, 'quests', { get() { throw new Error('boom'); } });
    try { junk.throwingStarted = cratesFor(startedThrowing); } catch (e) { junk.throwingStarted = `THREW: ${e && e.message}`; }

    // The wired dialogue node: Cob's idle block sits on his node.
    let wired = null;
    try {
      const st = s.createInitialState();
      st.quests.key = 'found';
      const open = d.startConversation(st, 'cob');
      const ch = open.choices.find((x) => x.label === 'Are the crates for the Watch really?');
      wired = {
        has: !!ch,
        reply: ch && typeof ch.next === 'function' ? (ch.next() || {}).text ?? null : null
      };
      if (ch) {
        d.applyChoice(st, 'cob', ch);
        wired.topic = st.memory.cob?.lastTopic ?? null;
      }
      const recalled = s.createInitialState();
      recalled.memory.cob = { talks: 1, lastTopic: 'crates', opinion: 0 };
      wired.recall = d.startConversation(recalled, 'cob').text;
    } catch (e) { wired = { error: `THREW: ${e && e.message}` }; }

    return {
      topics: c.cobIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.topic),
      labels: c.cobIdle(s.createInitialState(), rng, 'day').node.choices.map((x) => x.label),
      fresh: at('none'),
      started: at('started'),
      found: at('found'),
      done: at('done'),
      junk,
      wired,
      deterministic: JSON.stringify(c.cobIdle(withKey('started'), rng, 'day')) ===
        JSON.stringify(c.cobIdle(withKey('started'), rng, 'day')) &&
        JSON.stringify(c.cobIdle(withKey('done'), rng, 'day')) ===
        JSON.stringify(c.cobIdle(withKey('done'), rng, 'day'))
    };
  });

  check('the idle block still has its four topics in order',
    JSON.stringify(result.topics) === JSON.stringify(['lane_lanterns', 'gate_toll', 'crates', 'wren']) &&
    result.labels.includes('Are the crates for the Watch really?'),
    { topics: result.topics });

  check('the crates reply reads the key row in every state',
    result.fresh === 'Stacked for the Watch and stacked to stay. Touch one and Wren will have your name for more than the book.' &&
    /key/i.test(result.started) && /east wall|grass/i.test(result.started) &&
    /key/i.test(result.found) && /Halden/.test(result.found) &&
    !/your pack|you carry/i.test(result.found) &&
    /key/i.test(result.done) && /gate/i.test(result.done) &&
    new Set([result.fresh, result.started, result.found, result.done]).size === 4,
    { fresh: result.fresh, started: result.started, found: result.found, done: result.done });

  check('junk quest tables never throw and fall back to the fresh line',
    Object.values(result.junk).every((r) => typeof r === 'string' && r.length > 20 && !/NaN|undefined|THREW/.test(r)) &&
    Object.values(result.junk).every((r) => r === result.fresh),
    result.junk);

  check('the wired Cob node offers the question, speaks the reply and remembers the topic',
    result.wired && result.wired.has === true && result.wired.topic === 'crates' &&
    result.wired.reply === result.found &&
    /crates/i.test(result.wired.recall || '') &&
    !/key|gate open/i.test(result.wired.recall || ''),
    result.wired);

  check('the same state and rng produce the same node twice', result.deterministic, { deterministic: result.deterministic });

  const shotPath = resolve(pwDir, 'round238-cob-crates.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 238 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
