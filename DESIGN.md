---
name: EdForge Operator Platform
description: Derived index of the incumbent EdForge design system; canonical rules remain in the referenced repository documents.
colors:
  tint: "#2B6F7A"
  tint-soft: "#DCEDEE"
  tint-ink: "#1F4F56"
  on-tint: "#FFFFFF"
  background-primary: "#F2F4F3"
  background-secondary: "#FFFFFF"
  background-tertiary: "#EAEDEC"
  text-primary: "#1D3533"
  text-secondary: "#4E6663"
  text-tertiary: "#5C6C6B"
  tint-dark: "#5FB0B5"
  background-primary-dark: "#0E1312"
  background-secondary-dark: "#1A2120"
typography:
  body:
    fontFamily: "Inter Variable, Inter, system-ui, sans-serif"
  portal-display:
    fontFamily: "Fraunces, Georgia, Noto Serif Devanagari, serif"
  portal-body:
    fontFamily: "Geist, system-ui, sans-serif"
---

# Design System: EdForge Operator Platform

## Overview

**Creative North Star: calm, spacious, institutional operator clarity with Apple HIG restraint.**

EdForge refines an incumbent multi-tenant operator platform. It does not need a replacement visual language, a startup marketing treatment, or generic AI-design polish. The measure of progress is a complete journey that feels consistent, humane, and obvious—not the number of migrated primitives or suppressed detector findings.

This file is a derived index. Canonical contracts live in:

1. `docs/design/edforge-phone-experience.md` for approved phone behavior and anywhere it explicitly supersedes older guidance.
2. `docs/design/edforge-application-northstar.md` for the application-wide direction, the seven approved decisions, and the remaining epic-lock checks.
3. `docs/design/metric-definition-inventory.md` for metric/state definitions and the cross-surface reconciliation contract.
4. `docs/design/edforge-apple-hig-system.md` for mobile-first primitives, accessibility, request budgets, and module rules.
5. `docs/design-system/README.md`, `page-recipes.md`, `component-states.md`, `forms.md`, and `header-zone-spec.md` for shared operator patterns.
6. `docs/design-system/roadmap-v2.md` for refinement governance.
7. `docs/responsiveness-sprint-plan.md` for responsive validation.

**Key Characteristics:**

- Content first, quiet chrome, clear hierarchy, and plain school-facing language.
- Intentional domain treatments are preserved; approved phone rules use one tint for selection, links, primary actions, and focus.
- Phone interfaces feel native rather than like compressed desktop screens.
- Semantic tokens and shared primitives outrank page-local styling and generic tool advice.
- Loading, empty, error, permission, and success states are designed parts of every workflow.

## Colors

Semantic roles are authoritative. Raw palette colors are not a substitute for `background`, `text`, `border`, `tint`, `action`, and `state` roles.

### Primary

- **Tint** (`#2B6F7A` light, `#5FB0B5` dark): selection, links, primary buttons, active tabs, and focus where the applicable contract calls for tint.
- **Tint Soft / Tint Ink** (`#DCEDEE` / `#1F4F56` light): selected rows, chips, pills, and informational emphasis.
- **On Tint** (`#FFFFFF` light): text on a light-theme tint fill.

### Neutral

- **Grouped page background** (`#F2F4F3` light, `#0E1312` dark).
- **Cells, cards, and sheets** (`#FFFFFF` light, `#1A2120` dark).
- **Inset and pressed surfaces** (`#EAEDEC` light).
- **Primary / secondary / tertiary text** uses the semantic text tokens, not hardcoded grays.

### Named Rules

**The Meaningful Color Rule.** Red, amber, green, and teal communicate status according to the semantic state tokens; they are not decorative substitutions for hierarchy.

**The Surface Precedence Rule.** Intentional desktop domain accents are not automatically drift. Where the approved phone specification requires one tint, that phone specification wins.

## Typography

