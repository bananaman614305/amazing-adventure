// Round 282 browser check: the refusal flavour lines for Oswin and Halden
// (oswinRefusalFlavour in src/oswinidle.js, haldenRefusalFlavour in
// src/haldenidle.js) and the default work-menu intro (workMenuIntro in
// src/joblines.js) now come from seeded two-entry banks; first entry is the
// original literal. dialogue.js draws through idleRng(state, npcId).
// Checks: pure banks original/alternate and hostile totality; live hostile
// Oswin refusal flavour; live hostile Halden refusal flavour; live refused
// player's work menu intro; screenshot bytes; no page errors.
// Run: node scripts/test-round282.mjs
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

async function talkTo(page, id) {
  await closeTalk(page);
  const placed = await page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const npc = api.npcs.find((n) => n.id === npcId);
    if (!npc) return false;
    api.player.placeAt(npc.group.position.x, npc.group.position.z + 1.7, 0, -0.05);
    return true;
  }, id);
  if (!placed) return null;
  await sleep(350);
  await closeTalk(page);
  return page.evaluate((npcId) => {
    const api = window.amazingAdventure;
    const entry = api.interactables().find((e) => e.kind === 'npc' && e.npc && e.npc.id === npcId);
    if (!entry) return null;
    entry.run();
    return api.getDialogue();
  }, id);
}

async function closeTalk(page) {
  if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
    await page.keyboard.press('Escape');
    await sleep(250);
  }
}

async function chooseBy(page, pattern) {
  return page.evaluate((src) => {
    const api = window.amazingAdventure;
    const d = api.getDialogue();
    if (!d) return null;
    const re = new RegExp(src);
    const index = d.choices.findIndex((label) => re.test(label));
    if (index < 0) return { missing: true, choices: d.choices };
    api.choose(index);
    return api.getDialogue();
  }, pattern);
}

async function resetAnd(page, steps) {
  await page.evaluate(async (plan) => {
    const s = await import('./src/state.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'rep') { st.reputation = st.reputation || {}; st.reputation[step[1]] = step[2]; }
      else if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else if (step[0] === 'quest') s.setQuestStep(st, step[1], step[2]);
      else if (typeof s[step[0]] === 'function') s[step[0]](st, step[1], step[2]);
      else throw new Error('unknown step ' + step[0]);
    }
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

  // --- 1 & 2. pure banks ----------------------------------------------------------
  const pure = await page.evaluate(async () => {
    const o = await import('./src/oswinidle.js');
    const h = await import('./src/haldenidle.js');
    const j = await import('./src/joblines.js');
    const low = () => 0.1;
    const high = () => 0.9;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    const fns = { os: o.oswinRefusalFlavour, ha: h.haldenRefusalFlavour, wi: j.workMenuIntro };
    if (!fns.os || !fns.ha || !fns.wi) return { has: false };
    return {
      has: true,
      pairs: { os: [fns.os(low), fns.os(high)], ha: [fns.ha(low), fns.ha(high)], wi: [fns.wi(low), fns.wi(high)] },
      hostileOk: (() => {
        try {
          for (const fn of Object.values(fns)) for (const b of bad) {
            const t = fn(b);
            if (typeof t !== 'string' || t.length < 10 || /NaN|undefined/.test(t)) return false;
          }
          return true;
        } catch { return false; }
      })()
    };
  });
  const P = pure.pairs || {};
  const pairOk = (p) => Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string' && p[0].length > 10 && p[0] !== p[1];
  check('pure banks answer with the original at 0.1 and a different alternate at 0.9',
    pure.has && pairOk(P.os) && pairOk(P.ha) && pairOk(P.wi)
      && P.os[0].startsWith('Oswin looks up, recognises you, and goes back to folding cloth.')
      && P.ha[0].startsWith('Halden plants his spear and does not move aside.')
      && P.wi[0] === '“Work is work. Pick something.”',
    { os: P.os, ha: P.ha, wi: P.wi });
  check('pure banks are total on hostile input', pure.has && pure.hostileOk === true, { has: pure.has, hostileOk: pure.hostileOk });

  // --- 3. live hostile Oswin refusal flavour --------------------------------------
  await resetAnd(page, [['rep', 'trade', -70]]);
  const oswin = await talkTo(page, 'oswin');
  check('live hostile Oswin refuses with one of the Oswin flavour variants',
    oswin && Array.isArray(oswin.choices) && [P.os[0], P.os[1]].some((f) => oswin.text.startsWith(f + ' The Market will not deal with you at all.')),
    { first: oswin?.text?.slice(0, 70) });
  await closeTalk(page);

  // --- 4. live hostile Halden refusal flavour -------------------------------------
  await resetAnd(page, [['rep', 'watch', -70]]);
  const halden = await talkTo(page, 'halden');
  check('live hostile Halden refuses with one of the Halden flavour variants',
    halden && Array.isArray(halden.choices) && [P.ha[0], P.ha[1]].some((f) => halden.text.startsWith(f + ' The Watch are wary of you.')),
    { first: halden?.text?.slice(0, 70) });
  await closeTalk(page);

  // --- 5. live refused player's work menu intro -----------------------------------
  await resetAnd(page, [['rep', 'trade', -40]]);
  await talkTo(page, 'oswin');
  await chooseBy(page, '^What would change your mind\\?');
  const work = await chooseBy(page, '^Show me the work\\.$');
  check('live refused player opens the work menu on one of the default intro variants',
    work && !work.missing && [P.wi[0], P.wi[1]].includes(work.text),
    { text: work?.text });

  // --- 7. screenshot bytes only ---------------------------------------------------
  await page.screenshot({ path: resolve(pwDir, 'round282-refusal.png') });
  const shot = resolve(pwDir, 'round282-refusal.png');
  const shotBytes = statSync(shot).size;
  check('screenshot saved', shotBytes > 5000, { shotBytes });

  // --- 8. no page errors ----------------------------------------------------------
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
