import test from 'node:test';
import assert from 'node:assert/strict';
import { TERRACE_LOOK, terraceHint, terraceLook } from '../src/terracerail.js';
import { createInitialState } from '../src/state.js';
import { TERRACE } from '../src/terrain.js';

const fresh = () => createInitialState();
const withFlags = (flags) => {
  const s = fresh();
  Object.assign(s.flags, flags);
  return s;
};
const keyDone = () => {
  const s = fresh();
  s.quests.key = 'done';
  return s;
};

test('the terrace look spot sits on the slab centre with a reach that covers the slab, not the plaza', () => {
  assert.deepEqual({ ...TERRACE_LOOK }, { x: 0, z: -14.85, range: 4.6 });
  // The spot is inside the TERRACE box the terrain module owns.
  assert.ok(TERRACE_LOOK.x >= TERRACE.minX && TERRACE_LOOK.x <= TERRACE.maxX);
  assert.ok(TERRACE_LOOK.z >= TERRACE.minZ && TERRACE_LOOK.z <= TERRACE.maxZ);
  // The ramp top is inside the reach; the ramp's foot on the plaza floor is not.
  const rampTop = Math.hypot(0, -13.2 - TERRACE_LOOK.z);
  const plazaFoot = Math.hypot(0, TERRACE.ramp.maxZ - TERRACE_LOOK.z);
  assert.ok(rampTop < TERRACE_LOOK.range, 'the ramp top answers');
  assert.ok(plazaFoot > TERRACE_LOOK.range, 'a player who has not climbed is not offered the view');
});

test('the hint is always the same string', () => {
  assert.equal(terraceHint(fresh(), 'day'), 'look out over the plaza');
  assert.equal(terraceHint(undefined, 'night'), 'look out over the plaza');
});

test('day speaks of the daylight and never claims lamps are burning or the gate is open', () => {
  const out = terraceLook(fresh(), 'day');
  assert.equal(out.label, 'the terrace railing');
  assert.match(out.line, /daylight/i);
  assert.doesNotMatch(out.line, /lamp/i);
  assert.doesNotMatch(out.line, /gate/i);
  assert.doesNotMatch(out.line, /trimmed/i);
});

test('dusk and night say the plaza lamps are burning, untrimmed bank', () => {
  for (const phase of ['dusk', 'night']) {
    const out = terraceLook(fresh(), phase);
    assert.match(out.line, /four plaza lamps are burning/i);
    assert.doesNotMatch(out.line, /trimmed/i);
    assert.doesNotMatch(out.line, /gate/i);
    assert.doesNotMatch(out.line, /lane/i);
  }
  assert.equal(terraceLook(fresh(), 'dusk').line, terraceLook(fresh(), 'night').line);
});

test('trimmed wicks brighten the dusk and night line only', () => {
  const trimmed = withFlags({ wicksTrimmed: true });
  const dusk = terraceLook(trimmed, 'dusk');
  assert.match(dusk.line, /trimmed flames steady and bright/i);
  assert.equal(terraceLook(trimmed, 'night').line, dusk.line);
  assert.ok(dusk.line !== terraceLook(fresh(), 'dusk').line);
  assert.equal(terraceLook(trimmed, 'day').line, terraceLook(fresh(), 'day').line,
    'a trimmed wick in daylight is indistinguishable');
});

test('a lit lane adds the lane clause at dusk and night only', () => {
  const laneLit = withFlags({ laneLanternsLit: true });
  for (const phase of ['dusk', 'night']) {
    assert.match(terraceLook(laneLit, phase).line, /lane’s lanterns are burning/i);
  }
  assert.doesNotMatch(terraceLook(laneLit, 'day').line, /lane/i,
    'a lit lane is not visible in daylight');
  assert.doesNotMatch(terraceLook(fresh(), 'dusk').line, /lane/i,
    'a dark lane is never claimed to burn');
});

test('the open gate is named whenever the key is back, and never before', () => {
  const done = keyDone();
  for (const phase of ['day', 'dusk', 'night']) {
    assert.match(terraceLook(done, phase).line, /north gate stands open/i);
  }
  // The key merely found in the pack is not an open gate.
  const found = fresh();
  found.quests.key = 'found';
  for (const phase of ['day', 'dusk', 'night']) {
    assert.doesNotMatch(terraceLook(found, phase).line, /gate/i);
  }
});

