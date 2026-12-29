// Unit suite for src/weatherannounce.js: the spoken weather sentence must
// follow the same schedule the visible rain field and the rain bed ride, stay
// silent when dry, and never throw or leak NaN on junk input.
import test from 'node:test';
import assert from 'node:assert/strict';
import { weatherSentence, rainFalling, WEATHER_RAIN_SPOKEN, WEATHER_STEADY } from '../src/weatherannounce.js';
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
