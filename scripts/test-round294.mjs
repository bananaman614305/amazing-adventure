// Round 294 browser check: the plaza overhears Wren's vouch by day.
//
// Round 171 let the player hand Wren the lane's dyed cord and have her speak
// for them; rounds 292 and 293 made Sable and the ending remember it. The
// street-level echo was missing: the pair who share the plaza ladder had
// day-time lines for the coin and the hitch but none for the vouch. This
// check drives the real booted page: a fresh plaza has no vouch rung and the
// pair fall back to the generic lines; holding the cord is not yet a vouch;
// the cord handed to Wren through the real laneVouch path makes the day
// ladder read `lane_vouched`, the pair selector picks it, and the real
// #overheard panel renders the three lines; dusk and night keep the lamp
// lines; and the rung sits below the coin and the hitch and below any errand.
// Screenshot is byte-size only; no visual inspection is claimed.
// Run: node scripts/test-round294.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);

const server = await startServer();
const { browser, close } = await launchBrowser();
let page = null;

try {
  const pageErrors = [];
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push(`[page error] ${m.text()}`); });
  page.on('pageerror', (e) => pageErrors.push(`[pageerror] ${e.message}`));

  await page.goto(server.base, { waitUntil: 'domcontentloaded' });
  await waitForBoot(page);
  await sleep(300);
  await page.click('#play').catch(() => {});
  await sleep(600);

  const qualityBefore = await page.evaluate(() => {
    const q = window.amazingAdventure?.quality;
    if (q?.setAdaptive) q.setAdaptive(false);
    if (q?.set) q.set('low');
    return { tier: q?.tier ?? null, adaptive: q?.adaptive ?? null };
  });

  // Fresh plaza: no vouch, no coin, no hitch, no chore in flight; midday.
  const seeded = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor } = await import('./src/ambient.js');
    const state = api.getState();
    delete state.flags.laneVouched;
    delete state.flags.fountainWish;
    delete state.flags.laneBuntingHitched;
    delete state.flags.laneEverLit;
    state.inventory = (state.inventory || []).filter((id) => id !== 'lane_favour');
    api.setClock(43200);
    api.refreshHUD();
    return { key: scriptKeyFor(state, 'day'), flag: state.flags.laneVouched ?? null, phase: api.getClock().phase };
  });
  await sleep(300);
  check('a fresh plaza has no vouch rung and reads the generic day lines',
    seeded.key === 'default' && seeded.flag === null && seeded.phase === 'day', seeded);

  // Holding the cord is not yet a vouch.
  const holding = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor } = await import('./src/ambient.js');
    const state = api.getState();
    state.inventory = [...(state.inventory || []), 'lane_favour'];
    return { key: scriptKeyFor(state, 'day'), flag: state.flags.laneVouched ?? null };
  });
  check('holding the lane cord is not yet a vouch', holding.key === 'default' && holding.flag === null, holding);

  // Hand the cord to Wren through the real round-171 path.
  const vouched = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    const can = api.laneVouch.canVouchForYou(state);
    const r = api.laneVouch.wrenVouchesForYou(state);
    return {
      can: can?.ok === true, changed: r?.changed === true, topic: r?.topic ?? null,
      flag: api.getState().flags.laneVouched === true,
      reached: api.laneVouch.vouchReached(api.getState()),
      cordGone: !(api.getState().inventory || []).includes('lane_favour')
    };
  });
  check('the cord is handed to Wren through the round-171 path and the flag is strictly true',
    vouched.can === true && vouched.changed === true && vouched.topic === 'lane_vouched'
      && vouched.flag === true && vouched.reached === true && vouched.cordGone === true, vouched);

  // The day ladder reads the vouch rung; the pair selector picks it; the real
  // overlooked panel renders the three lines beside the plaza pair.
  const overheardDay = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor, buildExchange, SCRIPTS } = await import('./src/ambient.js');
    const state = api.getState();
    const mara = api.npcs.find((n) => n.id === 'mara');
    const halden = api.npcs.find((n) => n.id === 'halden');
    const names = Object.fromEntries(api.npcs.map((n) => [n.id, n.name]));
    const key = scriptKeyFor(state, 'day');
    const lines = buildExchange({ state, phase: 'day', a: { id: mara.id }, b: { id: halden.id }, names });
    api.resetAmbient();
    api.ambient.lines = lines;
    api.ambient.speakerIds = [mara.id, halden.id];
    api.ambient.index = 0;
    api.player.placeAt(mara.group.position.x + 1.2, mara.group.position.z + 1.2, 0, 0);
    api.renderAmbient();
    return {
      key,
      lines: lines.map((l) => l.text),
      second: lines[1]?.text ?? '',
      script: SCRIPTS.lane_vouched.map(([, text]) => text),
      duskKey: scriptKeyFor(state, 'dusk'),
      nightKey: scriptKeyFor(state, 'night')
    };
  });
  await sleep(900);
  const overheardShown = await page.evaluate(() => ({
    hidden: document.getElementById('overheard').hidden,
    text: document.getElementById('overheard-lines').textContent
  }));
  check('by day the pair read the vouch exchange and it renders in the overheard panel',
    overheardDay.key === 'lane_vouched' && /Wren/.test(overheardDay.lines[0] || '')
      && /cord|word/i.test(overheardDay.second)
      && JSON.stringify(overheardDay.lines) === JSON.stringify(overheardDay.script)
      && !overheardShown.hidden && /Wren/.test(overheardShown.text),
    { key: overheardDay.key, first: (overheardDay.lines[0] || '').slice(0, 80), shown: overheardShown.text.slice(0, 80) });
  check('dusk and night keep the lamp lines instead of the vouch',
    overheardDay.duskKey !== 'lane_vouched' && overheardDay.nightKey !== 'lane_vouched',
    { dusk: overheardDay.duskKey, night: overheardDay.nightKey });

  // Order: the vouch is below the coin and below the hitch, and above the road.
  const ordering = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor } = await import('./src/ambient.js');
    const s = api.getState();
    s.flags.laneEverLit = true;
    const roadOnly = scriptKeyFor(s, 'day');
    s.flags.fountainWish = true;
    const withCoin = scriptKeyFor(s, 'day');
    delete s.flags.fountainWish;
    s.flags.laneBuntingHitched = true;
    const withHitch = scriptKeyFor(s, 'day');
    return { roadOnly, withCoin, withHitch };
  });
  check('the vouch is day-time talk above the road but below the coin and the hitch',
    ordering.roadOnly === 'lane_vouched' && ordering.withCoin === 'fountain_coin' && ordering.withHitch === 'bunting_taut',
    ordering);

  // A non-true flag is not claimed.
  const junk = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { scriptKeyFor } = await import('./src/ambient.js');
    const s = api.getState();
    delete s.flags.fountainWish;
    delete s.flags.laneBuntingHitched;
    const out = [];
    for (const v of ['true', 1, 'yes', null, undefined, false]) {
      s.flags.laneVouched = v;
      out.push(scriptKeyFor(s, 'day'));
    }
    s.flags.laneVouched = true;
    return out;
  });
  check('only a strictly true flag is claimed as a vouch',
    junk.every((k) => k !== 'lane_vouched'), { keys: junk });

  await page.screenshot({ path: resolve(pwDir, 'round294-vouch-overheard.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round294-vouch-overheard.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round294-vouch-overheard.png')).size });
  check('no page errors during the vouch-ambient round', pageErrors.length === 0, { pageErrors });

  const restored = await page.evaluate((before) => {
    const api = window.amazingAdventure;
    if (api.quality.set) api.quality.set(before.tier);
    if (api.quality.setAdaptive) api.quality.setAdaptive(before.adaptive);
    return { tier: api.quality.tier, adaptive: api.quality.adaptive };
  }, qualityBefore);
  check('quality tier and adaptive flag restored after the check',
    restored.tier === qualityBefore.tier && restored.adaptive === qualityBefore.adaptive,
    { before: qualityBefore, restored });

  await page.close();
  page = null;
} catch (error) {
  lines.push(`FAIL round 294 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
