# 03 · Design reference (as shipped on `main`)

The design source is **frontend `main`**: `packages/theme`, `packages/ui`, and the Wave 2 and Wave 3 boards. #573 (the Wave 1 handoff) explains where the language came from, but it is behind `main`. Where the two differ, `main` wins.

## 1. Rule: keep the structure, change the colour

- Use **semantic tokens only**: `background-*`, `text-*`, `border-*`, `action-*`, `state-*`, `crayon-*`, `area-*`, `accent-*` and `--shell-*`.
  - Never hex, `rgba()`, Tailwind palette colours or Coolors classes.
  - Don't use `text-white`; use the `-fg` or `on-accent` token.
- **Two guards enforce this**:
  - `packages/config/eslint-design-system.js` blocks hardcoded colour classes, arbitrary sizes, local form styles and presentation `style={}` keys;
  - `packages/ui/src/components/__tests__/no-hardcoded-colors.test.ts`.
- **Idiom:** tokens are stored as `R G B` triplets and used as `bg-[rgb(var(--background-secondary))]`, or through the `@theme` aliases (`--color-crayon-*`, `base.css:139+`).
- **Legacy palette:** the old Coolors palette (`--color-ink-*`, `teal-*`, `cyan-*`, `aqua-*`, `vanilla-*`, `golden-*`, `caramel-*`, `rust-*`, `base.css:26–124`) is still defined. Don't use it in new UI. If the walk finds it on a page, record it as drift.

## 2. Tokens (`packages/theme/src/base.css`)

### Daylight (`:root`, from `base.css:193`) and Dusk (`.dark`, from `base.css:355`)

