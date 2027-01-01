// Round 281 browser check: the refusal shortfall reply (refusalNode in
// src/dialogue.js) now comes from src/refusal.js refusalShortfallReply, and
// the work-board outcome lines and Halden's toll prompt come from the new
// pure module src/joblines.js (jobDoneReply, tollPromptLine). Each bank has
// the original literal as its first entry and a same-facts alternate second;
// dialogue.js draws through idleRng(state, npcId), so the live checks accept
// either variant of the expected bank and reject the other bank's wording.
// Checks:
// 1. pure banks in the served bundle: original at 0.1, exact alternate at 0.9;
// 2. pure banks are total on hostile rng and unknown ids (computed in-page);
// 3. live Oswin, hostile Market standing: refusal node, deep reply;
// 4. live Oswin, cold Market standing: refusal node, shallow reply;
// 5. live Halden, hostile Watch standing: refusal node, shallow reply;
// 6. live refusal path -> Show me the work. -> finish the sweep job: the
//    outcome line is one of the sweep bank's two variants;
// 7. screenshot bytes only; 8. no page errors.
// Run: node scripts/test-round281.mjs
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
    const r = await import('./src/refusal.js');
    const j = await import('./src/joblines.js');
    const low = () => 0.1;
    const high = () => 0.9;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    const has = typeof r.refusalShortfallReply === 'function' && typeof j.jobDoneReply === 'function' && typeof j.tollPromptLine === 'function';
    if (!has) return { has: false };
    return {
      has: true,
      pairs: {
        deep: [r.refusalShortfallReply(2, low), r.refusalShortfallReply(2, high)],
        shallow: [r.refusalShortfallReply(1, low), r.refusalShortfallReply(1, high)],
        sweep: [j.jobDoneReply('sweep', low), j.jobDoneReply('sweep', high)],
        carry: [j.jobDoneReply('carry', low), j.jobDoneReply('carry', high)],
        drill: [j.jobDoneReply('drill', low), j.jobDoneReply('drill', high)],
        other: [j.jobDoneReply('other', low), j.jobDoneReply('other', high)],
        toll: [j.tollPromptLine(4, () => 0), j.tollPromptLine(4, () => 0.6)]
      },
      // Functions cannot cross the page boundary, so run the hostile draws in
      // the page and report only whether any call threw or returned junk.
      hostileOk: (() => {
        try {
          for (const sf of [2, 1, 0, NaN, Infinity, null, '2']) for (const b of bad) {
            const t = r.refusalShortfallReply(sf, b);
            if (typeof t !== 'string' || t.length < 20) return false;
          }
          for (const id of ['sweep', 'carry', 'drill', 'nope', null, undefined, 42]) for (const b of bad) {
            const t = j.jobDoneReply(id, b);
            if (typeof t !== 'string' || t.length < 10) return false;
          }
          for (const cost of [4, 0, NaN, null, 'x']) for (const b of bad) {
            const t = j.tollPromptLine(cost, b);
            if (typeof t !== 'string' || /NaN|undefined/.test(t)) return false;
          }
          return true;
        } catch { return false; }
      })()
    };
  });
  const P = pure.pairs || {};
  const pairOk = (p) => Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string' && p[0].length > 10 && p[0] !== p[1];
  check('pure banks answer with the original at 0.1 and a different alternate at 0.9',
    pure.has && pairOk(P.deep) && pairOk(P.shallow) && pairOk(P.sweep) && pairOk(P.carry)
      && pairOk(P.drill) && pairOk(P.other) && pairOk(P.toll)
      && P.deep[0].startsWith('Do something for the people I answer to.')
      && P.shallow[0].startsWith('One good turn. Help someone I trust')
      && P.sweep[0].startsWith('You sweep the steps')
      && P.carry[0].startsWith('You haul crates')
      && P.drill[0].startsWith('Halden puts you through the paces twice.')
      && P.other[0] === 'You work until the job is done.'
      && P.toll[0] === 'The toll. 4 coins, or a good reason why not.',
    { deep0: P.deep?.[0]?.slice(0, 40), toll: P.toll });
  check('pure banks are total on hostile input and unknown ids',
    pure.has && pure.hostileOk === true, { has: pure.has, hostileOk: pure.hostileOk });

  // --- 3. live Oswin, hostile standing: deep reply ---------------------------------
  await resetAnd(page, [['rep', 'trade', -70]]);
  const deep = await talkTo(page, 'oswin');
  const deepReply = await chooseBy(page, '^What would change your mind\\?');
  check('live hostile Oswin refuses and gives the deep shortfall reply',
    deep && Array.isArray(deep.choices) && /Market will not deal with you at all/.test(deep.text)
      && deepReply && !deepReply.missing && [P.deep[0], P.deep[1]].includes(deepReply.text),
    { first: deep?.text?.slice(0, 60), reply: deepReply?.text?.slice(0, 50) });

  // --- 4. live Oswin, cold standing: shallow reply --------------------------------
  await resetAnd(page, [['rep', 'trade', -40]]);
  const shallow = await talkTo(page, 'oswin');
  const shallowReply = await chooseBy(page, '^What would change your mind\\?');
  check('live cold Oswin refuses and gives the shallow shortfall reply',
    shallow && Array.isArray(shallow.choices) && /Market are wary of you/.test(shallow.text)
      && shallowReply && !shallowReply.missing && [P.shallow[0], P.shallow[1]].includes(shallowReply.text),
    { first: shallow?.text?.slice(0, 60), reply: shallowReply?.text?.slice(0, 50) });

  // --- 5. live Halden, hostile Watch standing: shallow reply ----------------------
  await resetAnd(page, [['rep', 'watch', -70]]);
  const halden = await talkTo(page, 'halden');
  const haldenReply = await chooseBy(page, '^What would change your mind\\?');
  check('live hostile Halden refuses and gives the shallow shortfall reply',
    halden && Array.isArray(halden.choices) && /Watch are wary of you/.test(halden.text)
      && haldenReply && !haldenReply.missing && [P.shallow[0], P.shallow[1]].includes(haldenReply.text),
    { first: halden?.text?.slice(0, 60), reply: haldenReply?.text?.slice(0, 50) });

  // --- 6. live sweep job outcome on the refusal path ------------------------------
  await resetAnd(page, [['rep', 'trade', -40]]);
  await talkTo(page, 'oswin');
  await chooseBy(page, '^What would change your mind\\?');
  const work = await chooseBy(page, '^Show me the work\\.$');
  const sweepPick = await chooseBy(page, '^Sweep the fountain steps');
  check('live refused player can sweep Mara\'s steps and gets one of the sweep bank lines',
    work && !work.missing && sweepPick && !sweepPick.missing
      && [P.sweep[0], P.sweep[1]].includes(sweepPick.text),
    { choices: work?.choices?.slice(0, 3), text: sweepPick?.text?.slice(0, 60) });

  // --- 7. screenshot bytes only ---------------------------------------------------
  await page.screenshot({ path: resolve(pwDir, 'round281-refusal.png') });
  const shot = resolve(pwDir, 'round281-refusal.png');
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
