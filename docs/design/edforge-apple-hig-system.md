# EdForge App: Apple HIG Mobile-First Design System and Module Blueprint

| | |
| --- | --- |
| **Status** | Proposed. Binding once HQ/CEO sign off on #717. |
| **Base** | `origin/main` @ `a7b7324e`, after #711 PR-1 to PR-6 (#712 to #716, #718). Module counts are from `a54ff53a`; #718 changed only three import lines in `apps/academics`. |
| **Sources** | The code at that commit, traced from each router to the component it renders, plus the #711 baselines. There was no live browser pass for this spec: the only signed-in session available was on a pilot tenant, which DR-022 rules out. Each wave captures its own screens on the internal-dev tenant (§7.2). |
| **Applies to** | Every PR that changes what a phone user sees in `apps/academics`, `apps/finance` and `apps/people`, and the `packages/ui` / `packages/theme` primitives they use. `apps/shell` adopts it after #711 PR-7 lands (§6.4). |
| **Revision** | 2 (30 Nov 2026). Revision 1 was the first spec. Revision 2 adds §10: the clickable prototypes, the independent review and the CEO's design calls. Where §10 conflicts with an earlier section, §10 wins. |
| **Changes to this document** | HQ only. A module agent that needs something this document does not allow asks on #717. It does not invent a local answer. |

**Contents**

