# HIG fix and polish backlog (revision 3)

The work list from [§11 of the HIG system](../edforge-apple-hig-system.md#11-revision-3-field-audit-after-pr-a-pr-s-m1-and-m2). Base: `origin/main` @ `3c09c3a8`. Each item names the files, the spec section and what "done" means. Round 3 screens for these items: [mobile-prototypes/round3](../mobile-prototypes/round3/README.md). Live evidence: [platform walkthrough](platform-walkthrough.md). A coding agent takes one PR row at a time and follows §6.2 file ownership and §7 gates. The [implementation plan](../hig-implementation-plan.md) groups these items into slices for two lanes; where the plan and the order below differ, the plan wins.

**Priority.** **P0**: broken or misleading today. **P1**: breaks a binding rule (§0, P1–P10) on a screen people use daily. **P2**: polish.

**Size.** S < 1 day, M 1–3 days, L > 3 days.

## Shell and Settings

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| SH-01 | P0 | Leaving a module from the account sheet lands on a 404 (`/finance/settings/preferences`) | `packages/ui/src/hooks/useSheetHistory.ts`, `packages/ui/src/components/Sheet.tsx`, `apps/shell/src/components/layout/PhoneAccountSheet.tsx`, the section sheet, `apps/{academics,finance,people,analytics}/src/router.tsx` (one line each), a remote router factory in `packages/config` | §11.1 | M | The two-router vitest passes; the `@phone` e2e passes for 3 remotes × 4 account rows; back returns to the module page; no `[MfeNotFoundBoundary]` warning in the run |
| SH-02 | P0 | `/settings/organization` renders a 4-column table on phones | `apps/shell/src/pages/settings/organization.tsx`, `components/settings/{LEAForm,SEASetupForm,QuickSchoolReassign}.tsx`, the school page's Municipality row | §11.2 | M | Phone blueprint at 390 × 844, 360 × 740 and 727 × 400 in light, dark and `ne`; no sideways scroll; iPad keeps the table with 44px controls; desktop unchanged |
| SH-03 | P1 | Cross-root navigation by full reload or plain link (P10) | `apps/finance/src/layouts/FinanceLayout.tsx:298`, `apps/people/src/layouts/PeopleLayout.tsx:67`, `apps/people/src/routes/attendance.tsx:119` | §11.1 part c | S | All three use `navigateApp`; no `window.location.href` to an in-app path left in `apps/**` |
| SH-04 | P1 | 25 shell overlays without `presentation` | Settings and Users & access dialogs first (list in §11.13) | §0 rule 5, §11.13 | M | `presentation="auto"` or `ConfirmSheet`; the R3-2 baseline drops to 0 for these files |
| SH-05 | P1 | Raw tables in the shell on phones | `users-access/PeopleViews.tsx`, `year-end/PromoteStep.tsx` | §11.13 | M | `MobileCardRow` list on `/people/access`; year end shows a plain "larger screen" note on phones |
| SH-06 | P1 | No shell ratchet baseline | `scripts/hig-ratchet/shell.json` | R3-2 | S | `pnpm check:hig` covers `apps/shell/src` with tables 5 and overlays 25 as the starting counts |
| SH-07 | P1 | Hand-sized controls under 44px on phones | `organization.tsx:146,189`, and others found as files are touched | R3-3 | S | No `h-10` link or label styled as a control renders under 44px on a phone |
| SH-09 | P1 | Organization live: the summary starts " · 16 schools" because the tenant name is empty; empty districts list before the group that holds every school | `pages/settings/organization.tsx:133-141`, `lib/settings/organization.ts` (`groupSchools` order) | §11.2 | S | The tenant name shows (or the line starts with the count); empty districts go last |
| SH-10 | P1 | The phone tab says "Money" ("पैसा"), not the industry term; the Workspace lead says "Money, dates and numbers" | `apps/shell/src/lib/phone-persona.ts` (`labelKey: 'money'`), `packages/i18n/src/locales/{en,ne}/nav.json:255`, `packages/i18n/src/locales/{en,ne}/settings.json` (`workspace.page.lead_*`) | R3-6 | S | Tab, screens and copy say **Finance** in `en` and its Nepali term in `ne`; Workspace says "Currency, dates and numbers"; no "Money" left in phone UI |
| SH-11 | P1 | School overview (`/settings/school`): desktop header squeezed; counts show dashes; month strip clipped; "School day" cut off | `pages/settings/school/overview.tsx` | §11.2 pattern | M | Grouped school screen; real counts or no tile; months as a vertical list |
| SH-12 | P1 | School switcher truncates long school names; teal "Setting up" chips | `layout/SchoolSwitcher.tsx` | §11.5 rule 2, §11.19 K-6 | S | Full names wrap; neutral chips |
| SH-13 | P2 | A teal focus outline shows on the content area after every navigation, on touch too | `layout/AppShell.tsx` (`#main-content` focus) | HIG focus | S | Outline only for keyboard focus (`:focus-visible`) |
| SH-14 | P2 | The Workspace row shows the raw timezone ID "Asia/Kathmandu" | `pages/SettingsPage.tsx` (workspace value) | P5 | S | Plain words: "Nepal time" / "नेपाल समय" |
| SH-15 | P2 | Preferences on phones: notification topics are a wrap of six chips under the email choice, which makes the page long | `pages/settings/preferences.tsx` | §11.11, round 3 G2 | S | Topics open as a pushed list from one "Tell me about" row with a summary value; segment labels fit one line at 390 × 844 and 360 × 740 |
| SH-16 | P1 | Calendar and terms lays the year out as four setup steps (stacked above the content on phones) even when the year is open, so a principal checking a month goes through setup | `pages/settings/school/year/{index,SchoolYearSetup}.tsx` | §11.2 pattern, round 3 G5 | M | An open year opens on months grouped by term with Today marked and exam weeks as rows, and one action, Add holiday or event; the steps stay for a year being set up and sit in More for an open one. **Moved** to the calendar execution plan (SY-02a, SY-08) |
| SH-08 | P2 | Parent invoice line table | `payments/InvoiceDetail.tsx` | §11.13 | S | Line items as label/value rows on phones |

## Today and the Schools hub

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| TD-01 | P1 | "At a glance" shows bare numbers | `apps/shell/src/components/home/phone/SchoolToday.tsx`, `parts.tsx` | §11.4, §11.8 | M | Every tile has a sentence, a number and a comparison, from reads the screen already makes; Open classrooms becomes Enrolled's meta line; sparkline and rings follow §11.8; ≤ 4 blocking reads |
| TD-02 | P1 | The app bar repeats "Today"; the school name hides in the card eyebrow; long school names are not handled | `apps/shell/src/components/layout/PhoneHeader.tsx`, `SchoolToday.tsx`, Settings › School (short name row) | §11.5 long-name rule | S | BS date caption + school large title (▾ with 2+ schools); short name when set, else 26/22/20px stepping and up to 3 balanced lines, never "…"; collapsed bar one line; `h1` "Today, {full name}"; card eyebrow names the moment |
| TD-03 | P1 | One fixed brand card for every situation | new `apps/shell/src/lib/today-moments.ts` (`rankMoments`), `SchoolToday.tsx` | §11.6 | M | Unit tests per moment row and per ranking rule; brand card + at most two "Also now" rows; a quiet day says so |
| TD-04 | P0 | The admin's Schools tab opens a Settings page | `apps/shell/src/lib/phone-persona.ts:63`, new `/schools` route and page in `apps/shell` | §11.7 | M | One-school admins get the principal's tabs; 2+ schools open `/schools` with no back button; Settings → Organization is no longer a tab |
| TD-05 | P1 | Loading Today card is a blank slab | `TodayCardSkeleton` (`SchoolToday.tsx:41`, `parts.tsx`) | R3-5 | S | The skeleton has the real card's shape; no layout shift when data arrives |
| TD-07 | P1 | Admin Today's "Your other schools" lists every school with only its code and a "Setting up" badge (15 rows on internal-dev), pushing "To check" off the screen | `home/phone/SchoolToday.tsx` (admin block) | §11.7 | S | At most 3 schools that need attention, then "All 16 schools ›" to the hub; setting-up schools fold into one row |
| TD-08 | P1 | Academics overview is one fixed layout all year | `apps/academics/src/routes/overview` (M3b), preferences via `/api/users/:id/preferences` | §11.16, round 3 T3, T3b | M | School-year strip; phase card first (new session, teaching, exam window, year end); "Also this time of year"; Edit with pinned, shown and hidden, plus Reset; per person |
| TD-09 | P1 | One-school admin has no school view; the Schools tab is meaningless with one school | `phone-persona.ts`, new Your school screen (shell) | §11.16, round 3 T2b | M | Principal's tabs; tapping the school name opens Your school (last year, set-up, family reach, add a branch); benchmark hidden until IN-01b |
| TD-10 | P0 | Light mode: the Today card headline is the dark text colour on the teal gradient (2.27:1 and 1.44:1) | `home/phone/SchoolToday.tsx`, `TodayCard` | §11.19 K-3 (the card is replaced; fix the colour now) | S | The headline passes 4.5:1 in light and dark until the moment card ships |
| TD-11 | P1 | iPad (768–1023) keeps the desktop Today: greeting, dense widgets, a cramped Finance column | shell home at tablet width | §10.2, §11.4 | M | Tablet uses the phone Today in two columns, with no greeting |
| TD-12 | P2 | Landscape: the Today card fills about 70% of the visible height | `TodayCard` | §11.10 F-6 | S | A compact one-row card in landscape |
| TD-13 | P2 | A "To check" description truncates in Nepali | `home/phone/SchoolToday.tsx` | C5 | S | Descriptions wrap to two lines |
| TD-06 | P2 | Data gaps for richer insight | backend issues, not frontend work | §11.4, §11.7 | — | Filed: daily money series, organization summary endpoint, school `shortName` (optional display name for phones, §11.5), joined/left counts per term, marks progress in one read if it is missing |

## People (M4)

§5.4 is the blueprint, drawn in round 4 (screens P1 to P7 in `mobile-prototypes/round3`). These are the revision 3 additions.

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| PE-01 | P1 | Person page sections table and six staff dialogs | `routes/staff/detail.tsx`, `components/staff/{AssignToSchoolModal,ArchiveStaffDialog,TrainingModal,CredentialModal,CreateLeaveModal,EditAssignmentModal}.tsx` | §5.4, §11.12 | L | `MobileCardRow` sections; all six are sheets; people ratchet tables → 0 and overlays → 0 |
| PE-04 | P1 | Staff list and People overview: summary panels push the list below the fold (3,117px page); five colour-coded chips | `routes/staff.tsx`, `routes/overview` (people) | §5.4, §11.19 | M | The list starts on the first screen; summaries are one line or one card; chips are neutral with words |
| PE-05 | P1 | Person page: 6-tab strip runs off screen; no back button | `routes/staff/detail.tsx` | §5.4 | M | Grouped person screen (§5.4) with "‹ Staff" |
| PE-06 | P1 | Leave board: day strip clipped (48 elements), all-caps weekdays, AD dates beside the BS month | `components/leave/*` (DayStrip) | §5.4, R3-1 | S | "Away today" group in place of the strip on phones; BS only, AD beneath where needed |
| PE-02 | P1 | Settings links by full reload | `layouts/PeopleLayout.tsx:67`, `routes/attendance.tsx:119` | P10 | S | Ships with SH-03 if M4 has not started |
| PE-03 | P1 | Colour and dialogs baseline | `scripts/hig-ratchet/people.json` counts | §5.4 | — | crayon 97, palette 20, accent props 20, headless dialogs 2 → 0 |

## Finance (M2b)

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| FI-01 | P0 | Payments and Invoices have no phone branch; live, both tables are crushed into 340px with overflow hidden, so invoice numbers, names, amounts and status are unreadable (walkthrough §3) | `routes/billing/payments/index.tsx`, `routes/billing/invoices/index.tsx`, `components/billing/invoices-month/InvoicesList.tsx`, `payments-month/PaymentsList.tsx` | §11.12 mapping + Payments and Invoices blueprint; checklist L11, L12 | M | Summary header with month `PickerSheet`; `SearchBar` + `FilterSheet`; `MobileCardRow` with faces; repeats as one row; no bulk bar and no aside on phones (tap pushes); desktop unchanged |
| FI-02 | P1 | Every finance quick look and dialog is a desktop overlay | `components/shared/FinanceDrawerShell.tsx` and the 7 dialogs in §11.12 | §11.12 | M | `presentation="auto"`; finance ratchet overlays → 0 |
| FI-03 | P2 | Configuration and agreement lists | `AgreementsList`, `CreditNotesList`, `RepeatsList`, `FeesList`, `FeesSheet`, `DiscountRulesList` | §11.12 mapping | L | Lists as row lists on phones |
| FI-04 | P2 | Tables inside agreement and invoice detail | `AgreementDetailSections`, `AgreementReplaces`, `NewAgreementSections`, `routes/billing/agreements/$agreementId.change.tsx`, `InvoiceLineItemsCard` | §11.12 | M | Row lists on phones; finance ratchet tables → 0 |
| FI-06 | P1 | Finance Overview has no phone branch | `routes/overview.tsx` (`OverviewBand`, `NeedsYou`, `Latest`, `OverviewSearch`, `YearChip`) | §11.12 Finance overview blueprint; checklist L10 | M | Student search first; §11.4 money tiles; Needs you ≤ 3 rows; Latest with faces; trailing `+` opens the counter; no hued year chip |
| FI-08 | P1 | Finance bands: the 12-month chart's month letters and amounts overlap at 390; figures show "Counting…" for seconds; 18–21 API calls per list screen | `components/billing/*-month/*Band*`, the overview band | §11.8 C-5, P6 | M | Bands replaced on phones by the summary line (round 3 M1–M3); within the P6 budget |
| FI-09 | P2 | Counter is blank below the search until you type | `billing/take-payment/PhoneCounter.tsx` | §10.4 CashierToday | S | "Just now" payments and the drawer total fill the space |
| FI-10 | P1 | iPad Invoices: 678px table with 138 truncated cells; 75 of 88 controls under 44px on touch | finance list pages at tablet width | §3.3, P8 | M | Tablet gets the phone list in two columns, or a table with fewer columns and 44px rows |
| FI-11 | P1 | Finance overview in Nepali: action buttons wrap and the third is clipped | `routes/overview.tsx` (finance) | §11.12 Finance overview blueprint | S | Fixed by the M1 blueprint (one + action, search first) |
| FI-05 | P1 | Settings link by full reload | `layouts/FinanceLayout.tsx:298` | P10 | S | Ships with SH-03 |

## Academics (M3b, after #725)

Re-count with `pnpm check:hig` once #725 merges; the list below is what #725 does not touch today.

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| AC-01 | P1 | Academics overview is not an insight screen on phones | `apps/academics/src/routes/overview` and its widgets | §11.7, §11.8 | L | Four groups (attendance today, exams, students, needs attention), each a chart with a sentence and a link, ≤ 4 blocking reads |
| AC-07 | P1 | Students → Families, Guardians and Enrollments keep the desktop page on phones after #725 (tab strip, hued action buttons, tables); Families and Guardians are two lists of one concept (R3-7) | `routes/students/index.tsx`, `components/school/students/{PhoneStudents,FamiliesTab,GuardiansTab,EnrollmentsTab}.tsx` | §11.12 Students sections blueprint; checklist L7–L9 | L | A Records group with Families and Enrollments; guardians live inside a family (S4: children, guardians, fee agreement, balance); no Guardians list; no tab strip and no hued buttons on phones; Import stays on larger screens |
| AC-08 | P1 | Take attendance: back reads "‹ Progress" instead of the class; rows marked in another class count as "not marked"; app bar plus back row | `classrooms/progress/steps/attendance/PhoneRollCall.tsx`, `TakeAttendanceStep.tsx` | §11.10, round 3 F1 | S | Back names the class; locked rows show where they were marked and the bar says "N marked elsewhere"; one top bar (with the PR-S nav-bar slot) |
| AC-09 | P2 | Classroom root leaves the lower half empty | `classrooms/classroom-page/PhoneClassroom.tsx` | §10.4 "No empty slabs" | S | The space shows the class's week of attendance and classwork due, from reads the page already makes |
| AC-10 | P1 | Exams list: term strip truncates to "Ter…"; 534px table in a sideways box; filter pills and chips first | `components/exams/list/*` | §11.12, §3.3 | M | Term segmented control, `MobileCardList` of exams, `FilterSheet` |
| AC-11 | P2 | Mark entry rows repeat the grade the title already shows | `exams/detail/marks/PhoneMarkEntry.tsx` | §3.3 | S | Meta is the roll number |
| AC-12 | P1 | Student profile: no back button, 6-tab strip off screen, a 4-column table, a full-size chart with axes | `components/students/profile/*` | §5.3, §11.8 | M | Grouped profile screen with "‹ Students", pushed sections, row lists, a sparkline with a sentence |
| AC-13 | P0 | Families and Enrollments can't be reached on a phone: not in the section sheet, not on the phone Students screen | `PhoneStudents.tsx`, `sidebar-modules.ts` (section sheet) | §11.12, round 3 S2 | S | The Records group on Students (S2) and both entries in the section sheet |
| AC-14 | P1 | Attendance P/A/L segments are 38px wide, under the 44px floor, in every language | `steps/attendance/PhoneRollCall.tsx` | §0 rule 7 | S | Each segment at least 44 × 44 |
| AC-02 | P1 | `ScheduleTab.tsx` is listed for deletion in M3 (§6.3) but #725 does not touch it | `components/students/profile/ScheduleTab.tsx` | §6.3 | S | Raised on #725, or deleted in M3b |
| AC-03 | P1 | Student profile overview table | `components/students/profile/OverviewTab.tsx` | §5.3 | M | Row list on phones |
| AC-04 | P2 | Curriculum tables | `curriculum/course-detail/CourseDetailView.tsx`, `school/curriculum/GradeMapTab.tsx` | §11.12 | M | Row lists on phones, or a "larger screen" note where editing a grid is the task |
| AC-05 | P2 | Classroom roster editing | `classrooms/people/RosterWorkspace.tsx` | §11.12 | S | Larger screens only, with a plain note on phones |
| AC-06 | P2 | Print layouts scroll sideways on phones | `routes/grades/report-card.tsx`, `exams/ReportCardPrint.tsx` | §11.12 | S | Phones get Download PDF; no print preview |

## Insight and signals (SABER, §11.17–§11.18)

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| IN-01 | P1 | School health: SABER-aligned areas with four-step levels | backend: nightly analytics job and a school-health read (gap); frontend: new School health screen (shell) | §11.17, round 3 I1 | L | Six areas with level word, progression bar, evidence line and drill-down; level = weakest core indicator; thresholds from the HQ-approved table; no level shown until the job exists |
| IN-01b | P2 | Schools like yours: anonymous, opt-in network benchmark | backend: opt-in flag and group aggregate with at least 5 schools (gap) | §11.16, §11.17 | L | Range strip with the middle band and "You"; no school named; off unless the school opts in |
| IN-02 | P1 | Live strip for the attendance window and the open cash drawer | shell Today header; finance counter | §11.18 G-1 to G-4, round 3 I2 | M | Compact pill and expanded card; counts only until touch and hold; ends by itself; never on task screens |
| IN-03 | P2 | Notification policy, and web push later | in-app first; PWA push after consent | §11.18 G-5 to G-7 | M | Consent asked in context; one per event; no names or amounts in previews; no badges except unread |
| IN-04 | P1 | Alerts audit | every `ConfirmSheet`, `window.confirm` and dialog that confirms | §11.18 G-8 to G-10, round 3 I3 | M | Alerts only for uncommon actions that can't be undone; verb buttons, Cancel leading, no "OK"; saves confirm with a toast and Undo |
| IN-05 | P2 | PWA shortcuts per role | `apps/shell` web manifest | §11.18 G-11 | S | Take Attendance, Take a Payment, Find a Student, Today's Attendance deep-link to their task screens |

## Backend

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| BE-01 | P1 | Spike: one family model (children, guardians, payer) across academics and finance (shoaibrain/edforge#1602) | backend `academics/src/families`, `students/*guardian*`, `shared-contacts.ts`; `finance/src/agreements`, `family-billing`, `discount-rules/sibling-count.resolver.ts` | R3-7, [family-guardian-spike.md](family-guardian-spike.md) | M | An ADR and a sized plan for the six spike questions; dry-run counts on internal-dev; no production change |

## Colour (§11.19)

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| CL-01 | P1 | New token values and additions (`-mark`, `--area-*`, `--track`, `--separator`, `--chart-*`, `--level-*`), with light, dark and increased-contrast values | `packages/theme/src/base.css`, `components.css`; `__tests__/contrast.test.ts` extended to marks, area pairs and contrast modes; a colour-blind ΔE check | K-1 to K-10, [color-tokens.json](color-tokens.json) | M | All pairs in the review pass in CI; a pair under ΔE 0.08 fails |
| CL-02 | P1 | `AreaTile` primitive and a chart hook replacing `useV2ChartColors()` | `packages/ui/src/components/hig/`, `packages/ui/src/hooks/useV2ChartColors.ts` | K-2, K-9 | S | Area colour enters only through these two; `check:hig` allows nothing else |
| CL-03 | P1 | Severity sweep: late under 60 days is amber everywhere; red only for absent, 60+ days, failed and unchosen destructive actions | each module's tone maps (finance invoices, families, attendance, leave) | K-4 | M | No red for fees under 60 days or for missing data |
| CL-04 | P1 | Info chips and avatars become neutral | `StatusBadge` `info` tone, avatar fills | K-6, K-7 | S | No teal on any status chip or avatar |
| CL-05 | P2 | Increased-contrast mode with a Settings › Display switch | theme and preferences | K-10 | S | The switch and `prefers-contrast: more` both apply the increased-contrast values |
| CL-06 | P2 | Delete `--crayon-*`, `--accent-*`, `--sky-*` and `--today-*`; re-point `GUIDED_ACCENT` and `courseHue()` | PR-Z | K-2 | M | Ratchet: crayon references → 0 |

## Cross-cutting

| ID | P | Item | Files | Spec | Size | Done when |
| --- | --- | --- | --- | --- | --- | --- |
| XC-01 | P1 | All-caps and tracked letters in Nepali (243 hand-written `uppercase`) | `packages/theme/src/components.css` (one rule) | R3-1 | S | In `ne`, no element renders with `text-transform: uppercase` or letter-spacing; checked in a jsdom or e2e assertion |
| XC-02 | P1 | Live walkthrough of checklist L1–L14 on internal-dev, including the CEO's screenshots IMG_0393 and IMG_0394 (not yet logged) | none (findings go to §11.15) | §11.0, §11.15 | M | Every checklist row walked at 390 × 844, 360 × 740, 727 × 400, 768–1023 and ≥ 1024, in light, dark and `ne`, on internal-dev only; L13 and L14 traced to a route with a backlog ID |
| XC-03 | P1 | Copy sweep: "click" on touch (16), errors starting with "We…" (101), "oops" (4), "Invalid…" (1) | `packages/i18n/src/locales/{en,ne}/*.json`, one PR per namespace | §11.9 W-1 to W-3 | M | Zero matches for each pattern in `en`; `ne` updated in the same PR |
| XC-04 | P1 | Dark mode stops following the device once tapped | `PhoneAccountSheet.tsx` (`DarkModeToggle`), `stores/theme.store.ts`, `pages/settings/preferences.tsx` | §11.11 ST-5 (decision 6) | S | Default follows the device; one tap flips; Preferences has "Match this device" |
| XC-06 | P1 | Every cold load fetches `/users/:id/security/sessions` before first paint | shell start-up queries | P6 | S | Fetched only on the Security page |
| XC-07 | P0 | Quick looks (`?sel=`) render at the bottom of the page on phones, so tapping a row seems to do nothing (Staff at 3,089px, Exams at 3,146px; same path in Students and Finance) | every module's list page with `?sel=` | §5.4 rule, §11.12 | M | On phones `?sel=` is ignored; a tap pushes the detail screen or opens a sheet |
| XC-08 | – | Nepali pass: **done** 1 Dec with the owner's account switched to `ne` and back (walkthrough §5.4) | – | XC-02 | – | Done |
| XC-09 | P1 | Mixed numerals in Nepali: Latin digits beside Devanagari (attendance save bar, Students count, Finance chart labels "11.0L"/"2.6Cr") | every count and chart label; `localDigits`, `useShortMoney` | P5, §11.8 C-11 | S | Every number on a `ne` screen goes through `localDigits`; chart abbreviations use लाख / करोड |
| XC-10 | P1 | Devanagari text below 13px (14 pieces on Today) | `html[lang='ne']` type rules | §10.5 Nepali type rule, review §7 | S | No Devanagari below 14px for secondary text; coloured Devanagari at 15px or more |
| XC-05 | P2 | Task screens: confirm in place and resume | M1 attendance, M2 counter, M3 mark entry | §11.10 F-4, F-5 | S | Saving confirms with a toast and offers the next step; reopening restores draft, scroll and focused row |

## Order

1. **SH-01** alone. It touches one line in each remote router, so it goes after #725 merges or rebases onto it.
2. Then in parallel, with disjoint files:
   - SH-02 to SH-08;
   - TD-01 to TD-05;
   - XC-01, XC-03, XC-04.
3. **M4** (PE), **M2b** (FI) and **M3b** (AC) follow their waves.
4. **XC-02** (the walkthrough checklist, §11.15) can run any time a signed-in internal-dev session is available. Its findings re-rank this list.
