## Current task

**Round 140 (window-spill decal composition fix): complete, published pending.**
Round 139 left one instanced decal field still using the old `flat·yaw` composition:
`src/world.js` window-spill pools were built with `_spQuat.copy(_spFlat).multiply(_spYaw)`,
which tilts the disc's normal off vertical. Fixed to `_spQuat.copy(_spYaw).multiply(_spFlat)`
(yaw·flat), matching the contact and wall decals. New `scripts/test-round140.mjs`
confirms all 12 pools lie flat (12/12, 0 tilted) and the mesh is present on
full tier at night. Unit suite: 1928/1928 pass. dist rebuilt and committed
(digest 8ced7688...). Commit 6e73c99. publish.json written with head 6e73c99.

## Next steps
1. Read publish-result.json next cycle to confirm the PR number for Round 140.
2. Audit remaining decal fields for the same flat·yaw bug (moss uses flat*spin
   about its own normal, which is the correct composition for its spin axis;
   confirm no other field stands on edge).
3. Mobile suite remains a host limitation; retry only if the host recovers.
