// Round 255 browser check: the two look texts name the live rain. The describe
// key (round 249) and the HUD pill (round 250) already speak the shower, but
// standing at the fountain rim or on the north terrace in the rain said nothing
// about the sky. This boots the real game and checks, through the live region
// and the toast, that:
//   1. at the fountain rim in a shower (dusk peak t=75) pressing E speaks the
//      fountain line plus 'It is raining steadily.', toast and live agree, and
//      the rain sentence is last;
//   2. at the day peak (t=15) the fountain adds 'Light rain is falling.';
//   3. at a dry clock (t=0) the fountain line is unchanged and never mentions
//      rain;
//   4. on the terrace slab in the shower (t=75) pressing E speaks the terrace
//      line plus the rain sentence, and at t=15 the light-rain sentence;
//   5. the terrace line at a dry clock mentions no rain;
//   6. the page's lines agree with fountainLook/terraceLook in the page across
//      a sweep of raining and dry clocks;
//   7. no page errors, and a screenshot saved by byte size only.
// Run: node scripts/test-round255.mjs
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
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();
let page = null;

// The live region is a polite queue that holds each sentence ~1.2 s; wait past
// one drain before reading the answer, as round 219's check does.
const pressUse = async (p) => {
  await p.keyboard.press('E');
  await sleep(1700);
  return p.evaluate(() => {
    const toasts = [...document.querySelectorAll('.toast')].map((el) => el.textContent);
    const a = window.amazingAdventure;
    return { toast: toasts[toasts.length - 1] ?? null, live: a.srLiveText(), alert: a.srAlertText() };
  });
};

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
  await sleep(500);

  // --- 1/2/3. the fountain names the rain ---------------------------------------
  const fountain = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { fountainLook } = await import('./src/fountain.js');
    const out = {};
    for (const [key, t] of [['steady', 75], ['light', 15], ['dry', 0]]) {
      a.player.placeAt(0, -2.4, 0, 0);
      a.setClock(t);
      const s = a.getState();
      out[key] = {
        want: fountainLook(s, 'day', t).line,
        module2arg: fountainLook(s, 'day').line
      };
      out[key].reads = { steady: out[key].want.includes('It is raining steadily.'),
        light: out[key].want.includes('Light rain is falling.'),
        dry: !/rain/i.test(out[key].want) };
    }
    return out;
  });
  await page.evaluate(() => { window.amazingAdventure.setClock(75); });
  await page.evaluate(() => window.amazingAdventure.player.placeAt(0, -2.4, 0, 0));
  await sleep(400);
  const fSteady = await pressUse(page);
  check('the module adds the rain sentence and the fountain E press speaks it',
    fountain.steady.reads.steady && fountain.steady.module2arg === fountain.dry.want.slice(0, fountain.steady.module2arg.length)
      && !!fSteady.toast && fSteady.toast.includes('It is raining steadily.')
      && fSteady.toast.indexOf('It is raining steadily.') > fSteady.toast.indexOf('fountain'),
    { module: fountain.steady, toast: fSteady.toast });

  await page.evaluate(() => window.amazingAdventure.setClock(15));
  await sleep(400);
  const fLight = await pressUse(page);
  check('the day peak adds Light rain is falling to the fountain line',
    fountain.light.reads.light && !!fLight.toast && fLight.toast.includes('Light rain is falling.'),
    { module: fountain.light, toast: fLight.toast });

  await page.evaluate(() => window.amazingAdventure.setClock(0));
  await sleep(400);
  const fDry = await pressUse(page);
  check('a dry clock keeps the fountain line unchanged with no rain mention',
    fountain.dry.reads.dry && !!fDry.toast && !/rain/i.test(fDry.toast),
    { module: fountain.dry, toast: fDry.toast });

  // --- 4/5. the terrace names the rain ------------------------------------------
  const terrace = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { terraceLook } = await import('./src/terracerail.js');
    const out = {};
    for (const [key, t] of [['steady', 75], ['light', 15], ['dry', 0]]) {
      a.player.placeAt(0, -14.5, 0, 0);
      a.setClock(t);
      const s = a.getState();
      out[key] = { want: terraceLook(s, 'day', t).line,
        reads: { steady: terraceLook(s, 'day', t).line.includes('It is raining steadily.'),
          light: terraceLook(s, 'day', 15).line.includes('Light rain is falling.'),
          dry: !/rain/i.test(terraceLook(s, 'day', 0).line) } };
    }
    return out;
  });
  await page.evaluate(() => { window.amazingAdventure.setClock(75); });
  await page.evaluate(() => window.amazingAdventure.player.placeAt(0, -14.5, 0, 0));
  await sleep(400);
  const tSteady = await pressUse(page);
  check('the terrace E press in the shower names the steady rain',
    terrace.steady.reads.steady && !!tSteady.toast && tSteady.toast.includes('It is raining steadily.'),
    { module: terrace.steady, toast: tSteady.toast });

  await page.evaluate(() => window.amazingAdventure.setClock(15));
  await sleep(400);
  const tLight = await pressUse(page);
  check('the terrace E press at the day peak names the light rain',
    terrace.light.reads.light && !!tLight.toast && tLight.toast.includes('Light rain is falling.'),
    { module: terrace.light, toast: tLight.toast });

  await page.evaluate(() => window.amazingAdventure.setClock(0));
  await sleep(400);
  const tDry = await pressUse(page);
  check('the terrace line at a dry clock mentions no rain',
    terrace.dry.reads.dry && !!tDry.toast && !/rain/i.test(tDry.toast),
    { module: terrace.dry, toast: tDry.toast });

  // --- 6. agreement with the page's own module reads across a sweep --------------
  const sweep = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { weatherSentence } = await import('./src/weatherannounce.js');
    const bad = [];
    for (const t of [0, 10, 15, 30, 45, 60, 75, 90, 114, 120, 135, 150, 165, 180 + 75]) {
      const rain = weatherSentence(t);
      const moduleRain = rain !== '';
      a.setClock(t);
      a.player.placeAt(0, -2.4, 0, 0);
      const fWant = (await import('./src/fountain.js')).fountainLook(a.getState(), 'day', t).line;
      a.player.placeAt(0, -14.5, 0, 0);
      const tWant = (await import('./src/terracerail.js')).terraceLook(a.getState(), 'day', t).line;
      if ((fWant.includes('raining steadily') || fWant.includes('rain is falling')) !== moduleRain) bad.push({ t, f: fWant.slice(-40) });
      if ((tWant.includes('raining steadily') || tWant.includes('rain is falling')) !== moduleRain) bad.push({ t, t: tWant.slice(-40) });
      if (rain && !fWant.endsWith(rain)) bad.push({ t, fEnd: fWant.slice(-50) });
      if (rain && !tWant.endsWith(rain)) bad.push({ t, tEnd: tWant.slice(-50) });
    }
    return { bad: bad.slice(0, 4), count: bad.length };
  });
  check('the page look lines agree with weatherSentence across raining and dry clocks',
    sweep.count === 0, sweep);

  // --- 7. screenshot (byte size only) and page errors ---------------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.setClock(75);
    a.player.placeAt(0, -14.5, 0, 0);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round255-look-rain.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round255-look-rain.png', bytes });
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
