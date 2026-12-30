// The market lane's ceiling: where the canopy planes sit, decided without a GPU.
//
// Rounds 247 and 250 told the ear and the HUD that the lane is a roofed
// corridor -- the rain bed muffles it to RAIN_BED_COVERED_FACTOR and the clock
// pill says "Rain on the roof" -- but the eye sees open sky over the lane and
// rain streaks falling through it. Three surfaces disagreeing with the sight is
// a claim the world never made visibly. This module gives the lane a real,
// visible cover so the roof the sound and the HUD describe is a thing the eye
// can stand under.
//
// The lane is a corridor of market stalls, not a hall: what covers it is a
// pair of canopy planes slung low from the 3 m walls, one pitched roof per
// half, meeting at a ridge over the middle of the walkway. The pitch is what
// makes it read as a roofline rather than as a dropped ceiling; the two ends
// of the lane stay open and the eaves ride under the wall tops, so the lane
// keeps its air and its light the way a market awning never seals the street
// it covers. A solid lid would have read as a ceiling, which a market lane is
// not.
//
// Seven decisions are worth the words.
//
// 1. The roof must clear everything the lane already hangs or stands in it.
//    LANE_CEILING_CLEARANCE (0.3 m) above the highest fixed object is the rule,
//    and laneCeilingClear() proves it. The highest fixed object in the covered
//    span is the bunting strand at z -23.8, whose centre dip is 2.75 - 0.16 =
//    2.59 m; the hanging lantern bodies (bottoms 2.06-2.18 m) and the stall
//    awnings sit well below it. So the eave is derived as tallest + clearance =
//    2.89 m, not authored, and the guard cannot be outrun by a change to the
//    lane's own dressing. The clearance is measured from the lowest point of
//    the roof -- the UNDERSIDE of the slab at the eave, not the plane's top
//    face and not the ridge -- because the eave's underside is what a tall
//    player would actually hit. The slab is a 0.12 m box tilted by atan(pitch),
//    so its underside at the eave sits cos(tilt) below its top face there
//    (laneCeilingSlabDrop) and its edges ride sin(tilt) per metre below the
//    centre (laneCeilingEdgeRise).
//
// 2. The eaves ride under the wall tops the planes spring from. The wall tops
//    are 3.0 m, so 2.59 + clearance <= 3.0 gives clearance <= 0.41 m; 0.3 m
//    leaves slack both ways. A plane whose eave sat above a bunting strand's
//    anchor would hide the strand behind the roof edge, and one whose eave sat
//    below the strand's lowest sag would cut the strand in half, so the eave
//    is pinned above the strand's dip by the clearance and below the wall top.
//    The lamp post's 3.0 m head is the one thing taller than the eave: it
//    stands at the lane's far dark end, outside the covered span, in the open
//    gap, so the roof never touches it (see 4 and the guard's exemption).
//
// 3. The pitch is gentle: LANE_CEILING_PITCH (0.22) rises 0.946 m over the
//    4.3 m half-span (wall to wall plus the eave overhang), so the ridge
//    tops out at 2.89 + 0.946 = 3.836 m -- above the walls the planes
//    spring from, the way a real roof's ridge stands above its own eaves. A
//    steeper pitch would have eaten the sky above the lane; a flatter one
//    would have read as a lid.
//
// 4. The cover is honest about where it ends. A canopy that sealed the whole
//    lane would trap its smoke and its murmur, and would also bury the lamp
//    post whose head is the lane's one warm landmark. LANE_CEILING_Z_MAX
//    (-18.4 m) leaves the 1 m nearest the gate open -- the gate approach stays
//    sky-lit -- and LANE_CEILING_Z_MIN (-24.4 m) leaves the far dark end open
//    so the lamp post (z -24.8, head 3.0 m) and the barrel stand in the clear
//    and the ledger quest's dark stretch keeps its dark. The planes cover the
//    working lane and its walkway, not its two ends.
//
// 5. The planes are described in the same frame `shingles.js` and
//    `roofedge.js` read: { x, z, y, width, depth, yaw, pitch } with y the TOP
//    face's height at the centre. That means world.js can dress the canopy in
//    shingles and fascia with the passes it already runs, and a reader of one
//    roof module can read them all. y is therefore derived, not authored: the
//    eave height plus pitch * depth / 2, exactly the frame's own arithmetic.
//
// 6. The ridge beam is a single box the two halves share, so the seam where
//    they meet reads as a built thing -- a timber the eye can follow down the
//    lane -- rather than as two edges butting in the air. It sits at the ridge
//    height and is sized to cover the meeting edges, and it spans the planes'
//    full z range.
//
// 7. Everything here is derived from LANE in areas.js and the fixed heights
//    the lane's other dressing uses, so the roof cannot drift from the
//    geometry it must clear. No Three.js, no DOM, no clock, no Math.random,
//    and every export is total: junk inputs degrade to the safe answer (no
//    plane, no beam, not clear) rather than throwing or emitting NaN. Two
//    identical calls produce identical planes by construction: there is no
//    generator, only arithmetic on constants.

