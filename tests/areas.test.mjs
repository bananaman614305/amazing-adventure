// Area, gate and notice-board tests. Pure logic only.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PLAZA, LANE, AREAS, GATE, NORTH_WALL_SEGMENTS, LANE_PROPS, NOTICE_BOARD,
  isGateOpen, gateHint, areaAt, insideGate, noticeText
} from '../src/areas.js';
import {
  createInitialState, startKey, pickUpKey, returnKey,
  startToll, collectToll, waiveToll, finishToll
} from '../src/state.js';

test('the plaza and the lane are separate, non-overlapping areas', () => {
  assert.notEqual(PLAZA.id, LANE.id);
  // No point may belong to both areas.
  for (let x = -20; x <= 20; x += 1) {
    for (let z = -28; z <= 20; z += 1) {
      const inPlaza = x >= PLAZA.minX && x <= PLAZA.maxX && z >= PLAZA.minZ && z <= PLAZA.maxZ;
      const inLane = x >= LANE.minX && x <= LANE.maxX && z >= LANE.minZ && z <= LANE.maxZ;
      assert.equal(inPlaza && inLane, false, `overlap at ${x},${z}`);
    }
  }
});

test('areaAt identifies the plaza, the lane, and the void', () => {
  assert.equal(areaAt(0, 0), 'plaza');
  assert.equal(areaAt(10, -20), 'lane');
  assert.equal(areaAt(0, -40), null);
  assert.equal(areaAt(100, 100), null);
  assert.equal(AREAS.length, 2);
});

test('the lane is only reachable through the gate opening', () => {
  // The lane's x range must sit within the gate's x span widened by the piers,
  // so there is no way around the wall into the lane.
  assert.ok(LANE.minX >= 0, 'lane sits on the gate side of the plaza');
  assert.ok(GATE.x > LANE.minX && GATE.x < LANE.maxX, 'the gate leads into the lane');
  assert.ok(insideGate(GATE.x, GATE.z), 'the gate centre is inside the opening');
  assert.equal(insideGate(GATE.minX - 1, GATE.z), false);
  assert.equal(insideGate(GATE.maxX + 1, GATE.z), false);
});

test('the wall is split around the gate with no gap outside the opening', () => {
  const [left, right] = NORTH_WALL_SEGMENTS;
  assert.equal(left.minX, PLAZA.minX);
  assert.equal(left.maxX, GATE.minX);
  assert.equal(right.minX, GATE.maxX);
  assert.equal(right.maxX, PLAZA.maxX);
  assert.ok(right.minX > left.maxX, 'the segments leave exactly the gate opening');
});

test('the gate opens only once Halden has his key back', () => {
  const state = createInitialState();
  assert.equal(isGateOpen(state), false);
  assert.match(gateHint(state), /locked/);
  startKey(state);
  assert.equal(isGateOpen(state), false, 'asked for the key is not enough');
  pickUpKey(state);
  assert.equal(isGateOpen(state), false, 'finding it is not enough');
  returnKey(state);
  assert.equal(isGateOpen(state), true);
  assert.match(gateHint(state), /pass through/);
});

test('lane props stay inside the lane and away from the gate approach', () => {
  for (const prop of LANE_PROPS) {
    const minX = prop.x - prop.width / 2;
    const maxX = prop.x + prop.width / 2;
    const minZ = prop.z - prop.depth / 2;
    const maxZ = prop.z + prop.depth / 2;
    assert.ok(minX >= LANE.minX, `${prop.kind} clears the west wall`);
    assert.ok(maxX <= LANE.maxX, `${prop.kind} clears the east wall`);
    assert.ok(minZ >= LANE.minZ, `${prop.kind} clears the far wall`);
    assert.ok(maxZ <= LANE.maxZ, `${prop.kind} stays inside the lane`);
    // Keep the middle of the lane walkable next to the gate.
    const blocksGatePath = minX < GATE.x + 0.8 && maxX > GATE.x - 0.8 && maxZ > -19.5;
    assert.equal(blocksGatePath, false, `${prop.kind} does not block the way in`);
  }
});

