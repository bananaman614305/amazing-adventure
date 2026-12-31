// Round 267 browser check: Oswin's rope finally has a use -- stringing the
// lane's middle bunting strand taut.
// src/buntingrepair.js is the pure rule (standing under the bunting-mid strand,
// carrying the rope, not yet done); main.js offers the interactable, runs the
// repair and calls world.setBuntingHitch(true); world.js re-hangs the middle
// strand's rope and pennants taut and syncPickups re-applies the saved flag.
// Checks: 1. the pure rule in the served bundle; 2. standing under the strand
// with the rope offers a 'bunting' interactable labelled with the hint; 3. the
// real interact spends the rope, sets the flag, speaks the line and leaves the
// clock, coins and standing alone; 4. the middle strand's rope and flags moved
// from sagged to taut in the scene while the other strands did not move;
// 5. a second interact and a bare-handed visit offer nothing; 6. the saved flag
// re-applies the taut geometry after a state reload; 7. screenshot bytes only;
// 8. no page errors. Run: node scripts/test-round267.mjs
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

// Reads the middle strand's rope and pennant heights straight off the scene.
async function strandGeometry() {
  return page.evaluate(() => {
    const a = window.amazingAdventure;
    const out = { ropeY: null, flagYs: [], otherStrandY: [] };
    a.scene.traverse((m) => {
      if (m.name === 'BuntingFlag') {
        const z = Math.round(m.position.z * 10) / 10;
        if (z === -21.6) out.flagYs.push(Math.round(m.position.y * 1000) / 1000);
        else out.otherStrandY.push(Math.round(m.position.y * 1000) / 1000);
      }
      if (m.material && m.material.name === 'LaneRope') {
        const z = Math.round(m.position.z * 10) / 10;
        if (z === -21.6) out.ropeY = Math.round(m.position.y * 1000) / 1000;
      }
    });
    out.flagYs.sort((x, y) => x - y);
    out.otherStrandY.sort((x, y) => x - y);
    return out;
  });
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
  });
  await page.click('#play').catch(() => {});
  await sleep(400);

  // --- 1. the pure rule in the served bundle --------------------------------------
  const rule = await page.evaluate(async () => {
    const br = await import('./src/buntingrepair.js');
    const st = await import('./src/state.js');
    const fresh = st.createInitialState();
    const point = br.buntingRepairPoint();
    const at = br.buntingRepairAt({ x: point.x, z: point.z });
    const bare = br.canHitchRope(fresh, point);
    fresh.inventory.push('rope');
    const ready = br.canHitchRope(fresh, point);
    const hint = br.buntingRepairHint(fresh, point);
    const r = br.hitchRope(fresh, point);
    return {
      point, at: Boolean(at),
      bare, ready, hint, r,
      ropeGone: !st.hasItem(fresh, 'rope'),
      done: br.buntingRepairDone(fresh),
      again: br.canHitchRope(fresh, point).reason,
      far: br.canHitchRope(fresh, { x: 0, z: 13 }).reason,
      junk: br.hitchRope(null, null).changed === false && br.buntingRepairAt({ x: NaN, z: 0 }) === null
    };
  });
  check('the pure rule: no rope refuses, rope hitches once and is spent, then refuses as already taut',
    rule.point && rule.at && rule.bare.ok === false && rule.bare.reason === 'You have no rope to string with.'
      && rule.ready.ok === true && rule.hint === 'string a fresh rope across the bunting'
      && rule.r.changed === true && rule.r.message === 'You string Oswin’s rope taut across the lane and knot it at both ends. The bunting hangs square for the first time in an age.'
      && rule.ropeGone && rule.done && rule.again === 'The bunting already hangs taut.'
      && rule.far === 'There is nothing here to mend.' && rule.junk, rule);

  // --- 2. the strand is sagged before the repair ----------------------------------
  const sagged = await strandGeometry();
  check('before the repair the middle strand sags: its rope sits below its flags\' springing line',
    sagged.ropeY !== null && sagged.ropeY < 2.64 && sagged.flagYs.length > 0 && sagged.flagYs[0] < 2.53,
    { ropeY: sagged.ropeY, lowestFlag: sagged.flagYs[0], flags: sagged.flagYs.length });

  // --- 3. the real interaction: grant the rope, stand under the strand ------------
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
  const offered = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.touch.refresh();
    const list = a.interactables();
    const nearest = list[0] || null;
    const bunting = list.find((entry) => entry.kind === 'bunting') || null;
    return {
      nearestKind: nearest?.kind ?? null,
      buntingLabel: bunting?.label ?? null,
      hint: a.buntingRepair.hint(),
      label: a.touch.refresh()
    };
  });
  check('standing under the strand with the rope offers a bunting interactable and a Tie button',
    area === 'lane' && offered.nearestKind === 'bunting'
      && offered.buntingLabel === 'string a fresh rope across the bunting'
      && offered.hint === 'string a fresh rope across the bunting'
      && offered.label === 'Tie', offered);

  const hitched = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const before = a.getState();
    const snap = {
      clock: a.getClock().seconds,
      coins: Number(before.flags.coins) || 0,
      trade: before.reputation.trade,
      keepers: before.reputation.keepers,
      watch: before.reputation.watch
    };
    const ran = a.touch.interact();
    const after = a.getState();
    return {
      ran, snap,
      ropeGone: !(after.inventory || []).includes('rope'),
      flag: after.flags.laneBuntingHitched === true,
      clock: a.getClock().seconds,
      coins: Number(after.flags.coins) || 0,
      trade: after.reputation.trade,
      keepers: after.reputation.keepers,
      watch: after.reputation.watch,
      live: a.srLiveText()
    };
  });
  // The hint sentence is queued ahead of the repair's own line, so drain the
  // live region until the repair speaks (or give up).
  let spoke = false;
  {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline) {
      const live = await page.evaluate(() => window.amazingAdventure.srLiveText());
      if (String(live || '').includes('bunting hangs square')) { spoke = true; break; }
      await sleep(200);
    }
  }
  check('interact() spends the rope, sets the flag, speaks the line and moves no clock, coins or standing',
    hitched.ran === true && hitched.ropeGone && hitched.flag && spoke
      && hitched.clock === hitched.snap.clock
      && hitched.coins === hitched.snap.coins
      && hitched.trade === hitched.snap.trade && hitched.keepers === hitched.snap.keepers && hitched.watch === hitched.snap.watch,
    hitched);

  // --- 4. the world shows it: the middle strand is taut, the others unmoved --------
  await sleep(150);
  const taut = await strandGeometry();
  const othersSame = JSON.stringify(taut.otherStrandY) === JSON.stringify(sagged.otherStrandY);
  const allTaut = taut.flagYs.length === sagged.flagYs.length && taut.flagYs.every((y) => Math.abs(y - 2.53) < 0.001);
  check('after the repair the middle rope and every pennant hang at the springing line and the other strands did not move',
    Math.abs(taut.ropeY - 2.64) < 0.001 && allTaut && othersSame,
    { ropeY: taut.ropeY, flagYs: taut.flagYs, othersSame });

  // --- 5. nothing left to do: no bunting interactable, still no rope ---------------
  const after = await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.touch.refresh();
    const list = a.interactables();
    const s = a.getState();
    return {
      bunting: list.some((entry) => entry.kind === 'bunting'),
      kinds: list.map((entry) => entry.kind),
      hint: a.buntingRepair.hint(),
      ropeGone: !(s.inventory || []).includes('rope'),
      flag: s.flags.laneBuntingHitched === true
    };
  });
  check('a second visit offers no bunting interactable and the state did not change',
    after.bunting === false && after.hint === '' && after.ropeGone && after.flag, after);

  // --- 6. the saved flag re-applies after a state reload --------------------------
  const reload = await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    a.setState({ ...s, flags: { ...s.flags, laneBuntingHitched: false } });
    return a.buntingRepair.buntingRepairDone(a.getState());
  });
  await sleep(200);
  const offGeom = await strandGeometry();
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    const s = a.getState();
    a.setState({ ...s, flags: { ...s.flags, laneBuntingHitched: true } });
  });
  await sleep(200);
  const onGeom = await strandGeometry();
  check('syncPickups re-applies the strand from the saved flag: false sags it, true makes it taut again',
    reload === false
      && Math.abs(offGeom.ropeY - sagged.ropeY) < 0.001
      && offGeom.flagYs.every((y, i) => Math.abs(y - sagged.flagYs[i]) < 0.001)
      && Math.abs(onGeom.ropeY - 2.64) < 0.001
      && onGeom.flagYs.every((y) => Math.abs(y - 2.53) < 0.001),
    { offRope: offGeom.ropeY, onRope: onGeom.ropeY });

  // --- 7/8. screenshot (byte size only) and page errors ---------------------------
  await page.evaluate(() => {
    const a = window.amazingAdventure;
    a.player.placeAt(9.5, -20.2, 0, -0.5);
  });
  await sleep(250);
  const shot = resolve(pwDir, 'round267-bunting-taut.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round267-bunting-taut.png', bytes });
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