import { LANE, LANE_BUNTING, LANE_LANTERNS, LANE_PROPS } from './areas.js';

/**
 * The tallest fixed thing in the covered span, authored as a fallback for the
 * live measurement: the bunting strand at z -23.8 dips to 2.75 - 0.16 = 2.59.
 * Kept as a constant only so laneEaveHeight() has a total answer if the
 * measurement ever comes back non-finite.
 */
export const LANE_CEILING_FLOOR = 2.59;

/** The wall tops the planes spring from. The ridge may top the walls (see header). */
export const LANE_CEILING_WALL_TOP = 3.0;

/**
 * Pitch of each canopy half, rise over run. Same scale as the stall awnings
 * (0.2-0.24) but the half-span is 4 m, so the gentle pitch still lifts the
 * ridge above the walls -- a roof whose ridge sat below its own eaves' wall
 * would read as a lid, and the lane would keep its sky.
 */
export const LANE_CEILING_PITCH = 0.22;

/**
 * The clearance the eave leaves over the lane's tallest fixed thing. The eave
 * must sit at least this above the highest strand sag (2.59 m) and no higher
 * than the wall tops (3.0 m), so 2.59 + clearance <= 3.0 gives clearance <=
 * 0.41; 0.3 m leaves slack both ways and a 2.89 m eave, which also clears the
 * hanging lantern bodies (bottoms 2.06-2.18 m) with room to sway.
 */
export const LANE_CEILING_CLEARANCE = 0.3;

/** The lane's working stretch the planes cover: gate approach and far dark end stay open. */
export const LANE_CEILING_Z_MAX = -18.4;
export const LANE_CEILING_Z_MIN = -24.4;

/** The gap left at the gate end so the approach stays sky-lit. */
export const LANE_GATE_GAP = 0.9;

/** How far past the walls the eaves project, so the roofline reads from below. */
export const LANE_EAVE_OVERHANG = 0.3;

/**
 * Thickness of each canopy deck. The plane frame's `y` is the TOP face, so the
 * clearance the guard measures is to the slab's UNDERSIDE: the bottom of the
 * deck at the eave sits cos(tilt) below its top surface there. Without this
 * the top face would be put at the eave and the slab would hang 0.12 m into
 * the clearance it was supposed to keep (round 251's first browser check
 * caught the lowest point at 2.782 m against a 2.89 m eave).
 */
export const LANE_CEILING_THICKNESS = 0.12;

/**
 * Vertical distance from the slab's top face to its underside at the same
 * point: H*cos(t). A box of thickness H tilted by t = atan(p) about its own X
 * axis has its underside H*cos(t) below its top face vertically (its two
 * parallel faces are H apart perpendicular to the slope, and the vertical
 * separation shrinks with the cosine of the tilt). cos(atan(p)) = 1/sqrt(1+p*p).
 */
export function laneCeilingSlabDrop(pitch = LANE_CEILING_PITCH) {
  const p = Number.isFinite(pitch) ? Math.abs(pitch) : LANE_CEILING_PITCH;
  return LANE_CEILING_THICKNESS / Math.sqrt(1 + p * p);
}

/**
 * Vertical drop of the slab's top face per metre of v (the frame's depth
 * axis): sin(t), not tan(t). The plane frame's `y - pitch*v` reads the slope
 * as tan(t) = p, but the box itself is rotated by t, so its own eave edge sits
 * sin(t) per metre below the centre -- a 0.01 m gap over the 2.15 m half-span
 * at pitch 0.22, enough to break the underside-at-the-eave identity.
 */
export function laneCeilingEdgeRise(pitch = LANE_CEILING_PITCH) {
  const p = Number.isFinite(pitch) ? Math.abs(pitch) : LANE_CEILING_PITCH;
  return p / Math.sqrt(1 + p * p);
}

