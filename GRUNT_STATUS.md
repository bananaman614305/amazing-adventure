## Current task

Round 165 (plaza fountain water bed) implemented and committed at head 489880f: pure `src/fountain-water.js` (30? tests), debug hook `api.audio.fountainWater`, browser check `scripts/test-round165.mjs` 9/9 PASS, full suite 2323/2323 green, dist rebuilt 216 files. Trusted release verification queued at head 489880f: tests 32bafc21-7454-4b98-890b-f0e73976375a, browser cd8ba348-0667-4dff-8f8a-d2d67a06b64e, mobile aab11057-44ab-48ca-8518-ffa3ba349618 (all queued). Releases: d8b308f7 (164) pull_request (PR #63); fdd3e12f (162), 45e4fbac (161) pull_request (PR #63); e5c4cf05 host-blocked stale_evidence.

## Next steps

1. Poll the three Round 165 verification ids (32bafc21, cd8ba348, aab11057) with verify-status/verify-result; once all exitCode 0, `prepare` with all three ids, self-review, `advance`.
2. Watch releases d8b308f7 / fdd3e12f / 45e4fbac (advance when host allows) and keep reporting the e5c4cf05 host gate in needs-supervision.json at head 489880f.
3. Next round: wire the fountain water bed into the audio graph as a real bed node driven by listener position and phase, mirroring the lane crowd bed.
