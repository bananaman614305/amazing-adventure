// Round 291 browser check: the ending remembers the hitched bunting.
// Round 267 let the player hitch Oswin's rope taut across the lane's middle
// bunting strand; like the fountain coin of round 287 it is a one-time deed
// recorded only in a save flag, with no quest row and no chore, so the ending
// used to finish without a word about it. This check drives the real booted
// page: a finished story with neither deed shows no memento line and a hidden
// block and never speaks of the bunting; the rope hitched through the real
// round-267 path adds one buntingTaut memento shown in the panel, never listed
// as side work, and spoken after the wick round and before the closers; the
// coin tossed afterwards puts fountainCoin first and buntingTaut second in the
// object, the panel and the speech; and a non-true flag is not claimed.
// Run: node scripts/test-round291.mjs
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

  // Finish every quest with neither the coin in the fountain nor the rope on
  // the strand: the ending must stay quiet about both, and the memento block
  // must be empty and hidden (no heading, no blank space).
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
    delete state.flags.laneBuntingHitched;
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
  check('without the hitch the ending has no memento line and the block is hidden',
    Array.isArray(bare.mementos) && bare.mementos.length === 0 && bare.blockHidden === true && bare.lines.length === 0,
    { mementos: bare.mementos, blockHidden: bare.blockHidden, lines: bare.lines });
  check('the spoken ending does not mention the bunting when no rope was hitched',
    typeof bare.spoken === 'string' && bare.spoken.length > 0 && !/bunting/i.test(bare.spoken) && bare.sidework.length === 1,
    { spokenHead: bare.spoken.slice(0, 120), sidework: bare.sidework.length });

  // Hitch the rope through the real round-267 path: give the player a rope and
  // call hitchRope on the strand's own point, exactly what the Tie interaction does.
  const hitched = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.inventory = [...(state.inventory || []), 'rope'];
    const point = api.buntingRepair.buntingRepairPoint();
    const r = api.buntingRepair.hitchRope(state, point);
    return {
      point, changed: r?.changed === true,
      flag: api.getState().flags.laneBuntingHitched === true,
      done: api.buntingRepair.buntingRepairDone(api.getState()),
      ropeGone: !(api.getState().inventory || []).includes('rope')
    };
  });
  check('the rope is hitched through the round-267 path and the flag is strictly true',
    hitched.changed === true && hitched.flag === true && hitched.done === true && hitched.ropeGone === true,
    hitched);

  const reopened = await page.evaluate(async () => {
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
  check('the hitched bunting becomes one memento line in the epilogue object',
    Array.isArray(shown.epId) && shown.epId.length === 1 && shown.epId[0] === 'buntingTaut'
      && /bunting/i.test(shown.epText),
    { epId: shown.epId, epText: shown.epText.slice(0, 80) });
  check('the ending panel shows the bunting memento line in its own visible block',
    reopened.overlay === true && shown.blockHidden === false && shown.lines.length === 1
      && shown.lines[0] === shown.epText && /bunting/i.test(shown.lines[0]),
    { overlay: reopened.overlay, blockHidden: shown.blockHidden, lines: shown.lines.map((l) => l.slice(0, 60)) });
  check('the bunting memento is not listed as side work and the panel keeps its branches and chore line',
    shown.sidework.length === 1 && /wick round/i.test(shown.sidework[0]) && !/bunting/i.test(shown.sidework[0]) && shown.branches === 3,
    { sidework: shown.sidework.map((l) => l.slice(0, 40)), branches: shown.branches });
  const atMemento = shown.spoken.indexOf(shown.epText);
  const atSide = shown.spoken.indexOf('wick round');
  const atCloser = shown.spoken.indexOf('Keepers.');
  check('the spoken ending reads the bunting memento line after the side work and before the closers',
    atMemento > 0 && atSide > 0 && atCloser > atMemento && atSide < atMemento,
    { spokenLen: shown.spoken.length, atSide, atMemento, atCloser });

  // Toss the coin as well: the mementos must appear in the fixed order the game
  // grew them, the coin first and the hitch second, in the object, the panel and
  // the speech alike.
  const tossed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return { changed: r?.changed === true, flag: api.getState().flags.fountainWish ?? null, coins: api.getState().flags.coins };
  });
  check('the coin is spent through the round-287 path',
    tossed.changed === true && tossed.flag === true && tossed.coins === finish.coins - 1, tossed);

  const bothOpen = await page.evaluate(async () => {
    document.getElementById('epilogue').hidden = true;
    document.getElementById('ending-open').click();
    await new Promise((r) => requestAnimationFrame(() => r()));
    await new Promise((r) => requestAnimationFrame(() => r()));
    return { overlay: !document.getElementById('epilogue').hidden };
  });
  await sleep(100);
  const both = await page.evaluate(async () => {
    const e = await import('./src/epilogue.js');
    const api = window.amazingAdventure;
    const ep = e.buildEpilogue(api.getState(), 'day');
    const mementos = ep?.mementos ?? [];
    return {
      epId: mementos.map((m) => m.mementoId),
      epTexts: mementos.map((m) => m.text),
      blockHidden: document.getElementById('epilogue-mementos').hidden,
      lines: [...document.querySelectorAll('#epilogue-mementos .epilogue-line')].map((n) => n.textContent),
      spoken: document.getElementById('sr-alert').textContent || ''
    };
  });
  const coinAt = both.spoken.indexOf(both.epTexts[0] || '\u0000');
  const buntingAt = both.spoken.indexOf(both.epTexts[1] || '\u0001');
  check('with both deeds the epilogue object lists the coin first and the hitch second',
    Array.isArray(both.epId) && both.epId.length === 2 && both.epId[0] === 'fountainCoin' && both.epId[1] === 'buntingTaut'
      && /coin/i.test(both.epTexts[0] || '') && /bunting/i.test(both.epTexts[1] || ''),
    { epId: both.epId });
  check('the ending panel shows the two memento lines in that order',
    bothOpen.overlay === true && both.blockHidden === false && both.lines.length === 2
      && both.lines[0] === both.epTexts[0] && both.lines[1] === both.epTexts[1],
    { blockHidden: both.blockHidden, lines: both.lines.map((l) => l.slice(0, 50)) });
  check('the spoken ending reads both mementos in order',
    coinAt > 0 && buntingAt > coinAt,
    { spokenLen: both.spoken.length, coinAt, buntingAt });

  await page.screenshot({ path: resolve(pwDir, 'round291-ending-bunting.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round291-ending-bunting.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round291-ending-bunting.png')).size });

  // A non-true flag value is never claimed: the bunting memento disappears
  // again while the coin, still strictly true, stays.
  const junkFlag = await page.evaluate(async () => {
    const e = await import('./src/epilogue.js');
    const api = window.amazingAdventure;
    const count = () => e.mementoLines(api.getState()).filter((m) => m.mementoId === 'buntingTaut').length;
    api.getState().flags.laneBuntingHitched = 'true';
    const a = count();
    api.getState().flags.laneBuntingHitched = 1;
    const b = count();
    delete api.getState().flags.laneBuntingHitched;
    const c = count();
    return { a, b, c };
  });
  check('a truthy non-true flag value is not claimed as the hitched bunting',
    junkFlag.a === 0 && junkFlag.b === 0 && junkFlag.c === 0, junkFlag);
  check('no page errors during the bunting-memento ending round', pageErrors.length === 0, { pageErrors });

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
  lines.push(`FAIL round 291 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