/**
 * The eave height every plane's low edge rides at, derived from the clearance
 * rule rather than authored: the measured tallest fixed thing plus the
 * clearance, capped at the wall tops. With the shipped lane that is
 * max(2.59) + 0.3 = 2.89 m, under the 3.0 m walls. This is the height of the
 * canopy's UNDERSIDE at the eave -- the lowest point of the built roof, and
 * the surface a tall player would actually hit; the plane's top face sits
 * laneCeilingSlabDrop() + sin(tilt)*depth/2 higher. Because the measurement
 * is live, a future strand hung lower than today's would raise the eave with
 * it instead of being silently clipped -- the guard cannot be outrun by a
 * change to the lane's own dressing. Total on junk: the floor constant.
 */
export function laneEaveHeight(options = {}) {
  const tallest = laneTallestFixed(options);
  const lo = Number.isFinite(tallest.y) ? tallest.y + LANE_CEILING_CLEARANCE : LANE_CEILING_FLOOR;
  const hi = LANE_CEILING_WALL_TOP;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return LANE_CEILING_FLOOR;
  // Capped, not refused: a taller fixed thing pins the eave at the wall top
  // and laneCeilingClear() then reports the clip, rather than the eave
  // floating above the walls the planes spring from.
  return Math.min(lo, hi);
}

/**
 * The highest fixed object the roof must clear, as { y, what }, measured over
 * the planes' z span. Junk in the prop lists reads as 0. The lamp post is the
 * one thing that can exceed the walls, so it is counted by its own kind.
 */
export function laneTallestFixed({ strands = LANE_BUNTING, props = LANE_PROPS } = {}) {
  let y = 0;
  let what = 'the lane floor';
  const span = laneCeilingSpan();
  const list = (a) => (Array.isArray(a) ? a : []);
  const inSpan = (z, pad = 0.25) =>
    Number.isFinite(z) && z <= span.maxZ + pad && z >= span.minZ - pad;
  for (const strand of list(strands)) {
    if (!strand || !Number.isFinite(strand.y) || !Number.isFinite(strand.sag)) continue;
    // The strand's lowest point is its centre dip; anything above that clears
    // the strand, so the roof must clear the dip itself.
    const lowest = strand.y - strand.sag;
    if (inSpan(strand.z) && lowest > y) { y = lowest; what = 'the bunting strands'; }
  }
  for (const lantern of LANE_LANTERNS || []) {
    if (!lantern || !Number.isFinite(lantern.strandZ)) continue;
    // The lantern body hangs below its strand: bottomY from lanternPlacement,
    // but computed here from the strand so this module does not import the
    // placement's own arithmetic. The body is what hangs lowest at the
    // lantern's x, and the roof spans all x, so the body's bottom is the
    // relevant height.
    const strand = list(strands).find((s) => s && s.z === lantern.strandZ);
    if (!strand) continue;
    const dip = Math.sin(Math.PI * ((lantern.x - LANE.minX) / (LANE.maxX - LANE.minX))) * strand.sag;
    const bottom = strand.y - dip - 0.41;
    if (inSpan(lantern.strandZ) && bottom > y) { y = bottom; what = 'the hanging lanterns'; }
  }
  for (const prop of list(props)) {
    if (!prop || !Number.isFinite(prop.height) || !Number.isFinite(prop.z)) continue;
    // A prop counts when its own body reaches the span: the pad is its own
    // half-depth, not a flat allowance, so a tall thing standing clear of the
    // planes (the lamp post at the lane's open far end) is not swept in by a
    // margin it does not occupy. The head is what stands highest, and a lamp
    // head's sphere rides 0.1 m above its post.
    const reach = Number.isFinite(prop.depth) ? prop.depth / 2 : 0.25;
    const head = prop.kind === 'post' ? prop.height + 0.1 : prop.height;
    if (inSpan(prop.z, reach) && head > y) { y = head; what = `the ${prop.kind}`; }
  }
  return { y, what };
}

/**
 * The z span the planes cover, derived from LANE and the authored end gaps:
 * the gate approach and the far dark end stay open. Total: the constants.
 */
export function laneCeilingSpan() {
  const minZ = Number.isFinite(LANE_CEILING_Z_MIN) ? LANE_CEILING_Z_MIN : LANE.minZ;
  const maxZ = Number.isFinite(LANE_CEILING_Z_MAX) ? LANE_CEILING_Z_MAX : LANE.maxZ;
  const lo = Math.min(minZ, maxZ);
  const hi = Math.max(minZ, maxZ);
  return { minZ: lo, maxZ: hi };
}

