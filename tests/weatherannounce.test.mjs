// Unit suite for src/weatherannounce.js: the spoken weather sentence must
// follow the same schedule the visible rain field and the rain bed ride, stay
// silent when dry, and never throw or leak NaN on junk input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherSentence, rainFalling, WEATHER_RAIN_SPOKEN, WEATHER_STEADY, WEATHER_ON_ROOF } from '../src/weatherannounce.js';
import { weatherSchedule, WEATHER_RAIN_THRESHOLD } from '../src/weather.js';

test('the spoken thresholds match the schedule the world rides', () => {
  assert.equal(WEATHER_RAIN_SPOKEN, WEATHER_RAIN_THRESHOLD);
  assert.equal(WEATHER_STEADY, 0.45);
});

test('a dry clock speaks no weather at all', () => {
  assert.equal(weatherSentence(0), '');
  assert.equal(weatherSentence(30), '');
  assert.equal(weatherSentence(60), '');
  assert.equal(rainFalling(0), false);
});

test('each phase peak gets its own sentence', () => {
  // Day peak (0.25) and night peak (0.35) are light; dusk (0.55) is steady.
  assert.equal(weatherSentence(15), 'Light rain is falling.');
  assert.equal(weatherSentence(75), 'It is raining steadily.');
  assert.equal(weatherSentence(135), 'Light rain is falling.');
  assert.equal(weatherSchedule(15).intensity, 0.25);
  assert.equal(weatherSchedule(75).intensity, 0.55);
  assert.equal(weatherSchedule(135).intensity, 0.35);
});

test('the sentence agrees with the visible schedule all the way round the cycle', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const s = weatherSchedule(t);
    const text = weatherSentence(t);
    if (s.raining) {
      assert.notEqual(text, '', `t=${t} rains but says nothing`);
      assert.equal(text, s.intensity >= WEATHER_STEADY ? 'It is raining steadily.' : 'Light rain is falling.');
    } else {
      assert.equal(text, '', `t=${t} is dry but speaks ${text}`);
    }
    assert.equal(rainFalling(t), s.raining, `rainFalling disagrees at t=${t}`);
    assert.equal(text === '' || text.endsWith('.'), true);
  }
});

test('the cycle wraps in either direction', () => {
  assert.equal(weatherSentence(180 + 75), 'It is raining steadily.');
  assert.equal(weatherSentence(-180 + 75), 'It is raining steadily.');
  assert.equal(weatherSentence(180), '');
});

test('junk clocks are dry and never throw', () => {
  for (const junk of [NaN, Infinity, -Infinity, '75', null, undefined, {}, [], true]) {
    assert.equal(weatherSentence(junk), '');
    assert.equal(rainFalling(junk), false);
  }
});

test('the module is deterministic', () => {
  for (const t of [0, 7.5, 15, 45, 75, 135]) {
    assert.equal(weatherSentence(t), weatherSentence(t));
  }
});

test('inside the covered lane the sentence says the rain is on the roof', () => {
  // Round 254: the HUD pill and the rain bed already treat the lane as roofed.
  assert.equal(WEATHER_ON_ROOF, ' on the roof.');
  assert.equal(weatherSentence(75, 'lane'), 'It is raining steadily on the roof.');
  assert.equal(weatherSentence(15, 'lane'), 'Light rain is falling on the roof.');
  assert.equal(weatherSentence(135, 'lane'), 'Light rain is falling on the roof.');
  assert.equal(weatherSentence(0, 'lane'), '');
  assert.equal(rainFalling(15, 'lane'), true);
  assert.equal(rainFalling(0, 'lane'), false);
  // Open ground and no area are byte-identical to the old sentence.
  assert.equal(weatherSentence(75, 'plaza'), 'It is raining steadily.');
  assert.equal(weatherSentence(15, 'outside'), 'Light rain is falling.');
  assert.equal(weatherSentence(75), 'It is raining steadily.');
  // A junk or hostile area reads as open ground and never throws.
  for (const junk of ['Lane', 'lane ', '', 'road', 7, null, undefined, {}, ['lane'], true]) {
    assert.equal(weatherSentence(75, junk), 'It is raining steadily.', `area ${String(junk)} is open`);
  }
  assert.equal(weatherSentence(75, new String('lane')), 'It is raining steadily.', 'boxed string is not the literal');
  const hostile = { toString() { throw new Error('boom'); } };
  assert.equal(weatherSentence(75, hostile), 'It is raining steadily.');
  // The roof sentence still follows the same schedule: dry stays dry, steady only at dusk.
  for (let t = 0; t <= 180; t += 0.5) {
    const open = weatherSentence(t);
    const roof = weatherSentence(t, 'lane');
    if (open === '') assert.equal(roof, '', `t=${t} dry stays dry in the lane`);
    else assert.equal(roof, open.slice(0, -1) + ' on the roof.');
  }
});

// Round 262: the roof phrase follows the player's spot in the lane -- the open
// gate approach and the far dark end are open sky -- while a junk point keeps
// the old area-only answer.
test('round 262: the lane open ends are open sky, not on the roof', () => {
  for (const t of [15, 75, 135]) {
    for (const point of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }]) {
      assert.equal(weatherSentence(t, 'lane', point), weatherSentence(t, 'plaza'), `t=${t} z=${point.z}`);
    }
    assert.equal(weatherSentence(t, 'lane', { x: 10, z: -21 }), weatherSentence(t, 'lane'), `t=${t} covered`);
  }
  const junk = { x: NaN, z: -21 };
  assert.equal(weatherSentence(75, 'lane', junk), weatherSentence(75, 'lane'));
  assert.equal(weatherSentence(75, 'lane', { toString() { throw new Error('boom'); } }), weatherSentence(75, 'lane'));
  assert.equal(rainFalling(75, 'lane', { x: 10, z: -25 }), true);
});
