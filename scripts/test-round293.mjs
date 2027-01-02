// Round 293 browser check: the ending remembers Wren's vouch.
// Round 169's lane favour is spent at Wren's toll clerk desk (round 171) by
// handing her the dyed cord; like the fountain coin (round 287) and the bunting
// hitch (round 291) it is a one-time deed recorded only in a save flag, with no
// quest row and no chore, so the ending used to finish without a word about it.
// This check drives the real booted page: a finished story with none of the
// three deeds shows no memento line and a hidden block and never speaks the
// vouch sentence; holding the cord is not yet a vouch; the cord handed to Wren
// through the real laneVouch path adds one laneVouched memento shown in the
// panel, never listed as side work, and spoken after the side work and before
// the closers; with the coin and hitch also done the order is coin, hitch,
// vouch in the object, the panel and the speech; and a non-true flag is not
// claimed.
// Run: node scripts/test-round293.mjs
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

  // Finish every quest with none of the three flag-keyed deeds: the ending
  // must stay quiet about all of them and the memento block must be hidden.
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
    delete state.flags.laneVouched;
    state.inventory = (state.inventory || []).filter((id) => id !== 'lane_favour');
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
    const ep = e.buildEpilogue(api.getState(), 'day');
    return {
      mementos: ep.mementos,
      blockHidden: document.getElementById('epilogue-mementos').hidden,
      lines: [...document.querySelectorAll('#epilogue-mementos .epilogue-line')].map((n) => n.textContent),
      sidework: [...document.querySelectorAll('#epilogue-sidework .epilogue-line')].map((n) => n.textContent),
      spoken: document.getElementById('sr-alert').textContent || document.getElementById('sr-live').textContent
    };
  });
  check('without the vouch the ending has no memento line and the block is hidden',
    Array.isArray(bare.mementos) && bare.mementos.length === 0 && bare.blockHidden === true && bare.lines.length === 0,
    { mementos: bare.mementos, blockHidden: bare.blockHidden, lines: bare.lines });
  check('the spoken ending does not mention Wren speaking for the player when no vouch was given',
    typeof bare.spoken === 'string' && bare.spoken.length > 0
      && !/spoke your name|knotted through her ledger/i.test(bare.spoken) && bare.sidework.length === 1,
    { spokenHead: bare.spoken.slice(0, 120), sidework: bare.sidework.length });

  // Holding the cord is not yet a vouch: put the token in the pack and the
  // ending still claims nothing.
  const holding = await page.evaluate(async () => {
    const api = window.amazingAdventure;
    const e = await import('./src/epilogue.js');
    const state = api.getState();
    state.inventory = [...(state.inventory || []), 'lane_favour'];
    return { ids: e.mementoLines(state).map((m) => m.mementoId), flag: state.flags.laneVouched ?? null };
  });
  check('holding the lane cord is not yet a vouch', holding.ids.length === 0 && holding.flag === null, holding);

  // Hand the cord to Wren through the real round-171 path: what the dialogue
  // choice does, on the state the game holds.
  const vouched = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    const before = api.laneVouch.canVouchForYou(state);
    const r = api.laneVouch.wrenVouchesForYou(state);
    return {
      before: before?.ok === true, changed: r?.changed === true, topic: r?.topic ?? null,
      flag: api.getState().flags.laneVouched === true,
      reached: api.laneVouch.vouchReached(api.getState()),
      cordGone: !(api.getState().inventory || []).includes('lane_favour')
    };
  });
  check('the cord is handed to Wren through the round-171 path and the flag is strictly true',
    vouched.before === true && vouched.changed === true && vouched.topic === 'lane_vouched'
      && vouched.flag === true && vouched.reached === true && vouched.cordGone === true,
    vouched);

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
  check('the vouch becomes one memento line in the epilogue object',
    Array.isArray(shown.epId) && shown.epId.length === 1 && shown.epId[0] === 'laneVouched'
      && /Wren/.test(shown.epText) && /lane/.test(shown.epText),
    { epId: shown.epId, epText: shown.epText.slice(0, 80) });
  check('the ending panel shows the vouch memento line in its own visible block',
    reopened.overlay === true && shown.blockHidden === false && shown.lines.length === 1
      && shown.lines[0] === shown.epText && /Wren/.test(shown.lines[0]),
    { overlay: reopened.overlay, blockHidden: shown.blockHidden, lines: shown.lines.map((l) => l.slice(0, 60)) });
  check('the vouch memento is not listed as side work and the panel keeps its branches and chore line',
    shown.sidework.length === 1 && /wick round/i.test(shown.sidework[0]) && !/vouch|Wren/i.test(shown.sidework[0]) && shown.branches === 3,
    { sidework: shown.sidework.map((l) => l.slice(0, 40)), branches: shown.branches });
  const atMemento = shown.spoken.indexOf(shown.epText);
  const atSide = shown.spoken.indexOf('wick round');
  const atCloser = shown.spoken.indexOf('Keepers.');
  check('the spoken ending reads the vouch memento line after the side work and before the closers',
    atMemento > 0 && atSide > 0 && atCloser > atMemento && atSide < atMemento,
    { spokenLen: shown.spoken.length, atSide, atMemento, atCloser });

  // Do the coin and the hitch as well: the mementos must appear in the fixed
  // order the game grew them, coin then hitch then vouch, everywhere.
  const tossed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const r = api.fountainWish.perform();
    return { changed: r?.changed === true, flag: api.getState().flags.fountainWish ?? null };
  });
  check('the coin is spent through the round-287 path',
    tossed.changed === true && tossed.flag === true, tossed);
  const hitched = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const state = api.getState();
    state.inventory = [...(state.inventory || []), 'rope'];
    const r = api.buntingRepair.hitchRope(state, api.buntingRepair.buntingRepairPoint());
    return { changed: r?.changed === true, flag: api.getState().flags.laneBuntingHitched === true };
  });
  check('the rope is hitched through the round-267 path',
    hitched.changed === true && hitched.flag === true, hitched);

  const allOpen = await page.evaluate(async () => {
    document.getElementById('epilogue').hidden = true;
    document.getElementById('ending-open').click();
    await new Promise((r) => requestAnimationFrame(() => r()));
    await new Promise((r) => requestAnimationFrame(() => r()));
    return { overlay: !document.getElementById('epilogue').hidden };
  });
  await sleep(100);
  const all = await page.evaluate(async () => {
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
  const coinAt = all.spoken.indexOf(all.epTexts[0] || '\u0000');
  const buntingAt = all.spoken.indexOf(all.epTexts[1] || '\u0001');
  const vouchAt = all.spoken.indexOf(all.epTexts[2] || '\u0002');
  check('with all three deeds the epilogue object lists coin, hitch, vouch in order',
    Array.isArray(all.epId) && all.epId.length === 3
      && all.epId[0] === 'fountainCoin' && all.epId[1] === 'buntingTaut' && all.epId[2] === 'laneVouched'
      && /coin/i.test(all.epTexts[0] || '') && /bunting/i.test(all.epTexts[1] || '') && /Wren/.test(all.epTexts[2] || ''),
    { epId: all.epId });
  check('the ending panel shows the three memento lines in that order',
    allOpen.overlay === true && all.blockHidden === false && all.lines.length === 3
      && all.lines[0] === all.epTexts[0] && all.lines[1] === all.epTexts[1] && all.lines[2] === all.epTexts[2],
    { blockHidden: all.blockHidden, lines: all.lines.map((l) => l.slice(0, 50)) });
  check('the spoken ending reads all three mementos in order',
    coinAt > 0 && buntingAt > coinAt && vouchAt > buntingAt,
    { spokenLen: all.spoken.length, coinAt, buntingAt, vouchAt });

  await page.screenshot({ path: resolve(pwDir, 'round293-ending-vouch.png') });
  check('screenshot saved (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round293-ending-vouch.png')).size > 1000,
    { bytes: statSync(resolve(pwDir, 'round293-ending-vouch.png')).size });

  // A non-true flag value is never claimed: the vouch memento disappears again
  // while the other two, still strictly true, stay.
  const junkFlag = await page.evaluate(async () => {
    const e = await import('./src/epilogue.js');
    const api = window.amazingAdventure;
    const count = () => e.mementoLines(api.getState()).filter((m) => m.mementoId === 'laneVouched').length;
    api.getState().flags.laneVouched = 'true';
    const a = count();
    api.getState().flags.laneVouched = 1;
    const b = count();
    api.getState().flags.laneVouched = true;
    const c = count();
    delete api.getState().flags.laneVouched;
    const d = count();
    return { a, b, c, d };
  });
  check('a truthy non-true flag value is not claimed as the vouch',
    junkFlag.a === 0 && junkFlag.b === 0 && junkFlag.c === 1 && junkFlag.d === 0, junkFlag);
  check('no page errors during the vouch-memento ending round', pageErrors.length === 0, { pageErrors });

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
  lines.push(`FAIL round 293 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
