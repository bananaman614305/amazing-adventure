// Round 224 browser check: the terrace is named by the compass and the describe key.
//
// Round 224 makes the north terrace reachable through the spoken compass and
// guided travel (a `terrace` target derived from TERRACE in src/main.js) and
// lets the describe key say the player is up on the terrace (the `onTerrace`
// option in src/announce.js, wired at the three describeState call sites).
// This boots the real game and checks through the public API:
//   1. the compass lists `the north terrace` at the centre of TERRACE;
//   2. guided travel to it finds a real path from the plaza floor and the
//      target is the terrace;
//   3. describe() on the terrace names it; describe() in the plaza does not;
//   4. the describe key (C) on the terrace speaks the sentence into the live
//      region, and the touch Describe path does too;
//   5. the pure describeState agrees and ignores non-true option values;
//   6. no page errors, screenshot saved by byte size only.
// Run: node scripts/test-round224.mjs
import { resolve } from 'node:path';
import { mkdirSync, statSync } from 'node:fs';
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const pwDir = resolve(import.meta.dirname, '..', 'output', 'playwright');
mkdirSync(pwDir, { recursive: true });
const SENTENCE = 'You are up on the north terrace, looking down over the plaza.';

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

  const compass = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const t = a.compassTargets().find((x) => x.id === 'terrace');
    const T = a.TERRACE;
    const cx = (T.minX + T.maxX) / 2;
    const cz = (T.minZ + T.maxZ) / 2;
    return {
      found: Boolean(t),
      label: t?.label ?? null,
      x: t?.x ?? null,
      z: t?.z ?? null,
      expected: { cx, cz },
      onGallery: t ? (t.x >= T.minX && t.x <= T.maxX && t.z >= T.minZ && t.z <= T.maxZ) : false
    };
  });
  check('the compass lists the north terrace at the centre of the gallery',
    compass.found && compass.onGallery &&
    Math.abs(compass.x - compass.expected.cx) < 0.001 && Math.abs(compass.z - compass.expected.cz) < 0.001 &&
    /terrace/i.test(compass.label || ''), compass);

  const travel = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(0, -2.0, 0, 0);
    const started = a.startGuidedTravel('terrace');
    const guided = a.guidedState();
    const end = started?.path ? started.path[started.path.length - 1] : null;
    a.stopGuidedTravel();
    return {
      target: started?.target?.id ?? null,
      guided: guided?.target ?? null,
      path: started?.path ? started.path.length : 0,
      end
    };
  });
  check('guided travel routes up the ramp to the terrace along a real path',
    travel.target === 'terrace' && travel.guided === 'terrace' && travel.path > 4 &&
    travel.end && Math.abs(travel.end.x - 0) < 1.0 && travel.end.z < -13.0, travel);

  const terraceDesc = await page.evaluate(async (sentence) => {
    const a = window.amazingAdventure;
    const T = a.TERRACE;
    a.player.placeAt((T.minX + T.maxX) / 2, (T.minZ + T.maxZ) / 2, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    const on = a.describe();
    a.player.placeAt(0, 4.0, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    const off = a.describe();
    return {
      onHas: on.includes(sentence),
      onArea: a.areaAt(),
      offHas: off.includes(sentence),
      onText: on.slice(0, 180)
    };
  }, SENTENCE);
  check('describe names the terrace on the gallery and stays plain in the plaza',
    terraceDesc.onHas && terraceDesc.onArea === 'plaza' && terraceDesc.offHas === false, terraceDesc);

  const key = await page.evaluate(async (sentence) => {
    const a = window.amazingAdventure;
    const T = a.TERRACE;
    a.player.placeAt((T.minX + T.maxX) / 2, (T.minZ + T.maxZ) / 2, 0, 0);
    await new Promise((r) => setTimeout(r, 250));
    // The game listens on document; a keydown dispatched on window never reaches it.
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', cancelable: true }));
    await new Promise((r) => setTimeout(r, 150));
    const cText = a.srAlertText();
    document.getElementById('touch-describe')?.click();
    await new Promise((r) => setTimeout(r, 150));
    const touchText = a.srAlertText();
    return { cHas: cText.includes(sentence), touchHas: touchText.includes(sentence) };
  }, SENTENCE);
  check('the describe key and the touch Describe button both say it on the terrace',
    key.cHas && key.touchHas, key);

  const pure = await page.evaluate(async () => {
    const m = await import('/src/announce.js');
    const state = window.amazingAdventure.getState();
    const base = m.describeState(state, 'plaza', null, 10);
    const up = m.describeState(state, 'plaza', null, 10, { onTerrace: true });
    const truthy = m.describeState(state, 'plaza', null, 10, { onTerrace: 1 });
    const hostile = m.describeState(state, 'plaza', null, 10, { get onTerrace() { throw new Error('boom'); } });
    return {
      upHas: up.includes('north terrace'),
      baseHas: base.includes('north terrace'),
      truthyHas: truthy.includes('north terrace'),
      hostileHas: hostile.includes('north terrace')
    };
  });
  check('the pure describeState takes only literal true and is total',
    pure.upHas && pure.baseHas === false && pure.truthyHas === false && pure.hostileHas === false, pure);

  const shotPath = resolve(pwDir, 'round224-terrace-describe.png');
  await page.screenshot({ path: shotPath });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(shotPath).size > 1000, { size: statSync(shotPath).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 224 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
