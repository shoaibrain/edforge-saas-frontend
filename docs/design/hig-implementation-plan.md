# Phone redesign: implementation plan

Revision 1 · 1 Dec 2026 · Owner: Shoaib Rain · Tracking issue: #717

This plan turns the round 3–6 phone designs into code. It is written for the two coding agents who build them (**Lane A** and **Lane B**) and for HQ review. It says:

- which screens exist;
- how they relate;
- which files render each one today;
- what each PR builds, deletes and must leave alone.

**Inputs:**
- The designs in [`mobile-prototypes/round3/`](mobile-prototypes/round3/README.md). The PNG is the contract.
- The [fix and polish backlog](hig-audit/fix-and-polish-backlog.md).
- The [HIG system](edforge-apple-hig-system.md) §0–§11.
- The [platform walkthrough](hig-audit/platform-walkthrough.md).

**Amended by** the [calendar execution plan](edforge-calendar-execution-plan.md#62-amendments-to-hig-implementation-planmd) §6.2: A1 drops G5 and SH-16, new routes, a Lane B router exception, a `calendar` i18n namespace, and owner decision C-D9 on the order of A2 and A3.

**Code base:** `origin/main` @ `448d5820` (after #725). Every `file:line` below was read on that commit. Re-check a line number before editing; the file is what matters.

---

## 0. What this plan decides

1. **Design freeze.** The scope is the 35 screens of rounds 3–6:
   - T1–T3b, S1–S5, M1–M3, I1–I3, P1–P7, E1–E5, F1, G1–G6;
   - the 7 variants (Today's moments and long names, the Academics overview's phases).

   Nothing new is designed until the slices in §4 have merged and a walkthrough on internal-dev has re-ranked the backlog. Finance setup (M2b), empty, loading and offline states, and iPad layouts wait for round 7.
2. **Two lanes, split by folder.** Lane A owns `packages/**`, the shell and finance. Lane B owns academics and people. The lanes never edit the same file (§3.1).
3. **One slice is one PR.** A slice ships its phone screens, deletes the code they replace, and leaves desktop as it was (§2.2).
4. **Data decides what a screen shows.** Where a design shows a number no current read provides, the screen leaves it out and the gap is listed in §5. The programme adds no endpoints, invents no numbers and adds no per-row fan-out.

---

## 1. The screens and how they relate

### 1.1 Six groups

| Group | Screens | Where the user starts | Built in |
| --- | --- | --- | --- |
| **Today and schools** | T1 Principal Today (+ 2 moment and 2 long-name variants), T2 Schools hub, T2b Your school, I2 Live attendance strip, I1 School health | The Today tab; the admin's Schools tab | A2 (I1 deferred, §5) |
| **Settings** | G1 Settings, G2 Preferences, G3 School profile, G4 School name, G5 Calendar and terms, G6 Workspace, S1 Organization | The account sheet | A1 |
| **Finance** | M1 Finance overview, M2 Payments, M3 Invoices, I3 Void a receipt | The Finance tab | A3 |
| **People** | P1 People, P2 Staff, P3 One person, P4 Sign-in and roles, P5 Leave, P6 Record leave, P7 Staff attendance | The People tab | B1 |
| **Students** | S2 Students, S3 Families, S4 One family, S5 Enrollments, E4 Student profile, E5 Term results | Academics → Students | B2, B3 |
| **Exams, attendance and the overview** | E1 Exams, E2 One exam, E3 Publish results, F1 Take attendance, T3 Academics overview (+ 3 phase variants), T3b Arrange Academics | The Academics tab | B4, B5 |

### 1.2 Navigation map

Arrows are taps. A dashed arrow is a screen this plan does not build yet.

```mermaid
flowchart LR
  subgraph Tabs["Tab bar"]
    T1["T1 Today"]
    T3["T3 Academics"]
    P1["P1 People"]
    M1["M1 Finance"]
    T2["T2 Schools · 2+ schools"]
  end
  T1 -->|school name, one school| T2b["T2b Your school"]
  T1 --> I2["I2 Live strip"] --> F1["F1 Take attendance"]
  T1 --> F1
  T1 -.-> I1["I1 School health"]
  T2 -->|tap a school| T3
  T3 --> T3b["T3b Arrange"]
  T3 --> S2["S2 Students"]
  T3 --> E1["E1 Exams"]
  S2 --> S3["S3 Families"] --> S4["S4 One family"]
  S2 --> S5["S5 Enrollments"]
  S2 --> E4["E4 Student"] --> E5["E5 Results"]
  S4 --> E4
  E1 --> E2["E2 One exam"] --> E3["E3 Publish"]
  P1 --> P2["P2 Staff"] --> P3["P3 Person"] --> P4["P4 Sign-in and roles"]
  P1 --> P5["P5 Leave"] --> P6["P6 Record leave"]
  P3 --> P6
  P1 --> P7["P7 Staff attendance"]
  M1 --> M2["M2 Payments"] --> I3["I3 Void receipt"]
  M1 --> M3["M3 Invoices"]
  S4 -->|Take payment| C["Counter · Wave M2"]
  E4 -->|Take payment| C
  A(("Account sheet")) --> G1["G1 Settings"]
  G1 --> G2["G2 Preferences"]
  G1 --> G3["G3 School profile"] --> G4["G4 School name"]
  G1 --> G5["G5 Calendar and terms"]
  G3 --> G5
  G1 --> G6["G6 Workspace"]
  G1 --> S1["S1 Organization"]
```

Students and Exams are also section roots: the section sheet opens them directly, and they have no back button.

### 1.3 Three kinds of screen

Every screen is one of three kinds. The kind decides the top bar and the tab bar. This is the most important shared rule, because today the shell header always sits above a remote's own back row: two bars (AC-08).

| Kind | Top bar | Tab bar | Screens |
| --- | --- | --- | --- |
| **Root** | The shell header shows: a caption (school · date or year), the large title (on a section root, tapping it opens the section sheet), at most one trailing action supplied by the page, and the account button | Shown | T1, T2, T3, S2, E1, P1, M1 |
| **Pushed** | The page's own 44 px bar: "‹ Parent", plus one trailing action or a More menu. No account button. The shell header is hidden | Shown | G1, T2b, S3, S4, E4, P2, P3, M2, M3 |
| **Focused** | The page's own bar, whose back names the place it came from, or Cancel and Save. The shell header is hidden | Hidden | F1, P6, P7, E2, E5, P4, P5, S5, G2–G6, S1, T3b, I1, and every sheet or alert drawn over a page (E3, I3, G4, the S5 admit sheet, the P5 decision sheet) |

**The tab bar rule:**
- It **shows** on roots, lists and records.
- It **hides** on a screen with a bottom action bar, on a sub-page of a record or of Settings, and on a task.

**How a page declares its kind** is built once, in F0a (§4):
- `MobilePageFrame` gets `chrome: 'root' | 'pushed'` and `hideTabBar`.
- `hideTabBar` defaults to true when `bottomBar` is set.

### 1.4 Shared building blocks

Each pattern in the designs maps to one primitive. "F0b" means the primitive is added or changed in that slice, before any screen uses it.

| Pattern in the designs | Primitive (`@edforge/ui`) | State | Used by |
| --- | --- | --- | --- |
| Page with large title, back, trailing action, bottom bar, loading/error | `MobilePageFrame` (`hig/MobilePageFrame.tsx:57`) | Exists; F0a adds `chrome`, `caption`, `hideTabBar`, `leading` (avatar or monogram beside the large title: P3, E4, G3) and `back.chevron` (`false` for a plain "Cancel": P6, T3b, G4) | every screen |
| Grouped inset list with header and footer | `GroupedList` + `ListRow` (`hig/GroupedList.tsx:31,147`) | Exists (`footer` prop, `control` for a Switch) | G1–G6, S1, S2, S4, E4, P3, P4, M1 |
| Long list with paging, empty and error states | `MobileCardList` + `MobileCardRow` (`hig/MobileCardRow.tsx:41,113`) | Exists | S3, S5, M2, M3, P2, E1 |
| Search with a filter button | `SearchBar` + `FilterSheet` (`hig/SearchBar.tsx:35`, `hig/ChoiceSheets.tsx:97`) | Exists | S2, S3, M2, M3, P2 |
| Pick one from a list | `PickerSheet` (`ChoiceSheets.tsx:196`) | Exists | G6, P6, S5, E1 term |
| Two to four choices in a row | `SegmentedControl` (`components/Tabs.tsx:189`) | **F0b:** 44 px on phones (today about 32 px) | G2, M3, P5, P6, S5 |
| On/off | `Switch` (`forms/Switch.tsx:31`) in `ListRow.control` | **F0b:** 44 px hit area on phones | G6, G2 topics |
| P / A / L and P / L / ½ / A marks | `StatusChoice` (`hig/StatusChoice.tsx:49`) | **F0b:** each segment ≥ 44 px wide (AC-14) | F1, P7 |
| Form groups and a save bar that stays visible | `FormSection` + `StickySaveBar` (`hig/FormSection.tsx:28,90`) | Exists | P6, P7, F1, G6, E2, E5 |
| Bottom sheet | `Sheet` (`components/Sheet.tsx:119`) | Exists; F0a fixes its history race (SH-01) | S5 admit, P5 decision, G4 name |
| Confirmation with checks; alert for a rare irreversible action | `ConfirmSheet` (`page-kit/ConfirmSheet.tsx:35`) | **F0b:** `presentation: 'sheet' \| 'alert'`. `'sheet'` is a bottom sheet on phones; `'alert'` keeps today's centred alertdialog | E3 (sheet), I3 (alert), every "turn down" or "remove" |
| More menu in the bar | `MoreMenu` (`page-kit/MoreMenu.tsx:28`) | Exists | P3, S4, E2, E4, receipt (I3), G5 |
| Faces | `Avatar`, `AvatarStack` (`hig/AvatarStack.tsx:35`) | Exists; F0b makes initials and the "+N" chip neutral (CL-04) | T1, S3, S4, P1, I2 |
| Status steps (Draft → Published) | `StatusSteps` | **F0b, new** | E2 |
| Bar with a track: progress, a share, a year with terms and a Today marker | `Meter` | **F0b, new** (replaces bespoke bars) | E2, G3, T3, P1, T2 |
| Ring | `Ring` (`Ring.tsx:30`) | **F0b:** a `tone` prop on the approved marks; default neutral, not teal | P1, T2 |
| Trend line without axes | `Sparkline` | **F0b, new** | E5, E4, T2 |
| Area icon tile | `AreaTile` | **F0b, new** (CL-02) | T1 "This year so far", T3 rows, S2 Records |
| Today's moment card | `TodayCard` (`hig/TodayCard.tsx:36`) | **A2:** the light moment card (K-3) replaces the teal gradient | T1 |
| Late severity in words and colour | `lateSeverity(days)` | **F0b, new.** Under 60 days is warning; 60 or more is danger (CL-03) | M3, S4, E4, the #724 counter and account |

**Rule:** build from these. If a primitive lacks something, the slice stops and asks on #717 (§3.3). It does not copy the primitive into an app.

---

## 2. Rules for every slice

### 2.1 Route first; branch inside the page

**Routes:**
- Phone screens render at the URLs in the [screen table](mobile-prototypes/round3/README.md#screens).
- Only these route changes are allowed, each in the slice named:
  - `/schools` (A2);
  - `?tab=results` on the student route (B3);
  - `?family=<id>` on the students route (B2);
  - `?arrange=1` on the academics index (B5);
  - `?view=topics` on Preferences (A1).

**How to branch:**
- The branch sits at the top of the route component, **before its data hooks**, so the phone screen makes only the reads it needs.
- Shell pages use `useShellLayout()` (`apps/shell/src/hooks/useShellLayout.ts:13`); remotes use `useIsPhone()` (`packages/ui/src/hooks/useBreakpoint.ts:44`).

```tsx
export default function PaymentsRoute() {
  const isPhone = useIsPhone()
  return isPhone ? <PhonePayments /> : <DesktopPayments />
}
```

`DesktopPayments` is today's component body, moved without edits. Phone screens live in a `phone/` folder beside the desktop parts, for example `apps/finance/src/routes/billing/payments/phone/PhonePayments.tsx`.

### 2.2 Keep desktop as it is

**What a phone slice may change in desktop code:**
- Moving a body into `Desktop*` is allowed.
- Deleting phone-only branches inside desktop code is allowed. Examples: `phone:` classes, `order-first xl:order-none` hacks, and phone card fallbacks that no longer render.
- Any other desktop change appears in the packet's judgement calls.

**Intended desktop changes in this plan:**
- F0b's token values change area and info colours on desktop too.
- CL-03 makes late under 60 days amber on desktop too (A3).
- The void dialog becomes `ConfirmSheet` on desktop too (A3, I3).
- "Money" becomes "Finance" everywhere (F0a).

**Shared hooks:** never change a return shape desktop reads. Add a selector or a new hook instead. Example: I2 adds `useTodayAttendanceSummary` and leaves `useTodayAttendance` alone, which also feeds `TeacherDashboard`.

**Desktop tests:**
- Existing desktop vitest files stay green with no assertion edits.
- They run at the 1024 px default, so they keep exercising the desktop branch.
- A slice that must edit a desktop assertion lists it in the packet.

**Desktop screenshot check:** for each route a slice touches, compare 1280 × 800 before and after (light, `en`). Only the intended changes above may differ.

**iPad (768–1023 px):**
- iPad keeps the desktop layout (`useIsPhone()` is false), with the 44 px touch floor from PR-A.
- TD-11 and FI-10 are later work.

### 2.3 Delete in the same PR

- **Dead** means no import left from either layout. Check with `rg -n "<Name>\b" apps packages` before deleting, and list each deleted file in the packet.
- Delete a component's tests and i18n keys with it. Don't leave `// removed` comments, re-exports or `_unused` names.
- Each slice's **Delete** list (§4) is required. A file in the list that turns out to have another importer stays, and the packet says why.
- Hue maps, crayon classes and hand-rolled overlays in the files a slice touches go to zero, so the slice's `check:hig` counts only go down (§2.8).

### 2.4 Colour by role

Approved in decision 12 (§11.19, [color-review.md](hig-audit/color-review.md)):

- **Teal `--tint`:** actions only (buttons, links, the selected control).
- **Area colours:** only on that area's own tiles, charts and moment card. Academics is violet `--area-academics`, Finance blue `--area-finance`, People plum `--area-people`.
- **Status colours:** only for status, through `--state-*` (text and background) and `--state-*-mark` (dots, bars).
  - Late under 60 days → warning.
  - Absent, 60+ days late, failed or not graded → danger.
  - Voided, Left and Setting up → neutral.
- **Faces and info chips:** neutral.

**In code:**
- Colours come only from CSS variables. No hex, no Tailwind palette classes, no `--crayon-*`, no `accent=` or `hue=` props in a file the slice touches.
- Use `lateSeverity` for anything late. Don't hand-write the 60-day rule.
- Dark mode follows from the tokens. A slice never adds a `dark:` colour.

### 2.5 Words and translation

- **Labels:** reuse the live i18n key wherever the live screen already has the label. Round 6 took every Settings label from the live strings.
- **Terms:** don't invent them (R3-6). Say "Finance", not "Money". There is one family concept (R3-7).
- **New keys:**
  - They go in the screen's `phone` sub-object, inserted as its parent's **first** key.
  - Every key lands in `en` and `ne` together; `packages/i18n/src/locale-parity.test.ts` enforces it.
  - `people.json` has no `phone` object yet; B1 creates one per screen.
- **Nepali:**
  - No uppercase or letter spacing in `ne` (R3-1; use `.ef-hig-section-header`).
  - Devanagari digits only, never mixed with Latin (XC-09).
  - No Devanagari text under 13 px (XC-10).
- **Copy:** follow the writing rules W-1 to W-9 (§11.9). Use "tap", not "click". Errors don't start with "We".

### 2.6 Data honesty and request budget

- A missing number is absent, not "—", "0", a placeholder or a "Counting…" that never ends.
- A count or chart appears only when its read has returned.
- The phone screen of a route makes fewer or the same reads as desktop; never more.
- No per-row reads. The one exception is the Schools hub, which may read each school's figures through `createRequestGate(4)` and `useInView`, for at most 10 schools (§11.7).
- Charts follow C-1 to C-11:
  - a sentence first;
  - SVG primitives only, with no chart library on first paint;
  - mounted when in view;
  - replaced by their sentence on a constrained network (`useConstrainedNetwork`).

### 2.7 Sizes, themes and languages

Every phone screen is checked at:
- 390 × 844 and 360 × 740 portrait;
- 727 × 400 landscape;
- light and dark;
- `en` and one `ne` pass.

**What each check looks for:**
- no sideways scroll;
- every target ≥ 44 px;
- fields at 16 px;
- no `<table>` on a phone;
- long names wrap and are never cut with "…" in a title.

The e2e helpers already exist: `expectNoHorizontalOverflow`, `expectTapTargets`, `expectFieldFontSize` and `expectNoTable` in `e2e/fixtures/hig.ts`.

### 2.8 Tests and gates in every slice

- **Vitest:** one phone test per screen, next to it in `__tests__/`. Use `setPhone()` from `test-utils` (added in F0b). Cover:
  - the phone branch renders and desktop does not;
  - the reads made;
  - the empty and error states;
  - one interaction.
- **E2E:** one `@phone` spec per slice in `e2e/tests/<module>/<screen>-phone.spec.ts`. GitHub Actions is still refused for billing, so the packet says plainly that these are written but have not run.
- **Local gates** follow §7.1, with the workstation limits (8 GB, shared):

```bash
pnpm --filter ./apps/<app> typecheck      # or ./packages/<pkg>
pnpm exec eslint <changed files>
pnpm vitest run <changed test files> --maxWorkers=2
pnpm check:hig
```

  - Never run the whole e2e suite, a broad `vitest run`, or `dev:mvp`.
  - For the visual check, ask the owner first. Then run only the shell plus the one remote the slice touches, or use the PR's preview.
- **Packet and hygiene:**
  - The 6-line packet on #717 follows §7.3.
  - Commits are authored by Shoaib Rain, with no AI attribution, no pilot data and no tenant screenshots in the repo or on GitHub (§7.4).
  - Screens are checked on the internal-dev tenant only.

---

## 3. The split

### 3.1 Two lanes

| | **Lane A: platform, shell and finance** | **Lane B: academics and people** |
| --- | --- | --- |
| **Owns** (may edit, add or delete) | `packages/**` (ui, theme, config, finance-services, types, i18n); `apps/shell/**`; `apps/finance/**`; `test-utils/**`; `playwright.config.ts`; `e2e/fixtures/{hig,sheet,test,network,finance}.ts`; `e2e/tests/{shell,finance}/**`; `scripts/hig-ratchet/{shared-ui,shell,finance}.json`; i18n namespaces `common`, `nav`, `settings`, `dashboard`, `payments` | `apps/academics/**`; `apps/people/**`; `e2e/fixtures/{academics,people}.ts`; `e2e/tests/{academics,people}/**`; `scripts/hig-ratchet/{academics-m1,academics-m3,academics-overview,people}.json`; i18n namespaces `academics`, `people` |
| **Exceptions** | F0a only, merged before Lane B opens a PR: one line in each remote `router.tsx` (SH-01) and the reload in `apps/people/src/layouts/PeopleLayout.tsx:67` (`navigateApp`) | In `packages/config/src/acad-flags.ts`, deleting its own flags only (B4, B5); the search-param additions in §2.1 in `apps/academics/src/router.tsx` (after F0a merges) |
| **Never touches** | `apps/academics/**`, `apps/people/**` after F0a | `packages/**` (except the flag file), `apps/shell/**`, `apps/finance/**` |

### 3.2 Order

```
Lane A   F0a ──► F0b ──► A1 Settings ──► A2 Today and Schools ──► A3 Finance
                  │
Lane B   B1 People (coded against F0b's API; PR opens after F0b merges)
                  └──► B2 Students ──► B3 Student record ──► B4 Exams and attendance ──► B5 Academics overview
```

**Lane A:**
- **F0a merges first and alone.** It fixes three P0s and adds the chrome API every screen uses.
- **F0b merges next.** Its API is specified in §4, so Lane B codes B1 against it from day one.

**Lane B:**
- **Before F0b merges:** B1 is coded against F0b's API, then merges `origin/main` in once F0b lands. It opens no PR until then.
- **After F0b merges:** each lane opens one PR at a time. HQ merges, and neither lane waits on the other, because their files are disjoint.

Each agent works in its own worktree off `origin/main`, on a branch per slice (`hig/f0a-nav-chrome`, `hig/b1-people`, …), per the backend CLAUDE.md worktree rules.

### 3.3 Where the lanes meet

- **Links across apps** go through `navigateApp(to)` (F0a). Examples: E4 and S4 → the counter, T2 → `/academics`, the I2 strip → F1. A lane never edits the other lane's app to make a link work.
- **A missing primitive or token after F0b.** Lane B stops and posts on #717: the need, the screen and the proposed prop. Lane A adds it in a small `packages/ui` PR, which merges before Lane B continues. Lane B does not compose its own copy.
- **Shell config** (`sidebar-modules.ts`, `phone-persona.ts`, `PhoneHeader`) is Lane A's. Lane B's screens don't need it: S2's Records group fixes AC-13 inside the academics remote.

---

## 4. Slices

Each slice lists its screens, then per screen what to build (top to bottom, as in the PNG), the data it reads, the files to change, what to delete, and when it is done. File paths are relative to the repo root.

### F0a · Navigation and chrome (Lane A, first, alone) · M

**Closes:** SH-01 (P0), XC-07 (P0, stopgap), TD-10 (P0), SH-03, FI-05, PE-02, SH-10, SH-13; constraint C1.

**1. The account sheet 404 (SH-01).** Implement fix parts a, b and c of [§11.1](edforge-apple-hig-system.md#111-s-1-leaving-a-module-from-the-account-sheet-lands-on-a-404) as specified there:
- **Close and navigate:** a sheet row that navigates replaces the sheet's history entry and skips `history.back()`. Files: `packages/ui/src/hooks/useSheetHistory.ts:16-35`, `Sheet.tsx:142`, `PhoneAccountSheet.tsx:86-89`, and the admin links in `SchoolSwitcher.tsx:122-141`.
- **`createRemoteRouter`:** add `createRemoteRouter({ basepath, routeTree })` in `packages/config`. Each remote router (`apps/academics/src/router.tsx:475`, `finance:371-375`, `people:103`, `analytics:113`) switches to it in one line.
- **`navigateApp(to)`:** add it on the school-context channel (`packages/config/src/school-context-channel.ts`). Use it at:
  - `FinanceLayout.tsx:121` and `:298`;
  - `PeopleLayout.tsx:67`;
  - the four plain `<a href="/academics/students/…">` links in finance: `AgreementDetailSections.tsx:107`, `AccountHeader.tsx:97`, `AccountAside.tsx:139`, `$studentId.tsx:222`.
- **Other `closeOnBack` users** must keep working:
  - `ChoiceSheets.tsx:129,214`;
  - academics: `AbsenceReasonsSheet`, `StudentRollSheet`, `PhoneRollCall:364`, `MarkPartsSheet`, `PhoneAttendanceBoard:204`;
  - finance: `PhoneOptionalFees:96`.
- **Tests:**
  - a two-router vitest, with the shell router plus a remote on one history;
  - `PhoneAccountSheet.test.tsx` with a real router, not the `useNavigate` mock at `:134-139`;
  - an `@phone` e2e: 3 remotes × 4 account rows, back returns to the module page, and no `[MfeNotFoundBoundary]` warning.

**2. Chrome API (C1, §1.3).**
- **`MobilePageFrame`:**
  - It gets `chrome?: 'root' | 'pushed'`, `caption?: string` and `hideTabBar?: boolean`. `hideTabBar` defaults to true when `bottomBar` is set.
  - It also gets two props Lane B asked for during B1:
    - `leading?: ReactNode`, drawn left of the large title, top-aligned, with the title wrapping beside it. Ignored with `chrome: 'root'`.
    - `back.chevron?: boolean` (default `true`). With `false` the control draws its label alone, still a 44 px target, for the plain "Cancel" in focused bars.
  - While mounted, it publishes `{ chrome, title, caption, hideTabBar }` on a new `phone-chrome` channel in `packages/config`. Use a stack, so nested frames restore the previous value on unmount.
  - With `chrome: 'root'`, it portals its `trailing` node into the shell's slot and does not draw its own bar or title.
- **The shell honours it:**
  - `AppShell.tsx:88-96` hides `PhoneHeader` when the page is `pushed`.
  - `PhoneHeader.tsx:125-148` renders the root header: caption, large title (section menu on section roots) and a `[data-phone-bar-slot="trailing"]` slot, then the account button.
  - The tab bar hides when `hideTabBar` is true, or when `isTaskScreen` (`phone-persona.ts:87-99`) says so.
- **Existing pages** keep working without the prop: no `chrome` means today's behaviour.
- **Tests:** a `MobilePageFrame` chrome test, and an `AppShell` test that the header and tab bar hide.

**3. Quick looks on phones (XC-07 stopgap).**
- `QuickLookPanel` (`packages/ui/src/components/page-kit/QuickLookPanel.tsx`) presents as a full-height `Sheet` on phones. Closing it clears `?sel=`.
- This makes Staff, Leave, Exams, Result cards, Payments and Invoices usable at once. The B and A slices then replace row taps with pushed pages.

**4. Small P0/P1 fixes.**
- **TD-10:** the Today card headline gets its colour class at `TodayCard.tsx:70` (the global `h2` rule at `packages/theme/src/base.css:579-585` wins today). Fix TeacherToday's headline the same way.
- **SH-10:**
  - `phone-persona.ts:59,65` change `labelKey: 'money'` to `'finance'`, with the text in `en`/`ne` `nav.json:255`.
  - The Workspace lead (`settings.json:421-423`) becomes "Currency, dates and numbers…".
  - Update `e2e/tests/shell/mobile-chrome.spec.ts:20-44,71` and `phone-persona.test.ts`.
- **SH-13:** the unlayered `[tabindex]:focus-visible` rule (`packages/theme/src/utilities.css:49-56`) must not draw on `#main-content` after route focus (`useFocusManagement.ts:42`). Scope it to `[tabindex]:not([tabindex="-1"])`.

**Delete:** nothing beyond the replaced reload calls.

**Done when:**
- The four account rows open their pages from every remote, and Back returns to the module page.
- No page shows two top bars once it declares `chrome`.
- Tapping a Staff or Exams row on a phone opens its quick look on screen.
- The Today headline passes 4.5:1 in light mode.

### F0b · Colour tokens and missing primitives (Lane A) · L

**Closes:** CL-01, CL-02, CL-04 (primitives part), SH-06, AC-14 (primitive part); the test infrastructure for every later slice.

**1. Tokens** (`packages/theme/src/base.css` light `:193-367`, dark `:369-524`; values from [`color-tokens.json`](hig-audit/color-tokens.json)):
- **Add:**
  - `--separator`, `--track`;
  - `--state-{success,warning,danger,neutral}-mark` and `--on-state-*-mark`;
  - `--area-{academics,finance,people}-mark` and `-tile`;
  - `--level-1…4`, `--chart-cat-1…6`, `--chart-seq-1…5`.
- **Change:**
  - `--area-academics` to #5C39A9, `--area-finance` from gold to **#3F80D8**, `--area-people` from orange to **#AB4B90**;
  - `--tint-pressed`, `--background-tertiary` and `--text-tertiary` to their approved values;
  - `--state-info-*` to neutral (K-6).
- **Utilities:** add the matching `@theme` utilities (`:130-189`).
- **Tests to update:** `packages/theme/src/__tests__/contrast.test.ts` (add every new text and mark pair), `hig-tokens.test.ts`, and `no-hardcoded-colors.test.ts`.
- **Out of scope:** the increased-contrast mode (CL-05). Removing `--crayon-*` is CL-06, done after the slices.

**2. Primitive changes** (`packages/ui`):
- **`SegmentedControl`:** 44 px segments on phones (`Tabs.tsx:40-48,107-112`).
- **`Switch`:** a 44 px hit area on phones (`forms/Switch.tsx:13-29`).
- **`StatusChoice`:** segments ≥ 44 px wide in every language (AC-14).
- **`ConfirmSheet`:** a `presentation: 'sheet' | 'alert'` prop. `'sheet'` renders a `Sheet height="auto"` on phones, with the checks list and equal-width buttons. `'alert'` is today's centred `role="alertdialog"`.
- **`Ring`:** a `tone: AreaTone | StatusTone | 'neutral'` prop. The default becomes neutral.
- **`Avatar` and `AvatarStack`:** initials and "+N" use neutral tokens (`Avatar.tsx:64,79,109`). `StatusBadge tone="info"` becomes neutral (`StatusBadge.tsx:19`).

**3. New primitives** (`packages/ui/src/components/hig/`, exported from `hig/index.ts`, each with tests in `hig/__tests__/`):
- **`StatusSteps`:** `{ steps: {id, label}[], current: string, done?: string[], tone?: AreaTone, 'aria-label': string }`. Done steps show a check on `--state-success-*`; the current step shows its number on the area mark; later steps are neutral. Labels wrap to two lines; the component never scrolls.
- **`Meter`:** `{ value, max, tone, segments?: number[], marker?: { at: number, label: string }, label: string, size?: 'sm' | 'md' }`. It draws the track in `--track` and the fill in the tone's mark. `segments` draws gaps (terms on a year), and `marker` draws the Today tick. It carries `role="img"` and its label.
- **`Sparkline`:** `{ values: number[], tone, highlightLast?: boolean, label: string, width?, height? }`. It draws a line with no axes and the last point dotted, and draws nothing under 2 values.
- **`AreaTile`:** `{ area: 'academics' | 'finance' | 'people', icon, label?, children }`. The icon tile uses the area tile colour (CL-02).
- **`useChartColors()`:** reads `--chart-cat-*`. `useV2ChartColors` stays until its last caller moves; the slice that removes that caller deletes it.

**4. `lateSeverity(days)`** in `packages/ui/src/lib/severity.ts`, exported. It returns `'warning'` under 60 and `'danger'` at 60 or more, plus a label helper that uses the existing "N days late" keys.

**5. Test infrastructure:**
- **`test-utils/phone.ts`:** `setPhone()`, `setLandscapePhone()` and `resetViewport()`. They replace the per-file `matchMedia` stubs. F0b switches the stubs in Lane A's files (for example `hig-primitives.test.tsx:46-57`, `record.phone.test.tsx:86-100`). Lane B switches its own (for example `PhoneStudents.test.tsx:27-36`) in B1 and later slices.
- **`playwright.config.ts`:** a `phone-small` project at 360 × 740, filtered to `@phone`.
- **`scripts/hig-ratchet/shell.json`:** covers `apps/shell/src` (SH-06), seeded with the current counts.

**Delete:** the per-file phone `matchMedia` helpers that `setPhone()` replaces in Lane A's test files.

**Done when:**
- Every approved token exists in light and dark and passes the contrast test.
- The new primitives have tests, including a `ne` label test.
- `check:hig` covers the shell.

### A1 · Settings (Lane A) · L

**Closes:** SH-02 (P0), SH-04 (in the Settings files touched), SH-07, SH-09, SH-11, SH-12, SH-14, SH-15, XC-04.

**Amended (calendar execution plan §6.2):** A1 no longer builds G5 or closes SH-16; both move to the year planner (SY-02a, SY-08). The G3 year card links to `/academics/setup/year`. Leave the `year/**` files alone: SY-09 deletes them.

**Designs:** G1–G6, S1. **Kind:** G1 pushed; the rest focused.

**Common to every Settings page:**
- Settings pages keep their desktop layout (`SettingsFrame`/`SettingsSplit`).
- Each page gets a phone component built from `MobilePageFrame` (back "‹ Settings") + `GroupedList`/`ListRow`, chosen with `useShellLayout()`.
- `PhoneHeader`'s `BackToSettings` (`:129,140`) is replaced by the frame's own bar.

| Screen | Route → file today | Build (top to bottom, as in the PNG) | Data |
| --- | --- | --- | --- |
| **G1 Settings** | `/settings` → `pages/SettingsPage.tsx:108-147` (`SettingsRoot`) | Groups You, This school and Organization from the existing config (`config/sidebar-modules.ts:308-428`). On phones, Activity log joins the Organization group. Rows have a neutral icon tile, title, value and chevron. The profile row has an avatar, name, and role · school. The first This school row shows the school name and its status. Footers come from `useGroupFooter`. Tab bar shown, back "‹ Today" | `useSettingsPreviews` (`hooks/useSettingsPreviews.ts:26-59`). Workspace shows currency · plain time zone name ("NPR · Nepal time") from a new `settings.preview.timezone.*` key map, not the IANA ID (`:55`, SH-14) |
| **G2 Preferences** | `/settings/preferences` → `pages/settings/preferences.tsx:111-219` | Card 1: Appearance (Light / Dark / This device) and Language (English / नेपाली), each a 44 px `SegmentedControl` with its line under it. "Dates and school": Date order and Clock as plain rows with no chevron (the organization sets them); Start in → `PickerSheet`. Notifications: Email as `SegmentedControl` (As it happens / Daily / Off); "Tell me about" pushes `?view=topics`, a list of `ListRow` + `Switch` | `usePreferencesQuery`, `usersService.updatePreferences`. Keep the `PUBLIC_SETTINGS_NOTIFICATIONS` flag (`:31,216`). XC-04: the account sheet's dark-mode icon shows the current state, and long-press returns to "This device" |
| **G3 School profile** | `/settings/school` → `pages/settings/school/overview.tsx:323-343` | Identity: a 56 px neutral monogram; the full name, wrapping at 24 px, never cut; a status dot and word · place · code. A counts row (Students, Staff, Classes), showing only the counts that are known. "This school year" card: "2083 · Term 3 of 4", a `Meter` with term `segments` and the Today `marker`, and "N school days to go"; it links to G5. "This school's settings" rows with values (About the school shows a warning value when a profile field is missing). "Pause or close this school" row with its footer. A school still setting up shows the "Get it ready" checklist in place of the year | `useSchoolPage`, `useSchoolYearData` (`lib/settings/school-year.ts:124-160`), activation requirements. Classes come only from the hierarchy, which admins read; for others the tile is left out (not "—") |
| **G4 School name** | `/settings/school/about` → `ConfigurationTab.tsx:78-339` | The phone About page is grouped rows (name, codes, place, contact, school day). The name row opens the **School name sheet**: a full-height `Sheet` with Cancel and Save in its bar, Full name (multi-line), Short name (optional) with a "15 of 22" count, and "Where each name shows" | PATCH `/schools/:id` via `schoolProfilePatch` (already includes `shortName`, `lib/settings/school-profile.ts:38`). **First** verify on internal-dev that `shortName` persists. If it does not, hide the short-name field and note TD-06 in the packet |
| **G5 Calendar and terms** | **Moved out of A1:** built as SY-08 at `/academics/setup/year` (calendar execution plan). Today: `/settings/school/year` → `year/SchoolYearSetup.tsx:39-263` | **Open year:** "School year 2083", then "N school days · N to go · week · hours". A row for the terms already done. One group per remaining term: month rows with "N school days · holidays", the current month with a "Today · 14" pill, and exam weeks as rows. A bottom bar: "Add holiday or event" (opens the existing holiday flow as a `Sheet`). The four setup steps move to More. **Year being set up:** today's steps layout stays | `useYearSetup`, `useYearCalendar`. Per-month school days and holidays come from the calendar dates already read |
| **G6 Workspace** | `/settings/workspace` → `pages/settings/workspace.tsx:97-408` | Lead "Currency, dates and numbers for all N schools in {org}…". **Locked** group: rows with a one-line reason (Fees and receipts; Attendance, due dates; Years, terms and exams; Timetables, attendance), the value, and a lock icon; footer. **You can change** group: Language, Date order, Clock and Number grouping open `PickerSheet`; Second calendar is a `Switch`. Then a `StickySaveBar show="dirty"` (the change applies to every school) | GET/PATCH `/tenants/:tenantId/settings`, `useFieldLockState` |
| **S1 Organization** | `/settings/organization` → `pages/settings/organization.tsx:91-329` | `SearchBar` ("Find a school or municipality"). The rail becomes two rows at the top (Education authority, Groups) with the org summary line under them (tenant name, or start with the count, SH-09). One group per municipality, empty ones last. School rows: monogram, name, "School ID …" or "No school ID yet", and a neutral "Setting up" badge. The New school and + District actions go in a More menu. The four overlays (`SEASetupForm`, `LEAForm`, `DeleteDistrictDialog`, `QuickSchoolReassign`) get `presentation="auto"` or `ConfirmSheet` | `useOrganizationHierarchy`, `useStateEducationAgency`, `availableSchools`, `groupSchools` (`lib/settings/organization.ts`, fix the order) |

**Also:**
- **SH-12, `SchoolSwitcher.tsx`:** full names wrap at `:105-106,187,219-222`; chips are neutral (`:109`).
- **SH-04, SH-07:** fix the overlays and 40 px controls in the files A1 touches. The hand-rolled `fixed inset-0` overlays in `year/YearModals.tsx:46,160,263` are not converted: SY-09 deletes them with the old planner.

**Delete:**
- From `SettingsPage.tsx`: `PreviewText`, the local `SettingsRow` and `ProfileRow`.
- `LockedRow` (`workspace.tsx:85-95`).
- The duplicate `STATUS_TONE` (`organization.tsx:36-42` vs `overview.tsx:33`), replaced by one shared map.
- The local `IconTile`, `Fact`, `TERM_CHIP` and `AreaCard` in `overview.tsx`, if the desktop overview no longer needs them; otherwise keep them for desktop.

**Tests:**
- Update `settings-root.test.tsx`, `preferences-page.test.tsx`, `overview.test.tsx`, `about.test.tsx`, `SchoolYearSetup.test.tsx`, `workspace-page.test.tsx` and `organization-page.test.tsx`; add a phone test per page.
- E2E: update `e2e/tests/shell/settings-phone.spec.ts`, and add `organization-phone.spec.ts` with `expectNoTable`.

**Done when:**
- All seven screens match their PNG at 390 × 844 and fit 360 × 740 and 727 × 400.
- No Settings page scrolls sideways.
- Desktop Settings is unchanged.

### A2 · Today and Schools (Lane A) · L

**Closes:** TD-01, TD-02, TD-03, TD-04 (P0), TD-05, TD-07, TD-09, TD-12, TD-13, IN-02 (attendance part).

**Designs:** T1 (+ `-AttendanceDone`, `-MarksDue`, `-LongName`, `-ShortName`), T2, T2b, I2. **Kind:** T1 and T2 root; T2b pushed.

**T1 Principal Today** (`/home` → `HomePage.tsx:52,62-63` → `PhoneToday.tsx` → `SchoolToday.tsx:112-156`):
- **Header (root chrome):**
  - The caption is the BS weekday and date.
  - The large title is the school: its short name, or else the full name, stepped 26/22/20 px by length and wrapped to up to three balanced lines, never cut (§11.5).
  - The title has ▾ and opens the school sheet when there are 2+ schools. For a one-school admin it opens T2b.
  - The accessible `h1` is "Today, {full name}". `TodayTitle` (`PhoneHeader.tsx:95-108`) goes.
- **Moment card** (new `apps/shell/src/lib/today-moments.ts`, pure and unit-tested). It ranks:
  1. attendance open (`taken < total` inside the window);
  2. attendance done;
  3. marks due — **gap**: no marks-due date and no per-exam progress in one read (§5); the moment is built and unit-tested but never selected until the data exists;
  4. quiet day.
- **The card itself:** `TodayCard`, restyled as the K-3 light moment card. It shows a headline, a sentence with the usual rate, an `AvatarStack` of who hasn't marked (when the read names them), and one action ("See the 3 classes" → F1 or the attendance board).
- **Loading (TD-05):** a skeleton in the card's own shape.
- **Landscape (TD-12):** the card takes at most half the height.
- **"Also now":** up to three rows from `useHomeAlerts` (`useHomeData.ts:212-290`). "Staff away" appears only if one cheap leave read exists for the shell; otherwise it is left out.
- **"This year so far":** two `AreaTile`s.
  - Fees collected (finance) comes from `useFinanceSummary`. It sits behind `useCanAccess('billing')`. It shows amounts only, "NPR 14.6 lakh of 21.5 lakh billed", with no percentage (D1); the "68%" in the PNG is not built.
  - Students (academics) comes from `useAcademicsSnapshot`, plus 30-day attendance from `useHomeAttendanceTrend`. That read is lazy, behind `useInView`.
- **TD-07:** the admin's "Your other schools" list is replaced by the Schools tab.
- **TD-13:** "To check" descriptions wrap in `ne`.

**T2 Schools hub** (new shell route `/schools`; admin with 2+ schools; spec §11.7):
- **Routing:**
  - On desktop, `/schools` redirects to `/settings/organization`, so desktop is unchanged.
  - `phone-persona.ts:63` points the admin's Schools tab to `/schools`, and only with 2+ schools. With one school, the admin gets the principal's tabs: Today, Academics, People, Finance.
  - `detectModuleFromPath` (`sidebar-modules.ts:820-829`) needs a `schools` entry, so the root header has a title.
- **Content:**
  - Search, then a sentence ("4 of 5 schools marked · 92% present").
  - One `MobileCardRow` per school: monogram, name, then a line with an attendance `Ring`, the 7-day `Sparkline` and, with billing access, the amount collected of billed in words (no ring or percentage, D1), then the school's top moment.
  - A "N still setting up" row.
  - "Run your organization" rows: Add a school, plus the two marked Coming.
  - Tapping a school makes it active and pushes `/academics` with "‹ Schools".
- **Data:** each school's existing home reads, through `createRequestGate(4)` + `useInView`, sorted needs-you first, at most 10 schools, then a "Show all" row. Above 10 schools, an organization summary endpoint is a gap (§5).

**T2b Your school** (`/schools` with one school, opened from the Today title):
- **Ships now:** the identity block, "N of 7 set up" (activation requirements, `tenant.service.ts:285-290`), the "Running a second branch?" row (→ `/settings/organization/schools/new`), and a School settings link.
- **Left out (gaps, §5):** last year's figures, family reach, and Schools like yours (IN-01b).

**I2 Live attendance strip** (in the root header on `/home`, only while marking is open):
- **Compact:** "38/41 until 10:30".
- **Tap to expand:** "38 of 41 classes", "93% present so far", the not-marked classes as rows, and "Open the 3 classes".
- **When it shows:** it ends by itself when every class is marked or the window closes. With no cutoff time configured, it shows without "until".
- **Data:** a new `useTodayAttendanceSummary` selector over the existing private `useAttendanceOverview` query (`useHomeData.ts:471-485`, `todaySummary` in `home.service.ts:30-39`). It makes no new read and does not change `useTodayAttendance`.

**Delete** (the desktop dashboards don't use these; verify with `rg`):
- `SchoolMorningCard`, `SchoolGlance`, `NOT_MARKED_HREF` (`SchoolToday.tsx`);
- `GlanceGrid` and `GlanceTile` (`parts.tsx:46-88`);
- `TodayTitle`.

**Tests:**
- Update `PhoneToday.test.tsx`, `phone-persona.test.ts`, `tab-bar.test.ts`, and `e2e/tests/shell/mobile-chrome.spec.ts:46-51` (the title is the school, not "Today").
- Add `today-moments.test.ts`, a `PhoneHeader` test, a Schools hub test (gate concurrency ≤ 4), and `e2e/tests/shell/schools-phone.spec.ts`.

**Done when:**
- Today shows the school as its title, the right moment for the data, and no bare numbers.
- An admin with 2+ schools lands on the hub, and with one school gets the principal's tabs.
- No admin tab opens Settings.

### A3 · Finance (Lane A) · L

**Closes:** FI-01 (P0), FI-02 (on these pages), FI-06, FI-08, FI-09, FI-11, CL-03 (finance), IN-04 (void).

**Designs:** M1, M2, M3, I3. **Kind:** M1 root; M2, M3 and the receipt pushed; I3 an alert.

**Wave M2 already delivered** these, and A3 reuses them: the counter (`/finance/payments/record`), the receipt, Accounts and one account.

**M1 Finance overview** (`/finance` → `routes/overview.tsx:42`):
- **Branch first:** branch before the nine hooks at `:59-71`. The phone screen must not start the four whole-school drains.
- **Header (root chrome):** caption "{school} · year 2083", title Finance, trailing "Take a payment" (+).
- **Search:** `SearchBar` "Find a student" → `/finance/accounts?search=` (the existing `PhoneAccounts`).
- **Year card:** "Collected this year · NPR 14.6 lakh · of 21.5 lakh billed", then "not due yet" and "overdue" from the server `agingReport`. No bar or percentage (D1).
- **Today card:** "Today · NPR 42,000 · 9 payments" from `usePaymentsSummary(today)`. Faces, "last at" and the method split need the payment drain, so they are left out on phones.
- **Needs you:** only rows the server summaries can count. "Families more than 60 days late" is counted per student today (`needs-you.ts:43-46`), so label it "students", not "families".
- **Section rows:** Payments, Invoices, Student accounts.
- **Read budget:** ≤ 3 reads (`useDashboardSummary`, `usePaymentsSummary`, `useStudentAccountSummary`).

**M2 Payments** (`/finance/payments` → `routes/billing/payments/index.tsx:40`):
- **Header and summary:** back "‹ Finance", trailing "Take a payment". The month caption, then a summary line with the total and count, and the cash / bank / cheque split.
- **Search and filters:** `SearchBar` + `FilterSheet` (method, flag: twice / refunded / voided; `search.ts:87-117`).
- **The list:** grouped by day, each group headed by the day and its total. Rows are `MobileCardRow`: initials, payer, "R-1182 · Cash · 11:40" and the amount. A voided row shows a neutral "Voided" badge (K-4).
- **Row taps:** a row pushes its receipt. There is no quick look on phones.
- **Data:** the same `useSchoolPaymentHistory` drain as desktop, cached and rendered 25 at a time. Server paging (`useSchoolPaymentsInfinite`) has no date filter, which is a gap (§5).
- **Primitive gap:** `MobileCardList` has no day sections. Either compose a `GroupedList` per day, or add an optional `sections` prop in a small `packages/ui` change inside A3 (Lane A owns it).

**M3 Invoices** (`/finance/invoices` → `routes/billing/invoices/index.tsx:46`):
- **Header and summary:** back "‹ Finance". "Due in Mangsir 2083 · 312 invoices · NPR 6.9 lakh still owed" (from `view.picked`).
- **Filter:** a `SegmentedControl` with All / Late · N / Paid (`search.late` exists), then `SearchBar`.
- **Rows:** initials only (no avatar image per row, P6), name, "INV-0410 · Grade 5 · due 4 Mangsir", the balance, and "N days late" in `lateSeverity` colours.
- **Leave out the "repeats scheduled" row.** In code, "repeats" means duplicate copies, not scheduled bills, so the PNG row is wrong. `RepeatsTray` stays desktop only.
- **Row taps:** a row pushes the student's account (`/finance/accounts/$studentId`), which already has a phone screen. Invoice detail has no phone layout yet (FI-04).

**I3 Void a receipt** (`/finance/payments/$id/receipt` → `receipt.tsx:55`):
- **Entry point:** the receipt's pushed bar gets a `MoreMenu` with "Void receipt" (not on a voided receipt).
- **The alert:** `ConfirmSheet presentation="alert"`.
  - Title: "Void receipt R-1182?"
  - Body: "NPR 8,000 goes back on {student}'s account as owed. This can't be undone." For a split payment, name each student (`readPaymentTargets`).
  - A Reason field, required.
  - Cancel and "Void Receipt" (tone primary, not red, per the design note).
- **Write:** `useVoidPayment` (`usePayments.ts:638-650`).
- **Desktop:** desktop uses the same alert (`receipt.tsx:301-310`, `usePaymentActions.tsx`).
- **Voided state:** in `PhoneReceipt` it becomes neutral (`:46-48`).

**CL-03 sweep in finance:**
- `InvoicesList.tsx:128-129`, `PhoneAccount.tsx:71` and `PhoneCounter.tsx:170` use `lateSeverity`.
- The Late chip (`InvoicesToolbar.tsx:81-94`) uses status tokens.

**Delete:**
- `VoidPaymentDialog.tsx`, once both importers use the alert.
- `METHOD_TONE` (`OverviewBand.tsx:16-21`).
- The six `YearChip hue=` and three `MonthStrip accent="gold"` props, which brings finance `accentProps` from 9 to 0.
- `CHIP_ON` in the six finance files, replaced by the shared selected-chip style.
- The hand-rolled `fixed inset-0` overlays in the files A3 touches.
- The unused `recharts` and `@hookform/resolvers` dependencies of `apps/finance` (0 imports).

**Tests:**
- Add `PhoneOverview`, `PhonePayments`, `PhoneInvoices` and receipt-void phone tests.
- Keep `overview-page.test.tsx` green. Its closed `vi.mock` of `@edforge/finance-services` breaks if the desktop path calls a new hook.
- Add `e2e/tests/finance/{overview,payments,invoices}-phone.spec.ts`.

**Done when:**
- No finance list renders a table on a phone.
- A row tap opens something on screen.
- The overview makes ≤ 3 reads on a phone.
- Late is amber under 60 days everywhere in finance.

### B1 · People (Lane B) · L

**Closes:** PE-01, PE-03 (ratchet → 0), PE-04, PE-05, PE-06, XC-07 (people).

**Designs:** P1–P7. **Kind:** P1 root; P2 and P3 pushed; P4–P7 focused.

**Wave M4 was never started**, so B1 is the people wave. `apps/people` uses no HIG primitive today.

| Screen | Route → file today | Build | Data |
| --- | --- | --- | --- |
| **P1 People** | `/people` → `ppl/routes/overview.tsx:66` | Root chrome: caption "{school} · {BS day}", trailing "Add staff". "In today" card: `Ring` (people tone) "17 of 19 staff", "2 on leave · cover found for both", an `AvatarStack` with names. "Needs you": most urgent first, with its footer. "Teaching load": a sentence, then three `Meter` rows (20 or more / 10 to 19 / under 10). Section rows: Staff (count), Leave (month), Staff attendance (N of N marked) | `usePeopleRoster` (`rosterCounts`, `lib/people/roster.ts:236-266`). P/L/½/A for today comes from one `useStaffAttendance(today)` read, only when `config.features.staffAttendance` is on; otherwise the ring counts working vs away from the roster |
| **P2 Staff** | `/people/staff` → `ppl/routes/staff.tsx:46` | Back "‹ People", trailing "Add staff". "19 on staff · 17 working today". `SearchBar` + `FilterSheet` (job, status). "Needs attention" group. Then one group per job family (`JOB_FAMILIES`) of `MobileCardRow`s, each with at most one exception badge (On leave, No sign-in, New). A row pushes P3 | roster; `lib/people/jobs.ts` |
| **P3 One person** | `/people/staff/$staffId` → `routes/staff/detail.tsx:1087` | Back "‹ Staff", More (edit record, change job, archive). Header: neutral avatar, name, "Teacher · since Baisakh 2079", a status line. Actions: Call (`tel:` from `staff.phone`), Message (`mailto:`), Record leave (→ P6 with the person filled in). "Set up · 3 of 4" rows. "Records" rows that push today's tabs as focused screens with "‹ {name}": Work and classrooms, Leave, Records and training, Sign-in and roles, History. No tab strip | staff record, roster |
| **P4 Sign-in and roles** | `?tab=access` → `detail.tsx:1282-1308` | Sign-in: invited / signed-in state with "Send again", Two-step. "What they do at school": job and school role. "What they can open in EdForge": roles and their source; "Add a role" opens a `Sheet` (replaces `PeopleDialog`, `people-ui/kit.tsx:159`) | `/users/:id/security`, `useUserRoles` |
| **P5 Leave** | `/people/leave` → `ppl/routes/leave.tsx:60` | Back "‹ People", caption the BS month. `SegmentedControl` with Waiting · N / Away now · N / All. Request rows. A tap opens the **decision sheet** (`Sheet height="auto"`): who, dates, type and days, reason in their words, classes needing cover ("See the classes" only links where a list exists), this year, then Turn down (→ `ConfirmSheet` with a reason) and "Approve leave". No `DayStrip`, no all-caps weekdays, BS dates only (PE-06) | PATCH `/staff/:id/leave/:id/{approve,reject,cancel}` |
| **P6 Record leave** | `?rec=true` → `components/leave/RecordLeave.tsx:50` | Focused: Cancel. Record / Request (`SegmentedControl`). Who and Type (`PickerSheet`). When: Full day / Morning / Afternoon, where Morning and Afternoon show only if the API accepts `half_day_am` (today it always sends `half_day_pm`; verify). From and To with BS `DateInput`; "3 school days · Saturday is a day off" from `workingDaysOff`. Reason. A sentence on what happens. `StickySaveBar` "Record 3 days of leave" | existing create-leave write. **Fix the permission mismatch:** show the entry points (`detail.tsx:1235`, `overview.tsx:195`) only to people who can see the form (`leave.tsx:351`) |
| **P7 Staff attendance** | `/people/attendance` → `ppl/routes/attendance.tsx:45` | Focused: back "‹ People". "Tuesday, 16 Mangsir · today", then "Everyone starts present. Leave fills in by itself." Rows: `StatusChoice` P / L / ½ / A; leave rows locked with "Leave"; the time asked only for Late (in a sheet). `StickySaveBar` with the counts summary and "Save staff attendance". Absent without leave asks for a note on save. No month strip on phones | GET/PUT `/schools/:id/staff-attendance` (behind `staffAttendance`) |

**Also:**
- **PE-01:** the six staff dialogs become `Sheet` or `ConfirmSheet`: `AssignToSchoolModal`, `TrainingModal`, `CredentialModal`, `CreateLeaveModal`, `EditAssignmentModal`, and the `detail.tsx:1313` modal.
- **Native prompts:** `window.confirm` and `window.prompt` (`detail.tsx:642`, `LeaveManagement.tsx:173,188`, `CredentialsSection`, `TrainingsSection`) become `ConfirmSheet`.

**Delete:**
- `ppl/components/ui/Modal.tsx` (6 importers, all moved);
- `PeopleDialog` in `people-ui/kit.tsx`, once unused;
- `StaffRoleBadge.tsx`;
- the hue maps `NEED`, `COMING`, `FAMILIES` (`overview.tsx:29-47`) and `TONE` (`attendance.tsx:43`), and the crayons in `people-ui/tones.ts`;
- the `'exam'` filter (§6.3);
- the fixed save bar (`attendance.tsx:219`).

**Ratchet (`people.json`):**
- crayon 97 → 0, palette 20 → 0, accentProps 20 → 0, overlays 7 → 0, headlessDialog 2 → 0;
- tableFiles at most 1 (the desktop `StaffList` table stays).

**Tests:**
- A phone test per screen.
- Keep `staff.test.tsx`, `staff-detail.lifecycle.test.tsx`, `overview-leave.test.tsx` and `attendance.test.tsx` green.
- Add `e2e/tests/people/{overview,staff,person,leave,attendance}-phone.spec.ts` (people has no phone spec today).

**Done when:**
- No People screen uses a headless dialog, a native prompt or a table on a phone.
- A row tap pushes the record.
- Desktop People is unchanged apart from tokens.

### B2 · Students and families (Lane B) · L

**Closes:** AC-13 (P0), AC-07.

**Designs:** S2, S3, S4, S5. **Kind:** S2 root (section root); S3 and S4 pushed; S5 focused (with its admit sheet).

Wave M3 already delivered `PhoneStudents`, the students list (`components/school/students/PhoneStudents.tsx:40`).

| Screen | Route → file today | Build | Data |
| --- | --- | --- | --- |
| **S2 Students** | `/academics/students` → `routes/students/index.tsx:52` → `PhoneStudents` | Add a **Records** group above the list: Families ("214 · 38 can't be reached", the second part only when known) and Enrollments ("3 waiting"). Each row pushes its screen. This fixes AC-13 with no shell change | `useFamilies(…, {limit: 200})` and `useStudentTotal(schoolId, {status: 'pending'})`, both already used at `index.tsx:60-63` |
| **S3 Families** | `?tab=families` → `FamiliesTab.tsx:83` | Back "‹ Students". "214 households · 486 students". `SearchBar` (`useFamilySearch`). "Can the school reach them?" with its sentence and three rows, **only** if a cheap read gives guardian contact flags (§5); otherwise the group is left out. Families list: `AvatarStack` of guardian initials, "Tamang family", "3 children · Grades 1, 5 and 8". A row pushes S4. No tab strip, no band | Must **not** call `useStudentsData` (it drains every student). Use `useFamilies` / `useFamilySearch` |
| **S4 One family** | new: `?tab=families&family=<id>` (search param added in `apps/academics/src/router.tsx:84-89`) | Back "‹ Families", More (edit, add a guardian, add a child). "3 children · 2 guardians · 1 fee agreement". Children rows (→ E4). Guardians rows: relationship · "pays the fees" · "parent app", with an "Add phone" action when missing. **Fees** group, only with `billing:view`: the agreement row, then the balance with `lateSeverity` and a "Take payment" link via `navigateApp('/finance/payments/record?studentId=…')` | `useFamilyMembers`, `useStudentFamily`; `useFamilySummary` from `@edforge/finance-services` (`payments.service.ts:157-165`) |
| **S5 Enrollments** | `?tab=enrollments` → `EnrollmentsTab.tsx:63` | Back "‹ Students". "Year 2083 · day 231 of 364". A four-cell summary (enrolled, joined, left, never came). `SegmentedControl` with Waiting · N / Joined / Left. Rows. Tapping a waiting row opens the **admit sheet** (`Sheet height="auto"`): name, applied date and source, Grade, Classroom (`PickerSheet` with counts), a consequence sentence ("Admitting adds Anisha to 5 A from today. Fees start with the next bill."), then "Not joining" and "Admit to 5 A" | `useEnrollmentSummary`, `useEnrollments`, a paged pending list. Write through `useCreateEnrollment` (`hooks/useStudents.ts:448`) and `useEnrollStudent` (`hooks/useSections.ts:324`), the same path as `AddStudentPage.tsx:290,307`. No `useStudentsData` on phones |

**Guardians:** the Guardians list is not reachable on phones, because guardians live inside a family (R3-7). Desktop keeps `GuardiansTab` until the family spike (BE-01, shoaibrain/edforge#1602) decides (D4).

**Delete:** nothing desktop uses. The phone path never renders `FamiliesTab` or `EnrollmentsTab`, so their phone-only CSS fallbacks (such as `w-96` at `FamiliesTab.tsx:200`) can go.

**Tests:**
- Add phone tests for the Records group, families, family and enrollments (including the admit write).
- Keep `FamiliesTab.test.tsx`, `EnrollmentsTab.test.tsx` and `students-counts.test.tsx` green.
- Extend `e2e/tests/academics/students-phone.spec.ts`.

**Done when:**
- Families and Enrollments are two taps from the Students tab.
- The family screen shows children, guardians and fees.
- An admission completes from the sheet.

### B3 · Student record (Lane B) · M

**Closes:** AC-12, AC-03.

**Designs:** E4, E5. **Kind:** E4 pushed; E5 focused.

**E4 Student profile** (`/academics/students/$studentId` → `routes/students/$studentId.tsx:152`):
- **Bar:** back "‹ Students" (or "‹ {family}" when opened from S4, using a `from` search value). More: edit, move to another class, mark as left, through the existing modals with `presentation="auto"`.
- **Header:** avatar, name, "Grade 5 A · No. 007 · student 2026-0098".
- **Actions:**
  - "Call {relationship}": `tel:` to the first guardian with a phone, from `student.guardians`.
  - Family (→ S4).
  - Take payment (`billing:view`, via `navigateApp`).
- **"This term":**
  - Attendance: "94% present · 3 days absent", from `useStudentAttendance`, with an optional `Sparkline`.
  - Latest results: "GPA 3.2 · B+ · up from 2.9", from the latest published result card → E5.
  - Fees: "NPR 4,500 owed · 12 days late" with `lateSeverity`, from finance-services `useStudentAccounts` (`billing:view`).
- **"Records" rows:** Classes, Profile, Enrollment and Documents push today's tabs as focused screens.
- **Not on phones:** the 6-tab strip, the Recharts chart and the `OverviewTab` table.

**E5 Term results** (new `?tab=results`; add `results` to the enum at `apps/academics/src/router.tsx:125`):
- **Bar:** back "‹ {student}". The title is the term or exam name, with "Grade · published date".
- **GPA block:** the GPA and grade, and the change since the last card. A `Sparkline` shows only when 2 or more published cards exist.
- **"Subjects · N":** theory and practical marks from `courseScores[].components`, then the grade and point. "Not graded" is in danger text with the reason in words (`ngReason`, `lib/exams/cards.ts`).
- **Footnote:** attendance this term.
- **Bottom bar:** "Print report card", using `openReportCardPrint` (`ReportCardPrint.tsx:309-318`). There is no PDF endpoint, so the label says Print until one exists (D2).
- **Data:** `useResultCards({ studentId })` (`hooks/useResultCards.ts:85-91`). **First** verify on internal-dev that the backend filters by `studentId`. If it does not, the "Latest results" row and E5 are left out and the packet files the gap.

**Delete:** nothing desktop uses.

**Tests:**
- Add phone tests for E4 and E5.
- Keep `student-profile.test.tsx` and the 15 profile test files green.
- Add `e2e/tests/academics/student-phone.spec.ts`.

**Done when:**
- The profile has a back button and no tab strip.
- Results show theory and practical marks.
- Fees show with the right severity.

### B4 · Exams and attendance (Lane B) · M

**Closes:** AC-10, AC-08, AC-11, AC-14 (screens), XC-07 (exams).

**Designs:** E1, E2, E3, F1. **Kind:** E1 root (section root); E2 focused (bottom action); E3 a sheet; F1 focused.

**E1 Exams** (`/academics/exams` → `routes/exams/ExamsPage.tsx:41`):
- **Header (root chrome):** title "Exams" (change section). The caption "Term 3 · Kartik to Poush" opens a term `PickerSheet`.
- **"Needs you · N":** from `examFlags` and `view.actionIds` (`lib/exams/list-view.ts:35-42`), for example "Marks close today" or "Ready to publish". The per-exam "15 of 24 papers" line shows only if one read returns it; the list doesn't fetch it today (§5).
- **"Coming up" and "Done"** groups follow status, with the product's status words as neutral badges.
- **Row taps:** a row pushes E2. There is no quick look on phones.

**E2 One exam** (`/academics/exams/$examId` → `ExamDetailPage.tsx:28`; phone branch for the default tab):
- **Bar:** back "‹ Exams", More (edit exam, change dates, papers).
- **Header:** title, then "Term · Grades · date · out of N".
- **Steps:** `StatusSteps` with Draft, Scheduled, In progress, Closed, Published; the current step on the academics mark.
- **Deadline:** a warning card when the exam ends today or has ended with papers missing. Wording uses `endDate`, because no marks-due field exists (§5).
- **"Marks by grade":** papers from `useExamDetail.progress`, grouped by their grade. Each grade row has a `Meter` and "N of M papers". A grade gets warning text when it is furthest behind near the end date. Grades with every paper in collapse into one "✓ All in" row. If papers carry no grade, list them flat under "Papers".
- **Bottom action:** one button, "Enter Grade 6 marks" → `?tab=marks` (the existing `PhoneMarkEntry`), or "Publish results" when the exam is closed.

**E3 Publish results:**
- Use the existing `ConfirmSheet` in `ExamHero.tsx:142-160` with `presentation="sheet"`.
- It shows the checks from `publishChecks`, then "Not yet" and "Publish 170 results".
- Writes go through `usePublishExam`.
- The "families who use the parent app" line shows only if a count is available.
- There is no `?tab=results` on exams: the README route for E3 is corrected to "the Publish action on E2".

**F1 Take attendance** (`?tab=progress&mode=attendance` → `PhoneRollCall.tsx:98`):
- **Back:** names the class, not "Progress" (`PhoneRollCall.tsx:230`). Closing returns to the classroom (`ProgressTab.tsx:82`).
- **One bar:** declare `chrome` so the shell header hides.
- **Locked rows:** show "present in Maths" and a "Marked" lock in place of the `StatusChoice` (`:181-199`). They count as "N marked elsewhere", not unmarked (`useRollCall.ts:95-102,128`, `lib/progress-steps.ts:66-74`).
- **Save:** the save button says how many it saves.
- **Ratchet:** `academics-m1` must stay at zero.

**AC-11:** mark entry rows stop repeating the grade the title shows.

**Delete:**
- The flag-off legacy exams code and its tests: `routes/exams/legacy/**` (`ExamsModule`, `ExamDetailModule`), `ExamTable`, `ExamSummary`, `BulkExamStatusDrawer`, `ExamScoresTab`, `ExamSubjectsTab`, `ResultCardsDrawer`.
- `ExamDrawer`, if no flag-on path still imports it.
- The flags `acadExamsList`, `acadExamDetail` and `acadExamForm` in `packages/config/src/acad-flags.ts:35-39`. All are `'all'` today, so the legacy pages never render.
- This takes over that part of PR-Z (§6.3).

**Tests:**
- Phone tests for E1, E2 and E3.
- Update `PhoneRollCall.test.tsx` and `TakeAttendanceStep*.test.tsx`.
- Add `e2e/tests/academics/exams-phone.spec.ts`; extend `attendance-phone.spec.ts`.

**Done when:**
- No exam screen scrolls sideways or uses a table on a phone.
- The exam page shows its steps and one action.
- Attendance has one bar and counts rows marked elsewhere correctly.

### B5 · Academics overview (Lane B) · M

**Closes:** AC-01, TD-08.

**Designs:** T3 (+ `-NewSession`, `-Exams`, `-YearEnd`), T3b. **Kind:** T3 root; T3b focused.

**T3 Academics overview** (`/academics` → `routes/OverviewToday.tsx:32`):
- **Header (root chrome):** caption "{school} · 2083", title Academics, trailing Edit.
- **Year strip:** 12 BS months with term bands and the current month marked. It is a small local component built on tokens (`components/overview/phone/YearMonths.tsx`), because the shell's `YearStrip` is not importable.
- **Phase card:** chosen by a new pure `lib/overview/phase.ts`: new session, teaching, exams or year end.
  - **Teaching:** "Attendance today", the lowest grade as its sentence, and one `Meter` per grade; a grade not marked yet shows an empty track with "Not yet".
  - **New session:** "Admissions and classes" (new students, not in a class, roll numbers, waiting, classrooms without a teacher).
  - **Exams:** "Marks", the percentage entered and one `Meter` per grade where the data allows, otherwise per exam (§11.7 table).
  - **Year end:** "Closing the year" checklist (publish results, promote).
- **"Also this time of year":** rows for the other phases' top lines.
- **"Needs attention":** from `useHomeAlerts`-equivalent academics reads.
- **Section rows:** Students, Classrooms, Exams with counts.
- **Data honesty:** each card shows only what its read returns (§11.7 table). The phone path drops `useSchoolStaff` and `useActiveTeacherCount` (`useAcademicsOverviewV2.ts` ~160-175), which this page never shows.

**T3b Arrange Academics** (`?arrange=1`):
- **Bar:** focused, with Cancel and Done.
- **Lists:** "Follow the school year" with its explanation, then Pinned, "Shown, in school-year order" with Pin buttons, and Hidden ("Comes back by itself in Baisakh").
- **Footer:** "This layout is yours…", plus Reset.
- **Storage:** `localStorage`, keyed by user and school, until a preferences field exists (D5).

**Delete:**
- Files with no importer today:
  - `components/ModuleOverviewPage.tsx` (508 lines);
  - in `components/overview/`: `AcademicCalendarBar`, `ActivityFeedWidget`, `AttendanceTrendWidget`, `EmptyOverviewState`, `EnrollmentDistributionChart`, `MySectionsWidget`, `WidgetErrorBoundary`.
- The flag-off overview: `routes/legacy/Overview.tsx`, `AcademicsFilterRow`, `EnrollmentByGradeChart`, `StaffRosterCard`, their tests, and the `acadOverviewToday` flag.
- `useV2ChartColors`, if this removes its last caller.

**Ratchet:** create `scripts/hig-ratchet/academics-overview.json` over `routes/OverviewToday.tsx` and `components/overview*/**`. Seed it with today's counts; the phone files reach 0.

**Tests:**
- Add `phase.test.ts`, a phone overview test per phase, and an arrange test (persistence and reset).
- Keep `overview.today.test.tsx` and `overview.roles.test.tsx` green.
- Add `e2e/tests/academics/overview-phone.spec.ts`.

**Done when:**
- The overview's first card follows the school year.
- Edit lets a person pin and hide cards.
- No legacy overview code remains.

### Deferred: I1 School health and the rest of the insight layer

**I1, IN-01b (Schools like yours) and the cash-drawer half of IN-02 stay as designs.** They need backend data that does not exist: SABER area scores, an anonymous benchmark, and cash-drawer state. They become a slice when the backend issue for each is filed and built (§5).

---

## 5. Data gaps and decisions for the owner

### 5.1 Gaps

| Gap | Screen | What ships now | Needs |
| --- | --- | --- | --- |
| Marks-due date and per-exam progress in one read | T1 marks-due moment, E1 "15 of 24 papers", T3 exams card | The moment is coded but never selected; E1 shows status only; T3 shows per exam | Backend: exam marks-due field and a year exam summary (B22) |
| Per-school figures above 10 schools | T2 | First 10 by attention, gated reads, "Show all" | Backend: organization summary endpoint (TD-06) |
| Last year's figures, family reach, benchmark | T2b | Identity, set-up, add a branch | Backend: TD-06, IN-01b |
| SABER area scores | I1 | Not built | Backend: IN-01 |
| Payments list by month on the server | M2 | Client drain, as desktop does | Backend: date filter on the payments list |
| Method split and faces for today | M1 | Total and count only | Same as above, or a day summary with methods |
| Guardian contact flags without the whole roster | S3 reach group, S2 "can't be reached" | Left out | BE-01 (#1602) |
| Result cards by student | E4 results row, E5 | Only if the backend filter works (verify first) | Backend, if not |
| Report card PDF | E5 | "Print report card" | Backend PDF endpoint |
| School short name persisted | G4 | Field hidden if it does not persist (verify first) | Backend TD-06 |
| Arrange layout per person | T3b | `localStorage` | `UserPreferences` field |

### 5.2 Decisions

The owner decided all five on 1 Dec 2026, each as recommended.

| # | Question | Decision |
| --- | --- | --- |
| D1 | **Collected as a percentage of billed.** The designs show "68%" and a bar on T1, M1 and T2. Finance code has a rule that money received is never divided by money billed (`apps/finance/src/lib/finance/overview-view.ts:11`), because receipts include advances and earlier years' dues. | **Amounts only:** "NPR 14.6 lakh of 21.5 lakh billed", with no percentage, bar or ring. The "68%" in the PNGs is not built. |
| D2 | **Report card button on E5.** "Download PDF" needs an endpoint; "Print" exists. | **"Print report card"**, using the existing print window. It becomes "Download" once a PDF endpoint exists. |
| D3 | **Void on desktop too.** | **The same alert everywhere.** `VoidPaymentDialog` is replaced on desktop in A3 and deleted. |
| D4 | **The desktop Guardians tab.** | **Kept until the family spike** (shoaibrain/edforge#1602) settles the model; phones never show it. |
| D5 | **Where each person's Academics arrangement is saved.** | **On the device** (`localStorage`, per user and school), moving to the server once `UserPreferences` has a field. |

---

## 6. Gates, packet and review

Every slice:

1. **Local gates** (§2.8). Report the numbers in the packet. Report e2e honestly as written but not run.
2. **The six-line packet on #717** (§7.3):
   - scope and routes;
   - `+/−` lines, files deleted, and `check:hig` before → after;
   - judgement calls, including any departure from this plan or the PNG;
   - gates;
   - reads and gzip JS per screen, before → after;
   - screenshots checked on internal-dev, and hygiene.
3. **HQ reviews and merges.** The lanes never merge their own PRs.
4. **After each lane's last slice:** a walkthrough on internal-dev (XC-02, checklist L1–L20) re-ranks what is left. Round 7 design starts only then.

## 7. Not in this plan

- The calendar, events and school schedules (school calendar, timetables, exam routine): their own spec and build plan in [edforge-calendar-system.md](edforge-calendar-system.md), slices CAL-0 to CAL-B4 in the same two lanes, after each lane's current slice.
- M2b finance setup (agreements, credit notes, fee structures, discount rules, bill students, repeats, gateways): FI-03, FI-04.
- iPad layouts: TD-11, FI-10.
- Increased-contrast mode: CL-05.
- Deleting the crayon tokens: CL-06, after every slice.
- The copy sweep: XC-03.
- The security-sessions read before first paint: XC-06.
- Notifications and web push: IN-03.
- PWA shortcuts: IN-05.
- Curriculum, gradebook and policies.