test('the notice board is inside the lane and reachable', () => {
  assert.equal(areaAt(NOTICE_BOARD.x, NOTICE_BOARD.z), 'lane');
  for (const prop of LANE_PROPS) {
    const tooClose = Math.abs(prop.x - NOTICE_BOARD.x) < 0.8 && Math.abs(prop.z - NOTICE_BOARD.z) < 1.0;
    assert.equal(tooClose, false, `${prop.kind} does not cover the board`);
  }
});

test('the notice board reports faction standing and toll outcomes', () => {
  const state = createInitialState();
  assert.match(noticeText(state, 'neutral'), /Stalls open at dawn/);
  assert.match(noticeText(state, 'hostile'), /escorted/);
  assert.match(noticeText(state, 'cold'), /gate closes at dusk — Halden says/);
  assert.match(noticeText(state, 'trusted'), /friends of the Watch/);

  const paid = createInitialState();
  startKey(paid); pickUpKey(paid); returnKey(paid);
  startToll(paid); collectToll(paid);
  assert.match(noticeText(paid, 'warm'), /collected in full/);

  const waived = createInitialState();
  startKey(waived); pickUpKey(waived); returnKey(waived);
  startToll(waived); waiveToll(waived, 'warm');
  assert.match(noticeText(waived, 'warm'), /Toll waived/);
});

test('the notice board updates once the late errands are closed', () => {
  // Round 228: the board used to go quiet after the toll, so a lane whose
  // ledger was back, whose arrears were settled and whose lamps burned still
  // read as before. Each late outcome gets its own line, and the two branches
  // of the same errand must not read the same.
  const late = (patch) => {
    const state = createInitialState();
    state.outcomes = { ...(patch.outcomes || {}) };
    Object.assign(state.quests, patch.quests || {});
    Object.assign(state.flags, patch.flags || {});
    return state;
  };
  const paid = noticeText(late({ outcomes: { arrears: 'pay' } }), 'warm');
  const forgiven = noticeText(late({ outcomes: { arrears: 'forgive' } }), 'warm');
  assert.notEqual(paid, forgiven);
  assert.match(paid, /paid in full/i);
  assert.match(forgiven, /written off/i);

  const named = noticeText(late({ outcomes: { ledger: 'name' } }), 'warm');
  const covered = noticeText(late({ outcomes: { ledger: 'cover' } }), 'warm');
  assert.notEqual(named, covered);
  assert.match(named, /named/i);
  assert.match(covered, /No names were sold/i);

  const night = noticeText(late({ quests: { nightlight: 'done' } }), 'warm');
  assert.match(night, /lanterns are burning again/i);

  // Standing still outranks the late news: a hostile Watch notice is first.
  assert.match(noticeText(late({ outcomes: { arrears: 'pay' } }), 'hostile'), /escorted/);

  // Every late line is a complete sentence like the rest of the board.
  for (const line of [paid, forgiven, named, covered, night]) {
    assert.ok(line.length > 20);
    assert.match(line, /[.!”]$/);
  }
});

