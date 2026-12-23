# Approved screens (CI copy)

The approved EdForge design (locked 17 Dec 2026, review version 1797537947-1549) for every screen
the parity map (`scripts/design-parity/map.json`) captures. CI has no access to the design
review folder, so the production gate compares the built pages against these files.

- Refresh after mapping a new screen or after an approved erratum:
  `node scripts/design-parity/sync-approved.mjs` (reads `DESIGN_REVIEW_DIR`, default the project's
  design-review folder).
- Never edit these files by hand: an edit here changes what "approved" means.
