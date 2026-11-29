## Current task

**Round 140 (window-spill decal composition fix): complete at exact head 0f15c72e580cc08d5daf70f821189614346bb54f.**
Round 139 left one instanced decal field still using the old `flat·yaw` composition:
`src/world.js` window-spill pools were built with `_spQuat.copy(_spFlat).multiply(_spYaw)`,
which tilts the disc's normal off vertical. Fixed to `_spQuat.copy(_spYaw).multiply(_spFlat)`
(yaw·flat), matching the contact and wall decals. New `scripts/test-round140.mjs`
confirms all 12 pools lie flat (12/12, 0 tilted) and the mesh is present on
full tier at night. Unit suite: 1928/1928 pass. dist rebuilt and committed
(digest 8ced7688...). publish.json written with head 0f15c72. publish-result.json
is stale and still reports PR #59 at 108c122.

## Next steps
1. Audit the remaining instanced decal fields (moss, puddles, cloud shadows, rain splashes) in a repeatable browser check and fix any composition that leaves a normal off vertical.
2. Retry the mobile suite only if the host recovers; otherwise record it as a host limitation.
3. Choose the next small playable or visual improvement after the decal audit is clean.
