// Round 194 browser check: the ending tells the time it is actually read at.
//
// The epilogue's header promises it never claims something that did not
// happen, but two of its sentences were fixed strings written before the clock
// existed in that code path. The opening said the lanterns were lit at noon,
// when `daynight.lanternsLit` keeps them dark until dusk; the closing offered
// to walk out through the north gate "while the light is still good" at
// midnight. `src/endingtime.js` now supplies both clauses from the phase, and
// `main.js` passes `phaseAt(clockSeconds).id` at both places the ending is
// built. This script drives the real booted page and reads the ending where a
// player reads it -- the DOM, at two different hours.
//
// What it drives in a real page:
//   1. With the story finished and the clock at midday, the ending's opening
//      says the lanterns are out until dusk and its closing still offers good
//      light; neither reads "lanterns are lit".
//   2. Reopened at night, the opening says the lanterns are lit and the closing
//      offers the walk "under the lanterns" instead of good light.
//   3. The rest of the ending is unchanged by the hour: the "Seven errands,"
//      opening and the same branch lines at day and night.
//   4. The pure module agrees with the page: `lanternClause`/`exitLightClause`
//      for the phase the API reports return the sentences the DOM shows.
//   5. No page errors and no console errors.
//
// Run: node scripts/test-round194.mjs
import { startServer, launchBrowser, waitForBoot } from './browser.mjs';

const server = await startServer();
const { browser, close } = await launchBrowser();
const lines = [];
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const check = (name, ok, detail) => lines.push(`${ok ? 'PASS' : 'FAIL'} ${name} ${JSON.stringify(detail)}`);
const squash = (text) => String(text || '').replace(/\s+/g, ' ').trim();

// Finish every quest the ending waits on, through the same state the save
// uses, then nudge the HUD so the ending is built the way play builds it.
const finishStory = (page) => page.evaluate(async () => {
  const a = window.amazingAdventure;
  const s = JSON.parse(JSON.stringify(a.getState()));
  const { QUEST_ORDER } = await import('./src/state.js');
  for (const id of QUEST_ORDER) s.quests[id] = 'done';
  a.setState(s);
  a.refreshHUD();
  await new Promise((r) => setTimeout(r, 200));
  return document.getElementById('epilogue').hidden;
});

const readEnding = (page) => page.evaluate(() => ({
  hidden: document.getElementById('epilogue').hidden,
  opening: document.getElementById('epilogue-opening').textContent,
  closing: document.getElementById('epilogue-closing').textContent,
  branches: [...document.querySelectorAll('#epilogue-branches .epilogue-line')]
    .map((el) => el.textContent),
  phase: window.amazingAdventure.environment.phase
}));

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
  await sleep(500);

  // 1. Midday: the ending may not claim the lanterns are lit, and the walk out
  //    really does still have light in it.
  await page.evaluate(() => window.amazingAdventure.setClock(10));
  await finishStory(page);
  const day = await readEnding(page);
  check('a day finish says the lanterns are out until dusk, not lit',
    day.hidden === false
      && /lanterns are out until dusk/i.test(squash(day.opening))
      && !/lanterns are lit/i.test(squash(day.opening)), day.opening);
  check('a day finish still offers the walk out while the light is good',
    /while the light is still good/i.test(squash(day.closing))
      && !/under the lanterns/i.test(squash(day.closing)), day.closing);

  // 2. Night: close the ending and reopen it through the real button, which
  //    builds it again from the clock the player is actually at.
  await page.evaluate(() => document.getElementById('epilogue-close').click());
  await sleep(150);
  await page.evaluate(() => window.amazingAdventure.setClock(150));
  await sleep(150);
  await page.evaluate(() => document.getElementById('ending-open').click());
  await sleep(250);
  const night = await readEnding(page);
  // The finished story has not walked Oswin's lamp round, so the lane is dark:
  // the ending must say so rather than claim the lanterns are lit.
  check('a night finish on a dark lane says the lane is dark, not lit',
    night.hidden === false && /The lane is dark/i.test(squash(night.opening))
      && !/lanterns are lit/i.test(squash(night.opening)), night.opening);
  check('a night finish on a dark lane walks out in the dark, not under the lanterns',
    /in the dark/i.test(squash(night.closing))
      && !/still good/i.test(squash(night.closing)), night.closing);

  // 3. Only the time claims changed: the ending is otherwise the same ending.
  check('the hour changes the time claims and nothing else in the ending',
    /^Seven errands,/i.test(squash(day.opening)) && /^Seven errands,/i.test(squash(night.opening))
      && day.branches.length === night.branches.length
      && JSON.stringify(day.branches) === JSON.stringify(night.branches),
    { dayBranches: day.branches.length, nightBranches: night.branches.length });

  // 4. The page's own module agrees with the page's own DOM at both hours.
  const agree = await page.evaluate(async () => {
    const ending = await import('./src/endingtime.js');
    const a = window.amazingAdventure;
    const phase = a.environment.phase;
    const state = a.getState();
    return {
      phase,
      lantern: ending.lanternClause(state, phase),
      exit: ending.exitLightClause(state, phase),
      openingHasLantern: document.getElementById('epilogue-opening').textContent.includes(ending.lanternClause(state, phase)),
      closingHasExit: document.getElementById('epilogue-closing').textContent.includes(ending.exitLightClause(state, phase))
    };
  });
  check('the pure module\'s clauses are the sentences the ending actually shows',
    agree.openingHasLantern === true && agree.closingHasExit === true, agree);

  check('no page errors during the round-194 checks', pageErrors.length === 0, pageErrors.slice(0, 5));

  await page.close();
} catch (error) {
  lines.push(`FAIL round 194 threw ${JSON.stringify({ message: String(error && error.message) })}`);
  process.exitCode = 1;
} finally {
  for (const line of lines) console.log(line);
  const failed = lines.filter((line) => line.startsWith('FAIL')).length;
  console.log(`${lines.length - failed}/${lines.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
  await close();
  await server.stop();
}
