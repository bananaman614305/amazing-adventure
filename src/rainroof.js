// Which rain streaks the lane canopy blocks, decided without a GPU.
//
// Round 251 gave the lane a real roof (laneceiling.js), round 254 taught the
// HUD and the describe key the rain is on the roof, round 256 made the floor
// under it only damp, and rounds 247-253 muffled the rain bed and added the
// eave drips. The one surface still disagreeing with the roof was the visible
// rain itself: the `rain-field` instanced streaks (80 drops in a radius-18
// disc around the plaza, world.js placeRain) had no cover logic at all, and
// round 261's audit found the disc never reached the lane box (nearest corner
// 19.3 m out) -- so the lane saw no direct rain and the canopy had nothing to
// block. The field now spans RAIN_FIELD_RADIUS (30 m, reaching the whole lane
// and its open ends) at a rescaled RAIN_FIELD_COUNT (223) so the drop density
// is kept. This module is the pure rule placeRain asks per drop: a drop is hidden when
// its point lies inside the covered footprint (raincover.js rainCoverBox, the
// same box the damp floor and the muffled bed read) and at or below the roof's
// top surface there. A drop still above the roof is visible -- it is a streak
// in the sky overhead -- and it vanishes as it lands, the way rain on a roof
// does.
//
// Two decisions are worth the words.
//
// 1. The roof height is read from laneceiling.js's own planes, not authored:
//    laneCeilingPlanes() gives each half-plane's top face at its centre
//    (frame: y - pitch * v, v in [-depth/2, +depth/2], v = +depth/2 at the
//    eave). The ridge top is y + pitch * depth / 2, the eave top is
//    y - pitch * depth / 2, and between them the roof top is a straight line
//    from ridge (at the lane centre x) to eave (at LANE.minX - overhang and
//    LANE.maxX + overhang). If the roof geometry moves, the hidden drops
//    follow it.
//
// 2. Everything is total. A non-finite coordinate reads as visible (open sky),
//    so a broken position can never blank the whole shower; a covered point
//    with a non-finite height is hidden (it cannot be shown to clear the
//    roof). No Three.js, no DOM, no clock reads, no Math.random.
import { LANE } from './areas.js';
import { LANE_EAVE_OVERHANG, laneCeilingPlanes } from './laneceiling.js';
import { rainCoveredPoint, rainCoverBox } from './raincover.js';
import { WEATHER_COUNT, WEATHER_MAX_COUNT, WEATHER_MAX_RADIUS } from './weather.js';

function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * The top surface of the lane canopy at world x, in metres. Derived from the
 * two plane descriptors laneCeilingPlanes() builds: a line from the ridge top
 * at the lane centre to the eave top at each overhang edge. Outside the
 * overhang span there is no roof, so the answer is the eave top (the caller
 * checks rainCoveredPoint first anyway). Total: junk x reads as the lane
 * centre (the ridge).
 */
export function rainRoofTopAt(x) {
  const planes = laneCeilingPlanes();
  const centreX = (LANE.minX + LANE.maxX) / 2;
  const half = (LANE.maxX - LANE.minX) / 2 + (finiteNumber(LANE_EAVE_OVERHANG) ? Math.abs(LANE_EAVE_OVERHANG) : 0);
  const p = planes[0];
  const pitch = p && finiteNumber(p.pitch) ? Math.abs(p.pitch) : 0;
  const depthHalf = p && finiteNumber(p.depth) ? p.depth / 2 : half;
  const centreY = p && finiteNumber(p.y) ? p.y : 0;
  const ridgeTop = centreY + pitch * depthHalf;
  const eaveTop = centreY - pitch * depthHalf;
  const dx = finiteNumber(x) ? Math.abs(x - centreX) : 0;
  const t = half > 0 ? Math.min(1, dx / half) : 0;
  const top = ridgeTop + (eaveTop - ridgeTop) * t;
  return finiteNumber(top) ? top : eaveTop;
}

/**
 * Whether a rain streak at (x, y, z) is visible: open sky always shows it;
 * inside the canopy footprint it shows only while it is above the roof top
 * there. Total: junk coordinates read as visible.
 */
export function rainDropVisible(x, y, z) {
  if (!finiteNumber(x) || !finiteNumber(z)) return true;
  let covered = false;
  try {
    covered = rainCoveredPoint(x, z);
  } catch (e) {
    covered = false;
  }
  if (!covered) return true;
  if (!finiteNumber(y)) return false;
  return y > rainRoofTopAt(x);
}

/**
 * The spawn radius the visible rain field needs so its drops actually reach
 * the lane canopy: the farthest corner of the covered box from the plaza
 * origin plus a margin, rounded up. Round 261's audit found the default
 * radius-18 disc never reached the box (nearest corner 19.3 m out), so no
 * streak ever fell onto the roof. Total: a junk box falls back to 30.
 */
// The default count, read once so RAIN_FIELD_COUNT cannot drift if the
// weather module's default ever moves. Junk reads as 80, the shipped default.
function raindropFieldCount() {
  const n = Number(WEATHER_COUNT);
  return Number.isFinite(n) && n > 0 ? n : 80;
}

export const RAIN_FIELD_RADIUS = (() => {
  const box = rainCoverBox();
  const corners = [[box.minX, box.minZ], [box.minX, box.maxZ], [box.maxX, box.minZ], [box.maxX, box.maxZ]];
  let far = 0;
  for (const [x, z] of corners) {
    const r = Math.hypot(x, z);
    if (Number.isFinite(r) && r > far) far = r;
  }
  return far > 0 ? Math.ceil(far + 1) : 30;
})();

/**
 * How many drops the widened field needs: the default count rescaled by the
 * area ratio, so the plaza keeps the same drop density it had at radius 18 and
 * the lane gains rain instead of stealing it. Capped at the pure module's own
 * WEATHER_MAX_COUNT so a huge radius cannot blow the instance budget. That is
 * 223 with the shipped lane: one instanced draw call either way, and the
 * streaks are thin quads with depthWrite off, so the fill cost is the same
 * class the field already paid. Total: junk falls back to WEATHER_COUNT.
 */
export const RAIN_FIELD_COUNT = (() => {
  const base = raindropFieldCount();
  if (!Number.isFinite(base) || base <= 0) return 30;
  const scale = (RAIN_FIELD_RADIUS * RAIN_FIELD_RADIUS) / (WEATHER_MAX_RADIUS * WEATHER_MAX_RADIUS);
  const n = Math.ceil(base * scale);
  if (!Number.isFinite(n) || n <= 0) return 30;
  return Math.min(WEATHER_MAX_COUNT, Math.max(1, n));
})();
