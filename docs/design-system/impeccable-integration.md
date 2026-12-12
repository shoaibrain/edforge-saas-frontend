# Impeccable integration — design governance and detector workflow

**Status:** initial advisory integration
**Tool:** `impeccable@4.13.9`
**Installed engine:** `0.1.45`
**Scope:** `edforge-saas-frontend` tenant product only

## 1. Purpose

Impeccable adds a second review lens for UI anti-patterns and AI-design slop. It does not replace EdForge’s design system, Apple-HIG phone contracts, token ESLint rules, unit tests, CSS-contract tests, rendered QA, or human design review.

The integration is deliberately incremental:

1. Record incumbent product/design context.
2. Establish a clean, correctly scoped source baseline.
3. Run advisory PR annotations.
4. Validate rendered surfaces separately.
5. Add a blocking merge-base changed-file gate only after the advisory results are triaged.

## 2. Source of truth and precedence

Canonical references remain:

- `AGENTS.md`
- `PRODUCT.md` for durable product facts
- `DESIGN.md` for a derived index of the incumbent visual system
- `docs/design-system/*`
- `docs/design/edforge-apple-hig-system.md`
- `docs/design/edforge-phone-experience.md`
- `docs/responsiveness-sprint-plan.md`

`PRODUCT.md` and `DESIGN.md` link to the canonical documents; they do not create a competing design language. Where the approved phone-experience document explicitly supersedes older HIG guidance, the phone-experience document wins.

Retired landing/marketing surfaces and AdminWeb are excluded.

## 3. Installed project files

The project-scoped OpenCode installation contains:

- `.opencode/commands/impeccable.md`
- `.opencode/skills/impeccable/`

It was installed without provider hook manifests. OpenCode sessions therefore use explicit context/detector commands rather than relying on an automatic edit hook.

Shared detector policy lives in `.impeccable/config.json`. Developer-local overrides belong in `.impeccable/config.local.json`, which is gitignored.

## 4. Local commands

```bash
# Full in-scope source review
pnpm design:detect

# Working-tree UI changes only
pnpm design:detect:changed

# Machine-readable output; redirect somewhere outside the repository
pnpm --silent design:detect:json > /path/to/impeccable-report.json

# Show shared and local exceptions
pnpm design:ignores

# Resolve product/design context before a UI task
npx --yes impeccable@4.13.9 context --target <file>
```

The scripts pin `impeccable@4.13.9` through `npx --yes`; they do not alter the application dependency graph or AdminWeb. Using `npx` also preserves the repository's pnpm `minimumReleaseAge` policy instead of adding a release-age exception for a newly published tool version.

### Meaning of `--changed`

Detector `--changed` scans modified, staged, and untracked UI files in the **current working tree**. It does not calculate a PR merge-base. It is appropriate locally, but a required PR gate must instead:

1. Check out sufficient git history.
2. Compute `git merge-base HEAD origin/<base-branch>`.
3. Collect added/changed/renamed UI files against that merge-base.
4. Remove deleted files and out-of-scope paths.
5. Pass the explicit remaining file list to `impeccable detect`.

## 5. Baseline from fresh `origin/main`

Baseline source commit: `cf75aee1`
Scan targets:

```text
apps/shell/src
apps/academics/src
apps/finance/src
apps/people/src
packages/ui/src
packages/theme/src
```

Raw source-only result before project exceptions:

| Rule | Count | Disposition |
| --- | ---: | --- |
| `bounce-easing` | 38 | Intentional shared signature-icon motion; accepted only for specific values in `packages/theme/src/icon-motion.css` |
| `overused-font` | 3 | Two intentional portal-font loader hits accepted; one test-fixture hit excluded with tests |
| `side-tab` | 3 | Left active for portal design review |
| **Total** | **44** | **41 excluded/accepted with reasons; 3 remain active** |

Configured baseline:

| Rule | Count | Files |
| --- | ---: | --- |
| `side-tab` | 3 | `apps/shell/src/pages/portal-shared/PortalCourseCard.tsx`, `apps/shell/src/styles/family-portal.css` (two) |
| **Total** | **3** | No other active source findings in the configured scan |

