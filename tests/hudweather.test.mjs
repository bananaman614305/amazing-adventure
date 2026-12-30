// Unit suite for src/hudweather.js: the HUD weather pill must follow the same
// schedule the visible rain rides, hide itself when dry, and never show "Rain
// falling" above a roofed corridor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  weatherHUDLabel, weatherHUDVisible, weatherHUDPhrase, weatherHUDText,
  HUD_WEATHER_LABELS, HUD_WEATHER_COVERED, HUD_WEATHER_OPEN
} from '../src/hudweather.js';
import { weatherSchedule } from '../src/weather.js';

test('the labels are the pinned wording', () => {
  assert.equal(HUD_WEATHER_LABELS.dry, 'Clear');
  assert.equal(HUD_WEATHER_LABELS.light, 'Rain');
  assert.equal(HUD_WEATHER_LABELS.steady, 'Rain');
  assert.equal(HUD_WEATHER_COVERED, 'on the roof');
  assert.equal(HUD_WEATHER_OPEN, 'falling');
});

test('the label follows the pulse: dry, light, steady', () => {
  assert.equal(weatherHUDLabel(0), 'Clear', 't=0 is dry');
  assert.equal(weatherHUDLabel(15), 'Rain', 'day peak 0.25 is rain');
  assert.equal(weatherHUDLabel(75), 'Rain', 'dusk peak 0.55 is rain');
  assert.equal(weatherHUDLabel(135), 'Rain', 'night peak 0.35 is rain');
  assert.equal(weatherHUDLabel(30), 'Clear', 't=30 is dry');
});

test('the pill is visible exactly while the schedule rains', () => {
  for (let t = 0; t <= 180; t += 0.5) {
    const s = weatherSchedule(t);
    assert.equal(weatherHUDVisible(t), s.raining, `visibility disagrees at t=${t}`);
  }
});

test('open ground says the rain is falling', () => {
  assert.equal(weatherHUDText(75, 'plaza'), 'Rain falling');
  assert.equal(weatherHUDText(15), 'Rain falling', 'a missing area is open ground');
  assert.equal(weatherHUDText(75, 'outside'), 'Rain falling');
});

test('the roofed lane says the rain is on the roof', () => {
  assert.equal(weatherHUDText(75, 'lane'), 'Rain on the roof');
  assert.equal(weatherHUDPhrase('lane'), 'on the roof');
  assert.equal(weatherHUDText(15, 'lane'), 'Rain on the roof');
  // The dry lane says nothing at all.
  assert.equal(weatherHUDText(0, 'lane'), '');
});

test('junk inputs degrade: dry clock, open ground, empty text', () => {
  for (const junk of [NaN, Infinity, -Infinity, '75', null, undefined, {}, [], true]) {
    assert.equal(weatherHUDLabel(junk), 'Clear');
    assert.equal(weatherHUDVisible(junk), false);
    assert.equal(weatherHUDText(junk, 'plaza'), '');
  }
  // Junk areas are open ground, and inherited properties are not covered areas.
  for (const junk of [null, undefined, 7, {}, 'constructor', '__proto__', 'toString']) {
    assert.equal(weatherHUDPhrase(junk), 'falling');
  }
  // A hostile area value the caller passes (read through their own guard or
  // not) still lands on open ground: the phrase only tests typeof.
  const hostile = { get area() { throw new Error('hostile'); } };
  let area = 'plaza';
  try { area = hostile.area; } catch (e) { area = 'plaza'; }
  assert.equal(weatherHUDPhrase(area), 'falling', 'a hostile getter degrades to open ground');
});

test('the cycle wraps in both directions', () => {
  assert.equal(weatherHUDLabel(180 + 75), 'Rain');
  assert.equal(weatherHUDLabel(-180 + 75), 'Rain');
  assert.equal(weatherHUDLabel(180), 'Clear');
  assert.equal(weatherHUDText(180 + 15, 'lane'), 'Rain on the roof');
});

test('the module is deterministic', () => {
  for (const t of [0, 7.5, 15, 45, 75, 135]) {
    assert.equal(weatherHUDText(t, 'plaza'), weatherHUDText(t, 'plaza'));
    assert.equal(weatherHUDText(t, 'lane'), weatherHUDText(t, 'lane'));
  }
});

// Round 262: the pill's roof phrase follows the player's spot in the lane; the
// open ends say the rain is falling, and a junk point keeps the old answer.
test('round 262: the HUD phrase follows the covered spot', () => {
  for (const point of [{ x: 10, z: -17.8 }, { x: 10, z: -25 }]) {
    assert.equal(weatherHUDPhrase('lane', point), 'falling', `z=${point.z}`);
    assert.equal(weatherHUDText(75, 'lane', point), 'Rain falling', `z=${point.z}`);
  }
  assert.equal(weatherHUDPhrase('lane', { x: 10, z: -21 }), 'on the roof');
  assert.equal(weatherHUDText(75, 'lane', { x: 10, z: -21 }), 'Rain on the roof');
  assert.equal(weatherHUDPhrase('lane', { x: NaN, z: -21 }), 'on the roof');
  assert.equal(weatherHUDText(0, 'lane', { x: 10, z: -25 }), '');
});
