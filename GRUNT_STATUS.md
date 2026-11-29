## Current task

**Round 139 (shadow ellipse major axis along the sun line): complete, published pending.**
Round 138 left the ellipse's major axis perpendicular to the light line: the full
radius sat on local X and the squash on local Y. Fixed in `src/world.js`:
- contact decals: `_csScale.set(radius*2*squash, radius*2, 1)` (full extent on
  local Y = away-from-light, squash on local X);
- wall band: `_bwScale.set(width*squash, width, 1)` (width on local Y =
  away-from-light, squash on local X; also fixes the prior no-op where the
  squash was applied to local Z, which `yaw·flat` puts on world up).
Comments in src/world.js, src/contactshadows.js and src/wallshadows.js corrected.
`scripts/test-round138.mjs` gained two checks: contact decals align with the
sun line (min dot 1.000000) and the wall band is flat with its squash in the
ground plane (169/169 flat, ratio 0.402..0.997). `scripts/test-round137.mjs`
aim/fullField checks read column 0 (the long axis, which carries the width
after the scale swap). Full unit suite: 1928/1928 pass. Round 137 focused
browser suite: 8/8 PASS. Round 138 focused browser suite: 6/6 PASS. dist
rebuilt and committed (digest 9ec4e146...). Commit 7941173. publish.json
written with head 7941173; publish-result.json reports published as PR #59.
Mobile suite: attempted on this host, hung with no output (consistent with the
host boot timeout pattern noted for previous rounds); recorded as a host
limitation, not a game failure. No game code changed by the mobile run.

## Next steps
1. Read publish-result.json next cycle to confirm the PR number for Round 139.
2. Choose the next round (candidate: review any remaining axis-dependent code
   and the contact-shadow module's squash direction wording).
3. Mobile suite remains a host limitation; retry only if the host recovers.