Inter Variable / Inter is the staff application face. Nepali uses the established Devanagari family and must tolerate longer labels. Fraunces is an intentional portal display face; Geist and Geist Mono are intentional portal body and metadata faces. Signed-out pages use their incumbent Outfit, Caveat, and Mukta families.

Do not replace these families because a generic “overused font” rule fires. The accepted detector exceptions are narrowly scoped in `.impeccable/config.json`.

### Hierarchy

- Root phone title: 28 / 34, weight 700, tight tracking.
- Pushed phone title: 26 / 32, weight 700.
- Compact phone bar title: 17, weight 600.
- Phone body and row titles follow the approved phone scale; inputs are at least 16 px to avoid iOS focus zoom.
- Numeric operational figures use tabular figures where the shared primitive provides them.
- Dense desktop micro-type remains intentional where documented; do not apply marketing-style oversized type to operator screens.

## Layout

The shell owns navigation and `#main-content` is the only scroll container.

- **Phone portrait:** below 768 px, with the approved phone shell and glass dock behavior.
- **Phone landscape:** the documented compact inline bar; no second navigation system.
- **Tablet:** 768–1023 px, icon rail.
- **Desktop:** 1024 px and above, 240 px sidebar.
- **Phone records:** grouped lists and card rows, not desktop tables.
- **Phone overlays:** bottom sheets using the shared presentation contracts.
- **Targets:** at least 44 × 44 px for phone interaction.
- **Overflow:** no sideways page scrolling at 390 × 844 or 727 × 400, in English or Nepali.

Refinement preserves routes, DOM structure, element presence, data, and behavior unless a separately reviewed UX decision changes them.

## Elevation & Depth

Desktop operator surfaces use restrained borders, tonal layering, and reserved elevation. Phone materials may use translucency and blur where they carry meaning, especially the approved floating dock and compact bars.

Glass is not a license for decorative glow. It requires the established material token, a subtle edge, an appropriate floating shadow, a solid fallback when backdrop filtering is unavailable, and a reduced-transparency fallback.

## Shapes

Use the incumbent radii and hairlines from the shared primitives and approved phone specification. Grouped phone lists and cards use gently rounded surfaces; dock and account controls may be capsules or circles where specified.

Do not invent page-local shape variants merely to make a screen look different from its siblings.

## Components

Use the shared catalog before adding local implementations:

- Page frames, headers, grouped lists, rows, cards, and list data views.
- Buttons, icon buttons, fields, selects, comboboxes, search, filters, and filter sheets.
- `StatusBadge`, `InlineAlert`, `EmptyState`, `LoadingState`, and `ErrorState`.
- `Sheet`, `Modal`/`Drawer` with the correct presentation, `FilterSheet`, and `ConfirmSheet`.
- Header Zone `AttentionCorner` and `SelectionContextBar` where already adopted.

The curated animated-icon engine in `packages/theme/src/icon-motion.css` is intentional signature micro-motion. Its spring is not a license for bouncy forms, pages, drawers, or large surfaces. Reduced-motion behavior is required.

## Do's and Don'ts

### Do:

- **Do** trace URL → shell router → module router → tab/step → rendered component before editing UI.
- **Do** treat detector findings as defect evidence to inspect, not proof of poor quality or permission to redesign.
- **Do** verify changed presentation with rendered evidence at the applicable viewport, theme, and state.
- **Do** preserve and lift distinctive polish into shared primitives when standardization is needed.
- **Do** keep accepted exceptions rule-specific, path/value-specific, and reasoned.
- **Do** run `pnpm design:detect:changed` after UI edits and review the result against the canonical documents.

### Don't:

- **Don't** run Impeccable `bolder`, `colorize`, `delight`, or `overdrive` autonomously; they require explicit human design approval.
- **Don't** use detector `--fix --write` as a substitute for design review.
- **Don't** normalize intentional domain accents, portal typography, density, or signature icon motion just to obtain a clean scan.
- **Don't** describe local mock renders as production evidence.
- **Don't** inject failures, create accounts, submit forms, or write data on production for design research.
- **Don't** let Impeccable or OpenDesigner generate a competing EdForge design system.
