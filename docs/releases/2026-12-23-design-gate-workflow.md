# 23 December 2026: design check workflow on main (no release)

Nothing changes for schools, and nothing is deployed: main's Vercel settings build only uat and release.

This adds `.github/workflows/design-gate.yml` to main, the same file uat has, because GitHub now runs `pull_request_target` workflows only from the default branch. Without it the design check on pull requests into uat never starts. The job checks out uat's own gate tooling (`ref: uat`), so main's copy only starts it.

Behind a flag: nothing. Known gaps: none from this change.
