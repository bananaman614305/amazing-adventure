// Round 268 browser check: the repaired bunting becomes talk.
// Round 267's hitch (src/buntingrepair.js, flag `laneBuntingHitched`) now feeds
// two pure readers: src/ambient.js has a `bunting_taut` day-time exchange that
// sits above the beyond-gate fallback and below every errand, and
// src/oswinidle.js's "What do you sell?" reply says where the rope went.
// Checks: 1. the pure modules in the served bundle agree with the unit rules;
// 2. the real interact (rope + standing under the strand) sets the flag and the
//    live state then picks bunting_taut by day -- and only by day;
// 3. the exchange built for the live state is the three-line bunting script;
// 4. Oswin's goods reply for the live hitched state mentions the bunting;
// 5. a live errand still outranks the hitch (toll collected); 6. screenshot
//    bytes only; 7. no page errors. Run: node scripts/test-round268.mjs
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
let page = null;

async function awaitArea(area, budgetMs = 4000) {
  const deadline = Date.now() + budgetMs;
  let seen = null;
  while (Date.now() < deadline) {
    seen = await page.evaluate(() => document.body.dataset.area);
    if (seen === area) return seen;
    await sleep(100);
  }
  return seen;
}

try {
  const pageErrors = [];
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('full');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  // --- 1. the pure rules in the served bundle -------------------------------------
  const pure = await page.evaluate(async () => {
    const am = await import('./src/ambient.js');
    const oi = await import('./src/oswinidle.js');
    const st = await import('./src/state.js');
    const fresh = st.createInitialState();
    const rng = () => 0.5;
    const goods = (s) => oi.oswinIdle(s, rng, 'day').node.choices.find((c) => c.topic === 'goods')?.reply ?? null;
    const hitched = st.createInitialState();
    hitched.flags.laneBuntingHitched = true;
    return {
      freshDay: am.scriptKeyFor(fresh, 'day'),
      hitchedDay: am.scriptKeyFor(hitched, 'day'),
      hitchedDusk: am.scriptKeyFor(hitched, 'dusk'),
      hitchedNight: am.scriptKeyFor(hitched, 'night'),
      script: am.SCRIPTS.bunting_taut ?? null,
      freshGoods: goods(fresh),
      hitchedGoods: goods(hitched)
    };
  });
  check('the served bundle: the hitch picks bunting_taut by day only and Oswin mentions the bunting',
    pure.freshDay === 'default' && pure.hitchedDay === 'bunting_taut'
      && pure.hitchedDusk !== 'bunting_taut' && pure.hitchedNight !== 'bunting_taut'
      && Array.isArray(pure.script) && pure.script.length === 3
      && /bunting/i.test(pure.hitchedGoods || '') && pure.hitchedGoods !== pure.freshGoods,
    pure);

  // --- 2. the real interact, then the live state picks the script ----------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    s.inventory = [...(s.inventory || []), 'rope'];
    a.touch.forceTouch(true);
    a.touch.enter();
    a.player.placeAt(9.5, -21.6, 0, 0);
  });
  const area = await awaitArea('lane');
  await sleep(200);
  const interacted = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.touch.refresh();
    const before = a.getState().flags.laneBuntingHitched === true;
    const ran = a.touch.interact();
    return { ran, before, flag: a.getState().flags.laneBuntingHitched === true, phase: a.getClock().phase };
  });
  check('the real hitch sets the flag and the clock is still in the day phase',
    area === 'lane' && interacted.ran === true && interacted.before === false && interacted.flag && interacted.phase === 'day',
    interacted);

  // --- 3. the exchange built for the live state is the bunting script ------------
  const live = await page.evaluate(async () => {
    const am = await import('./src/ambient.js');
    const oi = await import('./src/oswinidle.js');
    const a = window.amazingAdventure;
    const s = a.getState();
    const phase = a.getClock().phase;
    const key = am.scriptKeyFor(s, phase);
    const exchange = am.buildExchange({ state: s, phase, a: { id: 'mara' }, b: { id: 'halden' }, names: { mara: 'Mara', halden: 'Halden' } });
    const rng = () => 0.5;
    const goods = oi.oswinIdle(s, rng, 'day').node.choices.find((c) => c.topic === 'goods')?.reply ?? null;
    const script = am.SCRIPTS.bunting_taut.map(([, t]) => t);
    return { key, phase, texts: exchange.map((l) => l.text), speakers: exchange.map((l) => l.speakerId), script, goods,
      scriptKeyDusk: am.scriptKeyFor(s, 'dusk'), scriptKeyNight: am.scriptKeyFor(s, 'night') };
  });
  check('the live hitched state builds the three-line bunting exchange by day and not by dusk or night',
    live.phase === 'day' && live.key === 'bunting_taut'
      && JSON.stringify(live.texts) === JSON.stringify(live.script)
      && JSON.stringify(live.speakers) === JSON.stringify(['mara', 'halden', 'mara'])
      && live.scriptKeyDusk !== 'bunting_taut' && live.scriptKeyNight !== 'bunting_taut',
    live);

  // --- 4. Oswin's goods reply for the live hitched state -------------------------
  check('Oswin\'s goods reply for the live hitched state mentions the rope holding the lane bunting',
    typeof live.goods === 'string' && /bunting/i.test(live.goods) && /lane/i.test(live.goods), { goods: live.goods });

  // --- 5. a live errand outranks the hitch ---------------------------------------
  const errand = await page.evaluate(async () => {
    const am = await import('./src/ambient.js');
    const a = window.amazingAdventure;
    const s = a.getState();
    const save = s.quests.toll;
    s.quests.toll = 'collected';
    const key = am.scriptKeyFor(s, 'day');
    s.quests.toll = save;
    return { key, restored: am.scriptKeyFor(a.getState(), 'day') };
  });
  check('a collected toll outranks the hitch, and clearing it restores bunting_taut',
    errand.key === 'toll_collected' && errand.restored === 'bunting_taut', errand);

  // --- 6/7. screenshot (byte size only) and page errors --------------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(9.5, -20.2, 0, -0.5);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round268-bunting-talk.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round268-bunting-talk.png', bytes });
  check('no page errors', pageErrors.length === 0, { pageErrors });
} catch (e) {
  lines.push(`FAIL exception ${JSON.stringify({ message: String(e?.message ?? e) })}`);
} finally {
  try { await page?.close(); } catch { /* closing is best-effort */ }
  try { await close(); } catch { /* closing is best-effort */ }
  try { await server.stop(); } catch { /* closing is best-effort */ }
}

const failed = lines.filter((l) => l.startsWith('FAIL')).length;
for (const line of lines) console.log(line);
console.log(`${lines.length - failed}/${lines.length} PASS`);
process.exitCode = failed ? 1 : 0;
