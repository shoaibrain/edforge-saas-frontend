# Release notes — 2026-12-30 (Design baseline CI workflow)

## What changed for schools
No application or user-facing changes. This CI-only update adds the manual `Design baseline (uat)` GitHub Actions workflow to the default branch so the team can run a full 51-screen Design 2.0 parity baseline against `uat`, and skips `landing-parity.mjs` on pull-request runs where the `design-check` environment deploy key is not permitted.

## Behind a flag / known gaps
Unchanged from the previous production release.
