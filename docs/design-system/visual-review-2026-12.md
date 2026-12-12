# EdForge UI/UX visual review — December 2026

**Status:** evidence-corrected review and validation backlog
**Scope:** tenant-facing EdForge web product
**Excluded:** retired landing/marketing surfaces and the separate AdminWeb system-admin app

## 1. Why this review was corrected

An initial review used a local development server, seeded E2E authentication, and mocked API responses. Those captures were initially described too strongly. They are not production evidence.

The local checkout used for those captures also predates the current signed-out redesign. A fresh worktree from `origin/main` (`cf75aee1` at the start of this review) contains newer signed-out screens and the approved Apple-HIG phone specifications. Local observations from the old checkout must not drive production remediation without fresh evidence.

## 2. Evidence labels

Every subsequent UI review should use these labels:

| Label | Meaning |
| --- | --- |
| `live-public` | A public production URL rendered in a real browser without authentication or writes |
| `production-authenticated-readonly` | A separately authorized, read-only authenticated production observation |
| `preview-seeded` | A non-production hosted build with seeded auth/API fixtures |
| `local-mocked` | A local development render with mocked data; useful for development, not a production claim |
| `source-inference` | A conclusion from source, HTTP, or static analysis without rendered evidence |

A finding should record its environment, exact route, viewport, theme, authentication state, and observation. Screenshots establish pixels; DOM/computed styles establish layout and style facts; source inference explains causes but does not substitute for either.

## 3. Evidence collected for this corrected review

### Independent read-only agent

The independent agent reviewed the roadmap and integration plan and performed production HTTP/source inspection. It had no browser tools, rendered no pages, and made no viewport claims.

Its useful contributions were:

- Preserve the existing design-system authority and refinement rules.
- Treat `PRODUCT.md` and `DESIGN.md` as derived indexes, not competing design law.
- Use merge-base changed-file lists for a future PR gate rather than assuming detector `--changed` understands PR history.
- Keep seeded Home, Finance, and error-state validation in non-production previews.
- Preserve the signature icon spring with a narrow, reasoned exception.

### Live production browser supplement

One Chromium session rendered `https://edforge.app/login` at **1000 × 700**. Evidence consisted of the accessibility tree, rendered DOM, computed styles, keyboard navigation, console messages, and script network requests. No credentials were entered and no forms were submitted.

`https://edforge.app/home` redirected the unauthenticated session to `/login`; Home and other authenticated production surfaces were not inspected.

No pixel screenshot was captured during that check, so this is a live rendered-DOM review, not a complete visual screenshot audit.

## 4. Production-verified observations

### 4.1 Login renders successfully

`https://edforge.app/login` rendered the Sign in interface with no reported browser console errors. Required entry and async scripts returned HTTP 200 as JavaScript.

The current entry runtime maps chunk `9136` to:

```text
/static/js/async/9136.41725721.js
```

That response has `Content-Type: application/javascript` and contains JavaScript.

### 4.2 The suspected production bootstrap blocker was not reproduced

The independent agent found that `/static/js/async/9136.c373cf62.js` returned SPA HTML and inferred a possible bootstrap failure. The live browser established that this hash is not required by the current runtime; the required `41725721` chunk loads correctly.

**Disposition:** withdrawn as a current production defect.

A preventive deployment check is still valuable:

- Parse the deployed entry HTML/runtime and assert required JS/CSS assets have the expected content type.
- Return 404 for missing `/static/*` assets rather than SPA HTML.
- Keep entry HTML and hashed chunks atomic across deployment.

This is deployment hardening, not evidence of an existing outage.

### 4.3 The enabled Sign in button meets normal-text contrast

The live enabled button measured:

| Property | Value |
| --- | --- |
| Foreground | `rgb(255, 255, 255)` |
| Background | `rgb(43, 111, 122)` |
| Calculated contrast | **5.74:1** |
| Size | 378 × 48 px at the inspected viewport |
| Typography | 16 px, weight 600 |
| State | Enabled |

**Disposition:** the earlier pale-mint/low-contrast production claim is withdrawn. It belonged to an older local render.

Normal, hover, keyboard-focus, and genuinely disabled states should still be captured together at desktop and mobile widths before changing this component.

### 4.4 Current signed-out help copy is school-facing

Production includes:

> Accounts are created by your school. Can't sign in? Ask your school office.

The older “powered by AWS Cognito” copy was not present in the rendered page. The earlier vendor-copy finding is withdrawn.

### 4.5 Basic keyboard traversal is present

Keyboard navigation reached EdForge home, Email, Password, Show password, Forgot password, and Sign in in a logical order. The Sign in button entered `:focus-visible` and received a 3px outline; other inspected links and the password-visibility control received the teal focus outline.

This does not replace a pixel-level focus-ring contrast review, but it is not evidence of keyboard inaccessibility.

## 5. Claims that remain unverified

The following are `local-mocked` observations from an old checkout. None is a confirmed production defect:

