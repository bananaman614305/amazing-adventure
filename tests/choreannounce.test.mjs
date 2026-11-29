// The standing sentence a world chore speaks once it has moved reputation in the
// background. The chore's own line names its coins; this fills only the gap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { reputationAnnouncement, choreAnnouncement } from '../src/choreannounce.js';
import { tierName } from '../src/factions.js';

test('a +4 Keepers change speaks one sentence in the documented shape', () => {
  const changes = reputationAnnouncement(
    { keepers: 10, trade: 0, watch: 0 },
    { keepers: 14, trade: 0, watch: 0 }
  );
  assert.equal(changes.length, 1);
  assert.deepEqual(
    { factionId: changes[0].factionId, delta: changes[0].delta, tier: changes[0].tier },
    { factionId: 'keepers', delta: 4, tier: 'neutral' }
  );
  assert.equal(
    changes[0].text,
    `Standing with The Keepers is now ${tierName(14)} (+4).`
  );
});

test('a change that crosses a tier names the new tier', () => {
  const changes = reputationAnnouncement(
    { keepers: 20, trade: 0, watch: 0 },
    { keepers: 30, trade: 0, watch: 0 }
  );
  assert.equal(changes[0].tier, 'warm');
  assert.equal(changes[0].text, 'Standing with The Keepers is now Warm (+10).');
});

test('a negative change prints the sign exactly once', () => {
  const changes = reputationAnnouncement(
    { keepers: 0, trade: 0, watch: 0 },
    { keepers: -12, trade: 0, watch: 0 }
  );
  assert.equal(changes[0].delta, -12);
  assert.equal(changes[0].text, `Standing with The Keepers is now ${tierName(-12)} (-12).`);
});

test('entries come in the fixed Keepers, Market, Watch order', () => {
  const changes = reputationAnnouncement(
    { keepers: 0, trade: 0, watch: 0 },
    { keepers: 4, trade: 4, watch: -4 }
  );
  assert.deepEqual(changes.map((c) => c.factionId), ['keepers', 'trade', 'watch']);
});

test('unchanged tables produce no announcement at all', () => {
  const same = { keepers: 12, trade: -30, watch: 60 };
  assert.deepEqual(reputationAnnouncement(same, { ...same }), []);
  assert.equal(choreAnnouncement(same, { ...same }), '');
});

test('a faction present on only one side counts the missing side as zero', () => {
  const gained = reputationAnnouncement({}, { trade: 4 });
  assert.equal(gained.length, 1);
  assert.equal(gained[0].delta, 4);
  const lost = reputationAnnouncement({ watch: 8 }, {});
  assert.equal(lost.length, 1);
  assert.equal(lost[0].delta, -8);
});

test('null and undefined tables are treated as all-zero, not a crash', () => {
  assert.deepEqual(reputationAnnouncement(null, undefined), []);
  assert.equal(choreAnnouncement(null, undefined), '');
  const up = reputationAnnouncement(null, { keepers: 4 });
  assert.equal(up.length, 1);
  assert.equal(up[0].delta, 4);
});

test('a non-finite score skips that faction instead of inventing a tier', () => {
  const changes = reputationAnnouncement(
    { keepers: 0, trade: 0, watch: 0 },
    { keepers: Number.NaN, trade: 4, watch: Number.POSITIVE_INFINITY }
  );
  assert.deepEqual(changes.map((c) => c.factionId), ['trade']);
});

test('a non-numeric score skips that faction', () => {
  const changes = reputationAnnouncement(
    { keepers: 'lots', trade: 0, watch: 0 },
    { keepers: 20, trade: 4, watch: 0 }
  );
  assert.deepEqual(changes.map((c) => c.factionId), ['trade']);
});

test('multiple changes join into one sentence with single spaces', () => {
  const text = choreAnnouncement(
    { keepers: 0, trade: 0, watch: 0 },
    { keepers: 4, trade: 8, watch: 0 }
  );
  assert.equal(
    text,
    `Standing with The Keepers is now ${tierName(4)} (+4). ` +
    `Standing with The Market is now ${tierName(8)} (+8).`
  );
  assert.ok(!text.includes('  '), 'no double spaces');
});

test('every export is deterministic and hands back a fresh array', () => {
  const before = { keepers: 0, trade: 0, watch: 0 };
  const after = { keepers: 4, trade: 0, watch: 0 };
  const a = reputationAnnouncement(before, after);
  const b = reputationAnnouncement(before, after);
  assert.deepEqual(a, b);
  assert.notEqual(a, b);
});