0. [The rules on one screen](#0-the-rules-on-one-screen)
1. [What `main` already gives you](#1-what-main-already-gives-you-712718)
2. [Who we design for](#2-who-we-design-for)
3. [PR-A: shared HIG primitives contract](#3-pr-a-shared-hig-primitives-contract-packagesui)
4. [Hard prohibitions](#4-hard-prohibitions-for-every-module-agent)
5. [Module blueprints M1 to M4](#5-module-blueprints)
6. [Parallel file ownership and dead-code purge map](#6-parallel-execution-file-ownership-and-dead-code-purge-map)
7. [Gates, packet and sign-off](#7-gates-pr-packet-and-sign-off)
8. [Constraints and trade-offs](#8-constraints-and-trade-offs)
9. [Decisions requested from HQ/CEO](#9-decisions-requested-from-hqceo)
10. [Revision 2: prototype round with the CEO](#10-revision-2-prototype-round-with-the-ceo) (wins wherever it conflicts with §0–§9)

---

## 0. The rules on one screen

1. **One phone definition.** `useIsPhone()` / `useBreakpoint()` in code and the `phone:` variant in classes. No hand-rolled `matchMedia`, and no `sm:` / `md:` used as a phone switch.
2. **The shell owns navigation.** A module never draws a second nav bar, tab strip, pill strip, hamburger or drawer on a phone. Module sections are reached through the shell's section sheet (§1.3).
3. **Phone screens are built from the PR-A primitives (§3).** A module composes them. It does not restyle them or build a parallel one.
4. **There are no tables on phones.** A list of records is a `MobileCardList` of `MobileCardRow`s with at most three fields. Tap a row to push a detail screen or open a sheet.
5. **Every overlay on a phone is a bottom sheet:** `Sheet`, `Modal`/`Drawer` with `presentation="auto"`, `FilterSheet` or `ConfirmSheet`.
6. **One tint.** Selection, links, primary buttons and focus use `--tint*`. Red, amber and green mean status and nothing else. No module colours.
7. **44 × 44 px** minimum for anything you can tap. **16 px** minimum for anything you can type in.
8. **The page never scrolls sideways** at 390 × 844 or 727 × 400, in English or in Nepali.
9. **Plain words in `en` and `ne`, added in the same PR.** No raw enums, slugs, IDs or bare numbers without meaning.
10. **Every phone screen meets the request budget (§4.6).** Its PR packet reports the before/after numbers.

---

## 1. What `main` already gives you (#712–#718)

Every module wave builds on these. Read the files named here before writing a line.

### 1.1 Breakpoints and shell layouts

| Layout | Query | Chrome (one navigation system only) | Source |
| --- | --- | --- | --- |
| Phone portrait | `(max-width: 767px)` and height > 500px | 52px app bar + 52px bottom tab bar above `--safe-bottom` | `AppShell.tsx`, `PhoneHeader.tsx`, `TabBar.tsx` |
| Phone landscape | `(max-height: 500px) and (max-width: 1023px) and (orientation: landscape)` | One 44px top bar with the tabs inline; no bottom bar | same |
| Tablet | 768–1023px | 68px icon rail | `Sidebar.tsx` (`rail`) |
| Desktop | ≥ 1024px | 240px sidebar | `Sidebar.tsx` |

- `PHONE_QUERY`, `useBreakpoint()`, `useIsPhone()`: `packages/ui/src/hooks/useBreakpoint.ts`. They are read synchronously on the first render, so no frame shows the wrong layout.
- `phone:` Tailwind variant: `packages/theme/src/index.css`, the same query. `phone-landscape:` (#718) matches a phone on its side.
- `useShellLayout()` (`apps/shell/src/hooks/useShellLayout.ts`) splits phone into portrait and landscape. It is shell-only. Remotes use the CSS token PR-A adds (§3.0).

### 1.2 The content pane

- `#main-content` (`apps/shell/src/components/layout/AppShell.tsx`) is the **only scroll container** on every layout. Module remotes render inside it.
- **Phone:** edge to edge, padded only by `--safe-left` / `--safe-right`. In portrait the tab bar is a flex sibling *below* the pane, not an overlay. So `position: sticky; bottom: 0` inside the content lands directly above the tab bar with no offset. In landscape there is no bottom bar, the pane reaches the screen edge, and a bottom bar must clear `--safe-bottom`. PR-A hides this difference behind one token (§3.0).
- **Tablet and desktop:** a rounded card inside the shell's 12px gap.

### 1.3 Chrome the shell owns

- **Phone portrait app bar** (`PhoneHeader.tsx`):
  - the school name opens the **School sheet**;
  - in a module, the section title (for example "Attendance ▾") opens the **section sheet**, which lists the module's sections from `apps/shell/src/config/sidebar-modules.ts` through `useSecureNavGroups` (RBAC-filtered);
  - the avatar opens the **Account sheet** (theme, language, profile, sign out).
- **Tab bar** (`TabBar.tsx`, `lib/tab-bar.ts`): Home plus the role's modules, at most five (`MAX_TABS`), the rest behind **More**. Active tab in the tint, icons monochrome.
- **Settings sub-pages:** `‹ Settings` replaces the school button.

What this means for modules:

- Do not render a module-level tab or pill strip on phones. The section sheet *is* the module's navigation.
- The app bar already names the section, so a module **root** screen does not repeat it as a visible large title (§3.1, `titleDisplay`).

### 1.4 Overlays

| Primitive | What it does | Source |
| --- | --- | --- |
| `Sheet` | Bottom sheet: `height="auto"` (max 92dvh) or `"full"`; swipe down on the handle or header to dismiss; pinned `footer` that clears the home indicator; `closeDisabled` for in-flight saves; `bodyLayout="fill"` for views that own their scroll; reduced-motion aware. | `packages/ui/src/components/Sheet.tsx` |
| `Modal` / `Drawer` `presentation` | `'dialog'` / `'drawer'` by default (unchanged), `'auto'` = a sheet on phones, `'sheet'` = always a sheet. **Opt-in.** One call site has opted in so far: `apps/shell/src/pages/settings/security.tsx:241`. | `Modal.tsx`, `Drawer.tsx` |
| `useInSheet()` | True inside a sheet, so footers switch to the sticky sheet footer. | `Sheet.tsx` |
| `ConfirmSheet` | Centred `alertdialog`: title, consequence in plain words, optional checks, two equal 44px buttons, `busy`, `error`. | `packages/ui/src/components/page-kit/ConfirmSheet.tsx` |
| `MoreMenu` | The ⋯ overflow menu with keyboard support and disabled reasons. | `page-kit/MoreMenu.tsx` |

#711 decision 4 made sheet mode opt-in so that modules flip in their own waves. **This blueprint is that flip:** every module overlay a wave touches moves to `presentation="auto"`.

### 1.5 Colour (#713)

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `--tint` | `#2B6F7A` | `#5FB0B5` | Primary button fill, links, active tab, focus ring |
| `--tint-soft` / `--tint-ink` | `#DCEDEE` / `#1F4F56` | `#1C3537` / `#A9DADD` | Selected rows, chips and pills; info |
| `--on-tint` | `#FFFFFF` | `#0F1715` | Text on a tint fill |
| `--state-success-{fg,bg}` | `#1A6E37` / `#DDF3E3` | `#7FD69B` / `#17301F` | Present, paid, approved, healthy |
| `--state-warning-{fg,bg}` | `#8A5300` / `#FDF0D5` | `#F2C46B` / `#3A2E14` | Late, due soon, pending |
| `--state-danger-{fg,bg}` | `#8D2A25` / `#FBE3E1` | `#F1ACA6` / `#3F2220` | Absent, overdue, rejected, destructive |
| `--background-primary` | `#F2F4F3` | `#0E1312` | Grouped page background |
| `--background-secondary` | `#FFFFFF` | `#1A2120` | Cells, cards, sheets |
| `--background-tertiary` | `#EAEDEC` | `#1F2726` | Pressed rows, search field, neutral chip |

- Legacy `--action-primary-*`, `--border-focus` and `--mint*` already alias to the tint. `info` is the tint.
- `StatusBadge` tones (`neutral | info | success | warning | danger`) are the only status chips. The domain → tone mapping stays in module code.
- The contrast gate `packages/theme/src/__tests__/contrast.test.ts` asserts ≥ 4.5:1 for 17 pairs in both themes.
- **Hue debt that remains:**
  - `--crayon-*` tokens, kept for categorical data;
  - `GUIDED_ACCENT` (`packages/ui/src/components/guided-form/accent.ts`, "Academics violet, Finance gold, People orange");
  - `YearChipHue` (`page-kit/YearChip.tsx`);
  - `courseHue()` (`components/course-hue.ts`);
  - module call sites using all of the above.

  Each wave removes its own call-site hues, and PR-Z deletes the APIs (§6.3).

### 1.6 Type and fields

- Inter. In Nepali, `html[lang="ne"]` switches to `--font-devanagari` (Noto Sans Devanagari).
- Fields are 16px on phones through `phone:text-base` in `Input`, `Textarea`, `Combobox` and `ToolbarSearch` (#712), which stops iOS focus zoom.
- `StatBand` (#718): on phones a grid instead of a sideways band; `shortLabel` so labels never truncate; `subTone` (`danger` / `warning`) for a status line under a figure, never a pill on top of it.
- **Gap:** `Button` `md` is `h-10` and `Input`/`Select` `md` are `min-h-10` (40px), below the 44px floor on phones. PR-A fixes this (§3.0).

### 1.7 Bandwidth plumbing

- No idle `remoteEntry` preload on phones, Data Saver or ≤ 3G. A module's remote is fetched when its tab is pressed (`apps/shell/src/lib/mf-remotes.ts`).
- `createRequestGate(max)` and `perClassroomGate` (4 at a time) cap concurrent reads. They were written after ~130 per-classroom reads tripped API Gateway throttling, and since #718 live in `@edforge/api-client/request-gate`. Any wave that must gate reads imports them; nobody copies them.
- Server search: `useServerSearch` with `SERVER_SEARCH_DEBOUNCE_MS = 300` and `SERVER_SEARCH_MIN_CHARS = 2` (`packages/ui/src/components/data-table/hooks/useServerSearch.ts`).
- PR-0 baseline for `/home` on a phone: 1,132 KB gzip JS and 17 API calls (targets ≤ 350 KB and ≤ 8). #718 worked against it with lazy charts, a split startup chunk and self-hosted Inter.
- Module namespaces (`academics`, `payments`, `people`) load on demand since #718. `common` ships in the startup bundle, so PR-A keeps `common.hig` to the short list in §3.0.
- `useInView` (mount and fetch only near the screen) exists but is shell-local (`apps/shell/src/hooks/useInView.ts`). PR-A provides the shared one (§3.0).
- `packages/ui/src/__tests__/no-remote-avatars.test.ts` already forbids remote avatar images. Initials only.

### 1.8 The reference screen: Settings root (#715)

The grouped list in `apps/shell/src/pages/SettingsPage.tsx` is the visual reference. PR-A copies its values into `GroupedList` / `ListRow`, so module lists and Settings look like one app.

| Part | Value on `main` |
| --- | --- |
| Page | `bg-[rgb(var(--background-primary))] px-4 pb-8` |
| Large title | `pt-3 pb-1 text-3xl font-bold tracking-tight` (also Home's large title) |
| Group spacing | `pt-5` per group |
| Group header | `px-4 pb-1.5 text-xs font-semibold uppercase tracking-wide`, `--text-tertiary` |
| Group body | `rounded-xl bg-[rgb(var(--background-secondary))]`, `divide-y` at `--border-primary / 0.15` |
| Row | `min-h-12 px-4 py-2 gap-3`; pressed `active:bg-[rgb(var(--background-tertiary))]` |
| Row icon | 32px tile `rounded-lg bg-[rgb(var(--background-tertiary))]`, 18px monochrome icon in `--text-secondary` |
| Row label / value / chevron | 16px `--text-primary` / 14px `--text-secondary` / 18px chevron in `--text-tertiary` |
| Group footer | `px-4 pt-1.5 text-xs leading-snug`, `--text-tertiary` |

### 1.9 What is missing, and why PR-A exists

Counts are from a grep of `a54ff53a`. They are the baselines the waves burn down (§6.3).

| Gap | Evidence |
| --- | --- |
| No shared grouped list or list row | Settings' rows are local to the shell. |
| No phone list for records | 44 files render a raw `<table>`: Academics 23, Finance 18, People 3. The prototype's `DataTableCardList` and `DataTableFiltersSheet` were never harvested (#711, Phase 1 §2). |
| No search bar or filter sheet | Toolbars are desktop multi-dropdown bars. |
| No page frame and no sticky save bar | Every module draws its own header and footer. |
| 44px floor not met on phones | `Button` `md`, `Input` / `Select` `md` are 40px. |
| Module overlays are all desktop overlays | 39 files use `<Modal>` / `<Drawer>` (Academics 24, Finance 8, People 7). None opt into sheets. |
| Module hues | Inline `crayon-*` references: Academics 681, Finance 404, People 97. Tailwind palette classes (`emerald-500` and so on): Academics 41, People 18. |
| Dead shared code | `QuickDrawer` (+ `useQuickDrawer`) has no importer in any app. `BSDateInput` in `packages/date-utils` has no importer; `DateInput` from `@edforge/ui` is the date field used in 35 files. |

---

## 2. Who we design for

| Person | Moment | Design consequence |
| --- | --- | --- |
| **Class teacher** | Standing at the front of the room, phone in one hand, 35–45 students, first period. Mid-range Android, 4G that drops to 3G. | One-thumb task screens, defaults that make the common case zero taps, a bottom bar within thumb reach, and drafts that survive a dropped connection. |
| **Cashier / accountant** | At the counter with a parent waiting and a queue behind. | Find a student in two keystrokes, see the balance in one glance, take the payment in one sheet, and hand over a receipt (share or print). |
| **Principal** | Between meetings, mostly reading and approving. | Summaries in plain words, one-tap approvals in a sheet, nothing to configure on a phone. |
| **Subject teacher** | After an exam, entering marks for 40 students. | One student per row, a numeric keypad, Next to move on, autosaved drafts, and no spreadsheet. |

Many users read Nepali first. Devanagari labels run 30–40% longer than English, so nothing may depend on a label fitting on one line.

Apple HIG gives the language: clarity (the content is the interface), deference (chrome stays quiet), depth (push and sheets show where you are). The CEO Design Doctrine on #711 makes it binding: no shrunk desktop boxes, zero-training clarity, thumb-first interactions, restrained colour, and a first-time-user test on every phone screenshot.

---

## 3. PR-A: shared HIG primitives contract (`packages/ui`)

PR-A lands **first and alone**. M1 to M4 start only after it merges (§6). It touches no `apps/**` file.

### 3.0 Foundations PR-A adds

1. **`--content-safe-bottom`** in `packages/theme/src/components.css`. It is the bottom padding a bottom bar inside `#main-content` needs:

   ```css
   :root { --content-safe-bottom: var(--safe-bottom); }
   /* Phone portrait: the shell's tab bar already clears the home indicator. */
   @media (max-width: 767px) and (min-height: 501px) {
     :root { --content-safe-bottom: 0px; }
   }
   ```

   This mirrors `useShellLayout()` (tab bar only in phone portrait) without importing shell code. A host-CSS contract test pins the query to `PHONE_QUERY`.
2. **44px floor on phones** in `packages/ui`:
   - `Button` `sm` / `md`, `IconButton` and `Input` / `Select` / `Combobox` `md` get `phone:min-h-11`;
   - icon-only buttons also get `phone:min-w-11`;
   - desktop is unchanged.
3. **New folder** `packages/ui/src/components/hig/`, holding the primitives below and their tests. They are exported from `packages/ui/src/index.ts` in **one** new block.
4. **Hooks:** `useInView()` (true once an element nears the screen) and `useConstrainedNetwork()` (true under Data Saver or an effective type of 3G or slower) in `packages/ui/src/hooks/`. P6 needs both in every module. The shell's own copies move onto them in PR-S.
5. **Strings:** `common.hig.*` in `packages/i18n/src/locales/{en,ne}/common.json` (Back, Filters, Clear, Reset, Apply, "Show {{count}} more", "Show {{count}} results", "Not saved: check your connection", Try again, Saved, Unsaved changes).
6. **Test helpers:** `e2e/fixtures/hig.ts` exports the checks every wave's `@phone` spec must call:
   - `expectNoHorizontalOverflow(page)` on `document` and `#main-content`;
   - `expectTapTargets(page, scope, 44)`;
   - `expectFieldFontSize(page, scope, 16)`;
   - `expectNoTable(page, scope)`.
7. **Ratchet:** `scripts/check-hig-ratchet.mjs` plus one baseline file per wave in `scripts/hig-ratchet/` (`academics-m1`, `academics-m3`, `finance`, `people`, each listing its own globs), run as `pnpm check:hig`. For each scope it counts:
   - inline `crayon-*` references;
   - Tailwind palette classes;
   - `[#hex]` classes;
   - `accent=` / `hue=` props;
   - raw `<table>` files;
   - `<Modal>` / `<Drawer>` without `presentation`;
   - direct `@headlessui/react` `Dialog` imports.

   It fails when any count goes **up**. Each wave lowers its own file, so no two PRs edit the same baseline. GitHub Actions is still refused for billing, so this runs locally as a gate (§7.1).
8. **Subtraction (CEO Rule 6):**
   - delete `packages/ui/src/components/QuickDrawer.tsx`, its exports and tests;
   - delete `packages/date-utils/src/components/BSDateInput.tsx`, its test and its export;
   - delete the two `converter.ts` comments that name it.

   Report `+added / −deleted` in the packet.

**Shared rules for every primitive below:**

- **Tokens only.** No hex, no palette class, no crayon.
- **Dark mode** follows the in-app `.dark` toggle (`@custom-variant dark`).
- **Focus:** visible `focusRingInset` on rows, `focusRing` on buttons.
- **Motion:** sheet motion uses `--sheet-motion`. Nothing animates under `prefers-reduced-motion`.
- **Text never has a fixed height.** Rows use `min-h-*` so Nepali wraps instead of clipping. Line height is never below `leading-snug` (1.375).
- **Numbers** that compare down a list (money, marks, counts) use `tabular-nums`.
- **Links vs buttons**, same convention as `TodoCards` and `BandAction`: a component is an `<a>` when it has `href` (an `onPress` beside it intercepts for client routing, so long-press and open-in-new-tab still work) and a `<button>` when it has only `onPress`.
- **Tests:** each primitive ships with a vitest file covering roles, keyboard, 44px targets (computed style), phone vs desktop rendering through the `matchMedia` helper, and en/ne labels.

### 3.1 `MobilePageFrame`

The frame of every phone screen in a module. On tablet and desktop it renders `desktopHeader` (if given) and then `children`, unchanged. A module adopts the frame without touching its desktop layout.

```ts
export interface MobilePageFrameProps {
  /** The screen's name. Always rendered as the page's <h1>. */
  title: string
  /**
   * 'large' (default): a 30px bold title that scrolls away. On a pushed
   *   screen the compact title then fades into the back row.
   * 'hidden': a screen-reader-only <h1>, for module root screens whose name
   *   is already the section title in the shell app bar.
   */
  titleDisplay?: 'large' | 'hidden'
  /** One line of context in plain words, e.g. "Class 5 A · Today". */
  subtitle?: ReactNode
  /** Pushed screens only: a sticky 44px row "‹ {label}". */
  back?: { label: string; href?: string; onPress?: () => void }
  /** At most one control at the trailing edge: an IconButton or a MoreMenu. */
  trailing?: ReactNode
  /** Sticky under the title: a SearchBar, or a SegmentedControl of ≤ 3 views. */
  accessory?: ReactNode
  /** A StickySaveBar, pinned to the bottom of the content pane. */
  bottomBar?: ReactNode
  /** Whole-screen state. 'loading' shows skeleton rows; 'error' shows ErrorState + retry. */
  state?: 'ready' | 'loading' | 'error'
  onRetry?: () => void
  /** Tablet/desktop only: the existing header (PageHeader, PageHero, …). */
  desktopHeader?: ReactNode
  children: ReactNode
}
```

| Spec | Value |
| --- | --- |
| Background | `--background-primary` (the grouped page), `min-h-full`, `px-4`, `pb-8`. |
| Large title | `pt-3 pb-1 text-3xl font-bold tracking-tight`, `--text-primary`; subtitle `text-sm`, `--text-secondary`. Same as Home and Settings. |
| Back row | Sticky `top-0`, 44px tall, `--background-primary` at 92% with `backdrop-blur`. `‹` chevron (24px) plus the previous screen's name in `--tint`, 16px medium: the shell's `BackToSettings` look. The label names where you go ("‹ Students"), never just "Back". The compact title (16px semibold) is centred and appears only once the large title has scrolled away (IntersectionObserver, as in `HomeLargeTitle`). |
| Accessory | Sticky directly under the back row (or at `top-0` on root screens), on the page background. |
| Bottom bar | Rendered last, sticky `bottom-0` (§3.5). |
| Safe area | Left and right come from the shell. The bottom comes from `--content-safe-bottom`. |

**Subtraction rule.** On phones the frame *replaces* the module's own header (`PageHeader`, `PageHero`, `ContextBar`, the year chip row) and the module's local sticky footers. A wave that adopts the frame deletes the phone branch of the header it replaces. It does not hide it with CSS.

### 3.2 `GroupedList` and `ListRow`

Inset grouped sections: settings-like screens, record details, pickers inside sheets.

```ts
export interface GroupedListProps {
  /** Section header (12px, uppercase, semibold, tertiary). Omit for an unlabelled group. */
  header?: ReactNode
  /** Footer: what this group controls and who it affects (12px, tertiary). */
  footer?: ReactNode
  /** 'inset' (default): rounded card on the page background. 'plain': full-bleed rows, for sheets. */
  variant?: 'inset' | 'plain'
  'aria-label'?: string
  children: ReactNode // ListRow | MobileCardRow only
}

export interface ListRowProps {
  /** 16px, primary. Wraps to two lines and never truncates a name. */
  title: ReactNode
  /** 14px, secondary, one line. */
  subtitle?: ReactNode
  /** A monochrome lucide icon in the 32px neutral tile … */
  icon?: LucideIcon
  /** … or an Avatar (initials) instead of the icon. */
  leading?: ReactNode
  /** Live value preview at the trailing edge, e.g. "NPR · BS" or "3 pending". */
  value?: ReactNode
  /** Semantic status chip. Never colour without a word. */
  status?: { tone: StatusTone; label: string }
  /** Defaults to 'chevron' when href/onPress is set, otherwise 'none'. */
  accessory?: 'chevron' | 'check' | 'none'
  href?: string
  onPress?: () => void
  /** Selected state: check accessory, title in --tint-ink. */
  selected?: boolean
  /** Danger text, no chevron, for "Remove from class" and the like. */
  destructive?: boolean
  disabled?: boolean
  /** Why it is disabled, read by screen readers and shown under the title. */
  disabledReason?: ReactNode
  /** A Switch or SegmentedControl. The row itself is then not tappable. */
  control?: ReactNode
}
```

| Spec | Value |
| --- | --- |
| Height | `min-h-12` (48px). With a subtitle, `min-h-[60px]`. Never below 44px. |
| Layout | `px-4 py-2 gap-3`; leading 32px; title block `flex-1 min-w-0`; trailing value, status and accessory `flex-none`. |
| Dividers | `divide-y` at `--border-primary / 0.15` (as Settings). |
| States | Pressed `--background-tertiary`; focus `focusRingInset`; disabled 50% opacity plus a visible reason. |
| Group | `pt-5` between groups; header `px-4 pb-1.5`; footer `px-4 pt-1.5`. |

**Rule.** If the trailing value and status do not fit beside the title at 390px in Nepali, the value moves under the title as the subtitle. The title never shrinks to an ellipsis to make room.

### 3.3 `MobileCardRow` and `MobileCardList`

The phone replacement for every wide table. **Three fields at most, enforced by the type:** there is no `fields[]` array to grow.

```ts
export interface MobileCardRowProps {
  /** Field 1: who or what. Student name, receipt number. 16px semibold. */
  title: ReactNode
  /** Field 2: the one fact that tells rows apart. "Class 5 A · Roll 12", "Due 15 Poush". 14px secondary. */
  meta?: ReactNode
  /** Field 3: the value or status that drives the next action. Money right-aligned
   *  16px semibold tabular-nums, or a StatusBadge. */
  trailing?: ReactNode
  /** Avatar (initials) or a status dot. Decoration, not a field. */
  leading?: ReactNode
  /** Push a detail screen … */
  href?: string
  /** … or open a sheet. */
  onPress?: () => void
  /** Bulk mode: a 44px checkbox replaces `leading`. */
  selectable?: boolean
  selected?: boolean
  onSelectedChange?: (selected: boolean) => void
  /** A control that owns the row's taps (attendance status). Replaces the chevron. */
  control?: ReactNode
}

export interface MobileCardListProps<T> {
  items: readonly T[]
  getKey: (item: T) => string
  renderRow: (item: T) => ReactElement<MobileCardRowProps>
  state: 'loading' | 'error' | 'empty' | 'ready'
  /** Plain words: what is missing and what to do. */
  empty: { title: string; body?: string; action?: { label: string; href?: string; onPress?: () => void } }
  onRetry?: () => void
  /** Cursor paging: one "Show 25 more" row. No numeric pager on phones. */
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  /** Optional GroupedList header and footer, e.g. "42 students". */
  header?: ReactNode
  footer?: ReactNode
}
```

| Spec | Value |
| --- | --- |
| Row | `min-h-[60px] px-4 py-2.5 gap-3`, inside an inset group (§3.2). |
| Title / meta | Title 16px semibold, up to two lines. Meta 14px `--text-secondary`, one line, ellipsis allowed only on meta. |
| Trailing | `flex-none`, right-aligned. Money and marks `tabular-nums`. A status is a `StatusBadge` with a word. |
| Loading | Five skeleton rows of the same height (no layout shift). |
| Paging | `Show 25 more` is a `ListRow` button at the end of the group. Infinite scroll is not used: it hides the footer, and on 3G the user cannot tell loading from the end of the list. |

**Choosing the three fields.** When a wave replaces a table, its PR lists each column and where it went: **title**, **meta**, **trailing**, **detail screen** or **deleted**. Columns that do not make the cut live on the detail screen. They are not squeezed into the meta line with separators.

**Desktop.** `MobileCardList` is phone-only. The module branches once at the list component with `useIsPhone()`: `isPhone ? <MobileCardList …/> : <ExistingTable …/>`. Both branches read the same query, so there is no extra request.

### 3.4 `SearchBar` and `FilterSheet`

On phones these replace multi-dropdown toolbars (`DataTableToolbar`, `FilterSelect` rows, `PillSelect` rows, `FilterChips` bars).

```ts
export interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  /** Plain words, e.g. "Search by name or roll number". */
  placeholder: string
  /** Default SERVER_SEARCH_DEBOUNCE_MS (300). */
  debounceMs?: number
  /** Default SERVER_SEARCH_MIN_CHARS (2). Below it, no request is sent. */
  minChars?: number
  /** 'search' (default) or 'numeric' for roll and receipt numbers. */
  inputMode?: 'search' | 'numeric'
  /** When set, a "Filters" button with this count sits at the trailing edge. */
  filterCount?: number
  onOpenFilters?: () => void
  autoFocus?: boolean
}

export interface FilterSheetSection {
  id: string
  label: string
  /** Who or what this filter narrows, in plain words. */
  footer?: string
  type: 'single' | 'multi'
  options: ReadonlyArray<{ value: string; label: string; count?: number }>
}

export interface FilterSheetProps {
  open: boolean
  onClose: () => void
  /** Default common.hig.filters. */
  title?: string
  sections: readonly FilterSheetSection[]
  value: Readonly<Record<string, string | readonly string[]>>
  /** Called once with the whole draft. One request per apply, not per tap. */
  onApply: (value: Record<string, string | string[]>) => void
  onReset: () => void
  /** When known: the footer button reads "Show 42 results". */
  resultCount?: number
}
```

| Spec | Value |
| --- | --- |
| SearchBar | 44px tall, `rounded-xl`, `--background-tertiary` fill, 16px text, 18px search icon in `--text-tertiary`, 44px clear button once there is text. `type="search"`, `enterKeyHint="search"`. Sits in `MobilePageFrame.accessory`. |
| Filters button | 44px, `--tint` text. With a count it reads "Filters · 2"; the count is a word, not a red dot. |
| FilterSheet | `Sheet height="auto"`. One `GroupedList variant="plain"` per section; options are `ListRow`s with the `check` accessory. Footer: `Reset` (text) and `Show {n} results` (primary, full width). The draft lives in the sheet; nothing is requested until Apply. |
| Active filters | One line under the search bar: "Class 5 · Unpaid · Clear". It wraps; it never scrolls sideways. |

Selected options use `--tint-ink` and a check, never a module colour. Search cancels the in-flight request on each new keystroke (`AbortSignal` from the query function).

### 3.5 `FormSection` and `StickySaveBar`

```ts
export interface FormSectionProps {
  /** Grouped header, as GroupedList. */
  title?: ReactNode
  /** What these fields affect, in plain words. */
  footer?: ReactNode
  /** Section-level error, e.g. a server refusal. Fields keep their own errors. */
  error?: ReactNode
  /** FormField / Input / Select / Combobox / Textarea / DateInput / Switch rows. */
  children: ReactNode
}

export interface StickySaveBarProps {
  primary: {
    label: string
    onPress?: () => void
    type?: 'button' | 'submit'
    form?: string
    disabled?: boolean
    busy?: boolean
    /** E.g. "Saving…". Announced through role="status". */
    busyLabel?: string
    tone?: 'primary' | 'danger'
  }
  /** A text button, e.g. Discard. */
  secondary?: { label: string; onPress: () => void }
  /** One line above the button, e.g. "38 present · 2 absent · 1 late". */
  summary?: ReactNode
  /** "Saved", "Unsaved changes", "Not saved: check your connection". */
  status?: ReactNode
  /** 'always' for task screens (attendance, marks); 'dirty' for edit forms. */
  show?: 'always' | 'dirty'
  dirty?: boolean
}
```

**FormSection spec:**

- Inset group card. Fields are stacked: label above input, input full width.
- No side-by-side fields on phones, except a pair that is one value (amount + currency).
- Field height ≥ 44px; text 16px on phones (#712).
- Number fields set `inputMode="numeric"` or `"decimal"` and `enterKeyHint="next"`.
- Dates use `DateInput` from `@edforge/ui`, passing the school's calendar from `useSchoolSettings()`. In a PABSON school it shows BS, and the picker opens in a sheet on phones (the #712 Esc/Portal fix keeps it inside dialogs).

**Validation:**

- Inline, under the field, in plain words with the limit: "Enter an amount up to NPR 12,500", not "Invalid value".
- On submit with errors, the existing `ErrorSummary` + `focusFieldById` (`guided-form`) move focus to the first error.
- Server refusals render in `FormSection.error` with the server's reason translated.

**StickySaveBar spec:**

| Spec | Value |
| --- | --- |
| Position | `sticky bottom-0` inside `#main-content`, never `fixed` (that would collide with the tab bar). No element between the bar and `#main-content` may set `overflow` or `transform`, or `sticky` stops working. The same holds for the frame's back row. |
| Surface | `--background-secondary` at 95% with `backdrop-blur`, top hairline `--border-primary / 0.15`, padding `12px 16px calc(12px + var(--content-safe-bottom))`. |
| Button | Full width, `h-12` (48px), `rounded-xl`, tint fill (`danger` tone for destructive). Secondary is a 44px text button on the leading side. |
| Busy | Button disabled, spinner, `busyLabel` announced. A second press is impossible. |
| Inside a sheet | Do not use it. Use `Sheet footer`, which already clears the home indicator. |

### 3.6 `StatusChoice`

A row-level choice of two to four statuses. It is used by student attendance (M1) and staff attendance (M4), two modules that cannot import each other, which is why it is shared. It is not `SegmentedControl`: that one switches views (`role="tablist"`), while this one sets a value (`role="radiogroup"`).

```ts
export interface StatusChoiceOption<V extends string> {
  value: V
  /** The letter shown in the segment: "P", "A", "L" (ne: "उ", "अ", "ढि"). */
  short: string
  /** The full word, used as the accessible name and tooltip: "Present". */
  label: string
  /** 'neutral' for the quiet default; status tones for the exceptions. */
  tone: 'neutral' | 'success' | 'warning' | 'danger'
  disabled?: boolean
  disabledReason?: string
}

export interface StatusChoiceProps<V extends string> {
  value: V | null
  onChange: (value: V) => void
  options: ReadonlyArray<StatusChoiceOption<V>> // 2–4
  /** E.g. "Attendance for {name}". */
  'aria-label': string
}
```

| Spec | Value |
| --- | --- |
| Segments | 44 × 44px each, 4px apart, `rounded-lg`, 16px semibold letter. |
| Unselected | Transparent, 1px border `--border-primary / 0.3`, letter in `--text-secondary`. |
| Selected | `neutral`: `--background-tertiary` fill, `--text-primary` letter. Status tones: `--state-*-bg` fill, `--state-*-fg` letter. |
| Behaviour | Roving tabindex; arrow keys move; Space / Enter select. **Tapping the selected segment does nothing.** A slip of the thumb must never clear a mark; clearing is an explicit action elsewhere. |
| Locked | Disabled segments keep their letter at 35% and expose `disabledReason`. |

### 3.7 PR-A acceptance checklist

- [ ] The six primitive families (ten components: `MobilePageFrame`, `GroupedList`, `ListRow`, `MobileCardRow`, `MobileCardList`, `SearchBar`, `FilterSheet`, `FormSection`, `StickySaveBar`, `StatusChoice`) are exported in one block; props match this section. A deviation is listed in the PR body with its reason.
- [ ] `--content-safe-bottom`, plus a host-CSS contract test that the query equals phone portrait.
- [ ] `useInView()` and `useConstrainedNetwork()`, with tests for the no-IntersectionObserver and no-`navigator.connection` fallbacks.
- [ ] 44px phone floor on `Button`, `IconButton`, `Input`, `Select` and `Combobox`.
- [ ] New contrast pairs added to the gate, all passing on `main` today:
  - `text-tertiary` on `background-primary` (4.83 / 7.31);
  - `text-tertiary` on `background-tertiary` (4.53 / 5.95);
  - `text-secondary` on `background-tertiary` (5.23 / 8.70);
  - `tint-ink` on `background-secondary` (9.09 / 10.73).
- [ ] `e2e/fixtures/hig.ts` helpers, plus one `@phone` spec rendering each primitive in a test harness route or Storybook-free fixture page.
- [ ] `pnpm check:hig` and the three per-app baselines at today's counts.
- [ ] `QuickDrawer` and `BSDateInput` deleted.
- [ ] `common.hig.*` en/ne, with the parity tests green.
- [ ] Gates (§7.1); push once; HQ packet on #717.

---

## 4. Hard prohibitions for every module agent

Each one names how it is checked. A PR that breaks one is not reviewed further.

### P1. No shrunk desktop boxes

On a phone:

- no `<table>`, and no CSS grid of more than two columns;
- no `StatBand` beyond 2 × 2 in portrait or 4 × 1 in landscape;
- no chart narrower than the screen with labels below 12px;
- no fixed `width` / `min-w` wider than the viewport;
- no desktop component rendered with `scale` or `zoom`.

A phone screen is a purpose-built composition of §3 primitives. Extra detail goes behind a push or a sheet (progressive disclosure).

*Check:* `expectNoTable`, `expectNoHorizontalOverflow` and screenshots at 390 × 844 and 727 × 400, light and dark, in the packet.

### P2. No module accent colours

New or changed module code uses tokens only:

- `--tint*` for selection, links and primary actions;
- `--state-*` (through `StatusBadge`) for status;
- `--text-*` / `--background-*` for everything else.

Forbidden in module code:

- inline `crayon-*`;
- Tailwind palette classes;
- `[#hex]` or `rgb(…)` literals;
- `accent=` / `hue=` arguments;
- per-module icon tiles.

Categorical data (chart series 2+, timetable categories) comes only from `useV2ChartColors()` or `courseHue()`, never inline. Status always carries a word: colour alone never says "absent" or "overdue".

*Check:* `pnpm check:hig` never goes up; each wave's files reach zero.

### P3. No bespoke modals, drawers or overlays

Overlays are `Sheet`, `Modal` / `Drawer` with `presentation="auto"`, `FilterSheet`, `ConfirmSheet` and `MoreMenu`. Forbidden:

- `Dialog` imported from `@headlessui/react` in a module;
- `fixed inset-0` overlays;
- `createPortal` panels;
- "side panels" that slide over content on phones.

*Check:* the ratchet (headless `Dialog` imports, `Modal` / `Drawer` without `presentation`), plus a grep for `fixed inset-0` in the PR diff.

### P4. No horizontal overflow

At 390 × 844 and 727 × 400, `document.scrollingElement.scrollWidth ≤ clientWidth`, and the same for `#main-content`, in `en` and `ne`. Text wraps; names and amounts never truncate. A segmented control or chip row that does not fit becomes a sheet picker, not a sideways scroller.

*Check:* `expectNoHorizontalOverflow` in every `@phone` spec, run once with `ne`.

### P5. Plain human words in `en` and `ne`, same PR

- Every visible string goes through i18n with its Nepali translation, and the parity tests stay green (`packages/i18n/src/locale-parity.test.ts`, `interpolation-parity.test.ts`).
- **Never shown:**
  - raw enum values (`PRESENT`, `PARTIALLY_PAID`);
  - slugs, IDs, `N/A`, `—` for "nothing yet", or `0.0%` before anything is recorded.
- **Say what is true and what to do:** "Attendance not taken yet today · Take attendance".
- **Buttons are verbs with their object:** "Save attendance", "Record payment", "Approve leave". Not "Submit" or "OK".
- **Dates** use the school calendar (`SchoolDate`, `useSchoolDate`). In a PABSON school that is Bikram Sambat.
- **Money** uses `useCurrency(settings, { platformLanguage })` (`packages/types/src/use-currency.ts`), which wraps `formatCurrency` from `@aibrains/shared-types` with south-Asian grouping: "NPR 1,25,000", "रू १,२५,०००". Use `formatWhole` in rows and `format` (two decimals) only on receipts.
- **Numbers** carry their unit: "38 of 41 present", not "38/41".

*Check:* the parity tests, plus the first-time-user test on every screenshot in the packet (#711 CEO Design Doctrine rule 5).

### P6. Nepal low-bandwidth request budget

The budget for each phone screen, measured cold on Slow 4G with CPU 4× in Chrome emulation:

| Budget | Limit |
| --- | --- |
| API calls before the screen is usable | **≤ 4 that block the first useful paint.** Everything else loads after paint and never blocks input (it may gate Save). School, year and user come from the shell's cached queries and are not refetched. |
| Requests per list row | **0.** No per-row fan-out. An unavoidable per-entity read goes through the shared request gate, at most 4 concurrent. |
| Writes per user intent | **1.** Attendance for a class is one batch save; a payment is one request. |
| Lists | Server-paged at 25 per page with "Show 25 more". No load-everything-then-filter on phones where the endpoint can page or search. **Exception:** a task list that is one class (attendance, marks; ≤ 60 rows) loads whole. |
| Search | Debounce 300 ms, minimum 2 characters, and the previous request is cancelled. |
| Background traffic | No polling and no refetch intervals. `refetchOnWindowFocus` stays off for lists. A mutation updates the cache from its response instead of refetching the list. |
| Charts and secondary panels | Mount and query only when scrolled into view (`useInView()`). Under Data Saver or ≤ 3G (`useConstrainedNetwork()`) they do not mount at all; a "Show chart" row loads them. |
| JavaScript | No growth in a module's initial chunk. Growth over 10 KB gzip in a screen's chunk needs a one-line reason in the packet. Recharts, PDF and CSV code load on demand. |
| Images | None in lists. Initials avatars only (the existing `no-remote-avatars` test). |

*Check:* the packet reports before/after API calls and gzip JS for each screen, measured as PR-0 measured `/home` (Resource Timing plus `CompressionStream`).

### P7. One navigation system

No module tab strip, pill strip, breadcrumb row or "back to list" link on phones beyond `MobilePageFrame.back`. A view switch inside one screen is a `SegmentedControl` of at most three segments in the frame's `accessory`. More than three views means they are different screens, reached from the section sheet.

*Check:* screenshot review, plus the existing `mobile-chrome.spec.ts` assertions (one nav system) extended to each module route a wave touches.

### P8. Desktop does not regress

A wave changes the phone branch and leaves the tablet and desktop rendering of its screens untouched, except where this document says otherwise (hue removal applies at every width).

*Check:* the module's existing desktop vitest and e2e specs stay green with no assertion edits, other than class names a hue removal changed.

---

## 5. Module blueprints

Waves are ordered by how often a real school uses the screen: attendance every morning, the fee counter every day, rosters and marks every term, and people and leave every week. Each blueprint starts from what ships on `main`. The routes, components and endpoints named are the ones rendered today, traced from the router, not guessed from file names.

Mock-ups use made-up placeholders. No real school, student or staff name appears in this document.

### 5.1 Wave M1: Daily attendance (`apps/academics`)

**Goal:** a class teacher takes attendance for a class of 40 in **under 20 seconds**, with one thumb.

#### What ships today

| Item | Today on `main` |
| --- | --- |
| URL | `/academics/classrooms/$sectionId?tab=progress&mode=attendance[&date=YYYY-MM-DD]`. Old `?tab=attendance` links are mapped by `lib/classroom-search.ts`. `/academics/attendance` redirects to the school board. |
| Render path | `ClassroomDetailPage` (`routes/classrooms/$sectionId.tsx:333`) → `ProgressTab` (`components/classrooms/progress/ProgressTab.tsx:138`, `mode === 'attendance'`) → **`TakeAttendanceStep`** (`components/classrooms/progress/steps/TakeAttendanceStep.tsx`). The step renders under the classroom page's header and an `overflow-x-auto` tab strip, and only after `ProgressTab` has run `useProgressData`, which sends 10 register reads (M3-owned; see C10). |
| School board | `/academics/classrooms?tab=attendance` → `AttendanceTab` (`components/school/attendance/AttendanceTab.tsx`); `&mode=report` → `MonthlyReport.tsx`. |
| Statuses | `RollStatus` = `present \| absent \| late \| excused \| remote \| half_day \| early_departure` (`lib/progress-steps.ts:12`). Row buttons P / A / T / E / R are 36px (`RollRow`), and late is labelled "Tardy". |
| Default | **None.** Every row starts unmarked (`emptyEntry()`). Bulk "Present / Absent / Clear" applies to the rows shown. |
| Rules | Absent and excused need a reason (`NEEDS_REASON`) from `EXCUSE_TYPES`: medical, family emergency, religious, school activity, weather, transportation, other. Under the `daily_presence` policy, a row another class already marked is locked to `late` / `excused` (`LOCK_ALLOWED`, `usePresenceLocks`). |
| Layout | List, or a "class" card grid `grid-cols-1 sm:grid-cols-2 xl:grid-cols-3`. Search, chips (all / unmarked / absent-tardy / note) and sort sit above it. A sticky bottom bar holds counts, Cancel and Save. Leaving with changes opens the bespoke `ConfirmationDialog`. |
| Save | `changedRecords()` (diff against the server) → `useOfflineAttendance.persistLocally()` (localStorage `attendance:{school}:{section}:{date}`, retried every 30 s while online, flushed on reconnect) → **one** `POST /academics/section-attendance/bulk` `{sectionId, date, schoolId, records[]}`. Rows cleared that the server holds are sent as one `DELETE …/section-attendance/:date/:sectionId/:studentId` each, in sequence. |
| Reads | Roster `GET /academics/sections/:id/students`; marks `GET /academics/section-attendance?sectionId&schoolId&date`; `GET /academics/attendance/policy`; `GET /academics/attendance/presence-locks`; `GET /schools/:id/calendar-dates/:date`. |
| Colours | `ON` map (`TakeAttendanceStep.tsx:52`): present crayon teal, absent crayon red, late gold, excused blue, remote violet; changed rows violet. |

#### Phone design

```
┌────────────────────────────────────────┐
│ [School]     Classrooms ▾     [avatar] │  shell app bar
├────────────────────────────────────────┤
│ ‹ Class 5 A                            │  back row
│ Attendance                             │  large title
│ Sunday, 15 Mangsir · Today ▾           │  subtitle: opens the date sheet
│ P present · A absent · L late          │  one-line key
│ ┌────────────────────────────────────┐ │
│ │ 1  Student name         [P][A][L]  │ │  MobileCardRow + StatusChoice
│ │ 2  Student name         [P][A][L]  │ │
│ │ 3  Student name         [P][A][L]  │ │
│ │    Absent · Medical ›              │ │  reason as meta once chosen
│ └────────────────────────────────────┘ │
├────────────────────────────────────────┤
│ 38 present · 2 absent · 1 late         │  StickySaveBar summary
│ [          Save attendance           ] │
├────────────────────────────────────────┤
│  Home  Academics  People  Finance  ⋯   │  shell tab bar
└────────────────────────────────────────┘
```

1. **Everyone starts Present** on a day with nothing saved yet (decision 4, §9). Present is shown as the quiet neutral chip; Absent and Late are the only coloured ones, so the exceptions stand out. The bar says "Not saved yet" until the save succeeds. A day the server already holds loads exactly what is saved (correction mode), as today.
2. **One tap per exception.** Each row has a `StatusChoice` (§3.6) with Present / Absent / Late (letters P / A / L; full words in `aria-label`; Nepali letters उ / अ / ढि). Tapping **Absent** opens the reason sheet straight away ("Why is {name} absent?"), with the seven reasons as `ListRow`s; one tap closes it. That is two taps per absent student, and the existing rule is unchanged.
3. **Rare statuses** (excused, remote, half day, left early) and a note: tap the student's name to open a sheet with all seven statuses, the reason and the note.
4. **Locked rows** (`daily_presence`) show "Marked in {class}: Present" as meta. Only Late and Excused are enabled; the others carry the reason in `disabledReason`.
5. **Date:** the subtitle opens a `DateInput` sheet (school calendar, `max = today`). Changing date with unsaved marks opens a `ConfirmSheet` ("Leave without saving? 3 changes will be lost").
6. **Search** appears in the accessory only above 25 students. Sort stays by roll number. The chips, sort select, List / Class toggle and bulk segmented control do not render on phones. "Mark everyone present" and "Clear all" live in the trailing `MoreMenu`.
7. **Save:** `StickySaveBar show="always"`, summary "38 present · 2 absent · 1 late", button "Save attendance" (a past day: "Save 3 corrections"). The bar's `status` reads the existing `useOfflineAttendance` states: "Saved at 9:42", "Saving…", "Not saved: check your connection. Trying again", "Not saved. Try again". No new offline mechanism.
8. **School board** (`AttendanceTab`, principals): a `MobileCardList` grouped by grade. Each classroom row shows the title "Class 5 A", meta "Class teacher name", trailing "38 of 41" (success) or "Not taken" (warning), and pushes to that classroom's attendance. The monthly report on phones is one row per classroom with the month's rate, plus the existing export; the full day grid stays on tablet and desktop.

**Timing budget (acceptance):** class of 40 with 3 absent and 1 late = 3 × 2 + 1 + 1 = **8 taps**, under 20 s including scanning. The `@phone` spec drives this sequence and asserts that exactly one bulk POST is sent.

#### Primitive mapping

| Today | Phone |
| --- | --- |
| Step header, date controls, banners | `MobilePageFrame` (`back` "‹ {class}", subtitle date, banners as `InlineAlert` under the title) |
| `RollRow` 36px letter buttons | `MobileCardRow` + `StatusChoice` (44px) |
| List / Class grid, chips, sort, bulk segment | Deleted on phones (P1, P7) |
| Sticky bar | `StickySaveBar` |
| `ConfirmationDialog` (×2) | `ConfirmSheet` |
| `ON` crayon map, violet "changed" tint | `StatusChoice` tones; changed rows marked with a "Changed" meta word |

#### Budget

- Blocking reads: roster and the day's marks (2). Policy, locks and calendar load after paint and only gate Save.
- This budget needs M3's step-mode rule (C10): no classroom header or tabs above the step, and no `useProgressData` register or marks reads while `mode=attendance`. The M1 packet reports the count with whatever is on `main` when it is measured, and says which part is waiting on M3.
- Writes: 1 bulk POST.
- The school board must not fan out per classroom on phones. It reads `GET /academics/attendance/overview` once; if that response cannot give a per-classroom count for the day, the phone board shows the list without counts and the gap is filed for the backend (C3).

#### Delete in M1

- **Orphaned legacy attendance (1,776 lines, nothing imports the barrel):** `components/attendance/{AttendanceGrid,AttendanceRow,DailySummary,DateSelector,StatusBadge,index}.tsx` and `components/attendance/roster/{RosterList,RosterSummaryStrip,RosterToolbar,StatusControl,IdentityCell,index}.tsx`, with their tests. Keep `roster/excuseTypes.ts` and `attendanceStatus.ts` (`summarizeByBucket`), which live code imports.
- `stores/attendance.store.ts`, `hooks/useHasHover.ts`.
- The unused hooks `useAttendanceRecords`, `useRecordBulkAttendance`, `useRecordAttendance`, `useUpdateAttendance` and `useUpdateSectionAttendance`, plus the legacy `/academics/attendance` POST / bulk / PATCH service methods that only the orphaned grid called (`services/academics.service.ts:1313-1415`).
- In `TakeAttendanceStep.tsx`: the `ON` map, the "Tardy" label (→ "Late"), the local `chip()` / `seg()` helpers and the phone branches of the class grid and filters.
- `AttendanceTab.tsx`: the `chip()` helper and every inline crayon.

### 5.2 Wave M2: Finance counter and billing (`apps/finance`)

**Goal:** at the counter, a cashier finds a student in two keystrokes, sees what is owed at a glance, records the payment in one screen and hands over a receipt. They can also add or end an opt-in fee such as the bus from the student's account.

#### What ships today

| Screen | Today on `main` |
| --- | --- |
| Accounts `/finance/accounts` | `StudentAccountsPage` (`routes/billing/accounts/index.tsx`): `AccountsBand` (PulseBand), a `SearchPill w-80`, chips, the `AccountsList` table (`min-w-max`, 5 columns), a client-side `Pager` and an `AccountQuickLook` aside. It **drains every account** (`useSchoolStudentAccounts`, `GET /finance/schools/:s/student-accounts?limit=200&cursor=`) and filters in the browser, although the endpoint takes `search` (≥ 2 characters), `studentId` and `hasOutstandingBalance`, and `useStudentAccountsInfinite` exists unused. |
| Account `/finance/accounts/$studentId` | `AccountHeader`, `AccountBand` (owed or in credit, the age bar, this year, checks), `AccountRepeats`, `AccountOwedCard`, `ledger \| invoices` tabs, and a 20rem `AccountAside` that includes **`AccountOptionalFees`**. Reads: the account by `studentId`, the student's invoice history (drained), the student, family, family summary, current year and fee structures. |
| Take payment `/finance/payments/record?studentId=\|familyId=\|invoiceId=&amount=` | `RecordPaymentPage` → `TakePaymentPage` (`components/billing/take-payment/`). `WhoField` → `Payer` → the `OwedList` table (7 columns) → a sticky `MoneyPanel` column. The panel holds: amount (`inputMode="decimal"`), presets, method radiogroup cash / bank transfer / cheque, reference (required unless cash), received-on `DateInput`, note, amount in words, and "Record X by method". Allocation is oldest first (`allocate()`, `tender()` gives change for cash); validation is `blocked` in `useTakePayment.ts`. Submit sends `POST /finance/schools/:s/payments/manual` once per request plan (≤ 20 entries each), one after another, with an **`idempotencyKey` body field** kept for a retry on no response / 502 / 504. The "already paid today" warning drains every school payment. |
| After payment | `PaidPanel`: the receipts, Open, "Print" (really a PDF download), "Send" (a stub, B10) and Take another. |
| Receipt `/finance/payments/$paymentId/receipt` | Header, `ReceiptSummaryBand` (StatBand), covers / shares tables, refunds, audit. PDF through `useDownloadReceiptPdf` → `GET /finance/payments/:id/receipt/pdf?schoolId=` (`Accept: application/pdf`). Void is a hand-rolled overlay. **No Web Share anywhere** in the repo. |
| Opt-in fees (bus) | No bus entity: each route or zone is a `FeeStructure` with `feeType: 'transport'` and `assignmentMode: 'opt_in'`. Per student: `GET …/students/:id/fee-assignments`, `POST …/fee-structures/:feeId/assignments/bulk {studentIds, action: 'assign' \| 'end', effectiveFrom?}`, `DELETE …/assignments/:studentId`. UI: `AccountOptionalFees` (Add / Change / End, effective today, `edit:billing`) and `FeeAssignmentsDrawer` on fee structures. |
| Overview `/finance` | `OverviewBand` (PulseBand, `YearChip hue="gold"`, MonthStrip, conic ring) plus cards. It drains invoices, payments, accounts and open invoices on load, as well as `GET …/dashboard/summary`. |
| Money | `useCurrency(settings, { platformLanguage })` (`packages/types/src/use-currency.ts`) wraps `formatCurrency` from `@aibrains/shared-types` with south-Asian grouping ("NPR 1,50,000", "रू १,५०,०००"). Four detail screens omit `platformLanguage`; `useTakePayment.ts:49` formats ad hoc. |
| Colour | 404 inline crayon references in 70 files. Payment methods have two maps that disagree (`METHOD_TONE` and `METHOD_CHIP`). Overdue is blue in `invoice-view.ts` and danger in `FinanceStatusChip`. Selected chips are teal on some pages and gold on others. Take-payment has tinted headers. |

#### Phone design

**Overview.**

- One read: `GET …/dashboard/summary` feeds a 2 × 2 `StatBand` with "Collected this month", "Owed now", "Late" and "Students owing", using `shortLabel`. The late amount is a `subTone="danger"` line under "Owed now". No MonthStrip, ring, cards or list drains on phones.
- Below the band, a `GroupedList` with two rows: "Take a payment" and "Find a student". Both go to the accounts search.

**Accounts (the counter's front door).**

- `MobilePageFrame titleDisplay="hidden"`. Accessory: `SearchBar` ("Search by name or student number", server `search`, 300 ms, cancelled per keystroke).
- Group header from `GET …/student-accounts/summary`: "NPR 4,25,000 owed by 132 students".
- With no search text, the list shows students who owe (`hasOutstandingBalance=true`), server-paged by `useStudentAccountsInfinite` (25, "Show 25 more"). `FilterSheet` has one section: Owes money / Everyone.
- Rows:
  - **title:** name;
  - **meta:** "Grade 5 · No. {studentNumber}";
  - **trailing:** the amount owed in `--text-primary` (`formatWhole`), "In credit NPR 500" in success, or "Paid up" in neutral.
- Owing is not an error, so it is not red. Lateness shows on the account.

**Student account.** Back "‹ Accounts", large title = name, subtitle "Grade 5". Top to bottom:

1. **Balance:** one 28px figure "NPR 12,500 owed", with a status line under it, never a pill on top of it (the #711 PR-6 rule). The line reads "NPR 4,000 is late · 15 days" (danger), "Paid up" (success) or "In credit · NPR 500" (success).
2. **What is owed:** open bills oldest first, five rows then "Show all".
   - **title:** "Tuition · Mangsir";
   - **meta:** "Due 15 Mangsir · 12 days late";
   - **trailing:** the amount.

   Previous dues are one row.
3. **Optional fees:** see "Optional fees (bus)" below.
4. **Family:** siblings with their balances, each pushing to that account, plus "Take a payment for the family" when more than one owes.
5. **History:** pushes the statement (`AccountLedger`) as a `MobileCardList` of date / description / ± amount, with "Download statement".
6. **Bottom bar:** "Take a payment" (shown when the balance is above zero).
7. **`MoreMenu`:** Bill this student, Set previous dues (`PreviousDuesDialog` → a sheet), Copy link.

**Take a payment** (the `TakePaymentPage` phone branch, pushed with "‹ {student}"):

```
┌────────────────────────────────────────┐
│ ‹ Student name                         │
│ Take a payment                         │
│ ┌ PAYING FOR ────────────────────────┐ │
│ │ Student name · Grade 5        [on] │ │  siblings: include switch
│ └────────────────────────────────────┘ │
│ ┌ WHAT THIS PAYS ────────────────────┐ │
│ │ ☑ Tuition · Mangsir   NPR 2,000  › │ │  tap: edit amount / discount
│ │ ☑ Bus · Mangsir       NPR 1,500  › │ │
│ └────────────────────────────────────┘ │
│ ┌ PAYMENT ───────────────────────────┐ │
│ │ Amount  NPR [ 3,500            ]   │ │  16px, decimal keypad
│ │ Three thousand five hundred rupees │ │  amount in words
│ │ [ Cash | Bank transfer | Cheque ]  │ │
│ │ Received on   15 Mangsir 2083   ›  │ │  BS date sheet
│ └────────────────────────────────────┘ │
├────────────────────────────────────────┤
│ Pays 2 bills for Student name          │
│ [      Record NPR 3,500 in cash      ] │
└────────────────────────────────────────┘
```

1. **Who:** with no `studentId` / `familyId` / `invoiceId`, the screen opens on a `SearchBar` (the existing `useSearchStudents`, now debounced 300 ms per P6). One result tap sets the payer.
2. **Paying for:** each child is a `ListRow` with an include `Switch` (today's leave-out checkbox).
3. **What this pays:** the `OwedList` table becomes `MobileCardRow`s. A ticked checkbox is the `leading`; title is the fee and month; meta is "Due {date} · {owed}"; trailing is the amount being paid. Tapping a row opens a sheet to change the amount for that line, and `DiscountEditor` for concession approvers. The allocation stays oldest first (`allocate()`).
4. **Payment (`FormSection`):**
   - **Amount:** 16px, decimal keypad, currency prefix, amount in words under it.
   - **Presets** as wrapping 44px chips: "Oldest first", "Everything · NPR 12,500", one per child.
   - **Method:** a three-segment `SegmentedControl`: Cash / Bank transfer / Cheque.
   - **Reference:** appears for bank and cheque.
   - **Received on:** `DateInput`, today by default, BS in a PABSON school.
   - **Note:** behind an "Add a note" row.
   - **Change for cash** shows as "Give back NPR 500" under the amount.
5. **Bottom bar:**
   - summary "Pays 2 bills for {name}";
   - button "Record NPR 3,500 in cash";
   - when `blocked`, the bar's `status` carries the reason in plain words ("Enter the cheque number") and the button is disabled.

   The submit path, request plan and idempotency rules are unchanged.
6. **Paid twice?** On phones the warning uses the account's `lastPaymentDate` ("A payment was already recorded for {name} today") instead of draining the school's payments: zero extra requests.
7. **Done:** the screen becomes a confirmation:
   - a check mark;
   - "NPR 3,500 received";
   - the receipt number;
   - rows: **Share receipt**, Download PDF, Open receipt;
   - the bottom bar: "Take another payment".

   "Send to guardian" is a backend stub (B10) and does **not** appear on phones.

**Share receipt.** M2 adds `sharePdf(blob, fileName, title)` in `packages/finance-services`, next to `useDownloadReceiptPdf`:

- it fetches the PDF once (as today);
- if `navigator.canShare?.({ files: [file] })` it calls `navigator.share({ files, title })`, which opens Viber, WhatsApp, Messenger or Bluetooth on Android;
- otherwise it falls back to the existing download.

One request, only on tap. It stays in finance until a second module needs it.

**Receipt.** Back "‹ Payments" (or the account), title "Receipt {number}".

- The amount as the 28px figure, with the amount in words.
- **Paid:** date (BS), method, reference, recorded by.
- **Applied to:** `MobileCardRow`s replacing the covers / shares tables.
  - **title:** item;
  - **meta:** "Owed now NPR 0";
  - **trailing:** the amount.
- **Bottom bar:** "Share receipt", with secondary "Download".
- **Void:** in the `MoreMenu`, as a sheet with a required reason and a danger "Void payment".

**Payments.**

- Header from `usePaymentsSummary` for today: "Today · NPR 45,000 from 12 payments".
- The list is server-paged (`useSchoolPaymentsInfinite`, 25), grouped by day.
  - **title:** payer;
  - **meta:** "{receipt number} · Cash";
  - **trailing:** the amount.
- Methods are words, not colours.
- Month strip, flags, bulk PDF and CSV stay on larger screens.

**Invoices.** The list is `MobileCardRow`s:

- **title:** student;
- **meta:** "{invoice number} · Due {date}";
- **trailing:** the amount owed, plus `StatusBadge` "Late" (danger) when late.

On the detail screen, the summary, lines and payments are grouped lists. **Record payment** on phones goes to Take a payment with `invoiceId` (already supported), so a phone has one payment flow. `RecordPaymentDrawer` is not rendered on phones.

**Optional fees (bus) on the student account:**

- **Optional fees** group: one `ListRow` per active assignment.
  - **title:** "Bus · Zone 2";
  - **subtitle:** "NPR 1,500 a month · since 1 Baisakh".
- Tapping a row opens a sheet with **Change zone** and **Stop this fee**.
- **Add an optional fee** opens a picker sheet of the school's opt-in fees, then a `ConfirmSheet`: "Add Bus · Zone 2 from today? NPR 1,500 a month goes on the next bill."
- Writes go through the existing hooks (`useBulkFeeAssignments` with one student, `useEndFeeAssignment`), as `AccountOptionalFees` does today.
- Hidden without `edit:billing`. Fee structures load only when the picker opens.

**Not in M2.** Agreements, credit notes, fee structures, discount rules, bill students, repeats and payment gateways keep their current layout on phones until **M2b** (same owner, after M2). M2b gives them read-only `MobileCardList`s and sheet dialogs. The M2 packet lists these pages as the open phone gap.

#### Budget

| Screen | Before (cold) | M2 target |
| --- | --- | --- |
| Overview | dashboard summary + 6 list drains | 1 |
| Accounts | every account (200/page, drained) | 2 (summary + first page) |
| Account | 7 reads incl. the invoice drain | 2 blocking (account by `studentId`, invoices); family after paint; fee structures on demand |
| Take a payment | payables + family + members + **all school payments** + today's summary | payables + account; family after paint; 0 for the paid-twice check |
| Receipt | receipt + payment + invoice | receipt + payment; PDF only on tap |

#### Delete in M2

- **Phone branches of the wide layouts:**
  - the `AccountsList`, `OwedList`, `PaymentsList`, `InvoicesList`, `AccountInvoices` and receipt covers / shares tables;
  - every `QuickLookPanel` aside;
  - `AccountsBand`, `OverviewBand` and `PaymentsBand` on phones;
  - the client `Pager` on phones.
- **Colour:**
  - `METHOD_TONE` and `METHOD_CHIP`: methods become neutral words;
  - the invoice `STATUS_TONE` in `invoice-view.ts`: one status → tone map, overdue = danger;
  - the per-page `CHIP_ON` (selected = tint);
  - the tinted headers in `TakePaymentPage.tsx:50` and `MoneyPanel.tsx:73`;
  - `YearChip hue="gold"` ×6;
  - every inline crayon in the files M2 touches.
- **Overlays:** the hand-rolled `VoidPaymentDialog`, `RefundPaymentDialog`, `CancelInvoiceDialog`, `AdjustChargeDialog`, `PreviousDuesDialog` and `ApplyCreditNoteDialog` move onto `Modal presentation="auto"` / `ConfirmSheet`; `FinanceDrawerShell` takes `presentation="auto"`.
- **Dead code:**
  - `components/shared/{FinanceFilterChips,FinanceInfoBanner,ExportCsvButton}.tsx`;
  - `components/billing/AsyncJobProgress.tsx` and `async-job-i18n.ts`;
  - the unused `validatePaySearch` / `validateBillSearch`;
  - the unused `recharts` and `@tanstack/react-table` dependencies in `apps/finance/package.json`.
- **Money:**
  - pass `platformLanguage` on the four detail screens;
  - replace the ad hoc `toLocaleString` in `useTakePayment.ts:49`;
  - show a skeleton, not "—", while settings load.

### 5.3 Wave M3: Students, classrooms and exam mark entry (`apps/academics`)

**Goal:** find any student or class in two taps, and enter a class's exam marks on a phone without a spreadsheet.

#### What ships today

| Screen | Today on `main` |
| --- | --- |
| Students `/academics/students` | `StudentsModule` → `StudentsPage` (`routes/students/index.tsx`) → `StudentsTab` (`components/school/students/StudentsTab.tsx`). It is a hand-built `<table>` of up to 8 columns in `overflow-x-auto`, grouped by grade or family. Above it: a search `Input w-80`, a status `Select`, a By grade / By family toggle, grade chips, the `PulseBand` checks and a selection bar. `?sel=` opens `StudentQuickLook` as a side panel (`xl:w-96`, `order-first` on small screens). |
| Students data | `useStudents({limit: 200})` drained to the end (`GET /academics/students?schoolId&gradeLevel&status&search&limit&cursor&total=true&sort` → `{items, lastEvaluatedKey?, hasMore, total?}`). On top of that it loads rates in chunks of 50, alerts, the overview, every section roster (gated) and one family read per family (not gated). |
| Student `/academics/students/$studentId?tab=` | Six tabs (overview, profile, enrollment, family, documents, demographics). Every edit is an `@edforge/ui` `Modal` without `presentation` (`EditStudentModal size="2xl"` and 8 more). Reads `GET /academics/students/:id/profile`. |
| Classrooms `/academics/classrooms` | `ClassroomsModule` (tabs: classrooms / gradebook / policies / attendance) → `ClassroomsTab`. Shows `ClassroomTile` cards, or `ClassroomsList`, a fixed-width CSS grid (`styles.ts:15`, `grid-cols-[28px_minmax(220px,2fr)_110px_…]`) in `overflow-x-auto`, plus a `QuickLook` side panel. Per open classroom it reads the roster, grades and today's attendance through `perClassroomGate` (4 at a time). |
| Classroom `/academics/classrooms/$sectionId?tab=` | Cover banner, then tabs overview / classwork / people / progress. People is a fixed-width CSS grid (`PeopleViews.tsx:201`); the progress Marks and Register lenses are `<table>`s with a sticky first column (`ProgressLenses.tsx`). `useProgressData.ts:123` sends 10 ungated `GET /section-attendance` per classroom for the register. |
| Exam marks `/academics/exams/$examId?tab=marks&paper=&grade=&section=&marks=` | `ExamDetailPage` → `MarksTab` (`components/exams/detail/MarksTab.tsx`). A `<table>` in `overflow-x-auto` with one `h-9 w-16` input per part, 50 students a page (`useExamRosterPage`, `GET …/enrollments?…&limit=50&cursor`). Validation is `parseMark` / `markRowState` (`lib/exams/marks.ts`). Manual save: `useSaveMarks` sends creates to `POST /academics/exams/:examId/scores/bulk` (chunks of ≤ 250, `correlationId`) and patches to `PATCH …/scores/:scoreId` (4 at a time). Result chips are crayon teal / gold / red. Writes only while `status === 'in_progress'` with `exam-scores:edit`. |
| Classroom marks | `?mode=marks&assessment=` → `RecordMarksStep`, already a row list with a sticky footer (`POST /academics/grades/record/bulk`). |

#### Phone design

**Students list.**

- `MobilePageFrame titleDisplay="hidden"`: the app bar already says "Students ▾".
- Accessory: `SearchBar` ("Search by name, student number or phone") with Filters. Digits keep the existing phone match (`useStudentSearchIds`).
- `FilterSheet` sections: Status (`STATUS_FILTERS`) and Grade.
- Rows, grouped by grade with the header "Class 5 · 42 students":
  - **title:** name;
  - **meta:** "Grade 5 · No. {studentNumber}";
  - **trailing:** a `StatusBadge` only when the status is not Active (Pending, Suspended, Left).
- Tap pushes `/students/$studentId`. On phones `?sel=` is ignored and there is no side panel.
- **Data on phones:** one server-paged query (`limit=25`, `search`, `gradeLevel`, `status`, `sort=name`), "Show 25 more", and **no** rates, rosters, family reads or duplicate scan.
- The `PulseBand` checks, By family grouping, export and bulk actions stay on tablet and desktop. They need the full drain, which the phone budget rules out (P6). The packet names this as a phone gap, not a bug.

**Student detail.** Back "‹ Students", large title = name, subtitle "Grade 5 · Class 5 A · Roll 12". The six tabs become one grouped screen:

- **Today:** attendance this year as "92% present this year". A guardian row with the phone number as a `tel:` link when the profile carries it.
- **Records** (rows that push the existing tab content in a phone layout, by `?tab=`): Profile, Enrollment, Family, Documents, Demographics.
- **Actions** (rows): Edit details, Add guardian, Move to a class, Give login, and the lifecycle actions. Each opens its existing dialog with `presentation="auto"`; `EditStudentModal` uses `height="full"`.

**Classrooms list.**

- Rows, grouped by grade:
  - **title:** "Class 5 A";
  - **meta:** "{class teacher} · 41 students";
  - **trailing:** today's attendance, "38 of 41" or "Not taken".
- Teachers see "Your classrooms" first, from `GET /academics/sections?teacherId=`.
- No per-classroom reads on phones. Today's attendance comes from the single board read (§5.1) or is left off (C3).
- Tiles, the list grid and `QuickLook` do not render on phones.

**Classroom detail.** Back "‹ Classrooms", title "Class 5 A", subtitle "{class teacher} · 41 students". No cover image on phones (P6: no images). Groups:

- **Today:** "Take attendance" with status "Not taken yet today" or "Taken · 38 of 41 present", read from the same `sectionAttendanceKeys.records` query M1 uses → M1's screen.
- **Class:** Students → roster list; Classwork.
- **Progress:** Attendance register; Marks → a list of assessments → `RecordMarksStep`.

The register and Marks lenses (tables) are not shown on phones. The register's 10 reads go through the request gate and only start when the register is opened.

**Steps own the screen (C10).** On phones, when `?mode=` is set (`attendance`, `marks`, `finalize`, `add`, `roster`, `rolls`, …), `ClassroomDetailPage` renders only the step: no header, cover, closed banner or tab strip. The step brings its own `MobilePageFrame` with "‹ {class}". `ProgressTab` must not start the register or marks reads of `useProgressData` while a step is open. M1's attendance step relies on this.

**Roster** (`?tab=people`): `MobileCardList`. Rows show **title** name and **meta** "Roll 12", and tap through to the student. The add, roll-number and roster-PDF workspaces become pushed screens with "‹ Students".

**Exam mark entry** (`MarksTab`, phone branch):

```
┌────────────────────────────────────────┐
│ ‹ Second terminal exam                 │
│ Enter marks                            │
│ Science · Full marks 100 · Pass 40     │
│ ┌────────────────────────────────────┐ │
│ │ Paper         Science (theory)   › │ │  picker sheets
│ │ Class                     5 A    › │ │
│ └────────────────────────────────────┘ │
│ [ To do 28 | Done 12 | Below pass 3 ]  │  SegmentedControl (3)
│ ┌────────────────────────────────────┐ │
│ │ Student name   Roll 12   [ 78 ]/100│ │  numeric field per row
│ │ Student name   Roll 13   [    ]/100│ │
│ │ Student name   Roll 14   [ 112]/100│ │
│ │   Up to 100                        │ │  inline error
│ └────────────────────────────────────┘ │
├────────────────────────────────────────┤
│ 12 entered · 28 to do                  │
│ [            Save 12 marks           ] │
└────────────────────────────────────────┘
```

1. **Choose what to mark:** the paper, class and grade pickers (`PillSelect`s and the grade `SegmentedControl` today) become one `GroupedList` of rows that open picker sheets. The filter chips become a three-segment control: To do / Done / Below pass.
2. **One student per row:** **title** name, **meta** "Roll 12", `control` = one numeric field (44px tall, 16px, `inputMode="numeric"`, `enterKeyHint="next"`, "/100" suffix). Next moves focus to the next student's field and scrolls it to the middle of the screen, above the keyboard. Errors show under the row in plain words: "Up to 100".
3. **Papers split into parts** (theory / practical): tapping the row opens a sheet with one field per part (`FormSection`), the total, and a "Save and next" footer button that moves to the next student. No multi-column grid.
4. **Save:** `StickySaveBar show="always"`, summary "12 entered · 28 to do", button "Save 12 marks". It runs the existing `useSaveMarks` (bulk create + patches, 4 at a time) and keeps the existing changed-by-others check.
5. **Draft safety:** marks have no autosave today, and a phone call can wipe 40 entries. The phone branch keeps a draft per exam, paper and class with the attendance pattern (localStorage, IDs and marks only, cleared on save, old entries cleaned up; C7).
6. **Result:** a `StatusBadge` with a word: Pass (success), "Below pass in a part" (warning), "Check marks" (danger). No crayon.
7. Outside `in_progress`, or without `exam-scores:edit`, rows show the saved mark read-only and the bar is hidden.

#### Budget

- Students list: 1 blocking read (was 6+ request types with a full drain).
- Classroom detail: section, roster and today's marks (3).
- Mark entry: papers, the roster page and scores for the paper (3). The section rosters used for roll numbers load gated and after paint.
- One page is a whole class (≤ 60 students) for attendance and marks; that is the P6 exception for task lists.

#### Delete in M3

- **Phone branches of the wide layouts:**
  - the `StudentsTab` table and quick-look side panel;
  - the `ClassroomsList` grid and `QuickLook`;
  - the `PeopleViews` grid;
  - the `MarksTab` table;
  - the Marks and Register lens tables;
  - the cover banner.
- **Local hues:**
  - `CHECK_TONE` / `BAND_FILL` (`StudentsTab.tsx:67`);
  - the result-chip crayons (`MarksTab.tsx:296`);
  - `TONE` (`ProgressTab.tsx:45`) and `CODE_STYLE` (`ProgressLenses.tsx:431`);
  - the `amber-*` classes in `students/profile/{EnrollmentTab,AddToSectionModal,DemographicsTab,OverviewTab}.tsx`;
  - the hex chart colours in `students/profile/OverviewTab.tsx`, which move to `useV2ChartColors()`;
  - `lib/classroom-colors.ts` amber;
  - the local `chip()` / `seg()` helpers.
- **Dead code in M3's folders:**
  - `components/students/profile/ScheduleTab.tsx` (never rendered);
  - the `components/grades/*` barrel (never imported, including `FinalizationWizard` and `AssignmentEditor`).
- **Overlays:** every `ConfirmationDialog` use in M3 files moves to `ConfirmSheet`, and every `Modal` / `Drawer` in M3 files gets `presentation="auto"`. The `ConfirmationDialog` file itself goes in PR-Z, once M1 and M3 have both stopped importing it.

### 5.4 Wave M4: People and leave (`apps/people`)

**Goal:** a principal finds any staff member in two taps, approves or turns down leave from one sheet, and understands at a glance what a person does at school and what they can see in EdForge.

#### What ships today

| Screen | Today on `main` |
| --- | --- |
| Routes | Remote router `basepath: '/people'`: `/people` overview, `/people/staff`, `/people/staff/new`, `/people/staff/$staffId[?tab=]`, `/people/staff/$staffId/edit`, `/people/leave`, `/people/attendance` (feature `staffAttendance`). `/people/access` and `/people/roles` are **shell** pages since #716 and are not M4's (C2, PR-S). |
| Staff `/people/staff` | `StaffPage` (`routes/staff.tsx`). Leads see `StaffBand` (PulseBand); everyone sees a toolbar of `SearchPill`, three `PillSelect`s (role, login, sort) and a local List / Cards toggle, a chips row and flags. `StaffList` is a hand-written `<table>`; on phones it **already** switches to single-column cards (`cards \|\| useIsPhone()`). `?sel=` opens `StaffQuickLook` beside the list on desktop and **inline below it on phones**; it fetches `GET /staff/:id/leave` for each person opened. `SelectionDock` is `fixed bottom-4`. |
| Roster data | `usePeopleRoster` → `buildRoster`. It loops `GET /staff?schoolId&limit=100&cursor` (≤ 20 pages), and joins school leave, sections, school configuration and `GET /users?schoolId`. |
| Person `/people/staff/$staffId?tab=` | Six tabs (overview, work, leave, records, access, history). `ProfileHeader` has a headless `Menu` "⋯" and four readiness cards. `work` has hover-only edit / delete (`detail.tsx:768`) and a 5-column sections table. `records` and `access` are inline components with **hard-coded English** (`detail.tsx:212-1075`). `leave` is `LeaveManagement`: a `TanstackDataTable`, with `window.prompt` for reasons and no permission gate on its buttons. |
| Leave `/people/leave` (leads) | `LeavePage`. `PulseBand` led by `DayStrip` (`min-w-176`, scrolls sideways). Chips Waiting / Away now / Approved / Turned down / All. `LeaveList` is a `<table>` on desktop and cards on phones, with full-width Approve / Turn down buttons. `LeaveQuickLook` (`?sel=`) handles approve with an optional note, turn down with a required reason, and cancel; it renders inline below the list on phones. `RecordLeave` (`?rec=true`) creates and approves in one go. |
| Leave model | `LeaveStatus` `pending \| approved \| rejected \| cancelled \| in_progress \| completed`; `LeaveDurationType` `full_day \| half_day_am \| half_day_pm \| hours`; 13 `LeaveType`s, with the PABSON subset and labels from `offeredLeaveTypes(archetype)` / `leaveTypeKey` (`lib/people/leave.ts`). Approve: `PATCH /staff/:id/leave/:leaveId/approve {approvalNotes?}`. Turn down: `…/reject {rejectionReason}`. Cancel: `…/cancel {cancellationReason}`. Request: `POST /staff/:id/leave`. No balances are read (`LeaveBalanceDto` is unused). |
| Roles | Two systems that never merge (`lib/people/jobs.ts`):<br>- **Job:** `StaffResponseDto.role`, one per record, plus a role per school assignment.<br>- **Sign-in roles:** the login's `globalRole` (`TenantAdmin \| TenantUser`) and per-school `roles[]` with `grants[{role, source}]`, where the source is admin, staff, guardian, student or legacy.<br>A teacher who is also a parent holds `['Teacher', 'Parent']`. `SchoolRolesCard` shows teal `Chip`s; `globalRole` is shown nowhere in People. |
| Staff attendance `/people/attendance` | The save bar is **`fixed inset-x-0 bottom-0 z-20`** (`routes/attendance.tsx:219`). On a phone it sits on top of the shell's tab bar. |
| Overlays | Local `components/ui/Modal.tsx` (5 dialogs + `detail.tsx:1313`), `PeopleDialog` (headless `Dialog`, 4 dialogs), and `window.prompt` / `window.confirm` in 6 places. |
| Colour | Hue maps (`tones.ts`, `kit.tsx` `TILE_INK` / `DOT`, `parts.tsx` `LEAVE_CHIP` / `LOGIN_HUE`, leave-type `HUE`, `JOB_FAMILIES.hue`, `ACTION_HUE`, `FLAG_TONE`, `ROLE_LOOK`, `STATUS_CHIP`, overview `NEED` / `COMING` / `FAMILIES`, attendance `TONE`, `DayStrip` `HATCH`, `--area-people-*`). Raw `amber-*` in `detail.tsx`, `TrainingsSection.tsx` and `EmploymentHistory.tsx`, whose line 31 holds a broken class string. Two leave-type tone systems that disagree (`LeaveManagement.tsx` vs `lib/people/leave.ts`). |

#### Phone design

**Staff list.**

- `MobilePageFrame titleDisplay="hidden"`. Accessory: `SearchBar` ("Search by name or phone") with Filters.
- `FilterSheet` sections:
  - Show: the chips row (On staff, Working, On leave, Suspended, New this year, Left);
  - Job (role);
  - Login (leads only).
- **Leads** also get a **Needs attention** group of at most three `ListRow`s built from the existing flags, for example "2 staff have no login" and "1 has no classroom". Tapping a row applies that filter. It replaces `StaffBand` on phones.
- Group header: "48 on staff · 45 working today".
- Rows (`MobileCardRow`, replacing today's phone cards):
  - **title:** name;
  - **meta:** the job in words ("Teacher", "Accountant");
  - **trailing:** a `StatusBadge` only for an exception: On leave (warning), Suspended (danger), New (neutral).
- Tap pushes `/people/staff/$staffId`. On phones `?sel=` is ignored and nothing renders inline.
- Bulk selection and `SelectionDock` stay on larger screens.
- **Data on phones:** the staff pages and the school leave window block. Users, sections and configuration load after paint, only where a screen shows them. `usePeopleRoster` gains `enabled` switches per join, not a second roster builder.

**Person.** Back "‹ Staff", large title = name, subtitle "Teacher · since 2079". Groups:

1. **Contact:** phone as a `tel:` row, email as a `mailto:` row.
2. **Set up:** the four readiness cards as four `ListRow`s with a status word each (Record, Job, Login, Classrooms), each pushing to where it is fixed.
3. **Records** (rows that push): Work and classrooms, Leave, Records and training, Sign-in and roles, History.
4. **Actions:** Record leave (leads), then the existing "⋯" items in a `MoreMenu`.

The hover-only edit / delete on assignments become a visible `MoreMenu` per assignment row. The sections table becomes `MobileCardRow`s: **title** class, **meta** subject, **trailing** periods per week. The security and session reads (`GET /users/:id/security`, `/sessions`) start only when Sign-in and roles is opened.

**Multi-role profile** ("Sign-in and roles" screen):

```
┌ WHAT THEY DO AT SCHOOL ────────────────┐
│ Job                         Teacher    │
│ Schools          2 schools · Teacher › │
└────────────────────────────────────────┘
 Their job comes from their staff record.
┌ WHAT THEY CAN SEE IN EDFORGE ──────────┐
│ Organization admin       Every school  │  only when globalRole = TenantAdmin
│ School A            Teacher, Parent  › │
│ School B                    Teacher  › │
└────────────────────────────────────────┘
 Sign-in roles decide what they can open.
 "Parent" comes from a guardian link to a
 student; it is not a staff role.
```

- Two groups, so the two role systems are never mixed:
  - **What they do at school:** the job and its school assignments;
  - **What they can see in EdForge:** one row per school, with the roles as plain words joined by commas, in seniority order (`heldRoles()`), plus "Organization admin · Every school" when `globalRole === 'TenantAdmin'`.
- A school row pushes to that school's roles, each with its source in words ("From their staff record", "From a guardian link", "Added by an admin"), and Add role (`AddRoleDialog` → a sheet).
- No coloured role chips (`ROLE_LOOK` and the teal `Chip`s go).

**Leave board.**

- `MobilePageFrame titleDisplay="hidden"`. Accessory: a `SegmentedControl` Waiting / Away now / All. Approved and Turned down are in the `FilterSheet`, with Type, Job and the month.
- **Away today:** a group header "3 away today" over the Away now segment, replacing `DayStrip` on phones (it scrolls sideways; P4).
- Rows:
  - **title:** name;
  - **meta:** "Sick leave · 15–16 Mangsir · 2 days";
  - **trailing:** `StatusBadge`: Waiting (warning), Approved (success), Turned down (neutral), Cancelled (neutral);
  - an overlap shows as meta: "2 classes need cover".
- Tap opens the **leave decision sheet**. The inline Approve / Turn down buttons do not render on phones: a decision needs the context in the sheet, and the buttons doubled every row's height.

**Leave decision sheet** (`Sheet height="auto"`, one component shared by the board and the person's Leave screen):

- **Header:** name and job.
- **Group "Request":** type, dates in the school calendar, duration (full / half day), the reason in their words.
- **Group "While they are away":** classes that need cover and who else is away those days (the data `LeaveQuickLook` shows today).
- **Group "This year":** leave taken by type. No balance until a leave policy exists; it says "No leave policy set yet", not a number.
- **Footer:** **Approve leave** (primary, one tap) and **Turn down** (secondary).
  - Turn down switches the body to a required reason `Textarea` ("Tell {name} why"), with a danger "Turn down leave" button.
  - Approved or away leave instead shows "Cancel leave", which also needs a reason.
- Writes are the existing hooks (`useApproveLeave`, `useRejectLeave`, `useCancelLeave`). `closeDisabled` while saving. Only shown where `canDecide` (TenantAdmin) holds today; others see the sheet read-only. That also closes the missing gate in `LeaveManagement`.

**Record and request leave.** `RecordLeave` (`?rec=true`) and `CreateLeaveModal` become one `Sheet height="full"` form with two modes:

- **Record** (leads; creates and approves, as today);
- **Request** (creates a pending request).

Both use `FormSection`s:

- Who (`Combobox`);
- Type (the archetype's offered types as a picker sheet);
- Full day / Half day (`SegmentedControl`);
- From / To (`DateInput`, school calendar);
- Reason.

The footer button is "Record leave" or "Send request". `window.prompt` goes everywhere.

**Staff attendance.** Same pattern as M1: rows with `StatusChoice` and a `StickySaveBar` in place of the `fixed bottom-0` bar, which fixes the tab-bar overlap.

#### Budget

| Screen | Before | M4 target |
| --- | --- | --- |
| Staff | staff pages + leave window + sections + configuration + users | 2 blocking (staff, leave window) |
| Person | staff + assignments + sections + security + sessions + leave | 2 blocking (staff, leave); the rest on the screen that shows it |
| Leave board | two leave-window reads (month and roster window) | 1 (the month); the overlap uses the same response |
| Decision sheet | `GET /staff/:id/leave` per person opened | 0 new: reads the board's response, so a repeat open is a cache hit |

#### Delete in M4

- **Overlays:**
  - the local `components/ui/Modal.tsx` (+ `index.ts`) and `PeopleDialog` (`people-ui/kit.tsx`), after moving their 10 dialogs to `@edforge/ui` `Modal presentation="auto"` / `Sheet` / `ConfirmSheet`;
  - the headless `Menu` in `ProfileHeader` (→ `MoreMenu`);
  - every `window.prompt` / `window.confirm`.
- **Tables and duplicates on phones:**
  - the `StaffList` table branch and the old phone cards;
  - the `LeaveList` table and phone cards with inline buttons;
  - the `LeaveManagement` data table;
  - the sections table;
  - the inline quick looks.
- **Inline legacy in `detail.tsx`:** move `ProfileTab`, `SecurityTab` and `AssignmentsTab` into `components/profile/` with every string translated (P5). The framer-motion stagger and the amber classes go.
- **Colour:**
  - every map listed above, `--area-people-*` uses, the `amber-*` classes, and the broken class at `EmploymentHistory.tsx:31`;
  - one leave status → tone map and one leave-type label map (`lib/people/leave.ts`), replacing the copies in `LeaveManagement.tsx` and `CreateLeaveModal.tsx`.
- **Dead code:** `components/staff/StaffRoleBadge.tsx` (exported, never rendered); the unhandled `'exam'` leave filter (`lib/people/search.ts:79`).
- **Bug fixes along the way:**
  - the `fixed bottom-0` attendance bar;
  - the query key mismatch at `detail.tsx:1118` (`['staff', id, 'assignments']` vs `staffKeys.assignments`): two cache entries for one read, so invalidating one leaves the other stale.

---

## 6. Parallel execution, file ownership and dead-code purge map

### 6.1 Order

```
#711 PR-6 (/home)     merged as #718
#711 PR-7 (Settings)  in flight, apps/shell ───────► PR-S  (shell onto GroupedList, nav-bar slot)

PR-A (packages/ui primitives) ──► M1 Attendance ─┐
                               ├─► M2 Finance ────┤
                               ├─► M3 Academics ──┼──► PR-Z (hue APIs, shared dead code, sheet default)
                               └─► M4 People ─────┘
                                   M2 ──► M2b (finance configuration and agreements)
```

- **PR-A merges first and alone.** M1–M4 branch off `origin/main` *after* PR-A's merge commit and run in parallel: one agent, one worktree and one branch each (`hig/m1-attendance`, `hig/m2-finance`, `hig/m3-academics`, `hig/m4-people`).
- **Shared request gate:** since #718 it is `@edforge/api-client/request-gate`. M3 uses it for the register and roster reads. M2 and M4 do not fan out (P6), so they should not need it.
- **PR-Z** runs after all four waves merge. **PR-S** runs after #711 PR-7 merges. They do not touch the same files.

### 6.2 Who owns which files

A wave edits only files in its **Owns** column. Anything in **Reads** it may import but not change. If a wave finds it must change a file it does not own, it stops and asks on #717.

| PR | Owns (may edit, add or delete) | Reads only | Never touches |
| --- | --- | --- | --- |
| **PR-A** | `packages/ui/src/components/hig/**` and `packages/ui/src/hooks/{useInView,useConstrainedNetwork}.ts` (new); one export block in `packages/ui/src/index.ts`; the phone-floor lines in `Button.tsx`, `IconButton.tsx`, `forms/{Input,Select,Combobox}.tsx`; `QuickDrawer.tsx` (delete); `packages/theme/src/components.css` (token); `packages/theme/src/__tests__/contrast.test.ts`; `packages/date-utils/src/components/BSDateInput*`, its export lines in `index.ts` and two comments in `converter.ts`; the `hig` object in `packages/i18n/src/locales/{en,ne}/common.json`; `e2e/fixtures/hig.ts`, `e2e/tests/hig/**`; `scripts/check-hig-ratchet.mjs`, `scripts/hig-ratchet/*.json` (created); the `check:hig` script in root `package.json` | everything else | `apps/**` |
| **M1** | `apps/academics/src/components/classrooms/progress/steps/TakeAttendanceStep.tsx` and a new `steps/attendance/**`; `components/school/attendance/**`; `components/attendance/**`; `hooks/{useAttendance,useSectionAttendance,useOfflineAttendance}.ts`; `stores/attendance.store.ts`, `hooks/useHasHover.ts` (delete); the legacy attendance methods in `services/academics.service.ts:1313-1415` (delete only); `academics.json` → `attendance.phone.*`; `scripts/hig-ratchet/academics-m1.json`; `e2e/tests/academics/attendance-phone.spec.ts` | `hooks/useSections.ts`, `lib/progress-steps.ts`, `@edforge/api-client/request-gate`, `@edforge/ui` | `ProgressTab.tsx`, `ProgressLenses.tsx`, `router.tsx`, `components/common/**` |
| **M2** | `apps/finance/**`; `packages/finance-services/**`; `payments.json` → `*.phone.*` (inside each existing screen object); `scripts/hig-ratchet/finance.json`; `e2e/tests/finance/*-phone.spec.ts` | `packages/types/**`, `@edforge/ui` | `apps/shell/**` (incl. parent-portal fee pages) |
| **M3** | `apps/academics/src/` folders: `components/school/{students,classrooms}/**`, `components/students/**`, `components/enrollment/**`, `components/classrooms/**` except M1's two attendance paths, `components/exams/**`, `components/grades/**` (delete), `routes/{students,classrooms,exams}/**`, `lib/school/**`, `lib/exams/**`, `hooks/{useStudents,useExamRosterPage,useExamScores}.ts`; `academics.json` → `studentsModule.phone.*`, `classrooms.phone.*`, `examModule.phone.*`; `scripts/hig-ratchet/academics-m3.json`; `e2e/tests/academics/{students,classrooms,marks}-phone.spec.ts` | `hooks/useSections.ts`, `hooks/useSectionAttendance.ts`, `@edforge/api-client/request-gate`, `services/academics.service.ts` | M1's files, `router.tsx`, `components/common/**`, `packages/config/**` |
| **M4** | `apps/people/**`; `people.json` → `*.phone.*`; `scripts/hig-ratchet/people.json`; `e2e/tests/people/*-phone.spec.ts` | `packages/abac/**`, `@edforge/ui` | `apps/shell/src/pages/people/**`, `apps/shell/src/components/users-access/**` |

**Merge-safety rules:**

- **i18n:** a wave adds keys only inside its own `phone` sub-object, inserted as the **first** key of the existing parent object, never at the end of the file. M1 and M3 then touch different hunks of `academics.json`. Every key lands in `en` and `ne` together.
- **Ratchet:** one baseline file per wave (`academics-m1`, `academics-m3`, `finance`, `people`), each listing its own globs. A wave edits only its own file.
- **No wave changes a route path or `router.tsx`.** Phone screens render at the same URLs, branching inside the page with `useIsPhone()`. Pushed "screens" are existing routes or existing search params (`?tab=`, `?mode=`).
- **No wave edits `packages/ui`.** If a primitive lacks something, the wave stops and asks on #717. HQ then decides whether it is a PR-A follow-up (a small `packages/ui` PR merged before the waves continue) or a local composition.
- **Shared academics files** belong to neither M1 nor M3: `router.tsx`, `AcademicsLayout.tsx`, `lib/i18n.ts`, `components/common/**` and `components/school/{Charts,Chips,YearChip}.tsx`. Their hue clean-up is PR-Z's. Curriculum, gradebook and policies are not in this programme.

### 6.3 Dead-code purge map

The ratchet numbers are the `a54ff53a` counts. Each wave reports before → after in its packet; "→ 0" means zero in the files the wave owns.

| PR | Must delete | Ratchet target |
| --- | --- | --- |
| **PR-A** | `QuickDrawer` (+ `useQuickDrawer`, tests); `BSDateInput` (+ test, export) | sets the baselines |
| **M1** | 1,776 lines of orphaned attendance UI; `attendance.store.ts`; `useHasHover.ts`; 5 unused attendance hooks; the legacy `/academics/attendance` service methods; the `ON` map, the "Tardy" label and the local chip helpers; the phone branches of the class grid, chips, sort and bulk segment | academics-m1: crayon → 0, `<Modal>`/`<Drawer>` without `presentation` → 0, bespoke `ConfirmationDialog` uses → 0 |
| **M2** | Phone branches of 6 tables and every quick-look aside; `METHOD_TONE`, `METHOD_CHIP`, the invoice `STATUS_TONE`, every `CHIP_ON`, the tinted headers, `YearChip hue` ×6; 6 hand-rolled overlays → shared; 5 dead files + 2 dead validators; 2 unused dependencies | finance (M2 files): crayon → 0, hand-rolled `fixed inset-0` → 0; the rest in M2b |
| **M3** | Phone branches of the students table, classroom grid, people grid, marks table and lens tables; the side panels on phones; the cover image on phones; `CHECK_TONE`, `BAND_FILL`, result-chip crayons, `TONE`, `CODE_STYLE`; `amber-*` and hex in student profile; `classroom-colors.ts` amber; `ScheduleTab.tsx`; `components/grades/**` | academics-m3: crayon → 0 in touched files, palette classes → 0, hex → 0, raw `<table>` files −8 or better |
| **M4** | Local `Modal` + `PeopleDialog` (after moving 10 dialogs); the profile headless `Menu`; every `window.prompt`/`confirm`; the phone tables and inline quick looks; the inline legacy tabs out of `detail.tsx`; 15 hue maps, `--area-people-*` uses and `amber-*`; `StaffRoleBadge.tsx`; the `'exam'` filter | people: crayon → 0, palette → 0, headless `Dialog` imports → 0, raw `<table>` files → 0 on phones |
| **PR-Z** | `components/common/ConfirmationDialog.tsx` (academics, once M1 and M3 no longer import it); `GUIDED_ACCENT` + the `accent` prop, `YearChipHue` + the `hue` prop; `courseHue()` if no categorical use is left; flag-off legacy pages (`routes/legacy/Overview.tsx`, `routes/exams/legacy/**`, `routes/curriculum/legacy/**`) and their flags; flip `Modal`/`Drawer` `presentation` default to `'auto'` and delete the now-redundant `presentation="auto"` arguments; turn the `scripts/hig-ratchet` counts that reached zero into hard zero limits | all apps: accent props → 0 |

### 6.4 Follow-ups outside M1–M4

| PR | When | Scope |
| --- | --- | --- |
| **PR-S** (shell) | After #711 PR-7 merges | Settings rows onto `GroupedList` / `ListRow` (delete the local `SettingsRow` / `ProfileRow`); the shell's `useInView` and network check onto the PR-A hooks; a nav-bar slot so a remote's back button and title can sit in the app bar (C1); a phone pass on the shell-owned `/people/access`, `/people/roles` and `/academics/setup/*`, and the parent-portal fee pages. |
| **M2b** (finance) | After M2 merges | Agreements, credit notes, fee structures, discount rules, bill students, repeats and gateways: read-only `MobileCardList`s, sheet dialogs, and the remaining finance crayons → 0. |

---

## 7. Gates, PR packet and sign-off

### 7.1 Local gates (every PR in this programme)

The workstation is shared and has 8 GB, so run affected tests only. GitHub Actions is still refused for billing, so these local runs are the real gate.

```bash
pnpm turbo typecheck && pnpm turbo lint
pnpm vitest run <affected paths> --maxWorkers=2
pnpm check:hig
```

`@phone` e2e specs are written in every wave and run where e2e can run (Cloud Build `fe-pr-full-suite` once billing is fixed, or a compute offload per `docs/ops/compute-offload.md`). Until then, the packet says plainly that they have not run.

### 7.2 Screenshots

Each wave captures every phone screen it changes at 390 × 844 and 727 × 400, in light and dark, in `en` and one `ne` pass, on the **internal-dev tenant only**. Screenshots stay out of the repo and out of GitHub comments when they show tenant data. The packet summarises what they show and whether each passes the first-time-user test.

### 7.3 The 6-line HQ packet (posted on #717 for PR-A and each wave)

1. **Scope:** screens and primitives changed, with routes.
2. **LOC:** `+added / −deleted`, files deleted, and the `check:hig` counts before → after.
3. **Judgement calls:** every place the PR departs from this document, and why.
4. **Gates:** typecheck, lint, affected vitest and `check:hig`, with numbers. E2E stated honestly.
5. **Budget:** per screen, API calls and gzip JS before → after (P6). Pushes: 1.
6. **Screenshots and hygiene:** what was checked and on which tenant; DR-012 (author Shoaib Rain, no AI attribution) and DR-021/DR-022 (no secrets, no pilot data) confirmed.

Then stop for HQ review. Merge is HQ's.

### 7.4 Hygiene (DR-012, DR-021, DR-022)

- Commits are authored by Shoaib Rain, with no AI attribution in commits, PR bodies or comments.
- No pilot school names, people, phone numbers, emails, tenant IDs or screenshots with tenant data in the repo, PRs or issues. Fixtures use the made-up test-tenant names already in `e2e/fixtures`.
- No tokens or secrets in code, notebooks or comments.

---

## 8. Constraints and trade-offs

| # | Constraint | How we handle it |
| --- | --- | --- |
| C1 | Module Federation: remotes render inside the shell's `#main-content` and cannot change the shell's app bar. | Push screens draw their own 44px back row inside the content (§3.1), so phone portrait shows the 52px app bar and the back row: 96px of chrome on an 844px screen (11%). A shell "nav-bar slot" that lets a remote put its back button and title into the app bar would save 44px. It changes `apps/shell`, so it waits until #711 PR-7 lands (PR-S, §6.4). |
| C2 | #711 PR-7 is in flight in `apps/shell` (PR-6 merged as #718). | PR-A and M1–M4 touch no `apps/shell/**` file. Settings keeps its local grouped list until PR-S migrates it to `GroupedList` after PR-7. |
| C3 | The backend is frozen (D1 amendment: frontend only, unless a verified bug or a critical mobile-performance blocker). | Every blueprint uses endpoints that exist today (§5). Where an endpoint would help but does not exist, the blueprint says so and gives the frontend-only fallback, and the gap is filed as a backend issue, not built around with fan-out. |
| C4 | Pilot devices are mostly Android Chrome, not iOS. | HIG is the design language; QA covers Android Chrome (gesture-nav insets, `env()` values) and iOS Safari (focus zoom, `dvh`, rubber-banding). |
| C5 | Nepali labels run 30–40% longer, and Devanagari needs more line height. | No fixed heights on text, `leading-snug` minimum, values move under titles when they do not fit (§3.2), and every `@phone` spec runs once in `ne`. |
| C6 | Several agents work in parallel on one repository. | PR-A first, then disjoint file ownership (§6.2), per-wave ratchet baselines, i18n keys added under per-wave sub-objects, no shared hook edits in a wave. |
| C7 | Network drops mid-task (attendance, marks). | Reuse the pattern attendance already ships in `useOfflineAttendance`: a localStorage draft per screen (IDs and values only, no names), cleaned up when old, cleared on a successful save, retried while online. The bar says what is true ("Not saved: check your connection. Trying again"). Marks adopt the same pattern in M3. No second offline mechanism. |
| C8 | No real-device lab, and Vercel previews sit behind a sign-in. | Chrome emulation with Slow 4G and CPU 4× on the internal-dev tenant, measured in-page as PR-0 did. Lighthouse only against a local production build. |
| C9 | The categorical crayon palette is still used for data. | Allowed only through `useV2ChartColors()` and `courseHue()`, never inline. PR-Z decides whether `courseHue()` survives once the waves show where it is still needed. |
| C10 | M1's attendance step renders inside M3's classroom page (`ClassroomDetailPage` → `ProgressTab`), and the two waves run in parallel. | The seam is a contract, not shared files. M3 makes steps own the screen on phones and keeps `useProgressData` quiet while a step is open (§5.3). M1 builds the step's phone layout (§5.1). Whichever lands first, the end state is right; in between, a phone shows the step under today's header, no worse than `main`. |

---

## 9. Decisions requested from HQ/CEO

1. **Approve the PR-A contract (§3):** six primitive families (ten components), the `--content-safe-bottom` token, the 44px phone floor on shared controls, the HIG ratchet, and the deletion of `QuickDrawer` and `BSDateInput`.
2. **Approve the prohibitions P1–P8 (§4)**, including the per-screen request budget: ≤ 4 calls that block the first useful paint, 0 per row, 1 write per intent.
3. **Approve the wave order and parallelism (§6):** PR-A alone; then M1–M4 in parallel with the file ownership in §6.2; then PR-Z (hue APIs, shared dead code, sheet default) and M2b (finance configuration). PR-S (Settings onto the shared list, nav-bar slot) follows #711 PR-7.
4. **Approve the attendance default (§5.1):** every student starts as Present on a day with nothing saved, and the teacher marks only the exceptions. "Absent needs a reason" stays, as a two-tap sheet.
5. **Approve the phone-scope cuts:**
   - student checks, family grouping and bulk actions stay on larger screens (M3);
   - "Send to guardian" is not shown on phones until the backend exists (M2);
   - leave decisions move from inline row buttons into the decision sheet (M4).

   Gaps found in §5 are filed as backend issues, and the waves ship the frontend-only fallback without adding fan-out (C3).

---

## 10. Revision 2: prototype round with the CEO

Before any code, we prototyped the phone experience, had an independent reviewer critique revision 1, and iterated each screen with the CEO through comments on the design canvas. This section records the result. **Where it conflicts with §0–§9, it wins.**

- **Prototypes:** the design canvas *EdForge Mobile — phone prototypes* is private; the owner shares the link. Its sources and screenshots are in [`mobile-prototypes/`](mobile-prototypes/).
- **Names:** every name and number in the prototypes is made up.
- **Colour:** they use the merged #713 tokens: one tint `#2B6F7A`, neutral surfaces, status colours only for status.

### 10.1 What the independent review said, and what changed

The review called revision 1 "a good engineering contract but not yet a product design". It had frozen the shell's tab bar, Home and app bar, so the module waves would have polished screens inside the desktop app's structure.

| Review finding | Revision 2 answer |
| --- | --- |
| The tab bar copies the desktop module list, Settings is a permanent tab, and a teacher gets Home / Academics / Settings. | Tabs follow each role's jobs (§10.3). Settings, language, dark mode, the school switcher and sign-out live in the account sheet behind the avatar. |
| Home opens on a 30px "Good morning" plus a dashboard. | No greeting. Every role's Home leads with what matters right now (§10.2). |
| Nobody counted the 4–5 taps to *reach* attendance. | Teacher Today puts "Take attendance" on the "Up next" card: 1 tap from launch. |
| Too much chrome on task screens: about 5 rows visible on a real Android phone. | Task screens hide the tab bar, use one compact top bar, and collapse the large title into it on scroll. |
| The test viewport is an iPhone (390 × 844). | Round 2 screens are drawn at 360 × 740, a typical Android viewport. Both sizes go into the `@phone` projects. |
| Keyboard, Android back, Nepali typography and offline are not covered. | The mark entry board shows the number pad with its toolbar above it. Back closes a sheet first. Nepali screen R2c. Offline screen R2d. Each is written into the PR-A contract (§10.5). |
| Predictable primitives are missing, so waves will stall. | PR-A gains `PickerSheet`, `Toast` (with Undo), `EmptyState` and loading specs, and `AvatarStack` (§10.5). |

### 10.2 The Today pattern (every staff role)

One pattern, three blocks:

1. **A teal brand card** for the one thing that matters most right now, with at most one primary action.
2. **A snapshot or follow-up list** of what needs attention, read-only unless the action already exists in the product.
3. **The people behind the numbers:** faces, names, small human moments.

| Role | Brand card | Then | Then | Screen |
| --- | --- | --- | --- | --- |
| Teacher | **Up next:** class, room, topic, the class's faces, "Take attendance" | **Your day:** a timetable timeline. A free period carries the unfinished marks chip. | **Your students:** a birthday, a big improvement, back after an absence | ![](mobile-prototypes/screens/Main.png) |
| Principal | **Your school this morning:** % present, classes marked, staff away, "See the 4 classes not marked" | **At a glance:** fees today, owed now, Term 2 marks entered, new admissions | **Your people:** staff away and their cover, best class this month | ![](mobile-prototypes/screens/HomePrincipal.png) |
| Organization admin | **Across your organization:** students in, attendance, money collected, system status | **Your schools:** one row per school with its attendance bar and a plain note | **To check:** expired invitations, principals without 2-step sign-in | ![](mobile-prototypes/screens/HomeAdmin.png) |
| Accountant | **Collected today:** the total, the cash/bank split, and the student search inside the card | **To follow up:** families over 60 days late, bills to issue | **Mangsir so far:** collected vs billed | ![](mobile-prototypes/screens/HomeAccountant.png) |

Students and parents are out of scope for this programme.

**What is not on Home (CEO decision):** approvals and reminders. Those mechanisms are not built: leave has its own endpoints, but there is no generic approval inbox and no staff reminder. They are filed for HQ review as shoaibrain/edforge#1601. Until it is approved and built, Home shows read-only snapshots and links into existing screens. There is no Approvals tab and no "Remind" button.

### 10.3 Navigation (supersedes §1.3 for the PR-S shell work)

- **Tabs per role, 3–4 maximum, no Settings tab:**
  - Teacher: Today · Classes · Students.
  - Principal: Today · Academics · People · Money.
  - Organization admin: Today · Schools · People · Money.
  - Accountant: Today · Payments · Accounts.
- **Avatar → account sheet**, which holds:
  - the profile row;
  - the **school switcher** row ("School name · You work at 2 schools · Switch"), replacing the school button in the app bar;
  - one compact row with the language pill **EN / ने** and an animated sun/moon **dark mode** icon (no "Auto" option);
  - the Settings rows;
  - sign out.

  The sheet sizes to its content.
- **The top bar** on Home reads "Today · Sun, 15 Mangsir" plus the avatar. On task screens it is "‹ {where you came from}" plus at most one trailing action.

Because this changes `apps/shell`, it is **PR-S's scope**, sequenced after #711 PR-7, and it now moves **ahead of** the module waves (§10.6).

### 10.4 Screen decisions from the CEO review

| Screen | Decision | Screen |
| --- | --- | --- |
| Take attendance | Full scrolling roster with a collapsing large title. Each row has a 40px student avatar, the roll number under the name, and **one compact segmented control** P / A / L. The selected segment lifts: white = present, solid red = absent, amber = late. 44px tap area per segment. A status dot on the avatar for exceptions. Save bar with live counts. | ![](mobile-prototypes/screens/Attendance.png) |
| Attendance in Nepali | Devanagari throughout, initials in Devanagari. Tests the alternative "ask all absence reasons in one sheet at save". | ![](mobile-prototypes/screens/AttendanceNe.png) |
| Mark entry | One student per row with an avatar. The number pad has a real toolbar above it: "13 of 41 entered" + progress bar + "Saved on this phone", a back arrow, and a solid **Next**. | ![](mobile-prototypes/screens/Marks.png) |
| Fee counter | One screen: the student and their balance (late amount as a status line), the bills this payment covers, the amount with the amount in words, cash / bank / cheque, and one "Record NPR 8,000 in cash" button. | ![](mobile-prototypes/screens/Counter.png) |
| Payment recorded | The amount, who paid, the receipt number and what is still owed. "Share on Viber or WhatsApp" (Web Share), Download PDF, "Next student". | ![](mobile-prototypes/screens/Receipt.png) |
| Cashier counter home (alternative to R3c) | Search first. Results with avatars and balances (siblings together). A drawer card with the cash/bank split. "Just now" payments that reopen their receipts. | ![](mobile-prototypes/screens/CashierToday.png) |
| Offline save | Top banner "No internet. Your work is kept on this phone". It says plainly what is saved and that it sends itself; the app can be closed. Buttons: "Try sending now" and "Change marks". | ![](mobile-prototypes/screens/Offline.png) |
| Account sheet | As in §10.3. | ![](mobile-prototypes/screens/AccountSheet.png) |
| Leave decision (reference only) | Calendar-style date tiles, a "Sick leave" capsule, a cover warning with "Find cover", the year's leave bar. **Not shipped until #1601**, beyond the leave endpoints that exist. | ![](mobile-prototypes/screens/Leave.png) |

**Binding rules added by the CEO review:**

- **Faces everywhere.** Every list row or interface that names a student or staff member carries their avatar: the photo where the school uploaded one, otherwise initials on neutral tones. Never a third-party avatar service (the existing `no-remote-avatars` test). This joins P1–P8 as **P9**.
- **No empty slabs.** A screen that ends early either sizes to its content (sheets) or uses the space for something the person acts on next. It is never blank padding.
- **Not a chore list.** Home is about the person's day and their people. Tasks appear inside that context (attendance on the "Up next" card, marks in the free period), not as an overdue list.
- **Colour still means something.** Teal is the brand and the selection; amber is attention; red is absent, late or overdue; green is good news. Brand gradients appear only on the Today card. There are no per-category hues.
- **Only promise what exists.** No button for a feature the backend lacks (approvals, reminders, "Send to guardian"). Show a read-only view and file the gap.

### 10.5 PR-A additions

On top of §3, PR-A also ships:

| Primitive | Why |
| --- | --- |
| `TodayCard` | The teal brand card with an optional `AvatarStack`, one primary action and one meta pill, shared by all four homes. |
| `AvatarStack` | Overlapping faces with a "+N"; used on the Today cards, follow-ups and staff away. |
| `PickerSheet` | The single list-picker sheet M2, M3 and M4 all need (paper, class, leave type, opt-in fee). |
| `Toast` (with Undo) | The confirmation after a sheet save. |
| `EmptyState` / skeleton spec | One per list type, plain words, the same height as real rows. |
| `useSheetHistory` | Android back closes the open sheet before leaving the route. |
| Keyboard rule | `interactive-widget=resizes-content`, and the tab bar hides while a field has focus. The landscape layout query ignores a keyboard-shrunk viewport. |
| Nepali type rule | Group headers in `ne`: no uppercase, no letter-spacing, +1px, relaxed line height. Self-hosted Noto Sans Devanagari subset. |

### 10.6 Plan to ship fast without losing quality

Each step rides the existing ladder: local gates, then preview and internal-dev validation, then HQ review, then merge and deploy through the Deployer session. Every PR carries 360 × 740 and 390 × 844 screenshots (light, dark, `ne`) checked against these prototypes.

| Step | Scope | Runs | Done when |
| --- | --- | --- | --- |
| **0** | HQ signs off this spec (revision 2). | — | Decisions in §10.7 answered. |
| **1 · PR-A** | Shared primitives (§3 + §10.5), ratchet, e2e helpers. | Alone | Gates green; primitives match the prototypes pixel for pixel. |
| **2 · PR-S** (after #711 PR-7) | Shell: role tabs, account sheet with school switcher and EN/ने + dark icon, Today shell with the four role homes, task screens without the tab bar, Android back. | In parallel with step 3 once PR-A lands | All four homes match R3 and 1a at both sizes. |
| **3 · M1–M4** | The module waves (§5) with the §10.4 decisions: attendance first, then counter, marks and people, in parallel. | In parallel, disjoint files (§6.2) | Each wave's `@phone` spec drives its flow end to end; budget numbers in the packet. |
| **4 · PR-Z + M2b** | Clean-up and finance configuration. | After the waves | Ratchet counts at zero. |
| **5** | Field check: 3–5 real users per role on Android, in Nepali, on a throttled connection. | After step 3 | Attendance under 20 s for 40 students; a payment recorded in under a minute; the findings logged. |

**Testing reality:** GitHub Actions is refused for billing, so e2e has never run on #711. Shipping fast at this quality needs one of these:

- fix billing;
- run Cloud Build `fe-pr-full-suite`;
- approve the compute offload (`docs/ops/compute-offload.md`) for the `@phone` suites.

Until then every packet says plainly which specs ran.

### 10.7 Decisions requested (revision 2)

1. **Approve the Today pattern and the four role homes** (1a, R3a, R3b, R3c). Also: is the accountant home R3c, or the counter-first R2a?
2. **Approve role-based tabs with no Settings tab**, and the account sheet holding the school switcher, EN/ने and dark mode. This brings PR-S forward to run beside the module waves.
3. **Approve P9 (faces everywhere)** and the other §10.4 rules.
4. **Attendance absence reasons:** a sheet on each A tap (revision 1) or one sheet at save (R2c)?
5. **Testing path** for the `@phone` e2e suites: billing fix, Cloud Build or compute offload.
6. **#1601 (reminders and approvals):** approve, change or defer. Home stays read-only until then.
