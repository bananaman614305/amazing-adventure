## Current task

**Round 142 (repeatable decal audit): complete, pending final commit.**
Round 142 closes the long-standing decal audit next step without changing game
sources. `scripts/test-round142.mjs` boots the real page, pins quality, and
audits the instance matrices of all seven instanced ground decal fields:
`window-spill`, `border-wall-shadow-band`, `contact-shadows`, `courtyard-moss`,
`meadow-puddles`, `ground-cloud-shadows` and `rain-splash`. It checks that
every normal is world-up, that contact and border-wall squash lands on local X,
that window-spill keeps equal in-plane axes, saves `round142-decals.png`, and
restores the observed boot quality and adaptive flag. First browser run: 10/10
PASS, no page errors, about 31 s. A later edit adds missing-mesh guards so a
structural regression becomes a FAIL with evidence, records/restores both boot
quality values, and verifies the restore. Committed as f83659b2 (the first
audit script commit was a3e6ed0); the improved browser run is 11/11 PASS,
including quality restore, exit 0. No source change means no dist rebuild is
needed. Unit suite after the edit: 1939/1939 pass (exit 0); the full mobile
suite is running separately and has not reported yet.

## Next steps
1. Record the mobile suite result when it finishes, update this checkpoint with the exact final head and publication state, refresh publish.json and end the turn for PR-only publication.
2. Begin the next small playable/visual improvement, choosing from the pure-module candidates surveyed this cycle (inventory/reputation change announcements or journal ordering).
3. Keep the trusted release channel's host git/size blockage in mind; use the PR-only fallback if it remains unavailable.
