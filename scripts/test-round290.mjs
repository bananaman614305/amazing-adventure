// Round 290 browser check: the ending remembers the wished fountain coin.
// Round 287 let the player toss a coin into the plaza fountain; the epilogue
// then finished the story without a word about it, because the wish is neither
// an errand nor a chore — only a save flag. This check drives the real booted
// page: a finished story without the coin shows no memento line and an empty,
// hidden memento block; with the flag strictly true the epilogue panel and the
// spoken ending both carry the line after the side work; the coin is never
// listed as side work; and a non-true flag is not claimed.
// Run: node scripts/test-round290.mjs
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

  // Finish every quest with no coin in the fountain: the ending must stay quiet
  // about a wish that was never made, and the memento block must be empty and
  // hidden (no heading, no blank space).
  const finish = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const s = await import('./src/state.js');
    const state = api.getState();
    for (const id of s.QUEST_ORDER) state.quests[id] = 'done';
    state.outcomes = { ledger: 'cover', toll: 'waived', arrears: 'pay' };
    state.flags.wicks = false;
    state.quests.wicks = 'done';
    state.flags.wicksTransient = true;
    delete state.flags.fountainWish;
    api.refreshHUD();
    return { coins: state.flags.coins, quests: Object.values(state.quests).filter((q) => q === 'done').length };
  });
  await sleep(400);

  await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => r()));
    await new Promise((r) => requestAnimationFrame(() => r()));
  });
  const bare = await page.evaluate(async () => {
    const e = await import('./src/epilogue.js');
    const api = window.amazingAdventure;
    return {
      mementos: e.mementoLines(api.getState()),
      overlay: !document.getElementById('epilogue').hidden,
      blockHidden: document.getElementById('epilogue-mementos').hidden,
      lines: [...document.querySelectorAll('#epilogue-mementos .epilogue-line')].map((n) => n.textContent),
      sidework: [...document.querySelectorAll('#epilogue-sidework .epilogue-line')].map((n) => n.textContent),
      spoken: document.getElementById('sr-alert').textContent || document.getElementById('sr-live').textContent
    };
  });
  check('without the coin the ending has no memento line and the block is hidden',
    Array.isArray(bare.mementos) && bare.mementos.length === 0 && bare.blockHidden === true && bare.lines.length === 0,
    { mementos: bare.mementos, blockHidden: bare.blockHidden, lines: bare.lines });
  check('the spoken ending does not mention the fountain when no coin was tossed',
    typeof bare.spoken === 'string' && bare.spoken.length > 0 && !/plaza fountain/i.test(bare.spoken) && bare.sidework.length === 1,
    { spokenHead: bare.spoken.slice(0, 120), sidework: bare.sidework.length });

  // Now toss the coin through the round-287 perform path and re-open the ending.
  const tossed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return { changed: r?.changed === true, flag: api.getState().flags.fountainWish ?? null, coins: api.getState().flags.coins };
  });
  check('the coin is spent through the round-287 path',
    tossed.changed === true && tossed.flag === true && tossed.coins === finish.coins - 1, tossed);

  const wished = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    document.getElementById('epilogue').hidden = true;
    document.getElementById('ending-open').click();
    await new Promise((r) => requestAnimationFrame(() => r()));
    await new Promise((r) => requestAnimationFrame(() => r()));
    return { overlay: !document.getElementById('epilogue').hidden };
  });
  await sleep(100);
  const shown = await page.evaluate(async () => {
    const e = await import('./src/epilogue.js');
    const api = window.amazingAdventure;
    const ep = e.buildEpilogue(api.getState(), 'day');
    return {
      epId: ep?.mementos?.map((m) => m.mementoId) ?? null,
      epText: ep?.mementos?.[0]?.text ?? '',
      blockHidden: document.getElementById('epilogue-mementos').hidden,
      lines: [...document.querySelectorAll('#epilogue-mementos .epilogue-line')].map((n) => n.textContent),
      sidework: [...document.querySelectorAll('#epilogue-sidework .epilogue-line')].map((n) => n.textContent),
      branches: document.querySelectorAll('#epilogue-branches .epilogue-line').length,
      spoken: document.getElementById('sr-alert').textContent || ''
    };
  });
  check('the wished coin becomes one memento line in the epilogue object',
    Array.isArray(shown.epId) && shown.epId.length === 1 && shown.epId[0] === 'fountainCoin'
      && /coin/i.test(shown.epText) && /fountain/i.test(shown.epText),
    { epId: shown.epId, epText: shown.epText.slice(0, 80) });
  check('the ending panel shows the memento line in its own visible block',
    wished.overlay === true && shown.blockHidden === false && shown.lines.length === 1 && /coin/i.test(shown.lines[0]),
    { overlay: wished.overlay, blockHidden: shown.blockHidden, lines: shown.lines.map((l) => l.slice(0, 60)) });
  check('the memento is not listed as side work and the panel keeps its branches and chore line',
    shown.sidework.length === 1 && /wick round/i.test(shown.sidework[0]) && !/coin/i.test(shown.sidework[0]) && shown.branches === 3,
    { sidework: shown.sidework.map((l) => l.slice(0, 40)), branches: shown.branches });
  const atMemento = shown.spoken.indexOf(shown.epText);
  const atSide = shown.spoken.indexOf('wick round');
  const atCloser = shown.spoken.indexOf('Keepers.');
  check('the spoken ending reads the memento line after the side work and before the closers',
    atMemento > 0 && atSide > 0 && atCloser > atMemento && atSide < atMemento,
    { spokenLen: shown.spoken.length, atSide, atMemento, atCloser });

  await page.screenshot({ path: resolve(pwDir, 'round290-ending-coin.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round290-ending-coin.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round290-ending-coin.png')).size });

  // A non-true flag value is never claimed: the ending goes back to silent.
  const junkFlag = await page.evaluate(async () => {
    const e = await import('./src/epilogue.js');
    const api = window.amazingAdventure;
    api.getState().flags.fountainWish = 'true';
    const a = e.mementoLines(api.getState());
    api.getState().flags.fountainWish = 1;
    const b = e.mementoLines(api.getState());
    delete api.getState().flags.fountainWish;
    const c = e.mementoLines(api.getState());
    return { a: a.length, b: b.length, c: c.length };
  });
  check('a truthy non-true flag value is not claimed as a coin',
    junkFlag.a === 0 && junkFlag.b === 0 && junkFlag.c === 0, junkFlag);
  check('no page errors during the fountain-coin ending round', pageErrors.length === 0, { pageErrors });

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
  lines.push(`FAIL round 290 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