| Observation | Required fresh evidence |
| --- | --- |
| At 390px, `/home` retained an expanded sidebar and clipped content | Render the current shell at 375/390px; measure sidebar/content bounds, `#main-content`, document overflow, and navigation reachability |
| Home onboarding completed rows had very low contrast | Seeded completed/current/incomplete checklist states with screenshots and computed foreground/background values in both themes |
| Home and Settings duplicated onboarding | Compare routed components and state ownership; a second entry point is not automatically a defect |
| Attendance chart left a large blank area | Seed the no-data state and compare against the shared `EmptyState` recipe |
| Finance showed Generate Invoice in both header and empty state | Render `/finance/invoices` empty state and review whether simultaneous actions are redundant |
| Invoice KPI caption said `0 loaded` | Check empty, partial, and populated fixtures; determine whether this is pagination language or technical copy |
| MFE error boundaries printed raw `studentId`/`staffId` exceptions | Reproduce only in a seeded preview; validate friendly copy, retry/support, and collapsible diagnostics |

Do not inject faults into production to test error boundaries.

## 6. Current north star

The governing direction is broader and more specific than the initial desktop-only review assumed.

### Operator product

`docs/design-system/roadmap-v2.md` calls for **Google-for-Education operator quality plus Apple HIG restraint**: calm, spacious, institutional, intuitive, and consistent across a complete journey. It is a discipline-and-governance project, not a redesign.

Binding refinement rules include:

- Preserve routes, DOM structure, data, element presence, and intentional motion during refinement.
- Standardize by lifting bespoke polish into shared primitives, not stripping it away.
- Definition of done is visual parity or improvement, not zero warnings.
- Existing typecheck, token ESLint, CSS-contract, unit, interaction, and HIG ratchets remain authoritative.

### Phone experience

`docs/design/edforge-apple-hig-system.md` and the later approved `docs/design/edforge-phone-experience.md` establish:

- Native-feeling mobile web, not shrunken desktop boxes.
- Shell-owned navigation and one content scroll container.
- No phone tables; grouped lists/card rows and pushed detail screens.
- Bottom sheets for phone overlays.
- One tint for selection, links, primary actions, and focus where the approved phone contract applies.
- At least 44 × 44 px phone targets and 16 px phone input text.
- No horizontal page scrolling at 390 × 844 or 727 × 400, in English or Nepali.
- Lean headers, role-specific content, one shared list data view, and honest plain-language states.
- Floating glass materials where meaningful, with solid and reduced-transparency fallbacks.
- Evidence-led changes and owner review for visual direction.

Where the phone-experience document explicitly supersedes an older HIG section, the phone-experience document wins. Intentional desktop domain accents are not automatically drift.

## 7. Pilot validation matrix

### Public login — `live-public`

Route: `https://edforge.app/login`

Check at 1440px and 375/390px:

- Enabled, hover, keyboard-focus, and disabled button treatment.
- Contrast and visible focus against adjacent colors.
- Password visibility and Forgot password reachability.
- English and Nepali layout.
- Console errors and failed asset requests.
- No horizontal overflow or clipped controls.

Do not enter credentials or submit the form as part of a public design review.

### Home onboarding — `preview-seeded`

Route: `/home`

Fixtures:

- Completed, current, and incomplete checklist items.
- No-data chart state.
- Loading and error states where supported.
- Light/dark and 375/768/1024/1440 widths.

Check:

- Completed-row legibility.
- Shared `EmptyState` use rather than unexplained blank regions.
- Home/Settings state ownership and whether the workflows actually compete.
- Preservation of Header Zone behavior and phone navigation.

### Finance Invoices — `preview-seeded`

Canonical route: `/finance/invoices` (`/finance/billing/invoices` is a legacy redirect).

Fixtures:

- Empty, partially loaded, populated, and error states.

Check:

- Header versus empty-state CTA composition.
- Operator-facing KPI captions.
- Shared state primitives and list/card behavior.
- `AttentionCorner`, selection-toolbar morphing, mobile sheets, and focus restoration.

### Shared responsive matrix

For shell, sidebar, table/list, or header-zone changes, run sequentially at **375 / 768 / 1024 / 1440px**. Add **320px** for attention pills or selection-action rails, and include **727 × 400** for phone landscape where applicable.

Assert actual clipping, overflow, unreachable navigation, hidden focus, and inaccessible controls—not merely whether a sidebar is expanded.

## 8. Review priorities

1. **Adopt evidence labels everywhere.** Do not convert local mock observations into production incidents.
2. **Finish public login rendered validation** at the required sizes and states before proposing visual changes.
3. **Run the seeded Home and Finance pilot** and promote only reproduced defects.
4. **Review the three remaining `side-tab` detector findings** as portal design decisions; consolidate into a shared callout only if that improves consistency without flattening intentional portal character.
5. **Add the preventive deployed asset-graph smoke** independently of visual refinement.
6. **Preserve the incumbent system.** Impeccable and OpenDesigner advise; they do not define EdForge’s direction.

## 9. Resource constraints

Use hosted preview/CI for seeded browser matrices and static baseline scans. Run one browser at a time. Do not start the full local `dev:mvp` stack, browser fleets, or production builds on memory-constrained development machines merely for design review.
