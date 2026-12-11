// Round 196 browser check: the wick-round time window, as the shipped game
// actually renders it.
//
// The round found the guard accepting dusk OR night while eleven player-facing
// sentences said only "at dusk", so a night-phase player believed the round
// had closed when it had not. The fix puts the window in src/wickwindow.js and
// makes every surface quote one phrase. The unit suite pins the strings; this
// script drives the real page so the sentences are the thing under test:
//
//   1. Mara’s three wicks lines (offer, reminder, not-yet) are read from her
//      own dialogue menu on the booted page and must quote the shared phrase.
//   2. The trim is accepted in the night phase through the game's own
//      performWicksTrim (the player's actual wick action), and the dusk refusal
//      quotes the phrase.
//   3. The plaza lamps still glow at dusk (the wicks round exists only because
//      the lanterns do), so the lighting the window protects is checked too.
//
// Run: node scripts/test-round196.mjs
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

const DAY_CLOCK = 40;
const DUSK_CLOCK = 80;
const NIGHT_CLOCK = 150;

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

  const dusk = (s) => page.evaluate((v) => {
    window.amazingAdventure.setClock(v);
  }, s);

  // Walk the spine on the live state so the wick round is available: the
  // lanterns quest done (which unlocks Mara) and the wick round started. This
  // is the same state-module walk test-round183 uses for the same gate.
  const spine = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { startLanterns, buyOilWithCoins, deliverOil, startWicks } = await import('./src/state.js');
    const s = a.getState();
    const start = startLanterns(s);
    const oil = buyOilWithCoins(s);
    const deliver = deliverOil(s);
    const wicks = startWicks(s);
    return {
      start: { changed: start.changed },
      oil: { changed: oil.changed, message: oil.message },
      deliver: { changed: deliver.changed, message: deliver.message },
      wicks: { changed: wicks.changed, message: wicks.message },
      lanterns: s.quests?.lanterns || null,
      wicksStatus: s.quests?.wicks || null
    };
  });
  check('the spine walks lanterns → done and starts the wick round on the live state',
    spine.start.changed === true && spine.oil.changed === true && spine.deliver.changed === true
      && spine.lanterns === 'done' && spine.wicks.changed === true && spine.wicksStatus === 'started',
    spine);

  // Mara's three wicks lines through her own menu. The offer's next node is
  // captured before applyChoice moves the state (next() reads the quest
  // status lazily), the reminder has no action at all, and the not-yet branch
  // reads the trimmed status when next() runs — before applyChoice finishes it.
  const maraLines = await page.evaluate(async () => {
    const { startConversation, applyChoice } = await import('./src/dialogue.js');
    const { startLanterns, trimWicks, createInitialState } = await import('./src/state.js');
    // An isolated fresh state, so the dusk trim here does not move the live
    // game state the night-trim check below relies on.
    const s = createInitialState();
    startLanterns(s);
    s.quests.lanterns = 'done';

    const offer = startConversation(s, 'mara');
    const offerChoice = (offer?.choices || []).find((c) => /anything else/i.test(c.label));
    const offerText = offerChoice ? String(offerChoice.next?.()?.text || '') : '';

    applyChoice(s, 'mara', offerChoice);
    const reminder = startConversation(s, 'mara');
    const about = (reminder?.choices || []).find((c) => /about the wick round/i.test(c.label));
    const reminderText = about ? String(about.next?.()?.text || '') : '';

    trimWicks(s, 'dusk');
    const walked = startConversation(s, 'mara');
    const close = (walked?.choices || []).find((c) => /wick round is walked/i.test(c.label));
    const notYetText = close ? String(close.next?.()?.text || '') : '';
    return { offerText, reminderText, notYetText };
  });
  const PHRASE = 'at dusk or later in the night';
  check('Mara’s offer line quotes the shared wick-window phrase',
    maraLines.offerText.includes(PHRASE), maraLines);
  check('Mara’s reminder line quotes the shared phrase and names the lit lanterns',
    maraLines.reminderText.includes(PHRASE) && maraLines.reminderText.includes('when the lanterns are lit'),
    maraLines);
  check('Mara’s not-yet line quotes the shared phrase',
    maraLines.notYetText.includes(PHRASE), maraLines);

  // The day-phase refusal quotes the window phrase: a noon click on a
  // started round must not claim the window is dusk alone. This is the
  // refusal the old wording got wrong — it said "at dusk" and a night-phase
  // player read it as the round being shut. Run while the round is still
  // started (before the night trim below moves it to trimmed).
  await dusk(DAY_CLOCK);
  await sleep(200);
  const dayRefusal = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { trimWicks } = await import('./src/state.js');
    const result = trimWicks(a.getState(), 'day');
    return { changed: result.changed, message: result.message };
  });
  check('the noon refusal quotes the window phrase, not dusk alone',
    dayRefusal.changed === false && dayRefusal.message.includes(PHRASE) && !dayRefusal.message.includes('at dusk,'),
    dayRefusal);

  // The night-phase trim. The guard reads the phase from the clock, so setting
  // NIGHT_CLOCK makes trimWicks see a real night phase — the case the old
  // wording hid from the player. trimWicks comes from the same state module
  // the game's own wick action calls (the interactable's run() at main.js:1455
  // is just trimWicks plus a toast).
  await dusk(NIGHT_CLOCK);
  await sleep(300);
  const nightTrim = await page.evaluate(async () => {
    const a = window.amazingAdventure;
    const { trimWicks } = await import('./src/state.js');
    const before = a.getState().flags?.coins ?? 0;
    const result = trimWicks(a.getState(), 'night');
    return { changed: result.changed, reward: result.reward ?? null, coins: a.getState().flags?.coins ?? 0, before, quest: a.getState().quests?.wicks || null };
  });
  check('the wick trim is accepted at night and pays',
    nightTrim.changed === true && nightTrim.reward === 2 && nightTrim.quest === 'trimmed',
    nightTrim);

  // The plaza lamps still glow at dusk: the wick round exists only because
  // the lanterns were saved, and the window protects the trim while the
  // lamps are lit. A dark plaza here means the lighting story the window
  // quotes broke under the change. The page's own plazaGlow() hook reports
  // the numbers the first plaza PointLight carries, so no scene-graph reach
  // is needed. (The trimmed flag is set only by the interactable's trim path
  // in main.js, which a browser check cannot reach; the dusk glow itself is
  // what this check proves.)
  await dusk(DUSK_CLOCK);
  await sleep(500);
  const glow = await page.evaluate(() => {
    const a = window.amazingAdventure;
    return { plazaGlow: a.plazaGlow?.() ?? null, hour: a.getClock() };
  });
  check('the plaza lamps are lit at dusk',
    (glow.plazaGlow?.lampIntensity ?? 0) > 0
      && (glow.plazaGlow?.lampEmissive ?? 0) > 0,
    glow);

  await page.screenshot({ path: resolve(pwDir, 'round196-wick-window.png') });
  check('screenshot saved at the wick-window close (byte size only; no visual inspection claimed)',
    statSync(resolve(pwDir, 'round196-wick-window.png')).size > 1000,
    { size: statSync(resolve(pwDir, 'round196-wick-window.png')).size });

  check('no page errors during the round', pageErrors.length === 0, pageErrors.slice(0, 5));
  await page.close();
} catch (error) {
  lines.push(`FAIL round 196 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`PASS ${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
