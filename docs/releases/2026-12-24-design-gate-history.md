# 24 December 2026: stricter design check on main (no release)

Nothing changes for schools, and nothing is deployed: main's Vercel settings build only uat and release.

The design check on pull requests is now stricter about which design it reads. It reads the design's full history, so it can confirm that the pinned design commit is on the design's main branch before running anything from it. It stops when no approved design is pinned, and it fails instead of falling back to the old screens when the design can't be loaded. uat's copy of `.github/workflows/design-gate.yml` gets the same lines, so both copies stay identical.

Behind a flag: nothing. Known gaps: none from this change.