The machine-readable summary is committed at `.impeccable/baseline.json`. It is evidence for future ratcheting, not a claim that occurrence count equals UX defect count.

### Out-of-scope exclusions

Tests and stories are excluded because they are not operator-facing UI:

- `**/__tests__/**`
- `**/*.test.*`
- `**/*.spec.*`
- `**/*.stories.*`

These exclusions do not waive application defects.

### Accepted active-code exceptions

Exceptions are rule-specific and path/value-specific:

- `overused-font=fraunces` in `apps/shell/src/lib/font-stylesheets.ts`: intentional portal display face.
- `overused-font=geist` in the same loader: intentional portal body/metadata face.
- `bounce-easing` for `var(--ease-spring)`, `sigBounce`, and the exact spring bezier in `packages/theme/src/icon-motion.css`: curated signature micro-motion with reduced-motion handling.

The icon exception is not a waiver for springy pages, forms, drawers, large surfaces, or unrelated files.

## 6. Design-system drift checks are initially disabled

`.impeccable/config.json` sets `detector.designSystem.enabled` to `false`.

Reason: generic drift checks must not contradict EdForge’s existing semantic-token ESLint rules, HIG ratchet, domain treatments, or approved phone specifications. `DESIGN.md` currently serves as a derived index, not a complete machine-verifiable token export.

Before enabling these checks:

1. Extract and review the actual token mapping.
2. Compare findings against existing ESLint/HIG gates to avoid duplicate blocking rules.
3. Test on a small operator slice.
4. Record intentional exceptions with reasons.
5. Obtain design-owner approval.

## 7. Advisory CI

`.github/workflows/ci.yml` adds an `Impeccable UI review (advisory)` job for PRs and manual runs when UI-related paths change.

Properties:

- Uses the same pinned package version.
- Runs the full in-scope source scan without installing the application workspace.
- Emits GitHub annotations with `--github`.
- Uses `continue-on-error: true`, so findings do not block merging during triage.
- Requires no browser, application build, secrets, or production access.

Advisory mode is intentional. Do not make the job required until the team has reviewed its signal and the future merge-base changed-file behavior is implemented.

## 8. Promotion to a blocking gate

Before promotion:

- [ ] Advisory findings have been triaged by rule and root cause.
- [ ] The three active `side-tab` findings have an explicit design disposition.
- [ ] Exceptions remain narrow and current.
- [ ] CI passes an explicit merge-base file list rather than relying on working-tree `--changed`.
- [ ] New findings fail the job; pre-existing baseline findings do not block unrelated files.
- [ ] The corresponding branch-protection check is made required deliberately.
- [ ] Rendered evidence requirements remain in place; a clean static scan is not visual approval.

`--fix`, `--write`, and autonomous redesign commands are not part of CI.

## 9. Rendered validation is a separate requirement

Source scans run regex/pattern rules. They cannot establish mobile layout quality, actual contrast, focus visibility, empty-state quality, or journey consistency.

Use the matrix in `docs/design-system/visual-review-2026-12.md`:

- Public production login only for `live-public` checks.
- Seeded hosted previews for Home onboarding, Finance Invoices, error states, and authenticated workflows.
- Sequential desktop/tablet/phone widths, light/dark where applicable, and English/Nepali where text layout changes.
- No production fault injection or write flows.

Impeccable URL scans support `--viewport WxH`, but they still require a safely reachable URL and the same evidence labels. Do not point an authenticated scan at an operator tenant.

## 10. Agent protocol

`AGENTS.md` defines the required route trace and UI review protocol. In short:

1. Read the applicable canonical design documents.
2. Trace route → page → tab/step → rendered component.
3. Resolve Impeccable context before UI work when useful.
4. Run `pnpm design:detect:changed` after UI edits.
5. Inspect findings against EdForge’s incumbent system.
6. Capture rendered evidence for non-trivial presentation changes.
7. Never treat detector output as permission to redesign.

`bolder`, `colorize`, `delight`, and `overdrive` require explicit human design approval. OpenDesigner may provide accessibility/motion checklists, decision records, or read-only drift analysis, but must not generate a replacement EdForge design system.
