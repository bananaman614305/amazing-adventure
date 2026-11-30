// Pure ground-surface classification: "what is under this point?".
//
// Footsteps should change with the ground -- a splash at the fountain, a
// footfall on stone in the lane, a scuff on the terrace, grass underfoot in the
// park. The audio module needs a stable, testable answer to that question, and
// it must not drag Three.js or the DOM into the decision. So this module names
// surfaces from the already-pure geometry constants (terrain, areas, assets)
// and returns a string the audio layer can key on. world.js keeps the heights;
// ground.js only says what kind of ground a point is.

import { TERRACE } from './terrain.js';
import { PLAZA, LANE } from './areas.js';
import { FOUNTAIN_SPOT } from './assets.js';

// The walkable water is the fountain's basin: the stand-in CylinderGeometry has
// radius 1.3, so that is the edge a player can actually stand at. The ripples
// reach 1.6 but that outer ring is not walkable water.
export const FOUNTAIN_BASIN_RADIUS = 1.3;

// The whole walkable footprint, covering both areas: the plaza (z -17.5..17)
// and the lane (z -26..-17.5) share x -17..17. Anything inside this box that is
// not one of the named surfaces is grass; anything beyond it is 'outside'.
export const WORLD_BOUNDS = Object.freeze({ minX: -17, maxX: 17, minZ: -26, maxZ: 17 });

// The surface names, frozen so callers and tests share one canonical list and a
// typo cannot quietly introduce a seventh surface the audio layer never handles.
export const SURFACES = Object.freeze(['water', 'lane', 'terrace', 'plaza', 'grass', 'outside']);

/**
 * True when (x, z) lies inside a {minX,maxX,minZ,maxZ} rectangle, edges count
 * as inside. Total: a non-finite coordinate or a junk rect is simply not inside,
 * so a broken position can never read as a surface and this never throws.
 */
export function pointInRect(x, z, rect) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (!rect || typeof rect !== 'object') return false;
  const { minX, maxX, minZ, maxZ } = rect;
  if (![minX, maxX, minZ, maxZ].every(Number.isFinite)) return false;
  return x >= minX && x <= maxX && z >= minZ && z <= maxZ;
}

/**
 * The named surface under a world point. Total by construction: non-finite or
 * missing coordinates fall back to 'outside', because a broken position must
 * never be mistaken for walkable ground.
 *
 * Order is the contract. Water is checked first even though the fountain sits in
 * the plaza, so the basin reads as water rather than plaza stone. The lane comes
 * before the terrace and plaza because it is a distinct corridor. The terrace
 * (and its ramp) is named before the plaza so the raised gallery is not reported
 * as the courtyard it stands in. Grass is the catch-all inside the world box.
 */
export function surfaceAt(x, z) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 'outside';

  // 1. Water: the fountain basin, checked before the plaza it sits in.
  const dx = x - FOUNTAIN_SPOT.x;
  const dz = z - FOUNTAIN_SPOT.z;
  if (dx * dx + dz * dz <= FOUNTAIN_BASIN_RADIUS * FOUNTAIN_BASIN_RADIUS) return 'water';

  // 2. Lane: the market corridor north of the plaza.
  if (pointInRect(x, z, LANE)) return 'lane';

  // 3. Terrace and its ramp: reuse the containment test rather than re-deriving
  //    floorHeightAt, which is world.js's job.
  if (pointInRect(x, z, TERRACE) || pointInRect(x, z, TERRACE.ramp)) return 'terrace';

  // 4. Plaza: the original courtyard, once water/terrace are excluded.
  if (pointInRect(x, z, PLAZA)) return 'plaza';

  // 5. Grass: inside the walkable world but none of the surfaces above.
  if (pointInRect(x, z, WORLD_BOUNDS)) return 'grass';

  // 6. Anything beyond the world footprint.
  return 'outside';
}