# Palette sprint: crayon colours in @edforge/theme

Nov 17, 2026

## Summary

One frontend-only sprint swaps the theme to the crayon palette by changing token values, not names, so most of the app repaints without touching its code. Users see a daylight mint canvas, brand teal actions, colour at rest in summary bands and the sidebar, and a calm dark theme instead of the neon one. The source of truth is the [EdForge design system](../design-system/index.html) (v6: Daylight + Dusk, 74 contrast checks passing).

In scope: `@edforge/theme`, the shell chrome and sidebar, and shared `@edforge/ui` components. Out of scope: AdminWeb, the landing page (`--lp-*`) and the sign-in page (its own tokens, PR #476). The course create and edit sprint starts after this one ships.

## Colour surface today

Most screens already read semantic tokens, so the swap reaches them for free; the risk sits in roughly 1,200 hardcoded colours spread over about 150 files. Counted on `edforge-saas-frontend@origin/main`, 2026-11-17, excluding tests and the landing page.

| Source | Count | Repaints with the token swap? |
| --- | --- | --- |
| Semantic tokens in `packages/theme/src/base.css` (`:root`, `.dark`) | \~60 tokens | Yes |
| Shell chrome `--shell-*` in `apps/shell/src/index.css` | \~35 tokens × 2 themes | Yes (P2) |
| Sidebar accents `--a-*` in `packages/theme/src/icon-motion.css` + `--accent-*` uses | 9 hues; 148 uses in 43 files | Yes, once remapped (P2) |
| Coolors palette classes (`text-golden-600`, `bg-rust-400` …) | 194 in 47 files | No: fixed scales |
| Default Tailwind palette classes (`text-emerald-600`, `bg-gray-100` …) | 225 in 89 files | No |
| Hex literals in `.ts`/`.tsx` | 434 in 71 files | No |
| `rgba(r,g,b,a)` literals | 364 in 38 files | No |

The heaviest hex files: `AcademicSetupTab.tsx` (66), `CSVImport.tsx` (35), `BillingHealthCard.tsx` (22), settings `StructureTab.tsx` and `school-detail.tsx` (15 each), calendar `event-types.ts` (14). Guard rails already exist: `contrast.test.ts` reads `base.css` for both themes, and `eslint-design-system.js` has `no-hardcoded-colors` (its reach to inline styles needs checking).

## Tickets

Five tickets on `sprint/theme-s1-crayon-palette`, frontend repo only; P1 lands first because every other ticket reads its tokens.

| Ticket | Files | Done when |
| --- | --- | --- |
| P1 Tokens | `packages/theme/src/base.css` (`:root`, `.dark`, `@theme`), `packages/ui/.../contrast.test.ts` | Every production token name keeps its meaning with Daylight / Dusk values; `crayon-*`, `area-*` and `sky-*` added as `@theme` colours so Tailwind utilities exist; the contrast test covers all 74 pairs from the design system and passes |
| P2 Shell and sidebar | `apps/shell/src/index.css`, `Sidebar.tsx`, `packages/theme/src/icon-motion.css`, `motion/signatures.ts` | Frame is daylight mint (dark: #0f1715); the active pill is the area soft with area-ink label and icon (replaces the 92% accent mix, about 2.5:1 today); the 9 `--a-*` hues point at the crayon box; `MODULE_HUE` follows the area map (Academics violet, Finance gold, People orange, Home teal, Settings neutral) |
| P3 Shared components | `StatBand.tsx`, `FilterTabs.tsx`, `forms/Switch.tsx`, `hooks/useV2ChartColors.ts`, `V2AlertItem.tsx` | StatBand takes a `hue` prop so chips show colour at rest; FilterTabs' active text uses `action-primary-fg`; the Switch off track uses `border-primary`; chart series come from crayon tokens in both themes |
| P4 Shared hardcoded colours | `packages/ui` and `apps/shell` chrome only | Coolors and default Tailwind palette classes, hex and `rgba()` in shared code replaced by semantic tokens; app modules left to the follow-up |
| P5 Visual QA | Playwright screenshots | Before/after set reviewed in both themes and at 390px (Visual QA below) |

The legacy Coolors scales (`--color-ink-*` … `--color-rust-*`) stay defined this sprint so the 194 remaining app classes keep rendering; they are deleted once the follow-up empties them.

## Token mapping rules

Values come from the design system's `tokens.json` by name; nothing is re-picked by eye in code.

- **Format.** Production stores `R G B` triplets for `rgb(var(--x) / alpha)`; each hex converts once, by script, into the triplet. Aliases stay `var(--other)`.
- **Alphas stay.** Wherever code applies an alpha (cards at `border-primary` / 60%, StatBand at 35%, dividers at 15%), it stays; `border-primary` is now a 3:1 colour designed for those alphas.
- **Both themes.** Every token gets its `.dark` value; Dusk replaces navy (#0f1117, #161b27) with green-teal surfaces and the neon state inks with soft tints.
- **New families are additive.** `crayon-*` (6 hues × soft, crayon, ink + green), `area-*` and `sky-*` join `@theme` as colours; no existing name is removed.
- **Accent remap.** `accent-academics` → violet, `accent-finance` → gold, `accent-attendance` → blue, `accent-enrollment` and `accent-coral` → orange, `accent-reports` → teal; each `-text` points at the matching ink.
- **Brand action.** `action-primary-bg` becomes teal #2b6f7a (from green #0f6e56); `border-focus` becomes #418f95.

The P1 PR description carries the old → new value of every token, so review reads a table, not a CSS diff.

## Quality gates, visual QA and release

The sprint ships when the screens match the design system in both themes and nothing regresses in contrast.

- **Per PR:** `pnpm turbo typecheck`, `pnpm turbo lint`, `pnpm vitest run` (including the extended `contrast.test.ts`).
- **Visual set:** Playwright screenshots before and after for Home, Finance overview, invoice detail, receipt detail, Record payment, Curriculum list, course detail and Settings, each in light and dark at 1440px and 390px (32 shots).
- **Design review:** the owner compares the after-set with the design system and the Curriculum canvas; anything off goes back to its ticket.
- **Release:** frontend only, no backend deploy. A Vercel preview of the sprint branch is checked in both themes, then the owner merges `deploy(theme): Sprint 1`. Rollback is a revert of that PR.

## Follow-up: app-level cleanup

The remaining app colours move to tokens module by module, inside each module's own redesign sprint, with a ratchet so the count only falls.

- A CI check counts hex, `rgba()` and palette classes per app and fails if a PR raises any count; the baseline is this sprint's end state.
- `no-hardcoded-colors` is extended to inline `style` values if it does not already cover them.
- Academics goes first, with the course pages sprint (`subject-colors.ts`, `CourseTypeChip.tsx`, `student-gradient.ts`, `CSVImport.tsx`); Settings (`AcademicSetupTab.tsx` and siblings) and Finance (`BillingHealthCard.tsx`, `RecentPaymentsCard.tsx`) follow in their own sprints.
- When the Coolors classes reach zero, the legacy `--color-ink-*` … `--color-rust-*` scales are deleted.

## Decisions needed

Decided 2026-11-17: AdminWeb stays out; this sprint touches only the frontend MFE platform. The sign-in PR #476 is a reference for now and merges later.

- [ ] Default theme for new users: keep following the device setting (today), or default to Daylight
