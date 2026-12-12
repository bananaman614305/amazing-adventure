// Round 198 browser check: Wren does not claim a lane she has never seen lit.
//
// Wren's idle opening for a player carrying `keeper_promise` said "The lane
// lanterns are burning steady tonight". The promise comes from Mara's plaza
// lantern quest, and the lane is lit by a separate errand that sets the
// `laneEverLit` flag, so a player holding the promise who never walked that
// errand was told the opposite of the scene. This is the same truthfulness
// class as rounds 196 and 197: the dialogue must not describe a world state
// the flags do not hold. src/wrenidle.js now splits the keeper opener by
// `laneEverLit`; this script drives the real booted page to prove both halves:
//
//   1. The module contract on the live page: promise + flag claims a lit lane;
//      promise alone mentions the lane without claiming a light; the two
//      openings differ for the same seed; the lane-lanterns reply still reads
//      the flag.
//   2. The live wiring: Wren's idle tail, reached through DIALOGUE.wren.talk
//      with her quest gates closed, tells a dark-lane promise holder the truth,
//      and the same state with `laneEverLit` set opens on a lit lane.
//   3. The save used for the probe is restored, so the check leaves no state.
//
// Run: node scripts/test-round198.mjs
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
  await sleep(600);

  // --- 1. the module's own contract on the live page ---------------------
  //
  // This is the same import DIALOGUE.wren.talk makes, so the check holds the
  // rule the game runs, not a copy of it. The same seed is used for both
  // states so the only difference between the two openings is the lane flag.
  const contract = await page.evaluate(async () => {
    const { wrenIdle } = await import('./src/wrenidle.js');
    const { createInitialState } = await import('./src/state.js');
    // The repo's seeded PRNG, copied so the evaluated page owns its generator.
    const mulberry32 = (seed) => {
      let a = seed >>> 0;
      return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    const litState = () => {
      const s = createInitialState();
      s.inventory.push('keeper_promise');
      s.flags.laneEverLit = true;
      return s;
    };
    const darkState = () => {
      const s = createInitialState();
      s.inventory.push('keeper_promise');
      return s;
    };
    const lit = wrenIdle(litState(), mulberry32(0x5eed)).node;
    const dark = wrenIdle(darkState(), mulberry32(0x5eed)).node;
    const laneOf = (node) => node.choices.find((c) => c.topic === 'lane_lanterns').reply;
    return {
      litText: lit.text,
      darkText: dark.text,
      litReply: laneOf(lit),
      darkReply: laneOf(dark)
    };
  });
  check('a lit lane is claimed as lit when the flag is set',
    /burning|steady light/i.test(contract.litText) && /lane|lantern/i.test(contract.litText),
    { text: contract.litText });
  check('the promise opening does not claim a lane that was never lit',
    /lane|lantern/i.test(contract.darkText)
      && !/burning|steady light|lit again/i.test(contract.darkText),
    { text: contract.darkText });
  check('the lit and dark openings differ for the same seed',
    contract.litText !== contract.darkText,
    { lit: contract.litText, dark: contract.darkText });
  check('the lane-lanterns reply still reads laneEverLit',
    /accounted for|walked the round/i.test(contract.litReply) && /dark|until someone/i.test(contract.darkReply),
    { lit: contract.litReply, dark: contract.darkReply });

  // --- 2. the live wiring through Wren's own talk ------------------------
  //
  // Close both quests that gated her talk so it falls through to the idle tail
  // (round 188's script does the same). The probe starts from a saved copy of
  // the fields it changes and restores them afterwards, so the booted save the
  // following checks use is untouched.
  const wiring = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { DIALOGUE } = await import('./src/dialogue.js');
    const s = a.getState();
    const saved = {
      quests: s.quests,
      inventory: s.inventory,
      flags: s.flags,
      memory: s.memory
    };
    s.quests = { ...s.quests, ledger: 'done', arrears: 'done' };
    s.inventory = [...(s.inventory || []), 'keeper_promise'];
    s.flags = { ...(s.flags || {}) };
    delete s.flags.laneEverLit;
    if (s.memory) delete s.memory.wren;
    const dark = DIALOGUE.wren.talk(s).text;
    s.flags.laneEverLit = true;
    if (s.memory) delete s.memory.wren;
    const lit = DIALOGUE.wren.talk(s).text;
    s.quests = saved.quests;
    s.inventory = saved.inventory;
    s.flags = saved.flags;
    s.memory = saved.memory;
    return { dark, lit };
  });
  check('Wren’s live idle tail speaks the dark-lane truth',
    /lane|lantern/i.test(wiring.dark) && !/burning|steady light|lit again/i.test(wiring.dark),
    { text: wiring.dark });
  check('the same visit with laneEverLit opens on a lit lane',
    /burning|steady light/i.test(wiring.lit),
    { text: wiring.lit });

  await page.screenshot({ path: resolve(pwDir, 'round198-wren-lane-truth.png') });
  check('screenshot saved at the Wren idle close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round198-wren-lane-truth.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round198-wren-lane-truth.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 198 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
