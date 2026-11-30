## Current task

**Round 147 (make every control discoverable): published as PR #59 at exact
head 8ce6630. Round 148 scouting is in progress; no Round 148 files changed
yet.** New pure `src/helptext.js` owns the desktop and touch wording
(`desktopHelpLines`, `touchHelpLines`, `helpForMode`, `helpSummary`); the start
screen, manifest and README render from it, so C/L/G/M/P are no longer hidden.
Added 21 help-text tests and an 8-check headless Chrome check driving C/L/G.
Manifest regenerated (201 files); dist rebuilt and committed. Unit suite
2012/2012, desktop 463/463, mobile 184/184, focused check 8/8, no console
errors. The tree is clean at the published head. Trusted release channel
remains blocked by host git/size limits, so publication used the PR-only
fallback.

## Next steps
1. Finish Round 148: give the remaining toast-only updates (WebGL restore,
   ledger pickup, touch save, P adaptive resolution) one spoken line each
   from a new pure module, wire them to both toast and `announce()`.
2. Add unit tests and a focused headless Chrome check; run the full unit,
   desktop and mobile suites once each, one browser suite at a time.
3. Rebuild/commit dist, checkpoint the exact head, and publish with the
   PR-only fallback.
