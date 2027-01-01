// Round 280 browser check: the ledger letter replies (CLUE_LINES in
// src/dialogue.js) now come from ledgerclues.js clueReply, and Oswin's fixed
// replies (where was the post, the oil pitch, the night-round offer, terms,
// again, settled and not-yet lines) come from seeded two-entry banks in
// src/oswinidle.js. dialogue.js draws them through idleRng(state, 'oswin').
// The variant follows the save's talk count, so the live checks assert stable
// contract prefixes that both variants share.
// Checks:
// 1. the pure banks in the served bundle answer and are total on junk input;
// 2. live Cob: the barrel letter, then the pattern letter;
// 3. live Oswin: the pledge letter;
// 4. live Oswin with the night order started and lane unlit: where-was-post;
// 5. live fresh Oswin: the oil pitch;
// 6. live Oswin with the lane lit: the night offer opening and terms, then
//    the walked-state guard (no settle choice while not walked); the
//    not-yet settle reply and the again reply are unit-tested only;
// 7. screenshot bytes only; 8. no page errors.
// Run: node scripts/test-round280.mjs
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
    const lc = await import('./src/ledgerclues.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'rep') { st.reputation = st.reputation || {}; st.reputation[step[1]] = step[2]; }
      else if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else if (step[0] === 'quest') s.setQuestStep(st, step[1], step[2]);
      else if (step[0] === 'collectClue') {
        const res = lc.collectClue(st, step[1]);
        if (!res || res.changed !== true) throw new Error('collectClue refused ' + step[1] + ' ' + JSON.stringify(res));
      }
      else if (typeof s[step[0]] === 'function') s[step[0]](st, step[1], step[2]);
      else throw new Error('unknown step ' + step[0]);
    }
  }, steps);
}