| Role | Daylight | Dusk | Use |
|---|---|---|---|
| Shell frame | `--shell-page-bg` #e6f0e0 (`apps/shell/src/index.css:100`) | #0f1715 (`:161`) | Topbar, sidebar and page background, as one seamless surface |
| Content pane | `--shell-cp-bg` = `background-secondary`, radius 16px, gap 12px | — | The white card that holds the page |
| `background-primary` | 243 250 239 (paper) | 20 29 27 | Inside the content pane |
| `background-secondary` | 255 255 255 | 26 37 34 | Cards and tables |
| `background-tertiary` | 236 245 236 | 34 48 44 | Insets, toolbars, selected rows |
| `background-elevated` | 255 255 255 | 39 53 49 | Popovers, drawers |
| `text-primary` / `secondary` / `tertiary` | 29 53 51 / 78 102 99 / 91 111 108 | 228 237 232 / 184 199 192 / 147 166 158 | Deep green-teal ink, or soft off-white |
| `border-focus` | 65 143 149 | 95 176 181 | Focus ring |
| **`action-primary-bg`** | **43 111 122** (#2b6f7a, brand teal) | inherits Daylight; hover 51 122 133 | **The only primary-action colour** |
| `action-danger-bg` | 194 81 76 | 179 76 71 | Destructive actions |
| `state-success-*` | bg 217 236 230 · fg 33 73 70 · border 47 125 132 | 29 57 54 · 166 216 208 · 63 142 148 | Success is teal, never green against red |
| `state-warning-*` | 251 234 176 · 116 84 32 · 206 145 51 | 58 49 32 · 236 202 130 · 184 135 58 | Gold |
| `state-danger-*` | 251 227 225 · 141 42 37 · 199 88 80 | 63 34 32 · 241 172 166 · 185 84 77 | Red |
| `state-info-*` | 219 229 253 · 36 57 118 · 72 106 217 | 34 44 71 · 180 195 244 · 88 115 208 | Blue |

### The crayon box (`base.css:256`, `:413`)

Each hue has three steps: **soft** (tint), **crayon** (fill and mark) and **ink** (text and icons). In Daylight, orange and gold crayons are fill-only; never set text in them.

| Hue | Daylight soft · crayon · ink | Dusk soft · crayon · ink |
|---|---|---|
| teal | 217 236 230 · 47 125 132 · 33 73 70 | 29 57 54 · 79 158 163 · 166 216 208 |
| orange | 245 220 202 · 229 132 77 · 128 66 36 | 61 42 31 · 224 143 98 · 242 194 162 |
| violet | 232 221 252 · 117 79 197 · 72 46 130 | 45 38 71 · 148 121 214 · 208 194 244 |
| gold | 251 234 176 · 206 145 51 · 116 84 32 | 58 49 32 · 209 160 82 · 236 202 130 |
| blue | 219 229 253 · 72 106 217 · 36 57 118 | 34 44 71 · 111 136 224 · 180 195 244 |
| red | 249 217 216 · 194 81 76 · 112 38 35 | 63 34 32 · 208 112 107 · 241 172 166 |

### One hue per area (`--area-*`, `base.css:277`)

| Area | Hue | Area | Hue |
|---|---|---|---|
| Home, Analytics | teal | Finance | gold |
| **People** (Users & Access, Staff, Roles, Audit) | **orange** | Messages, attendance | blue |
| **Academics** (Students, Classrooms, Curriculum) | **violet** | Platform, Ed-Fi | red |
| **Settings** (Security, years) | neutral ink (`--area-settings-*`) | | |

**Colour at rest:** band chips, empty-state tiles and nav pills take their area's crayon. Red and gold **values** are kept for attention states. Every state also carries a word or an icon, never colour alone.

### Type

- **Inter** for every operator page; it is loaded in `apps/shell/index.html:14`.
- **Fraunces** is loaded for display moments only (`--font-display`), never inside operator pages.
- **Noto Sans Devanagari** is declared (`--font-devanagari`, `base.css`), but `index.html` does not load it. **Check in the walk** whether ne text renders in Devanagari from that font or from a system fallback.
- **Micro scale** for dense tables: `text-2xs`, `3xs`, `4xs` (11, 10 and 9px).

## 3. Components to reuse (`packages/ui/src/components/`)

| Need | Component |
|---|---|
| Page header | `layout/PageHeader.tsx` (modes `titled`, `pagebar`, `greeting`), `PageShell`, `SectionCard`, `Container`, `Stack`, `Inline` |
| **Hero band** (current grammar) | `page-kit/Pulse.tsx`: `PulseBand`, `PulseSection`, `StackBar`, `Flag` (attention flags that filter the page) |
| Toolbar | `page-kit/SearchPill.tsx`, `PillSelect.tsx`, `Pager.tsx`, `YearChip.tsx`, `MonthStrip.tsx` |
| Side panel | `page-kit/QuickLookPanel.tsx` (`QuickLookBlock`, `QuickLookLine`), with URL state `?sel=` |
| Data table | `data-table/DataTable.tsx` (`TanstackDataTable`: presets, faceted filters, server cursor paging, export, `createSelectColumn`, `createActionsColumn`, `DataTableRowActions`), `TableBulkBar` |
| Guided create and edit | `guided-form/`: `GuidedFormLayout`, `FormStep`, `SummaryRail`, `CheckList`, `ErrorSummary`, `OptionCardGroup`, `ChipMultiSelect`, `ChangeDiff`, **`LockedValue`** (for locked staff fields) |
| States | `states/EmptyState`, `ErrorState`, **`InlineAlert`** (refusal banner, e.g. `apps/finance/src/routes/billing/agreements/index.tsx:73`), `LoadingState`; `Skeleton.tsx` and its variants |
| Badges | `StatusBadge.tsx` (tone, dot and word), `StatusPill.tsx`, `Tag.tsx` |
| Overlays | `Drawer.tsx`, `QuickDrawer.tsx`, `Modal.tsx`, `Tabs.tsx` |
| Older KPI and attention grammar (being replaced by Pulse) | `StatBand.tsx`, `StatCard.tsx`, `header-zone/AttentionCorner.tsx`, `SelectionContextBar.tsx` |
| Endpoint not built yet | `page-kit/backend-pending.ts` (`createBackendPending`): a console log and one toast per feature. Instances: `apps/finance/src/lib/backend-pending.ts`, `apps/academics/src/lib/backend-pending.ts`. People and shell have none yet |
| Toasts | `sonner` `Toaster` (`apps/shell/src/router.tsx:159`) |
| Dates | BS first, with AD beneath or beside it. Use `SchoolDate.tsx`, `BsDatePicker.tsx` and the converter in `@aibrains/shared-types`; never write a second one |

### Refusal copy pattern

The server `code` maps to an i18n key in a per-area map:
- `apps/finance/src/lib/finance-error-messages.ts:7–72`;
- `apps/finance/src/lib/agreement-errors.ts`.

The code is read by `extractApiErrorCode` (`apps/finance/src/lib/api-validation-errors.ts:75`). Reuse this pattern for every new code.

## 4. Pages to copy

- **`/finance/agreements`**: `apps/finance/src/routes/billing/agreements/index.tsx`, with `AgreementsBand`, `AgreementsList` and `AgreementQuickLook`. View state lives in the URL.
- **`/academics/students`**: `apps/academics/src/components/school/students/StudentsTab.tsx`, with `PulseBand` at :196 and `StudentQuickLook`.
- **Boards:**
  - `docs/design/wave-2/finance/`, `docs/design/wave-2/agreements/`, `docs/design/wave-3/overview-fees/`, each with `Name.html` and `Name.dark.html`;
  - the plan template: `docs/design/wave-3/specs/overview-fees-implementation-plan.md` (tickets, one meaning per figure, backend asks, owner decisions).
- **Recipes:** `docs/design-system/page-recipes.md` (page shell, settings, drawer, modal, wizard, data table, state primitives) and `component-states.md` (the focus contract and state matrix).

**Not redesigned yet,** so judge them on contrast, feel and copy, not structure: People (overview, staff list and detail, new staff), shell Settings (including access, security and RBAC), the parent and student portals, the student profile, Exams, Calendar.

## 5. Copy rules

- **Short domain words:** classroom, guardian, term, marks, login. Say what happens: "Attendance and marks stay on the record".
- **No archetype terms in generic UI:** "Export", "Reporting ID", "Enrollment census"; never "IEMIS" or "Govt.". Branch on `archetype`, never on country.
- **School-first grades:** a school's own labels (PG, NUR, LKG…) are the design.
- **Every string in en and ne:**
  - files: `packages/i18n/src/locales/{en,ne}/*.json`;
  - namespaces: common, auth, nav, settings, dashboard, errors, academics, people, payments, portal, branding, identifiers;
  - parity tests: `packages/i18n/src/locale-parity.test.ts`, `interpolation-parity.test.ts`.
- **Money:** never mix money formats on one screen.
- **No inline "waits on the backend" text.** Use the `backendPending` toast.

## 6. Per-page state template (copy it into each design comment on #609)

| State | What the page shows | Component | en | ne |
|---|---|---|---|---|
| Loading | skeleton in the final layout | `Skeleton*`, `DataTableSkeleton` | — | — |
| Empty | the reason, plus one action | `EmptyState` (tile in the area crayon) | | |
| Error (network, 5xx) | retry; never zeros or an empty list | `ErrorState` | | |
| 503 `SCOPE_UNAVAILABLE` and other `*_INCOMPLETE` | "Try again shortly", never "none" | `ErrorState` | | |
| Refusal by `code` (one row per code) | at the field or row, using the payload (`allowed`, `fields[].use`, `params.max`, `meta.*`) | `InlineAlert` / field error | | |
| 409 `VERSION_CONFLICT` | reloaded, "check and save again" | toast + refetch | | |
| Read-only or locked | the value, plus how to change it | `LockedValue` | | |
| Permission-hidden vs refused | hide when the client knows; a refusal banner when the server says no | — | | |
| Flag off vs on | the allowlist ([05](05-flag-readiness.md)): off hides the control, or shows today's behaviour | `useAcadFlag` | | |
| Backend missing | a `backendPending` toast | `backendPending` | | |

## 7. Live capture checklist

For the browser session, in Daylight and then Dusk (the theme toggle is in the shell header).

1. **Computed colours** of: the shell frame, the content pane, a card, a primary button (rest and hover), the focus ring, and each `StatusBadge` tone. Compare with §2.
2. **Area hue:** the sidebar pill and band chips on Home, People, Academics, Finance and Settings each show their hue.
3. **Legacy Coolors colours** (`ink-*`, `golden-*`, `rust-*`, …) still in use on any page: list them as drift.
4. **Type:** body Inter. ne text renders in Devanagari; name the font in use. Fraunces only on brand moments.
5. **Grammar:** each page uses a Pulse band (new) or StatBand/AttentionCorner (old). Record which, to size the P1 redesigns.
6. **Contrast:** spot-check text on soft tints, and orange or gold on white (fill-only rule), with the WCAG AA tooling at hand.
7. **Copy:** hardcoded English (for example the staff "System access" chip and "No Children Found"); archetype terms in generic UI.
