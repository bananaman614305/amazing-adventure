// Round 276 browser check: Pip's errand-reply lines (watched opening, ribbon
// handover, the note errand, who-lights, started opening and the lantern
// hook) and Oswin's sell-node wording (pitch, already-owned, bought,
// cannot-afford) now come from seeded banks in src/pipidle.js and
// src/oswinidle.js. Checks:
// 1. the pure banks in the served bundle read the original wording at rng
//    0.1 and are total on hostile input;
// 2. a live fresh Pip offers the lantern hook and the hook reply is the
//    original line;
// 3. a live started Pip opens on the wall line and answers "Why the wall?";
// 4. a live watched Pip asks whether the player saw it, and the ribbon
//    handover is spoken;
// 5. a live done Pip answers "Who lights them?", offers the note and speaks
//    its wording; the carried and delivered notes speak theirs;
// 6. a live Oswin stall opens on the pitch, answers a purchase with the
//    price line, a second buy with the already-owned line and a light purse
//    with the coins-first line;
// 7. screenshot bytes only; 8. no page errors.
// Run: node scripts/test-round276.mjs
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
  if (await page.evaluate(() => window.amazingAdventure.isDialogueOpen())) {
    await page.keyboard.press('Escape');
    await sleep(300);
  }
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

/** Chooses the first dialogue choice whose label matches `pattern`, returns the next node. */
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
    const pn = await import('./src/pipnote.js');
    const api = window.amazingAdventure;
    const st = api.getState();
    const base = s.createInitialState();
    for (const key of Object.keys(st)) delete st[key];
    for (const key of Object.keys(base)) st[key] = base[key];
    for (const step of plan) {
      if (step[0] === 'flag') s.setFlag(st, step[1], step[2]);
      else if (step[0] === 'rep') { st.reputation = st.reputation || {}; st.reputation[step[1]] = step[2]; }
      else if (step[0] === 'perk') s.addPerk(st, step[1], true);
      else if (step[0] === 'addCoins') s.addCoins(st, step[1]);
      else if (step[0] === 'pipnote') pn[step[1]](st);
      else if (typeof s[step[0]] === 'function') s[step[0]](st, step[1]);
      else throw new Error('unknown step ' + step[0]);
    }
  }, steps);
}