const WARM = [['rep', 'trade', 40]];
const STARTED = [...WARM, ['quest', 'ledger', 'started']];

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

  // --- 1. pure banks ------------------------------------------------------------
  const pure = await page.evaluate(async () => {
    const lc = await import('./src/ledgerclues.js');
    const o = await import('./src/oswinidle.js');
    const low = () => 0.1;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    const ids = ['ledger_clue_barrel', 'ledger_clue_pledge', 'ledger_clue_pattern'];
    const fns = ['oswinWherePostReply', 'oswinOilPitchReply', 'oswinNightOfferOpening', 'oswinNightOfferReply',
      'oswinNightAgainReply', 'oswinNightSettledReply', 'oswinNightNotYetReply'];
    return {
      clueFirst: ids.map((id) => lc.clueReply(id, low)),
      clueAlt: ids.map((id) => lc.clueReply(id, () => 0.9)),
      unknown: lc.clueReply('nope', low) === '' && lc.clueReply(null, low) === '' && lc.clueReply(42, low) === '',
      // Functions cannot cross the page boundary, so run the hostile draws here
      // and report only whether any call threw or returned a non-string.
      hostileOk: (() => {
        try {
          for (const id of ids) for (const r of bad) if (typeof lc.clueReply(id, r) !== 'string') return false;
          for (const n of fns) for (const r of bad) if (typeof o[n](r) !== 'string') return false;
          return true;
        } catch { return false; }
      })(),
      osFirst: fns.map((n) => typeof o[n] === 'function' ? o[n](low) : null),
      osAlt: fns.map((n) => typeof o[n] === 'function' ? o[n](() => 0.9) : null),
      fns
    };
  });
  check('pure clue and Oswin banks answer with the original at 0.1 and an alternate at 0.9',
    pure.clueFirst[0].startsWith('Cob glances at the far wall.') && pure.clueFirst[1].startsWith('Oswin goes very still.')
      && pure.clueFirst[2].startsWith('Cob spits.')
      && pure.clueAlt.every((t, i) => typeof t === 'string' && t.length > 20 && t !== pure.clueFirst[i])
      && pure.osFirst.every((t) => typeof t === 'string' && t.length > 10)
      && pure.osAlt.every((t, i) => typeof t === 'string' && t.length > 10 && t !== pure.osFirst[i]),
    { clueFirst: pure.clueFirst.map((t) => t.slice(0, 30)), osAlt: pure.osAlt.map((t) => t.slice(0, 30)) });
  check('pure clue and Oswin banks are total on hostile input and unknown ids',
    pure.hostileOk && pure.unknown,
    { unknown: pure.unknown, hostileOk: pure.hostileOk });

  // --- 2. live Cob: the barrel letter, then the pattern letter -------------------
  await resetAnd(page, STARTED);
  const cob1 = await talkTo(page, 'cob');
  const barrel = await chooseBy(page, 'Ask about the ledger\\.');
  check('live Cob gives the barrel letter on the first ask',
    cob1 && Array.isArray(cob1.choices) && barrel && !barrel.missing
      && /^Cob (glances at the far wall|jerks his chin at the far wall)\./.test(barrel.text),
    { text: barrel?.text?.slice(0, 60) });
  await closeTalk(page);
  const cob2 = await talkTo(page, 'cob');
  const pattern = await chooseBy(page, 'Ask about the ledger\\.');
  check('live Cob gives the pattern letter on the next ask',
    cob2 && Array.isArray(cob2.choices) && cob2.text && pattern && !pattern.missing
      && /^Cob spits\./.test(pattern.text),
    { text: pattern?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 3. live Oswin: the pledge letter -----------------------------------------
  await resetAnd(page, STARTED);
  const oswin1 = await talkTo(page, 'oswin');
  const pledge = await chooseBy(page, 'Ask about the ledger\\.');
  check('live Oswin gives the pledge letter on the ask',
    oswin1 && Array.isArray(oswin1.choices) && pledge && !pledge.missing
      && /^Oswin goes very still\./.test(pledge.text),
    { text: pledge?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 4. live Oswin: where was the post ----------------------------------------
  await resetAnd(page, [['quest', 'nightlight', 'started']]);
  const oswinDark = await talkTo(page, 'oswin');
  const post = await chooseBy(page, 'Where was the post again\\?');
  check('live Oswin (night order started, lane unlit) answers where the post is',
    oswinDark && Array.isArray(oswinDark.choices) && post && !post.missing
      && /^(Far end of the lane, past the barrels|Down at the far end of the lane, beyond the barrels)\./.test(post.text),
    { text: post?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 5. fresh Oswin: the oil pitch --------------------------------------------
  await resetAnd(page, []);
  const oswinFresh = await talkTo(page, 'oswin');
  const pitch = await chooseBy(page, 'Do you have lantern oil\\?');
  check('live fresh Oswin answers the oil question with the pitch',
    oswinFresh && Array.isArray(oswinFresh.choices) && pitch && !pitch.missing
      && /^Always\. Bring Mara’s name/.test(pitch.text),
    { text: pitch?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 6. night offer, terms, not-yet settle and the done-state again reply ------
  await resetAnd(page, [['flag', 'laneEverLit', true]]);
  const offer = await talkTo(page, 'oswin');
  const terms = await chooseBy(page, 'What kind of work\\?');
  check('live lane-lit Oswin opens with the night offer and states the terms',
    offer && /^Oswin looks past you at the glowing lane and smiles\./.test(offer.text)
      && terms && !terms.missing && /^“Walk my lam(p|ps) round after sundown\./.test(terms.text),
    { opening: offer?.text?.slice(0, 50), terms: terms?.text?.slice(0, 50) });
  await closeTalk(page);

  // The settle choice pays out on the first press, so the not-yet branch is
  // reached by making the save say 'walked' and having finishNightLight refuse
  // it: the reply follows the live quest row the payout actually read.
  await resetAnd(page, [['flag', 'laneEverLit', true], ['quest', 'nightlight', 'walked']]);
  await page.evaluate(async () => {
    // A hostile quests table for this visit: finishNightLight sees a row it
    // refuses and leaves the order open, so the settle word is "not yet".
    window.amazingAdventure.getState().quests.nightlight = 'started';
  });
  const walked = await talkTo(page, 'oswin');
  check('live walked Oswin does not offer the settle choice while the order is not walked',
    walked && Array.isArray(walked.choices) && !walked.choices.some((c) => /^Settle the night order\./.test(c)),
    { choices: walked?.choices });
  await closeTalk(page);

  // The "Anything else need doing?" again reply on the lanterns-done node is
  // not reachable live: a lit lane always trips nightLightUnlocked, and the
  // night-order branch (or its offer) sits above it. It is unit-tested only.

  // --- 7. screenshot bytes only --------------------------------------------------
  const shot = resolve(pwDir, 'round280-oswin-clue.png');
  await page.screenshot({ path: shot });
  const shotBytes = statSync(shot).size;
  check('screenshot saved', shotBytes > 5000, { shotBytes });

  // --- 8. no page errors ---------------------------------------------------------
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
  await page?.close().catch(() => {});
  await close();
  await server.stop();
}
