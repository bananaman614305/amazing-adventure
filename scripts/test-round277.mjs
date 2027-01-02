// Round 277 browser check: Halden's and Sable's hand-built reply wording in
// src/dialogue.js now comes from seeded two-entry banks in src/haldenidle.js
// and src/sableidle.js. The variant depends on the save's talk count, so the
// live checks assert the contract phrases rather than one fixed variant.
// Checks:
// 1. the pure banks in the served bundle read the original at rng 0.1,
//    alternate at 0.9, and are total on hostile input;
// 2. live fresh Halden offers the key errand and speaks the lost-key line and
//    the crates answer;
// 3. live started Halden opens on the "any luck" line and answers why not;
// 4. live found Halden with the key asks for it and replies on return;
// 5. live Halden offers the tally and the toll after the key is returned;
// 6. live fresh Sable answers the terrace, drawing, four-maps and people
//    questions;
// 7. live Sable after the terrace offers the fourth map errand and speaks the
//    started line, and after starting names the owed readings;
// 8. screenshot bytes only; 9. no page errors.
// Run: node scripts/test-round277.mjs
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
    const t = await import('./src/terrace.js');
    const fm = await import('./src/fourthmap.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else if (step[0] === 'rep') { st.reputation = st.reputation || {}; st.reputation[step[1]] = step[2]; }
      else if (step[0] === 'terrace') t.visitTerrace(st);
      else if (step[0] === 'fm') fm[step[1]](st);
      else if (step[0] === 'pickUpKey') s.pickUpKey(st);
      else if (typeof s[step[0]] === 'function') s[step[0]](st, step[1]);
      else throw new Error('unknown step ' + step[0]);
    }
  }, steps);
}