test('the notice board reads the in-flight arrears steps', () => {
  // Round 230: while the arrears pouch is on its way south, or the keeper's
  // mark is on its way back north, the board says so; a recorded outcome still
  // outranks the step, and the line claims no outcome of its own.
  const late = (patch) => {
    const state = createInitialState();
    state.outcomes = { ...(patch.outcomes || {}) };
    Object.assign(state.quests, patch.quests || {});
    return state;
  };
  const started = noticeText(late({ quests: { arrears: 'started' } }), 'warm');
  const delivered = noticeText(late({ quests: { arrears: 'delivered' } }), 'warm');
  const neutral = noticeText(late({}), 'warm');
  assert.match(started, /arrears/i);
  assert.match(started, /pouch|fountain/i);
  assert.doesNotMatch(started, /paid in full|written off|forgiven|\bpaid\b/i);
  assert.match(delivered, /mark/i);
  assert.match(delivered, /Wren|column/i);
  assert.doesNotMatch(delivered, /paid in full|written off|forgiven|\bpaid\b/i);
  assert.notEqual(started, delivered);
  assert.notEqual(started, neutral);
  assert.notEqual(delivered, neutral);
  assert.ok(started.length > 20 && delivered.length > 20);
  assert.match(started, /[.!”]$/);
  assert.match(delivered, /[.!”]$/);

  // A recorded outcome outranks an in-flight step.
  const paidWins = noticeText(late({ outcomes: { arrears: 'pay' }, quests: { arrears: 'started' } }), 'warm');
  assert.match(paidWins, /paid in full/i);
  assert.doesNotMatch(paidWins, /pouch/i);
  const forgivenWins = noticeText(late({ outcomes: { arrears: 'forgive' }, quests: { arrears: 'delivered' } }), 'warm');
  assert.match(forgivenWins, /written off/i);
  assert.doesNotMatch(forgivenWins, /mark/i);

  // A delivered arrears quest with no recorded outcome reads the delivered line.
  assert.equal(noticeText(late({ quests: { arrears: 'delivered' } }), 'warm'), delivered);

  // Junk quest tables never throw and fall through to the default.
  for (const patch of [{ quests: null }, { quests: { arrears: 7 } }]) {
    const state = late({});
    if (patch.quests === null) state.quests = null; else state.quests.arrears = 7;
    assert.equal(noticeText(state, 'warm'), neutral);
  }
  const hostile = late({});
  Object.defineProperty(hostile, 'quests', { get() { throw new Error('boom'); } });
  assert.equal(noticeText(hostile, 'warm'), neutral);
});

test('every notice text is a complete sentence', () => {
  const state = createInitialState();
  for (const tier of ['hostile', 'cold', 'neutral', 'warm', 'trusted']) {
    const line = noticeText(state, tier);
    assert.ok(line.length > 20, `${tier} notice has substance`);
    assert.match(line, /[.!”]$/, `${tier} notice ends cleanly`);
  }
});

// Cross-check the cast: the meshes in npcs.js and the dialogue in dialogue.js
// drifted apart once (Wren had dialogue but no faction), so hold them together.
// npcs.js imports Three, so read the ids from source text rather than importing.
import { readFileSync } from 'node:fs';
import { DIALOGUE } from '../src/dialogue.js';
import { NPC_FACTION } from '../src/factions.js';

test('the NPC meshes and the dialogue cast describe the same people', () => {
  const source = readFileSync(new URL('../src/npcs.js', import.meta.url), 'utf8');
  const meshIds = [...source.matchAll(/^\s{4}id: '([a-z]+)',$/gm)].map((m) => m[1]);
  assert.ok(meshIds.length >= 6, `parsed the mesh cast (${meshIds.join(', ')})`);
  assert.deepEqual(meshIds.sort(), Object.keys(DIALOGUE).sort(),
    'every mesh has dialogue and every speaker has a body');
  for (const id of meshIds) {
    assert.ok(NPC_FACTION[id], `${id} is in a faction`);
  }
});