// watched: the player has been on the wall and told Pip what they saw, which
// puts the cheer errand in its 'watched' row.
const STARTED = [['startCheer']];
const WATCHED_STEPS = [['startCheer'], ['watchLanterns', 'dusk']];
// done: the ribbon has been handed over (the errand is complete).
const DONE_STEPS = [...WATCHED_STEPS, ['tellPipAboutLanterns']];
const NOTE_CARRIED = [...DONE_STEPS, ['pipnote', 'startPipnote']];
const NOTE_DELIVERED = [...DONE_STEPS, ['pipnote', 'startPipnote'], ['pipnote', 'deliverPipnote']];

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
    const pi = await import('./src/pipidle.js');
    const oi = await import('./src/oswinidle.js');
    const first = () => 0.1;
    const high = () => 0.9;
    const bad = [undefined, null, () => NaN, () => { throw new Error('boom'); }];
    return {
      watched: pi.pipWatchedOpening(first),
      ribbon: pi.pipRibbonReply(first),
      noteCarried: pi.pipNoteCarriedReply(first),
      noteReminder: pi.pipNoteReminderReply(first),
      noteDone: pi.pipNoteDoneReply(first),
      whoLights: pi.pipWhoLightsReply(first),
      started: pi.pipStartedOpening(first),
      whyWall: pi.pipWhyWallReply(first),
      hook: pi.pipHookReply(first),
      please: pi.pipHookPleaseReply(first),
      pipAlt: [pi.pipWatchedOpening(high), pi.pipRibbonReply(high), pi.pipNoteDoneReply(high), pi.pipHookReply(high)],
      pipFirst: [pi.pipWatchedOpening(first), pi.pipRibbonReply(first), pi.pipNoteDoneReply(first), pi.pipHookReply(first)],
      sell: oi.oswinSellOpening(first),
      owned: oi.oswinAlreadyOwnedReply(first),
      bought: oi.oswinBoughtReply(3, first),
      bought5: oi.oswinBoughtReply(5, first),
      cannot: oi.oswinCannotAffordReply(first),
      boughtBad: oi.oswinBoughtReply(NaN, first),
      hostile: [
        ...bad.map((b) => pi.pipWatchedOpening(b)), ...bad.map((b) => pi.pipNoteDoneReply(b)),
        ...bad.map((b) => pi.pipHookPleaseReply(b)), ...bad.map((b) => oi.oswinSellOpening(b)),
        ...bad.map((b) => oi.oswinAlreadyOwnedReply(b)), ...bad.map((b) => oi.oswinCannotAffordReply(b))
      ]
    };
  });
  check('pure: Pip reply banks read the original wording at the first variant',
    pure.watched === 'Well? Did you see it? Did you stand on the wall when they lit?'
      && /^I knew it\. Nobody ever goes and looks\. Here — take my ribbon/.test(pure.ribbon)
      && pure.noteCarried.startsWith('A note. For Mara, by the fountain.')
      && pure.noteReminder.startsWith('Folded square, round handwriting, fountain.')
      && pure.noteDone.startsWith('I KNEW it.')
      && pure.whoLights.startsWith('Mara. Every evening, exact as a bell.')
      && pure.started === 'You have to be on the wall when the sky turns. Not before, not after.'
      && pure.whyWall.startsWith('Because from the wall you see all four lanterns light at once.')
      && pure.hook.startsWith('They all light at once.')
      && pure.please === 'It is only a few. Please?',
    { watched: pure.watched, started: pure.started, please: pure.please });
  check('pure: Pip alternates are reachable and differ from the original',
    pure.pipAlt.every((t, i) => typeof t === 'string' && t !== pure.pipFirst[i]),
    { alt: pure.pipAlt.map((t) => t.slice(0, 40)) });
  check('pure: Oswin sell banks keep the pitch, the price and the two refusals',
    pure.sell.startsWith('Oil, rope, old keys, other people’s stories.')
      && pure.owned.includes('already bought that one') && pure.bought.includes('3 coins')
      && pure.bought.includes('No refunds') && pure.bought5.includes('5 coins')
      && pure.cannot.includes('Coins first') && !/NaN|undefined/.test(pure.boughtBad),
    { sell: pure.sell.slice(0, 50), bought: pure.bought, cannot: pure.cannot, boughtBad: pure.boughtBad });
  check('pure: every bank is total on hostile input',
    pure.hostile.every((t) => typeof t === 'string' && t.length > 0 && !/NaN|undefined|null/.test(t)),
    { count: pure.hostile.length });

  // --- 2. live fresh Pip: the lantern hook -----------------------------------------
  await resetAnd(page, []);
  const fresh = await talkTo(page, 'pip');
  const hook = await chooseBy(page, 'What is so special about the lanterns\\?');
  const please = hook && !hook.missing ? await chooseBy(page, 'That sounds like a lot of stairs') : null;
  check('live fresh Pip offers the lantern hook and speaks the hook line and the plea',
    fresh && fresh.choices.includes('What is so special about the lanterns?')
      && hook && !hook.missing && hook.text.startsWith('They all light at once.')
      && hook.choices.includes('That sounds like a lot of stairs.')
      && please && please.text === 'It is only a few. Please?',
    { freshChoices: fresh?.choices?.length, hook: hook?.text?.slice(0, 80), please: please?.text });
  await closeTalk(page);

  // --- 3. live started Pip ----------------------------------------------------------
  await resetAnd(page, STARTED);
  const started = await talkTo(page, 'pip');
  const why = await chooseBy(page, 'Why the wall\\?');
  check('live started Pip opens on the wall line and answers "Why the wall?"',
    started && /^You have to be on the wall when the sky turns\. Not before/.test(started.text)
      && why && !why.missing && why.text.startsWith('Because from the wall you see all four lanterns light at once.'),
    { started: started?.text, why: why?.text?.slice(0, 80) });
  await closeTalk(page);

  // --- 4. live watched Pip: the ribbon handover -------------------------------------
  await resetAnd(page, WATCHED_STEPS);
  const watched = await talkTo(page, 'pip');
  const took = await chooseBy(page, 'I did\\. The whole plaza went gold');
  check('live watched Pip asks whether the player saw it and hands over the ribbon',
    watched && /^Well\? Did you see it\?/.test(watched.text)
      && took && !took.missing && /^I knew it\. Nobody ever goes and looks\. Here — take my ribbon/.test(took.text),
    { watched: watched?.text, took: took?.text?.slice(0, 80) });
  await closeTalk(page);

  // --- 5. live done Pip: who lights, the note errand --------------------------------
  await resetAnd(page, DONE_STEPS);
  const done = await talkTo(page, 'pip');
  const who = await chooseBy(page, 'Who lights them\\?');
  // The reply node is not the hub: leave and talk to Pip again for the note.
  await closeTalk(page);
  await talkTo(page, 'pip');
  const noteOffer = await chooseBy(page, 'Anything small for me to carry\\?');
  check('live done Pip answers "Who lights them?" and sets the note with its own wording',
    who && !who.missing && /^Mara\. Every evening, exact as a bell\./.test(who.text)
      && noteOffer && !noteOffer.missing && noteOffer.text.startsWith('A note. For Mara, by the fountain.'),
    { who: who?.text, noteOffer: noteOffer?.text?.slice(0, 80) });
  await closeTalk(page);

  await resetAnd(page, NOTE_CARRIED);
  const carried = await talkTo(page, 'pip');
  const remind = await chooseBy(page, 'About the note for Mara\\.');
  check('live done Pip with the note in hand speaks the reminder',
    carried && remind && !remind.missing && /^Folded square, round handwriting,/.test(remind.text),
    { remind: remind?.text?.slice(0, 80) });
  await closeTalk(page);

  await resetAnd(page, NOTE_DELIVERED);
  const delivered = await talkTo(page, 'pip');
  const doneReply = await chooseBy(page, 'Mara has your note\\.');
  check('live done Pip after delivery speaks the delighted reply',
    delivered && doneReply && !doneReply.missing && doneReply.text.startsWith('I KNEW it.'),
    { doneReply: doneReply?.text?.slice(0, 80) });
  await closeTalk(page);

  // --- 6. live Oswin stall ----------------------------------------------------------
  await resetAnd(page, []);
  const stall = await talkTo(page, 'oswin');
  const wares = await chooseBy(page, 'What do you sell');
  const buy = wares && !wares.missing ? await chooseBy(page, 'Buy Coil of Rope') : null;
  await closeTalk(page);
  await talkTo(page, 'oswin');
  const again = await chooseBy(page, 'What do you sell');
  const owned = again && !again.missing ? await chooseBy(page, 'already yours') : null;
  check('live Oswin stall opens on the pitch and answers a purchase with the price line',
    stall && wares && !wares.missing && wares.text.startsWith('Oil, rope, old keys, other people’s stories.')
      && buy && !buy.missing && buy.text.includes('3 coins') && buy.text.includes('No refunds'),
    { wares: wares?.text?.slice(0, 60), buy: buy?.text?.slice(0, 80) });
  check('live Oswin answers a second rope buy with the already-owned line',
    again && !again.missing && owned && !owned.missing && owned.text.includes('already bought that one'),
    { againChoices: again?.choices, owned: owned?.text?.slice(0, 80), ownedMissing: owned?.missing });
  await closeTalk(page);

  await resetAnd(page, [['addCoins', -4]]);
  const poorStall = await talkTo(page, 'oswin');
  const poorWares = await chooseBy(page, 'What do you sell');
  const poorBuy = poorWares && !poorWares.missing ? await chooseBy(page, 'Buy Coil of Rope') : null;
  check('live Oswin with a light purse answers the coins-first line',
    poorStall && poorBuy && !poorBuy.missing && poorBuy.text.startsWith('Oswin shakes his head. “Coins first.'),
    { poorBuy: poorBuy?.text?.slice(0, 80) });
  await closeTalk(page);

  // --- 7. screenshot (bytes only) and page errors ---------------------------------
  const shot = resolve(pwDir, 'round276-pip-oswin-replies.png');
  await page.screenshot({ path: shot });
  const bytes = statSync(shot).size;
  check('screenshot saved', bytes > 5000, { file: 'round276-pip-oswin-replies.png', bytes });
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
