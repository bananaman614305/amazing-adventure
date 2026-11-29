## Current task

**Round 138 (contact-shadow + wall-band axis fix): in progress, unit 1927/1928.**
The review of Round 138 exposed that the `yaw·flat` flatness fix was correct but
the ellipse's major axis was perpendicular to the light line: the full radius
sat on local X (the axis perpendicular to away-from-light) and the squash on
local Y (the away axis). Fixed in `src/world.js`:
- contact decals: `_csScale.set(radius*2*squash, radius*2, 1)` (full extent on
  local Y = away-from-light, squash on local X);
- wall band: `_bwScale.set(width*squash, width, 1)` (width on local Y =
  away-from-light, squash on local X; also fixes the prior no-op where the
  squash was applied to local Z, which `yaw·flat` puts on world up).
Comments in src/world.js, src/contactshadows.js and src/wallshadows.js corrected.
`scripts/test-round138.mjs` gained two checks: contact decals align with the
sun line (min dot 1.000000) and the wall band is flat with its squash in the
ground plane (169/169 flat, ratio 0.402..0.997). `scripts/test-round137.mjs`
was corrected to read column 1 for the aim check. Full unit suite: 1927/1928
(only dist-staleness failing). Round 138 focused browser suite: 6/6 PASS.
Round 137 published as PR #59. dist rebuild pending.

## Next steps
1. Rebuild dist (`node scripts/build-preview.mjs`), commit sources + dist,
   checkpoint, then publish Round 138 via the PR-only fallback (publish.json,
   head = new committed SHA) and end the turn.
2. Read publish-result.json next cycle to confirm the PR number.
3. Run the mobile suite once (expect the host boot timeout, record if it
   repeats) and record the result.