test('the lane NPC is placed beyond the gate', () => {
  const source = readFileSync(new URL('../src/npcs.js', import.meta.url), 'utf8');
  const wren = source.slice(source.indexOf("id: 'wren'"));
  const block = wren.slice(0, wren.indexOf('}\n  }'));
  // Every routine spot for the lane NPC must be inside the lane's z range.
  const zs = [...block.matchAll(/z: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(zs.length >= 3, 'Wren has routine spots for each phase');
  for (const z of zs) assert.ok(z < LANE.maxZ, `Wren spot z=${z} is in the lane`);
});

// Round 245: finishToll records which way the toll went in state.outcomes.toll
// and collapses the quest row to 'done'; the board used to forget the branch
// at that moment and fall back to the fresh stall notice.
test('the notice board keeps the toll outcome after the errand is handed in', () => {
  const paid = createInitialState();
  startKey(paid); pickUpKey(paid); returnKey(paid);
  startToll(paid); collectToll(paid);
  const collected = noticeText(paid, 'warm');
  finishToll(paid);
  assert.equal(paid.quests.toll, 'done', 'finishToll closes the row');
  assert.equal(paid.outcomes.toll, 'collected');
  assert.equal(noticeText(paid, 'warm'), collected, 'the collected notice survives finishToll');
  assert.match(noticeText(paid, 'warm'), /collected in full/);

  const waived = createInitialState();
  startKey(waived); pickUpKey(waived); returnKey(waived);
  startToll(waived); waiveToll(waived, 'warm');
  const waivedLine = noticeText(waived, 'warm');
  finishToll(waived);
  assert.equal(noticeText(waived, 'warm'), waivedLine);
  assert.match(noticeText(waived, 'warm'), /Toll waived/);
  assert.notEqual(noticeText(paid, 'warm'), noticeText(waived, 'warm'));

  // A junk outcomes row reads as missing and falls through to the default.
  const junk = createInitialState();
  junk.outcomes = { toll: 7 };
  assert.match(noticeText(junk, 'warm'), /Stalls open at dawn/);
});

test('the gate hint follows the key errand while the gate is shut', () => {
  const state = createInitialState();
  assert.equal(gateHint(state), 'the north gate is locked. Halden keeps the key.');
  startKey(state);
  assert.match(gateHint(state), /lost/);
  assert.match(gateHint(state), /locked/);
  pickUpKey(state);
  assert.match(gateHint(state), /return/i);
  assert.match(gateHint(state), /locked/);
  returnKey(state);
  assert.match(gateHint(state), /pass through/);

  // A junk quest row reads as untouched and keeps the neutral hint.
  const junk = createInitialState();
  junk.quests = { key: 7 };
  assert.equal(gateHint(junk), 'the north gate is locked. Halden keeps the key.');
});

test('the notice board reads the fourth-map errand', () => {
  // Round 271: the maps errand was the one chore the lane board never named.
  // The three in-flight steps each get their own line, the paid-for flag (or
  // the done row) is the finished line, and a step claims no outcome.
  const at = (patch) => {
    const state = createInitialState();
    Object.assign(state.quests, patch.quests || {});
    Object.assign(state.flags, patch.flags || {});
    return noticeText(state, 'warm');
  };
  const fresh = at({});
  const started = at({ quests: { maps: 'started' } });
  const drawn = at({ quests: { maps: 'drawn' } });
  const paid = at({ flags: { mapsPaid: true } });
  const done = at({ quests: { maps: 'done' } });
  for (const line of [started, drawn, paid]) {
    assert.notEqual(line, fresh);
    assert.ok(line.length > 20);
    assert.match(line, /[.!”]$/);
  }
  assert.notEqual(started, drawn);
  assert.match(started, /dawn, day, dusk and night/);
  assert.match(drawn, /drawn/i);
  assert.match(paid, /paid for/i);
  assert.doesNotMatch(started, /paid|drawn/i);
  assert.doesNotMatch(drawn, /paid/i);
  // The paid flag and the done row are the same finished news.
  assert.equal(paid, done);
  // A recorded toll outcome still outranks... no: the maps errand is the newer
  // news, so the maps line sits above the toll lines.
  const paidWithToll = at({ flags: { mapsPaid: true }, quests: { toll: 'collected' } });
  assert.equal(paidWithToll, paid);
  // Hostile standing still outranks the maps news.
  assert.match(noticeText((() => { const st = createInitialState(); st.flags.mapsPaid = true; return st; })(), 'hostile'), /escorted/);
  // A junk maps row and a throwing quests table still give a notice.
  for (const bad of [7, null, 'weird']) {
    assert.doesNotThrow(() => noticeText((() => { const st = createInitialState(); st.quests.maps = bad; return st; })(), 'warm'));
  }
  const throwing = createInitialState();
  Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => noticeText(throwing, 'warm'));
});

test('the notice board reads the lane wake', () => {
  // Round 284: Wren's dawn round is the last chore, and the lane's own board
  // is the place that claims the stalls open at dawn, so the walk gets a line.
  // Finished outranks in-flight, which claims no outcome; the laneWake line
  // sits above the maps notice because a lane opening on time is the newer
  // news than a map of the plaza, and a standing Watch notice still wins.
  const at = (patch) => {
    const state = createInitialState();
    Object.assign(state.quests, patch.quests || {});
    Object.assign(state.flags, patch.flags || {});
    return noticeText(state, 'warm');
  };
  const fresh = at({});
  const started = at({ quests: { laneWake: 'started' } });
  const walked = at({ quests: { laneWake: 'walked' } });
  const done = at({ quests: { laneWake: 'done' } });
  for (const line of [started, done]) {
    assert.notEqual(line, fresh);
    assert.ok(line.length > 20);
    assert.match(line, /[.!”]$/);
  }
  // Started and walked are the same news to the board: the shutters have not
  // been counted yet either way.
  assert.equal(started, walked);
  assert.notEqual(done, started);
  assert.match(started, /dawn wake/i);
  assert.match(done, /opened on time/i);
  // The lane wake outranks the maps notice, and standing still outranks it.
  const wakeOverMaps = at({ quests: { laneWake: 'done', maps: 'done' } });
  assert.equal(wakeOverMaps, done);
  assert.match(noticeText((() => {
    const st = createInitialState();
    st.quests.laneWake = 'done';
    return st;
  })(), 'hostile'), /escorted/);
  // A junk row and a throwing quests table still give a notice.
  for (const bad of [7, null, 'weird']) {
    assert.doesNotThrow(() => noticeText((() => {
      const st = createInitialState();
      st.quests.laneWake = bad;
      return st;
    })(), 'warm'));
  }
});

test('the notice board reads the porter round', () => {
  // Round 286: Cob's crate round is the lane's last small errand. Done reads
  // as crates counted and standing; started and checked are the same in-flight
  // news (the tally is being walked either way); the porter round sits above
  // the lane wake notice, and a standing Watch notice still wins.
  const at = (patch) => {
    const state = createInitialState();
    Object.assign(state.quests, patch.quests || {});
    Object.assign(state.flags, patch.flags || {});
    return noticeText(state, 'warm');
  };
  const fresh = at({});
  const started = at({ quests: { porterRound: 'started' } });
  const checked = at({ quests: { porterRound: 'checked' } });
  const done = at({ quests: { porterRound: 'done' } });
  for (const line of [started, done]) {
    assert.notEqual(line, fresh);
    assert.ok(line.length > 20);
    assert.match(line, /[.!”]$/);
  }
  assert.equal(started, checked);
  assert.notEqual(done, started);
  assert.match(started, /tallied|counting|porter/i);
  assert.match(done, /standing/i);
  assert.match(done, /porter round/i);
  assert.notEqual(done, at({ quests: { laneWake: 'done' } }));
  // The porter round outranks the lane wake notice, and standing still wins.
  const porterOverWake = at({ quests: { porterRound: 'done', laneWake: 'done', maps: 'done' } });
  assert.equal(porterOverWake, done);
  const hostile = (() => {
    const st = createInitialState();
    st.quests.porterRound = 'done';
    return noticeText(st, 'hostile');
  })();
  assert.match(hostile, /escorted/);
  // A junk row and a throwing quests table still give a notice.
  for (const bad of [7, null, 'weird']) {
    assert.doesNotThrow(() => noticeText((() => {
      const st = createInitialState();
      st.quests.porterRound = bad;
      return st;
    })(), 'warm'));
  }
  const throwing = createInitialState();
  Object.defineProperty(throwing, 'quests', { get() { throw new Error('boom'); } });
  assert.doesNotThrow(() => noticeText(throwing, 'warm'));
});