/**
 * The two canopy half-planes, in the { x, z, y, width, depth, yaw, pitch }
 * frame `shingles.js` and `roofedge.js` read, so world.js can dress them with
 * the passes it already runs. In that frame a point (u, v) of the plane lands
 * at x = x + u*cos(yaw) + v*sin(yaw), z = z - u*sin(yaw) + v*cos(yaw), and a
 * positive pitch tips the FAR edge (v = +depth/2) down. So the west half is
 * yaw -PI/2: its v = +depth/2 edge lands at x = x - depth/2, the west eave,
 * and its ridge edge (v = -depth/2) at x = x + depth/2. The east half is
 * yaw +PI/2. The west half's centre x is therefore the west eave's x plus
 * half the depth, and the east half's the east eave's x minus half. The y is
 * the TOP face's height at the plane's centre, matching the frame.
 */
export function laneCeilingPlanes() {
  const eave = laneEaveHeight();
  const span = laneCeilingSpan();
  const half = (LANE.maxX - LANE.minX) / 2 + LANE_EAVE_OVERHANG;
  const depth = span.maxZ - span.minZ;
  // The frame's y is the TOP face at the plane's CENTRE. The frame describes
  // the dressed surface (shingles and trim sit on the top face), so it sits
  // above the eave the guard measured by the slab's own geometry: the underside
  // at the eave is `eave`, the top face at the eave is one slab drop above
  // that, and the tilted box raises its centre by sin(tilt) over the half-span.
  const drop = laneCeilingSlabDrop(LANE_CEILING_PITCH);
  const rise = laneCeilingEdgeRise(LANE_CEILING_PITCH) * (half / 2);
  const y = eave + drop + rise;
  const z = (span.minZ + span.maxZ) / 2;
  return [
    {
      // West half: eave just outside the west wall, ridge at the lane centre.
      x: LANE.minX - LANE_EAVE_OVERHANG + half / 2,
      z, y, width: depth, depth: half,
      yaw: -Math.PI / 2, pitch: LANE_CEILING_PITCH, trim: true
    },
    {
      // East half: eave just outside the east wall, ridge at the lane centre.
      x: LANE.maxX + LANE_EAVE_OVERHANG - half / 2,
      z, y, width: depth, depth: half,
      yaw: Math.PI / 2, pitch: LANE_CEILING_PITCH, trim: true
    }
  ];
}

/**
 * The ridge beam that closes the seam where the two halves meet: a single box
 * at the ridge height spanning the planes' z range. Total on junk: null.
 */
export function laneRidgeBeam() {
  const span = laneCeilingSpan();
  const eave = laneEaveHeight();
  const half = (LANE.maxX - LANE.minX) / 2 + LANE_EAVE_OVERHANG;
  const drop = laneCeilingSlabDrop(LANE_CEILING_PITCH);
  const top = eave + drop + laneCeilingEdgeRise(LANE_CEILING_PITCH) * half;
  if (!Number.isFinite(top) || !Number.isFinite(span.minZ) || !Number.isFinite(span.maxZ)) return null;
  return {
    x: (LANE.minX + LANE.maxX) / 2,
    z: (span.minZ + span.maxZ) / 2,
    y: top,
    width: 0.14,
    height: 0.16,
    depth: span.maxZ - span.minZ
  };
}

/**
 * Whether the roof clears everything the lane already holds, as
 * { ok, eave, floor, reason } -- the guard the visual claim rests on, holding
 * the roof to the same standard laneBuntingOverhead holds the bunting. The
 * lamp post is exempt by construction (it stands in the open far end), and
 * that exemption is itself checked here: if the span ever grows to cover the
 * post, the guard fails rather than letting the roof silently clip it.
 */
export function laneCeilingClear({ strands = LANE_BUNTING, props = LANE_PROPS } = {}) {
  const opts = { strands, props };
  const eave = laneEaveHeight(opts);
  const tallest = laneTallestFixed(opts);
  const floor = tallest.y + LANE_CEILING_CLEARANCE;
  // The epsilon: the eave is derived from the same measurement the floor is,
  // so the two agree exactly in theory and only in floating-point dust do they
  // differ -- without it the shipped lane would refuse itself.
  if (eave < floor - 1e-9) {
    return { ok: false, eave, floor, reason: `the eave would clip ${tallest.what}` };
  }
  // The lamp post exemption: the post's z must lie outside the span, or its
  // 3.0 m head (0.1 m sphere above that) is inside the planes' reach.
  const span = laneCeilingSpan();
  const post = (Array.isArray(props) ? props : []).find((p) => p && p.kind === 'post');
  if (post && Number.isFinite(post.z) && post.z >= span.minZ && post.z <= span.maxZ) {
    return { ok: false, eave, floor, reason: 'the span grew to cover the lamp post' };
  }
  return { ok: true, eave, floor, checked: tallest.what };
}