const KEY_STARTED = [['startKey']];
const KEY_FOUND = [['startKey'], ['pickUpKey']];
const KEY_DONE = [['startKey'], ['pickUpKey'], ['returnKey']];
const TERRACE = [['terrace']];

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

  // --- 1. pure banks --------------------------------------------------------------
  const pure = await page.evaluate(async () => {
    const hi = await import('./src/haldenidle.js');
    const si = await import('./src/sableidle.js');
    const first = () => 0.1;
    const high = () => 0.9;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    const halden = [hi.haldenKeyFoundOpening, hi.haldenKeyReturnedReply, hi.haldenKeyWorthReply,
      hi.haldenKeyStartedOpening, hi.haldenWhyNotSearchReply, hi.haldenKeyLostReply, hi.haldenKeyCratesReply,
      hi.haldenPlazaReply, hi.haldenNoOtherKeyReply, hi.haldenTallyOfferReply, hi.haldenTallyStartedReply,
      hi.haldenTallyWalkedDoneReply, hi.haldenTallyWalkedNotYetReply, hi.haldenTollPitch,
      hi.haldenTollCollectedReply, hi.haldenTollWaivedFavourReply, hi.haldenTollWaivedNoFavourReply,
      hi.haldenTollSettledReply, hi.haldenTollWaiveReply];
    const sable = [si.sableMapsOfferOpening, si.sableMapsStartedReply, si.sableMapsDoneReply,
      si.sableMapsNotYetReply, si.sableMapsAllInReply, si.sableMapsProgressReply, si.sableTerraceReply,
      si.sableDrawingReply, si.sableWhyFourMapsReply, si.sableWhereSeeAllReply, si.sableFavouriteHourReply,
      si.sablePeopleReply];
    return {
      haldenFirst: halden.map((fn) => fn(first)),
      haldenAlt: halden.map((fn) => fn(high)),
      sableFirst: sable.map((fn) => fn(first)),
      sableAlt: sable.map((fn) => fn(high)),
      owedFirst: si.sableMapsOwedReply(['day', 'dusk', 'night'], first),
      owedAlt: si.sableMapsOwedReply(['day', 'dusk', 'night'], high),
      owedBad: si.sableMapsOwedReply(null, first),
      hostile: [
        ...halden.flatMap((fn) => bad.map((b) => fn(b))),
        ...sable.flatMap((fn) => bad.map((b) => fn(b)))
      ]
    };
  });
  check('pure: Halden banks have the original first variant and a distinct alternate',
    pure.haldenFirst[0] === 'That is my key. Where — never mind. Hand it here.'
      && pure.haldenFirst[3] === 'Any luck? I dropped it this morning, on my rounds. South-east, by the crates.'
      && pure.haldenFirst[13].startsWith('Oswin has not paid the gate toll in three weeks.')
      && pure.haldenFirst.every((t, i) => typeof t === 'string' && t.length > 0 && t !== pure.haldenAlt[i]),
    { count: pure.haldenFirst.length, first0: pure.haldenFirst[0] });
  check('pure: Sable banks have the original first variant and a distinct alternate',
    pure.sableFirst[0].startsWith('Sable sets her pen down.')
      && pure.sableFirst[10] === 'Dusk. Always dusk. Everything goes gold for about a minute and then it is over.'
      && pure.sableFirst.every((t, i) => typeof t === 'string' && t.length > 0 && t !== pure.sableAlt[i])
      && pure.owedFirst === '“You still owe me the day, dusk and night readings. Watch it from the terrace and bring it back.”'
      && pure.owedAlt.includes('day, dusk and night') && /all four readings|owe/.test(pure.owedBad),
    { count: pure.sableFirst.length, owedFirst: pure.owedFirst, owedAlt: pure.owedAlt, owedBad: pure.owedBad });
  check('pure: every Halden and Sable bank is total on hostile input',
    pure.hostile.every((t) => typeof t === 'string' && t.length > 0 && !/NaN|undefined|null/.test(t)),
    { count: pure.hostile.length });

  // --- 2. live fresh Halden ---------------------------------------------------------
  await resetAnd(page, []);
  const hFresh = await talkTo(page, 'halden');
  const hPlaza = await chooseBy(page, 'Tell me about the plaza\\.');
  await closeTalk(page);
  await talkTo(page, 'halden');
  const hLost = await chooseBy(page, 'You look like you lost something\\.');
  const hCrates = hLost && !hLost.missing ? await chooseBy(page, 'Have you checked by the crates\\?') : null;
  check('live fresh Halden speaks the lost-key line, the crates answer and the plaza line',
    hFresh && hFresh.choices.includes('You look like you lost something.')
      && hPlaza && !hPlaza.missing && /^Walls are for keeping the weather out\. Mostly\./.test(hPlaza.text)
      && hLost && !hLost.missing && /^The brass gate key\. Dropped it somewhere on my rounds this morning\. Find it/.test(hLost.text)
      && hCrates && !hCrates.missing && /^South-east(, by the crates\.| crates\.) That is the last place/.test(hCrates.text),
    { hLost: hLost?.text?.slice(0, 70), hCrates: hCrates?.text, hPlaza: hPlaza?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 3. live started Halden -------------------------------------------------------
  await resetAnd(page, KEY_STARTED);
  const hStarted = await talkTo(page, 'halden');
  const hWhy = await chooseBy(page, 'Why not search yourself\\?');
  check('live started Halden opens on the key-started line and answers why not',
    hStarted && /^Any luck\? I dropped it this morning, on my rounds\. South-east/.test(hStarted.text)
      && hWhy && !hWhy.missing && /^Because I am standing here guarding\. That is the whole job/.test(hWhy.text),
    { started: hStarted?.text?.slice(0, 70), why: hWhy?.text });
  await closeTalk(page);

  // --- 4. live found Halden with the key --------------------------------------------
  await resetAnd(page, KEY_FOUND);
  const hFound = await talkTo(page, 'halden');
  const hWorth = await chooseBy(page, 'What is it worth to you\\?');
  check('live found Halden with the key asks for it and replies on the worth question',
    hFound && /^That is my key\. Where — (never|no, never) mind\. Hand it here\./.test(hFound.text)
      && hWorth && !hWorth.missing && /^A guard’s goodwill\. Which is worth more than it sounds/.test(hWorth.text),
    { found: hFound?.text, worth: hWorth?.text });
  await closeTalk(page);

  // --- 5. live done Halden: tally and toll ------------------------------------------
  await resetAnd(page, KEY_DONE);
  const hDone = await talkTo(page, 'halden');
  const hTally = await chooseBy(page, 'Anything else need doing\\?');
  const hToll = await (async () => { await closeTalk(page); await talkTo(page, 'halden'); return chooseBy(page, 'Ask about the gate toll\\.'); })();
  check('live done Halden offers the tally and the toll pitch',
    hDone && hDone.choices.includes('Anything else need doing?')
      && hTally && !hTally.missing && hTally.text.startsWith('“The open gate wants a count.')
      && hToll && !hToll.missing && /^Oswin has not paid the gate toll in three weeks\./.test(hToll.text),
    { tally: hTally?.text?.slice(0, 60), toll: hToll?.text?.slice(0, 60) });
  await closeTalk(page);

  // --- 6. live fresh Sable ----------------------------------------------------------
  await resetAnd(page, []);
  const sFresh = await talkTo(page, 'sable');
  const sFour = await chooseBy(page, 'Why four maps\\?');
  const sAll = sFour && !sFour.missing ? await chooseBy(page, 'Where can I see all of it at once\\?') : null;
  const sPeople = await (async () => { await closeTalk(page); await talkTo(page, 'sable'); return chooseBy(page, 'What do you know about the people here\\?'); })();
  await closeTalk(page);
  // The terrace and drawing questions hang off the node Sable uses once she
  // has a note to tell (a quest she knows about), so check them there.
  await resetAnd(page, KEY_STARTED);
  await talkTo(page, 'sable');
  const sTerrace = await chooseBy(page, 'How do I get up on the terrace\\?');
  await closeTalk(page);
  await talkTo(page, 'sable');
  const sDraw = await chooseBy(page, 'Show me what you are drawing\\.');
  check('live fresh Sable answers the four-maps, people, terrace and drawing questions',
    sFresh && sFour && !sFour.missing && /^Because the plaza is not the same place at dawn/.test(sFour.text)
      && sAll && !sAll.missing && /^The north terrace\. Climb the ramp/.test(sAll.text)
      && sPeople && !sPeople.missing && /^Mara keeps the light\. Halden keeps the gate\./.test(sPeople.text)
      && sTerrace && !sTerrace.missing && /[Rr]amp in the middle of the terrace wall, on the plaza side/.test(sTerrace.text)
      && sDraw && !sDraw.missing && /^The plaza, four times over/.test(sDraw.text),
    { draw: sDraw?.text?.slice(0, 50), all: sAll?.text?.slice(0, 50), people: sPeople?.text?.slice(0, 50), terrace: sTerrace?.text?.slice(0, 50) });
  await closeTalk(page);

  // --- 7. live Sable after the terrace: the fourth-map errand -----------------------
  await resetAnd(page, TERRACE);
  const sSeen = await talkTo(page, 'sable');
  const sOffer = await chooseBy(page, 'Anything you need seen\\?');
  const sYes = sOffer && !sOffer.missing ? await chooseBy(page, 'I will watch them\\.') : null;
  const sAgain = await (async () => { await closeTalk(page); await talkTo(page, 'sable'); return chooseBy(page, 'About the fourth map\\.'); })();
  check('live seen Sable offers the fourth-map errand and speaks its started line',
    sSeen && sSeen.choices.includes('Anything you need seen?')
      && sOffer && !sOffer.missing && /^Sable sets her pen down\. “You have been up on the terrace\./.test(sOffer.text)
      && sYes && !sYes.missing && /^“Then go up at each hour\. Dawn is the one you (will have to|must) wait for/.test(sYes.text),
    { offer: sOffer?.text?.slice(0, 60), yes: sYes?.text?.slice(0, 60) });
  check('live started Sable names the readings still owed',
    sAgain && !sAgain.missing && /still owe me the /.test(sAgain.text) && /reading/.test(sAgain.text),
    { about: sAgain?.text?.slice(0, 120) });
  await closeTalk(page);

  // --- 8. screenshot (bytes only) and page errors ---------------------------------
  const shot = resolve(pwDir, 'round277-halden-sable-replies.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round277-halden-sable-replies.png', bytes });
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
