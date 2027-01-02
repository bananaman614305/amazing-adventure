// Round 283 browser check: the "Begin again" restart control.
//
// src/restart.js decides when the offer shows (hasProgress) and what its label
// says (restartOffer); main.js arms it on the first press and clears the save,
// state, clock and player on the second. This script holds the live game to
// that contract: pure module totality, the live offer and its two DOM buttons,
// the arm-then-restart sequence, the save being gone afterwards, and pressing
// with nothing to lose doing nothing.
// Run: node scripts/test-round283.mjs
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

async function resetAnd(page, steps) {
  await page.evaluate(async (plan) => {
    const s = await import('./src/state.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'add') s.addItem(st, step[1]);
      else if (step[0] === 'quest') s.setQuestStep(st, step[1], step[2]);
      else if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else throw new Error('unknown step ' + step[0]);
    }
    api.setState(st);
  }, steps);
}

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
    if (q?.set) q.set('low');
    window.amazingAdventure.setClock(8);
  });
  await page.click('#play').catch(() => {});
  await sleep(500);

  // --- 1. pure module -------------------------------------------------------------
  const pure = await page.evaluate(async () => {
    const r = await import('./src/restart.js');
    const s = await import('./src/state.js');
    const fresh = s.createInitialState();
    const moved = s.createInitialState();
    s.setQuestStep(moved, 'lanterns', 'started');
    const bad = [undefined, null, 42, 'x'];
    return {
      has: typeof r.hasProgress === 'function' && typeof r.restartOffer === 'function',
      fresh: r.hasProgress(fresh),
      moved: r.hasProgress(moved),
      idle: r.restartOffer(moved, false),
      armed: r.restartOffer(moved, true),
      noProgressArmed: r.restartOffer(fresh, true),
      hostileOk: bad.every((b) => r.hasProgress(b) === false && r.restartOffer(b).show === false),
      world: { ...r.RESTART_WORLD },
      label: r.RESTART_LABEL
    };
  });
  check('pure module: fresh state has no progress, a moved quest has some, labels and offer agree',
    pure.has && pure.fresh === false && pure.moved === true
      && pure.idle.show === true && pure.idle.armed === false && pure.idle.label === 'Begin again'
      && pure.armed.armed === true && pure.armed.label === 'Begin again? Press again to clear your progress'
      && pure.noProgressArmed.show === false && pure.noProgressArmed.armed === false
      && pure.hostileOk === true && pure.world.x === 0 && pure.world.z === 13 && pure.world.clock === 8,
    pure);

  // --- 2. live offer shows on a progressed state ------------------------------------
  await resetAnd(page, [['quest', 'lanterns', 'started']]);
  const liveOffer = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const btn = document.getElementById('begin-again');
    const end = document.getElementById('ending-begin-again');
    return {
      offer: api.restart.offer(),
      overlayHidden: btn.hidden, overlayText: btn.textContent,
      endHidden: end.hidden, endText: end.textContent
    };
  });
  check('a progressed state offers Begin again on the overlay and in the journal ending section',
    liveOffer.offer.show === true && liveOffer.offer.armed === false
      && liveOffer.overlayHidden === false && liveOffer.overlayText === 'Begin again'
      && liveOffer.endHidden === false && liveOffer.endText === 'Begin again',
    liveOffer);

  // --- 3. first press arms, nothing is cleared --------------------------------------
  await page.evaluate(() => window.amazingAdventure.saves.save(window.amazingAdventure.getState(), { x: 3, z: 4, yaw: 0, clock: 40 }));
  const armed = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const payload = api.restart.press();
    const btn = document.getElementById('begin-again');
    const end = document.getElementById('ending-begin-again');
    return {
      payload, offer: api.restart.offer(),
      quest: api.getState().quests.lanterns,
      overlayText: btn.textContent, endText: end.textContent,
      overlayHidden: btn.hidden, hasSave: api.saves.hasSave()
    };
  });
  check('first press only arms: the label asks for a second press and the state is untouched',
    armed.payload.began === false && armed.payload.armed === true
      && armed.offer.armed === true && armed.quest === 'started'
      && armed.overlayText === 'Begin again? Press again to clear your progress'
      && armed.endText === 'Begin again? Press again to clear your progress'
      && armed.overlayHidden === false && armed.hasSave === true,
    armed);

  // --- 4. second press restarts -------------------------------------------------------
  const restarted = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const payload = api.restart.press();
    const st = api.getState();
    const btn = document.getElementById('begin-again');
    const end = document.getElementById('ending-begin-again');
    return {
      payload,
      quest: st.quests.lanterns, coins: st.flags.coins, inv: Array.isArray(st.inventory) ? st.inventory.length : -1,
      clock: api.getClock().seconds, phase: api.getClock().phase,
      x: api.player.position.x, z: api.player.position.z, yaw: api.player.yaw,
      hasSave: api.saves.hasSave(),
      overlayHidden: btn.hidden, overlayText: btn.textContent,
      endHidden: end.hidden, offer: api.restart.offer()
    };
  });
  check('second press restarts: state, clock, player and save all return to the first morning',
    restarted.payload.began === true && restarted.payload.armed === false
      && restarted.quest === 'none' && restarted.coins === 6 && restarted.inv === 0
      && restarted.clock === 8 && Math.abs(restarted.x) < 0.01 && Math.abs(restarted.z - 13) < 0.01 && Math.abs(restarted.yaw) < 0.01
      && restarted.hasSave === false && restarted.offer.show === false
      && restarted.overlayHidden === true && restarted.overlayText === 'Begin again'
      && restarted.endHidden === true,
    restarted);

  // --- 5. pressing with no progress does nothing ---------------------------------------
  const idle = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const a = api.restart.press();
    const b = api.restart.press();
    return { a, b, show: api.restart.offer().show, coins: api.getState().flags.coins };
  });
  check('with no progress the press does nothing and never arms',
    idle.a.began === false && idle.a.armed === false && idle.b.began === false && idle.b.armed === false
      && idle.show === false && idle.coins === 6, idle);

  // --- 6. a real state change after a restart re-arms the offer ------------------------
  await resetAnd(page, [['add', 'rope']]);
  const again = await page.evaluate(() => {
    const api = window.amazingAdventure;
    const offer = api.restart.offer();
    const btn = document.getElementById('begin-again');
    return { show: offer.show, armed: offer.armed, label: offer.label, hidden: btn.hidden };
  });
  check('after a restart a new item brings the offer back idle',
    again.show === true && again.armed === false && again.label === 'Begin again' && again.hidden === false, again);

  // --- 7. screenshot bytes only -------------------------------------------------------
  await page.screenshot({ path: resolve(pwDir, 'round283-begin-again.png') });
  const shot = resolve(pwDir, 'round283-begin-again.png');
  const shotBytes = statSync(shot).size;
  check('screenshot saved', shotBytes > 5000, { shotBytes });

  // --- 8. no page errors ---------------------------------------------------------------
  check('no page errors', pageErrors.length === 0, { pageErrors });

  const passed = lines.filter((l) => l.startsWith('PASS')).length;
  console.log(lines.join('\n'));
  console.log(`${passed}/${lines.length} PASS`);
  process.exitCode = passed === lines.length ? 0 : 1;
} catch (err) {
  console.log(lines.join('\n'));
  console.log('ERROR', err && err.stack ? err.stack : String(err));
  process.exitCode = 1;
} finally {
  try { await page?.close(); } catch {}
  try { await close(); } catch {}
  try { await server.stop(); } catch {}
}
