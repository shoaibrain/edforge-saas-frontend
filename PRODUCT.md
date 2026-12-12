# Product

<!-- impeccable:product-schema 1 -->

This file is a derived product index for Impeccable and other agents. It records durable facts already established in the repository; it does not create a new product or marketing direction.

## Platform

web

## Users

EdForge serves school operators, teachers, principals, accountants, and administrative staff, with separate student and parent portal experiences.

Representative operating moments are defined in `docs/design/edforge-apple-hig-system.md`: a class teacher taking attendance with a phone in one hand, an accountant collecting a fee while a parent waits, a principal reviewing and approving between meetings, and a subject teacher entering marks for a class.

Many users read Nepali first. Interfaces must support English and Nepali in the same change and must not depend on short English labels fitting on one line.

## Product Purpose

EdForge is a multi-tenant education management information system for student records, academics, people, finance, and school operations. Its purpose is to help school staff make and execute decisions clearly, not merely to display data.

Success is an operator completing a real workflow with confidence and minimal training, across desktop and phone, with honest loading, empty, error, and completed states.

## Positioning

EdForge is an operator platform, not a startup marketing site. Current work improves the signed-in product and signed-out access flows. Retired landing/marketing surfaces and the separate AdminWeb system-admin app are outside this design-review scope.

## Operating Context

The initial operating context includes Nepal and the PABSON archetype, Bikram Sambat dates, NPR currency, Nepali and English content, and school-first local grade-level terminology with canonical projection at reporting boundaries.

Phone use includes mid-range Android devices, intermittent 4G/3G connectivity, one-handed operation, and tasks performed in classrooms and at fee counters. Desktop remains important for dense administrative work.

## Capabilities and Constraints

- One Rsbuild SPA shell lazy-loads the Academics, Finance, and People workspace packages.
- Authentication and tenant context belong to the shell; module routes hand off through the shell and module routers.
- Phone UX is native-feeling mobile web, not a native iOS/Android application.
- The shell owns navigation. Modules do not introduce a second phone navigation system.
- Existing design tokens, shared primitives, route structure, data behavior, accessibility, and intentional domain treatments are preserved during refinement.
- Production and operator tenants are never used for seeded tests, fault injection, account creation, or write flows.
- Public production inspection is read-only. Authenticated production claims require separately authorized read-only evidence; seeded states belong in non-production previews.

## Brand Commitments

Use plain, humane, operator-facing words. Do not expose raw enums, slugs, IDs, implementation exceptions, or vendor jargon when a clear school-facing explanation is possible.

The EdForge name, existing logo assets, Inter staff typography, intentional portal typography, semantic color system, and approved glass materials are incumbent commitments, not candidates for generic tool-driven replacement.

## Evidence on Hand

Canonical product and design evidence includes:

- `AGENTS.md`
- `docs/design-system/README.md`
- `docs/design-system/roadmap-v2.md`
- `docs/design-system/page-recipes.md`
- `docs/design-system/component-states.md`
- `docs/design-system/header-zone-spec.md`
- `docs/design/edforge-apple-hig-system.md`
- `docs/design/edforge-phone-experience.md`
- `docs/design/edforge-application-northstar.md`
- `docs/design/pilot-readonly-review-2026-12-12.md`
- `docs/design/metric-definition-inventory.md`
- `docs/responsiveness-sprint-plan.md`
- `docs/design-system/visual-review-2026-12.md`

## Product Principles

1. **Content and decisions first.** Chrome recedes; the next meaningful action is clear.
2. **Native, not shrunken.** Phone workflows are designed for thumbs, sheets, lists, and constrained networks rather than compressed desktop layouts.
3. **One journey, one language.** Shared patterns behave consistently across modules and roles.
4. **Honest states.** Loading, empty, error, permission, and completed states explain what is happening and what the operator can do next.
5. **Evidence before change.** A visual claim identifies its environment, route, viewport, theme, authentication state, and observed evidence.

## Accessibility & Inclusion

The design contracts require semantic color and contrast, visible keyboard focus, reduced motion, reduced transparency fallbacks, 44 × 44 px phone tap targets, 16 px phone input text, English/Nepali resilience, and no horizontal page scrolling at the documented phone sizes.