test('unknown or junk phases fall back to the day line', () => {
  for (const phase of ['dawn', '', null, undefined, 42, {}, 'NIGHT']) {
    assert.equal(terraceLook(fresh(), phase).line, terraceLook(fresh(), 'day').line);
  }
});

test('hostile state never throws and never invents a lit lane or an open gate', () => {
  const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
  for (const s of [hostile, undefined, null, 'flags', 42, []]) {
    for (const phase of ['day', 'dusk', 'night', 'bogus']) {
      const out = terraceLook(s, phase);
      assert.equal(typeof out.line, 'string');
      assert.doesNotMatch(out.line, /NaN|undefined/);
      assert.ok(out.line.length > 0);
      assert.doesNotMatch(out.line, /gate/i);
      assert.doesNotMatch(out.line, /lane/i);
    }
  }
});

test('terraceLook is deterministic', () => {
  const done = withFlags({ wicksTrimmed: true, laneLanternsLit: true });
  done.quests.key = 'done';
  for (const phase of ['day', 'dusk', 'night']) {
    assert.deepEqual(terraceLook(done, phase), terraceLook(done, phase));
    assert.deepEqual(terraceLook(fresh(), phase), terraceLook(fresh(), phase));
  }
});

test('the clock names the live rain as the last clause, after the lane and gate', () => {
  // Clock 75 is the dusk pulse peak; the phase is the caller's, so the dusk
  // peak still speaks while the line says day.
  for (const phase of ['day', 'dusk']) {
    const out = terraceLook(fresh(), phase, 75);
    assert.ok(out.line.endsWith(' It is raining steadily.'), out.line);
  }
  const wet = withFlags({ laneLanternsLit: true });
  wet.quests.key = 'done';
  const full = terraceLook(wet, 'dusk', 75).line;
  assert.ok(full.endsWith(' It is raining steadily.'), full);
  assert.ok(full.indexOf('lane’s lanterns') < full.indexOf('north gate stands open'));
  assert.ok(full.indexOf('north gate stands open') < full.indexOf('It is raining steadily.'));
});

test('light rain is named as light rain', () => {
  const out = terraceLook(fresh(), 'day', 15);
  assert.ok(out.line.endsWith(' Light rain is falling.'), out.line);
  assert.ok(out.line.startsWith(terraceLook(fresh(), 'day').line));
});

test('a dry, missing or junk clock adds nothing', () => {
  const dry = terraceLook(fresh(), 'day').line;
  for (const clock of [0, undefined, null, NaN, Infinity, -Infinity, '75', {}, [], () => 75]) {
    assert.equal(terraceLook(fresh(), 'day', clock).line, dry, String(clock));
  }
  // A hostile clock object that throws when probed is no clock either.
  const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
  assert.equal(terraceLook(fresh(), 'day', hostile).line, dry);
});

test('a two-argument call is byte-identical to passing a dry clock', () => {
  const done = withFlags({ wicksTrimmed: true, laneLanternsLit: true });
  done.quests.key = 'done';
  for (const phase of ['day', 'dusk', 'night']) {
    for (const s of [fresh(), done]) {
      assert.deepEqual(terraceLook(s, phase), terraceLook(s, phase, 0));
    }
  }
});

test('hostile state with a wet clock stays safe and still names the rain', () => {
  const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
  for (const s of [hostile, undefined, null, 'flags', 42, []]) {
    const out = terraceLook(s, 'dusk', 75);
    assert.equal(typeof out.line, 'string');
    assert.ok(out.line.endsWith(' It is raining steadily.'), out.line);
    assert.doesNotMatch(out.line, /NaN|undefined/);
    assert.doesNotMatch(out.line, /gate/i);
    assert.doesNotMatch(out.line, /lane/i);
  }
});

test('a wet clock is deterministic', () => {
  const done = withFlags({ wicksTrimmed: true, laneLanternsLit: true });
  done.quests.key = 'done';
  for (const phase of ['day', 'dusk', 'night']) {
    for (const clock of [0, 15, 75]) {
      assert.deepEqual(terraceLook(done, phase, clock), terraceLook(done, phase, clock));
    }
  }
});
