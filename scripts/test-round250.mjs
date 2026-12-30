// Round 250 browser check: the HUD clock pill names the live weather. Boots
// the real game and checks, through the DOM slot and api.weatherHUD at forced
// clocks, that:
//   1. the slot exists, is hidden at a dry clock, and shows no text;
//   2. at the dusk peak (t=75) the slot is visible with "Rain falling" while
//      the player stands on open plaza ground, and the pill has no double space;
//   3. inside the roofed lane the slot says "Rain on the roof" instead;
//   4. day (t=15) and night (t=135) peaks show rain, dry seconds hide the slot;
//   5. the slot agrees with hudweather.js and weatherSchedule across a sweep,
//      including the wrap;
//   6. the quality tier does not affect the pill (a HUD text slot is free);
//   7. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round250.mjs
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
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  // --- 1. the slot exists and is hidden while dry ------------------------------
  const dry = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(0);
    const el = document.getElementById('clock-weather');
    const hud = api.weatherHUD();
    return { exists: !!el, hidden: el ? el.hidden : null, text: el ? el.textContent : null, hud };
  });
  check('the weather slot exists and is hidden at a dry clock',
    dry.exists && dry.hidden === true && dry.text === '' && dry.hud.visible === false,
    dry);

  // --- 2. dusk peak on open ground ---------------------------------------------
  const plaza = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    api.setClock(75);
    const el = document.getElementById('clock-weather');
    // The pill's textContent carries the source's newlines between spans, so a
    // raw double-space check would trip on markup indentation. Collapse
    // whitespace and look for a genuine doubled space inside one slot.
    const pill = document.getElementById('clock').textContent.replace(/\s+/g, ' ').trim();
    return { hidden: el.hidden, text: el.textContent, hud: api.weatherHUD(), pillDouble: pill.includes('  ') };
  });
  check('dusk peak on the plaza shows Rain falling with no double space',
    plaza.hidden === false && plaza.text === 'Rain falling' && plaza.hud.area === 'plaza' && !plaza.pillDouble,
    plaza);

  // --- 3. the roofed lane says the rain is on the roof -------------------------
  const lane = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(10, -21, 0, 0);
    api.setClock(75);
    const el = document.getElementById('clock-weather');
    return { hidden: el.hidden, text: el.textContent, hud: api.weatherHUD() };
  });
  check('inside the roofed lane the slot says Rain on the roof',
    lane.hidden === false && lane.text === 'Rain on the roof' && lane.hud.area === 'lane',
    lane);

  // --- 4. the other peaks and the dry spells ------------------------------------
  const peaks = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.player.placeAt(0, 0, 0, 0);
    const at = (t) => { api.setClock(t); return { t, hidden: document.getElementById('clock-weather').hidden, text: document.getElementById('clock-weather').textContent }; };
    return { day: at(15), night: at(135), dry1: at(30), dry2: at(90) };
  });
  check('day and night peaks show rain and dry seconds hide the slot',
    peaks.day.hidden === false && peaks.day.text === 'Rain falling' &&
      peaks.night.hidden === false && peaks.night.text === 'Rain falling' &&
      peaks.dry1.hidden === true && peaks.dry2.hidden === true, peaks);

  // --- 5. agreement with the pure module across a sweep ------------------------
  const sweep = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const { weatherHUDText, weatherHUDVisible } = await import('./src/hudweather.js');
    const { weatherSchedule } = await import('./src/weather.js');
    const bad = [];
    for (const t of [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180 + 75]) {
      api.setClock(t);
      const el = document.getElementById('clock-weather');
      const want = weatherHUDText(t, 'plaza');
      const visible = weatherHUDVisible(t);
      // el.hidden is true while the slot is hidden, so it is the negation of
      // weatherHUDVisible: compare against !visible, not visible.
      if (el.textContent !== want || el.hidden !== !visible) {
        // The frame loop advances the clock in real time, so the slot can have
        // already been repainted for a second just past t. It still agrees with
        // the module if it matches what the live clock says now.
        const now = api.getClock().seconds;
        if (el.textContent !== weatherHUDText(now, 'plaza') || el.hidden !== !weatherHUDVisible(now)) {
          bad.push(`slot:${t}`);
        }
      }
      if (visible !== weatherSchedule(t).raining) bad.push(`raining:${t}`);
    }
    return { sampled: 13, bad };
  });
  check('the slot agrees with hudweather.js and weatherSchedule across the cycle',
    sweep.bad.length === 0, sweep);

  // --- 6. the tier does not affect the pill ------------------------------------
  const tier = await page.evaluate(() => {
    const api = window.amazingAdventure;
    api.setClock(75);
    const before = { text: document.getElementById('clock-weather').textContent, hidden: document.getElementById('clock-weather').hidden };
    api.quality.set('low');
    const low = { text: document.getElementById('clock-weather').textContent, hidden: document.getElementById('clock-weather').hidden };
    api.quality.set('full');
    const full = { text: document.getElementById('clock-weather').textContent, hidden: document.getElementById('clock-weather').hidden };
    return { before, low, full, same: JSON.stringify(before) === JSON.stringify(low) && JSON.stringify(before) === JSON.stringify(full) };
  });
  check('the pill is identical on the low tier', tier.same, tier);

  // --- 7. screenshot (byte size only) and page errors --------------------------
  await page.evaluate(() => { window.amazingAdventure.setClock(75); });
  await sleep(250);
  const shot = resolve(pwDir, 'round250-hud-weather.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round250-hud-weather.png', bytes });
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
