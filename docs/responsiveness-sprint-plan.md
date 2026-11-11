# Platform Responsiveness — Sprint Plan (scoped)

**Status:** proposed (separate sprint). Surfaced during the Students-table V1
hardening, where the table toolbar wrapped awkwardly at mid widths.

## Why a dedicated sprint (not per-page)

Responsiveness is cross-cutting — toolbars, data tables, KPI grids, drawers, the
shell nav. Fixing it page-by-page drifts. This sprint defines **common
breakpoints** and a **shared pattern library**, then applies them to the
highest-traffic surfaces first.

Breakpoints (Tailwind): `sm 640 · md 768 · lg 1024 · xl 1280`. Design
mobile-first.

## Already shipped (out of scope here)

- Table **toolbar wrap fix**: `DataTableToolbar` groups View + actions into a
  trailing cluster (`ml-auto`, no-shrink) so they wrap together, right-aligned,
  instead of an action dropping alone to the bottom-left.
- Table **responsive column visibility**: the View menu + the Students table's
  `< lg` auto-hide of Guardian/Location/Enrolled (the correct table strategy).

## R1 — Toolbar "Filters sheet" (Students + Classrooms first)

> **Shipped** for every `DataTableToolbar` (DataTable-hosted and standalone)
> below 640px (`useIsPhone`, the same switch as sheets and table cards):
> row 1 = full-width search + a **Filters** button (active-count badge) that
> opens a bottom `Sheet` holding the primary, faceted and overflow filters
> (live-apply; "Clear all" / "Show results"); row 2 = the status presets as a
> scrolling **chip rail** (`TablePresetTabs variant="chips"`) + icon-only
> View / Export. Pages report their primary filter via `primaryActiveCount` /
> `onPrimaryClear`. 640–1023px keeps the container-query fold into "More
> filters". DataTable now keeps its toolbar mounted while loading (skeleton
> in the body only), so a refetching filter change no longer closes the
> sheet or drops search focus. Specs: `e2e/tests/academics/students-filters-sheet.spec.ts`,
> `e2e/tests/shell/toolbar-viewports.spec.ts` (375 / 768 / 1024 / 1440).
>
> Original brief, kept for context:

The current toolbar (`presets · search · Grade ▾ · Status ▾ … View · Export`)
is fine ≥ `md`. Below `md`:

- **Search** → full-width on its own row.
- **Presets** (All/Active/At-risk/Pending) → a horizontally-scrollable chip rail
  (no wrap).
- **Grade + Status selects** → collapse into a single **"Filters" button** with
  an active-count badge → opens a **bottom sheet / popover** (reuse
  `@edforge/ui` `Drawer`/`QuickDrawer` or a `Modal`); apply/clear inside.
- **View + Export** → compact **icon buttons** (no labels).

Build as a shared, additive `DataTableToolbar` capability (a `compact`/sheet
mode driven by `useMediaQuery`) so every table benefits, not just Students.

**Acceptance:** at 375 / 768 / 1024 / 1440 px the toolbar never overflows or
orphans a control; filters reachable in ≤ 2 taps on mobile; keyboard + SR
complete; light + dark.

## R2 — Dense tables on small screens

The `tableLayout: fixed; w-full` table compresses columns rather than scrolling.
Decide per-table between (a) the responsive column-visibility already in place,
and (b) an opt-in horizontal-scroll/`minWidth` mode (the deferred
`DataTable` enhancement) for tables that must show all columns. Students uses
(a); confirm Classrooms/Finance.

## R3 — KPI grids, drawers, shell nav

- ~~KPI band on phones~~ — **shipped**: below 640px `StatBand` is a 2-column
  grid with hairline dividers (pure CSS `max-sm:` variants); an odd count lets
  the lead tile span the full width, labels wrap to two lines instead of
  truncating, values step down one size. Spec: `e2e/tests/shell/kpi-band.spec.ts`.
  `StatCard` grids were already `grid-cols-1/2` on phones.
- ~~Page header action rows overflow on phones~~ — **shipped**: below 640px
  `PageHeader` (pagebar + greeting) keeps one row — the attention pill
  (counts only; the words stay for screen readers), a "⋯" button and the
  primary action. Secondary actions open from a bottom-sheet action list
  (`moreActionsLabel`, i18n `common.moreActions`). Spec:
  `e2e/tests/academics/students-header-actions.spec.ts`; the toolbar viewport
  matrix also asserts the phone header row.
- ~~`QuickDrawer`/`Drawer`: full-width sheet < `sm`; confirm focus-trap + scroll.~~
  — **shipped** as P2 sheet mode: `@edforge/ui` `Sheet` (bottom sheet,
  `height="auto" | "full"`, swipe-to-dismiss on the handle/header,
  safe-area aware). `Modal` and `Drawer` render through it below 640px
  (`presentation="auto"`, opt out with `"dialog"` / `"drawer"`);
  `ModalFooter`/`DrawerFooter` become sticky sheet footers. Styles are
  `.ef-sheet*` + `--sheet-*` in `@edforge/theme`. Hand-rolled Headless
  `Dialog` call sites (bulk-action modals, `ConfirmationDialog`, finance
  agreement dialogs, …) don't get it until they move onto `Modal` (P2b).
- ~~Shell sidebar: collapse to a hamburger/rail < `md`~~ — **shipped** as the
  P1 mobile chrome of the mobile-native shell plan: bottom tab bar < 640px
  (RBAC-derived from `sidebar-modules.ts`, cap-5 + More sheet) and a nav
  drawer at 640–1023px opened from the header hamburger. Sidebar renders
  desktop-only (≥ 1024px). See `apps/shell/src/components/layout/MobileTabBar.tsx`
  / `MobileNavDrawer.tsx` / `MobileL2Row.tsx` and `apps/shell/src/lib/mobile-nav.ts`.

## P3 — Home on phones (shipped)

Below 640px: the admin Get-started guide collapses to progress + the next
step (full checklist expands in place) so the attention pill and KPIs land on
the first screen; the admin insight widgets are a swipeable rail
(`WidgetGrid phoneLayout="rail"`: 86%-wide cards, scroll-snap, pager dots);
empty widget states shrink to a short row; Admin/Teacher/Student home use
16px side padding. Spec: `e2e/tests/shell/home-phone.spec.ts`.

## Settings on phones (shipped)

Every `/settings/*` page checked at 375px — none scrolls sideways (asserted in
`e2e/tests/shell/settings-phone.spec.ts`). Fixes: Security Policies is list →
detail on phones (a role opens its permission matrix in a full-height sheet;
User Assignments stacks its summary above the table); Preferences theme
options are one per row and `SettingsCard` stacks label over control; Access
moved its search + role/status filters into the shared DataTable toolbar
(phone Filters sheet); Branding stacks its header; Account no longer renders
"undefined undefined" / "Invalid Date" for missing profile fields.

## R4 — Verification gate

Per the CLAUDE.md render-path gate: `pnpm dev:shell`, walk the highest-traffic
routes at 375 / 768 / 1024 / 1440 in light + dark before sign-off. Add a small
Playwright viewport-matrix smoke for the toolbar + table.
