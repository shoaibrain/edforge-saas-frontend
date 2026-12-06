# Screen pruning and unified adaptive UX: audit of the tenant frontend

| | |
| --- | --- |
| **Status** | Spike (evidence only). No application code changes. |
| **Audited SHA** | `f06fb18f` (`origin/main`, 2026-12-05) |
| **Method** | Source reading plus route-to-component traces (Appendix A). The app was not run, so above-the-fold figures come from source and no pixels were measured. |
| **Inputs** | `docs/design/edforge-phone-experience.md` (P0–P9 shipped, P10 design only) and `docs/design/edforge-apple-hig-system.md` §1.1, §4 P6/P7, §10.3, §11.7, §11.11 |
| **Paths** | All paths are relative to the frontend repo root. `S/` = `apps/shell/src/`, `A/` = `apps/academics/src/`, `F/` = `apps/finance/src/`, `P/` = `apps/people/src/`, `UI/` = `packages/ui/src/components/`. |

---

## 0. Executive summary

### The answer to question 1: which screens are needed, and which are clutter

The app defines **153 routes**. Of these:

- **32 only redirect.**
- **6 more act as redirects in production**, because a flag is permanently on or the route is legacy.
- **10 are a parked module that production never loads.**

The screens people actually use come to **about 60 pages**:

- **19 DAILY CORE screens.** These are each persona's Today, attendance, take a payment, the student/account/payment/invoice lists and records, exams and marks, and staff/leave/staff attendance.
- **About 40 PERIODIC SETUP / BULK screens.** These are setup, create/edit forms, agreements, credit notes, the year planner and access.

Everything else is clutter: redirects past their sunset, orphan routes, flag-dead branches, a parked app and duplicated Settings entries. **About 50 route definitions can go** (§2.6). The concrete cuts:

- `apps/analytics` (2,122 LOC) is never imported by the shell.
- 23 legacy redirects in the academics and finance routers, plus 9 in the shell.
- Two orphan pages: `/academics/teachers` and `/finance/configuration/payment-gateways`.
- Three dead legacy pages behind flags that are permanently on: the old course detail page, the old academics calendar, and the old year planner. The planner is the biggest at **5,106 LOC**, but it still holds the *write* paths (see decision 2).

**Settings is the worst duplicator, as the CEO said:**

- The year planner has **five** entry points.
- Settings › This school repeats four module-setup areas as cards.
- The sidebar comment that "no link ever appears twice" is false in seven places (§3.2).

**The good desktop interfaces are real, but they are not the shared `DataTable`:**

- Desktop lists are bespoke "band + toolbar" pages.
- `DataTable` has 3 app consumers, one of them an orphan.
- `TablePresetTabs` has **zero** product consumers. It is used only on the dev page, which refutes the brief's "3 Finance components".
- Their weight is the *band*: 6–40 figures before the first actionable row (§4.1). The table itself, search, row quick-look and full-page forms are worth keeping.

### The answer to question 2: how phone, tablet and desktop share one product

One rule set, applied at three widths:

1. **One navigation grammar.** Every persona gets the same 3–5 places on every viewport:
   - phone portrait: the glass dock;
   - tablet: the rail;
   - desktop: the sidebar.

   Setup, Settings and school switching live in **one account surface**: the phone account sheet, and the desktop/tablet avatar menu. Today the desktop sidebar re-hosts setup in three module groups plus a Settings module. Desktop does not yet have this grammar; it lacks the phone's persona places (§7.1).
2. **One view-model per screen**, feeding both layouts. This already works in six places:
   - roll call (`useRollCall`);
   - marks (`useMarkSheet`);
   - exam detail (`useExamDetail`);
   - payments (`buildPaymentsView`);
   - receipt;
   - take payment (`useTakePayment` + `pay-model`).

   It fails in about twelve places. There, phone and desktop compute **different numbers for the same label**: three "taken" rules, three at-risk thresholds, three "can't sign in" definitions, and two overdue-age bucketers (§5, H2).
3. **One data-view contract.**
   - A `ListSpec` declares fields with a card slot and a column, plus filters, presets, a search rule and server paging.
   - On a phone it renders `ListToolbar` + `FilterSheet` + `MobileCardRow`. On desktop it renders a sticky toolbar + table.
   - Both read the same URL keys.
   - Every primitive needed already exists (§7.2).
4. **One disclosure rule.** The decision metric and the primary action come first. Bands, Ed-Fi identifiers and audit trails move behind a summary disclosure, a quick-look, a drawer or a sheet. Each figure has one home: Home *or* its module overview, never both (§4.3).

### Five decisions for the CEO

| # | Decision | Recommendation |
| --- | --- | --- |
| **D1** | **Settings shape.** Should Settings end up as only "You" plus truly organization-wide admin, with "Calendar & terms" and the module-setup cards becoming links to module homes? | **Yes.** Settings keeps: Your profile, Preferences, Sign-in & security, Workspace, Organization, Branding, School profile, Attendance policy, Activity log. "Calendar & terms" leaves Settings (§3). |
| **D2** | **The old year planner (5,106 LOC).** The new `/academics/setup/year` and `/periods` are read-only (`S/pages/academics-setup/year/index.tsx:3`), so the old planner still owns term, holiday and bell writes. Should the writes move into the new planner, then the old one be deleted? | **Yes**, as its own wave (W1-F). Until then, keep the escape hatch and stop linking the old URL from Settings. |
| **D3** | **Figure ownership.** Should desktop Home become the phone Today, widened (deck + Needs you + day list), with each KPI owned by its module overview? This retires the `StatBand` and the duplicate attendance figure on `AdminCommandCenter` and `TeacherDashboard`. | **Yes.** Prototype first (§12). |
| **D4** | **Desktop list bands and full reads.** Should desktop lists collapse their bands behind a one-line summary, and switch from "drain every page" to server paging (25 at a time) where the endpoint pages? This changes client-side totals into server summaries. | **Yes** for Students, Classrooms, Accounts and Invoices. Payments already shares its view-model, so it goes first. |
| **D5** | **Parked and placeholder surfaces.** Should we delete `apps/analytics` (revivable from git) and the current portals, then build P10 inside the same dock and data-view grammar? Should Home stop linking to the missing `/student-portal/assignments`? | **Yes**, delete analytics now. Portals go when P10 boards are approved. |

### Net removable (estimates; the per-wave deltas are in §9)

| Scope | Routes | Source LOC (excluding tests) |
| --- | ---: | ---: |
| W1, needs no decision: analytics, redirects, flag-dead pages, orphans, US report card | ≈ 47 | ≈ −4,400 |
| W1, after D1/D2: Settings dedupe and the old planner | ≈ 3 | ≈ −5,200 |
| W1, after Q2/Q3: teachers page and payment gateways | ≈ 2 | ≈ −700 |
| W2, view-model extractions (logic now duplicated phone vs desktop) | 0 | ≈ −600 to −1,200 net |
| **Total** | **≈ 50–52 of 153 (≈ 33 %)** | **≈ −10,000 to −11,500** |

There is also about 1,000 LOC of tests for deleted code. The phone code stays: its 78 files and 13,502 LOC are *the* phone design. The wins come from deleting dead desktop-era routes and merging duplicated derivations, not from deleting phone views.

---

## 1. Persona × job map

Personas follow the ABAC roles and the phone personas (`S/lib/phone-persona.ts:20-26`; e2e fixture roles in `docs/testing/agent-e2e-guide.md` §Roles). Counselor, Nurse and Staff use the teacher home. VicePrincipal uses the principal home.

**Frequency key:** **D** = daily, **W** = weekly, **T** = termly or monthly, **S** = one-time setup or yearly.

| Persona | Device context (typical) | Job to be done | Freq | Where it is done today |
| --- | --- | --- | --- | --- |
| **Teacher** | Mid-range Android, standing at the front of the room, often on 4G | Take this class's attendance | D | `/academics/classrooms/$id?tab=progress&mode=attendance` (roll call) |
| | | See what's next today (period, room) and what's still owed | D | `/home` (Today: Up next, Your day) |
| | | Enter marks for an exam paper | T (bursts) | `/academics/exams/$id?tab=marks` |
| | | Look up a student in my class (contact, attendance) | W | `/academics/students`, `/academics/students/$id` |
| | | Record classwork or a topic | W | `/academics/classrooms/$id` (classwork tab) |
| **Principal / VP** | Desktop in the office, phone between meetings | Are all classes marked? Who is absent? | D | `/home`, `/academics/classrooms?tab=attendance` |
| | | Approve leave; see who's away | D | `/people/leave`, `/people` |
| | | Publish results when marks are in | T | `/academics/exams`, `/academics/exams/$id` |
| | | Admit a student or move one between sections | W (more at term start) | `/academics/students/new`, student record |
| | | Check fee collection and overdue | W | `/finance`, `/finance/accounts` |
| | | Set up the year, periods, grades and rooms | S | `/academics/setup/*` |
| | | Invite staff and fix who can't sign in | W at term start, then T | `/people/access`, `/people/staff` |
| **Org admin (TenantAdmin)** | Desktop; phone for checks | Compare schools: which needs attention | D/W | `/schools` (phone hub), `/home` |
| | | Create a school; set organization structure | S | `/settings/organization`, `/settings/organization/schools/new` |
| | | Workspace (currency, calendar, locale), branding | S | `/settings/workspace`, `/settings/branding` |
| | | Users, roles and the audit log | W/T | `/people/access`, `/people/roles`, `/settings/audit` |
| **Accountant** | A laptop at the counter, with a queue; phone at home | Take a payment from a parent at the counter | D (many times) | `/finance/payments/record` |
| | | Find a student's account and what they owe | D | `/finance/accounts`, `/finance/accounts/$id` |
| | | Reprint or send a receipt | D | `/finance/payments/$id/receipt` |
| | | See today's collections; close the day | D | `/finance/payments`, `/finance` |
| | | Bill students (monthly or term invoices) | T | `/finance/invoices/generate` |
| | | Chase overdue accounts | W | `/finance/accounts?chip=late`, `/finance/invoices?late=true` |
| | | Fee structures and discount rules | S/T | `/finance/configuration/*` |
| | | Agreements and credit notes | W/T | `/finance/agreements`, `/finance/credit-notes` |
| **Parent** | Phone, low bandwidth | See my child's attendance and results; pay fees | W | `/parent-portal/*` (P10 replaces these) |
| **Student** | Phone | See today, results and attendance | D/W | `/student-portal/*` (P10 replaces these) |

**What follows for pruning:**

1. The **D** jobs for teacher and accountant are phone-first or counter-first. They must be effortless, with the same model on every viewport.
2. Principal and admin **D** jobs are *monitoring* jobs. The phone Today answers them in one screen. Desktop answers them with a StatBand slab and four widgets, which is the CEO's complaint (a).
3. **S/T** jobs (setup, billing runs, agreements, the year planner) may stay richer on desktop, with a link or a read-only view on phone. That is a valid viewport stance, not clutter.

---

## 2. Route inventory and classification

### 2.1 Legend

**Bucket**

- **CORE** = DAILY CORE.
- **SETUP** = PERIODIC SETUP / BULK.
- **KILL** = MERGE / KILL (CLUTTER). The target or action is named in the row.

**Viewport stance**

- **Same** = same everywhere.
- **R+1** = phone: read plus one primary action; desktop: full.
- **Desk** = desktop-first; phone gets a link or a read-only view.

**Nav entries**

- **sb** = desktop sidebar (`S/config/sidebar-modules.ts`).
- **dock** = phone dock (`S/lib/phone-dock.ts`).
- **sheet** = phone account sheet.
- **menu** = desktop avatar menu (`S/components/layout/UserMenu.tsx`).
- **in** = in-page links, with a count where it matters.

**Line numbers** are router lines unless a file is named.

### 2.2 Shell router: `S/router.tsx` (66 route objects)

| Route | Renders (file) | Persona | Job | Freq | Bucket | Stance | Nav entries | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | `IndexPage`: OAuth handler, signed-out landing, or redirect to `/home` | all | Sign in / marketing | – | CORE (infra) | Same | – | 402; 381 |
| `/login`, `/forgot-password`, `/auth/callback` | `LoginPage`, `ForgotPasswordPage`, `OAuthCallbackHandler` | all | Sign in | – | CORE (infra) | Same | – | 275, 281, 459 |
| `/onboarding` | `S/pages/OnboardingPage.tsx` | admin | First-run setup | S | SETUP | Same | redirect from `_protected` (242) | 471 |
| `/about`, `/contact`, `/privacy`, `/terms`, `/security`, `/legal/accessibility` | `components/landing/pages/*`. Accessibility is a stub (449-451) | public | Marketing / legal | – | SETUP (public) | Same | landing | 419-455 |
| `/home` | `S/pages/HomePage.tsx`. **Phone:** `PhoneToday` → `PortraitToday` (upright) or `SchoolToday`/`TeacherToday`/`AccountantToday` (landscape). **Desktop:** `AdminCommandCenter` (admin, principal, **accountant**), `TeacherDashboard`, `StudentDashboard`, or parent `QuickActionsWidget` (HomePage.tsx:62-94) | all | Today: what needs me | D | CORE | Same (D3) | sb Home button, dock Today, every module `backTo` | 547 |
| `/schools` | `S/pages/SchoolsPage.tsx`. Phone: `SchoolsHub` (≥2 schools) or `OneSchool`. **Desktop redirects to `/settings/organization`** (SchoolsPage.tsx:29) | admin | Compare schools | D/W | CORE (phone) | R+1 → desktop needs its own (§7.1) | 1: `TodayHeader.tsx:57` (landscape only). The account-sheet school row promised by `phone-persona.ts:63` is **not implemented** (`PhoneAccountSheet.tsx:178-204`) | 553 |
| `/dev/design-system` | `S/pages/dev/design-system.tsx` (633 LOC). Prod renders "unavailable" (190-198) | dev | – | – | **KILL** → register only when `import.meta.env.DEV`, as auth-debug already does (686) | – | 0 | 559-563 |
| `/settings` | `SettingsPage.tsx`. Phone: `PhoneSettingsRoot`. Desktop: redirect to `/settings/account` (SettingsPage.tsx:21). Legacy `?tab=` map of 15 keys (570-598) | all | Settings root | T | SETUP | Same | sb (×3 home modules: 187, 238, 309), menu "All settings" (UserMenu.tsx:91), sheet "All settings" (PhoneAccountSheet.tsx:240-244), `navigateApp('/settings')` in People/FinanceLayout | 588 |
| `/settings/` (index) | `() => null` (the parent decides) | – | – | – | SETUP | – | – | 601-605 |
| `/settings/account` | `pages/settings/account.tsx` | all | Profile | T | SETUP | Same | sb 347, menu 85, sheet "You" | 607 |
| `/settings/preferences` | `pages/settings/preferences.tsx` (Phone/Desktop) | all | Language, dates, notifications | T | SETUP | Same | sb 354, sheet "You" | 613 |
| `/settings/security` | `pages/settings/security.tsx` | all | Password, 2-step | T | SETUP | Same | sb 361, menu 88, sheet "You", `account.tsx:103`, Home signal `useAccessSignals.ts:60` | 621 |
| `/settings/notifications`, `/settings/general` | – (redirect to `/settings/preferences`) | – | – | – | **KILL** (redirect past sunset) | – | 0 inbound | 627, 635 |
| `/settings/workspace` | `pages/settings/workspace.tsx` | admin | Currency, calendar, locale | S | SETUP | Desk (phone has PickerSheets) | sb 412, `SchoolWizard.tsx:258` | 643 |
| `/settings/access`, `/settings/roles`, `/settings/school/grades`, `/settings/school/rooms` | – (`MOVED_FROM_SETTINGS`; "remove these after the next release", 649-651) | – | – | – | **KILL** (sunset passed) | – | 0 inbound in code | 652-667 |
| `/settings/audit` | `pages/settings/audit.tsx` | admin, principal | Activity log | W/T | SETUP | Desk | sb 443, AreaCard `overview.tsx:329`, `PhoneSchoolOverview.tsx:291` | 669 |
| `/settings/security-policies` | – (redirect to `/people/roles` or `/people/access`) | – | – | – | **KILL** | – | 0 inbound | 677 |
| `/settings/auth-debug` | DEV-only page. Prod redirects to `/settings` (692) | dev | – | – | SETUP (dev tool, already gated) | – | sb in DEV only (422-433) | 688 |
| `/settings/branding` | `pages/settings/branding.tsx` | admin | Logo, colours | S | SETUP | Desk | sb 398, AreaCard `overview.tsx:326` | 709 |
| `/settings/organization` | `pages/settings/organization.tsx` (Phone/Desktop) | admin | Organization structure, add school | S | SETUP | Desk | sb 419, `SchoolSwitcher.tsx:138`, `/schools` desktop redirect, +10 in-page | 715 |
| `/settings/organization/$orgType/$orgId` | `pages/settings/education-org-detail.tsx` (588 LOC). Same `SEASetupForm`/`LEAForm` as the organization page (36-38 vs organization.tsx:253, 260) | admin | Edit a district | S | **KILL** → merge into `/settings/organization` as a Sheet or Drawer | – | **0** (only a self-link, `education-org-detail.tsx:337`) | 721 |
| `/settings/school` | `pages/settings/school/overview.tsx` / `PhoneSchoolOverview.tsx` | admin, principal | School profile, readiness | T | SETUP | Same | sb 374, `OneSchool.tsx:42,60`, breadcrumb | 728 |
| `/settings/school/about` | Desktop: `pages/settings/tabs/ConfigurationTab.tsx`. Phone: `PhoneSchoolAbout` (name only) | admin | Edit identity and contact | S | SETUP | Desk (phone renames only, "open on a larger screen", PhoneSchoolAbout.tsx:270) | in: overview.tsx:305, PhoneSchoolOverview.tsx:274, legacy-link.tsx:18 | 729 |
| `/settings/school/year` | `pages/academics-setup/year/legacy-redirect.tsx`. With `calendarHomes:'all'` it sends to `/academics/setup/year` or `/periods`, unless the old-planner hatch is set | admin, principal | – | – | **KILL** as a nav entry (D1); the old planner is deleted under D2 | – | sb 382, overview.tsx ×4, PhoneSchoolOverview.tsx ×5, useGettingStarted.ts:135, legacy-link.tsx:19, hatches ×2 | 730 |
| `/settings/school/attendance` | `pages/settings/school/attendance.tsx` (policy radio + `StaffAttendanceSetting`) | admin, principal | Attendance policy | S | SETUP | Same (fix the missing phone title, §10) | sb 390, overview.tsx:320, PhoneSchoolOverview.tsx:287, People via the **legacy** URL (`P/routes/attendance.tsx:123`, `PhoneAttendance.tsx:125`, `PortraitAttendance.tsx:93`) | 738 |
| `/settings/organization/schools/$schoolId` | `legacy-link.tsx`: switch school, then the tab's page | – | – | – | **KILL** after repointing People's 3 links to `/settings/school/attendance` | – | People ×3 (above) | 741 |
| `/settings/organization/schools` | – (redirect to `/settings/school`) | – | – | – | **KILL** | – | 0 | 751 |
| `/settings/organization/schools/new` | `school-create.tsx` → `SchoolWizard` | admin | Create a school | S | SETUP | Desk | `SchoolSwitcher.tsx:125,165`, organization.tsx:104, PhoneOrganization.tsx:158, SchoolsHub.tsx:203, OneSchool.tsx:68, useGettingStarted.ts:106 | 760 |
| `/academics/setup/grades` | `pages/academics/grades.tsx` | principal | Grade levels | S | SETUP | Same | sb 547, sheet, AreaCard overview.tsx:312, PhoneSchoolOverview.tsx:280, TodayDeck.tsx:69 | 832 |
| `/academics/setup/rooms` | `pages/academics/rooms.tsx` | principal | Rooms and departments | S | SETUP | Same (fix the squeezed Drawer/Modal, §10) | sb 555, sheet, AreaCard overview.tsx:318, PhoneSchoolOverview.tsx:283 | 833 |
| `/academics/setup/year` | `pages/academics-setup/year/index.tsx` (Phone/DesktopPlanner) | principal | The year at a glance (read-only today) | T | SETUP | Same | sb 530, sheet, TodayDeck.tsx:62, + Settings duplicate | 834 |
| `/academics/setup/periods` | `pages/academics-setup/periods/index.tsx` (Phone/Desktop) | principal | Periods and bells (read-only today) | S | SETUP | Same | sb 539, sheet, ClassroomFormPage.tsx:962 | 840 |
| `/people/access` | `pages/people/access.tsx` | admin | Users, invite, fix sign-in | W/T | SETUP | Desk → R+1 (phone defaults to a table, §10) | sb 661, sheet, AccessPulse.tsx:31, useAccessSignals.ts:49 (Home), RoleCard.tsx:85, useGettingStarted.ts:145 | 846 |
| `/people/roles` | `pages/people/roles.tsx` | admin | Understand roles | T | SETUP | Same | sb 668, sheet | 852 |
| `/academics/$` | `AcademicsModule` (§2.3) | staff | – | – | – | – | – | 867 |
| `/academics/calendar` | `AcademicsCalendar`: `<Navigate to="/calendar">` while `calendarHomes` is on, and it is `'all'` | – | – | – | **KILL** (flag-dead branch) together with the remote's `/calendar` | – | `A/.../AttendanceTab.tsx:211` (repoint to `/calendar`) | 879 |
| `/calendar` | `pages/calendar/CalendarRoute.tsx` → `pages/calendar/index.tsx` | all staff | School calendar | W | CORE (read), SETUP (edit) | R+1 | sb **×2** (home 177, academics 514), Today "Coming up" | 887 |
| `/finance/$` | `FinanceModule` (§2.4). An upright-phone accountant on `/finance` goes to `/home` (902-903) | – | – | – | – | – | – | 913 |
| `/people/new` | – (redirect to `/academics/students/new`) | – | – | – | **KILL** | – | **0** | 924 |
| `/people/$` | `PeopleModule` (§2.5) | – | – | – | – | – | – | 934 |
| `/analytics/$` | `AnalyticsParked` ("Analytics is coming soon", 141-157) | – | – | – | **KILL** with `apps/analytics` (D5). The splat can redirect to `/home` | – | 0. Hidden `analyticsModule` config remains (sidebar-modules.ts:680-706, 964) | 947 |
| `/payments/callback` | `pages/payments/callback.tsx` | parent | Online-payment return | D (parent) | CORE (infra) | Same | gateway return URL | 1090 |
| `/student-portal` (+ `/`, `/grades`, `/attendance`, `/schedule`) | `pages/student-portal/*` | student | Today, results, attendance | D/W | CORE → **replace** under P10 (D5) | Same | sb `home-student` 209-228 **and** `student-portal` 723-742 (duplicate) | 1009-1041 |
| `/parent-portal` (+ `/`, `/grades`, `/attendance`, `/schedule`, `/fees`) | `pages/parent-portal/*` | parent | Child progress, fees | W | CORE → **replace** under P10 (D5) | Same | sb `home-parent` 266-299 **and** `parent-portal` 762-795 (duplicate) | 1044-1083 |

Also counted: the root route (266) and the pathless `_public` (412) and `_protected` (509) layouts.

### 2.3 Academics router: `A/router.tsx` (40 routes, basepath `/academics`)

| Route | Renders (file; phone ↔ desktop) | Persona | Job | Freq | Bucket | Stance | Nav entries | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/academics` | `routes/overview.tsx:13-19`: `PortraitOverview` (upright), `PhoneOverview` (landscape), `OverviewToday` (desktop) | principal, admin | Module overview | D | CORE | R+1 | sb 156/469, dock L1, SchoolsHub.tsx:97,126, setup back links | 81 |
| `/academics/students` | `routes/students/index.tsx:49-61`. Phone: `PhoneStudents`/`TeacherStudents`/`PhoneFamilies`/`PhoneEnrollments`. Desktop: `StudentsPage` tabs | all staff | Find a student; families; enrolments | D | CORE | Same (data-view contract) | sb 477, dock, +8 in | 89 |
| `/academics/students/new` | `components/school/students/AddStudentPage.tsx` (no phone branch) | principal | Admit a student | W | SETUP | Desk (phone gets `AdmitSheet` for pending students) | in ×6 incl. `/people/new` redirect | 96 |
| `/academics/students/import` | `ImportStudentsPage` | principal | Bulk import | S/T | SETUP | Desk | in ×1 (`students/index.tsx:88`) | 106 |
| `/academics/students/reports` | `StudentReportsPage` | principal | IEMIS / official returns | T | SETUP | Desk | in ×1, desktop only (`students/index.tsx:92`) | 112 |
| `/academics/students/enrollment` | `routes/enrollment/index.tsx`: `<Navigate>` only. Its comment claims an MF expose that `package.json` does not define | – | – | – | **KILL** | – | **0** | 118 |
| `/academics/students/$studentId` | `routes/students/$studentId.tsx`. Phone: `PhoneStudent`/`PhoneStudentSection`/`PhoneResults` (340-363). Desktop: `ProfileHeader` + tabs (377, 420) | all staff | Student record | D | CORE | R+1 | in ×many (incl. finance ×4) | 134 |
| `/academics/teachers` | `routes/teachers/index.tsx` + `TeacherTable`/`TeacherDetailDrawer` (586 LOC). The only `useServerSearch` and `FilterSelect` consumer | – | – | – | **KILL** (staff directory is `/people/staff`) | – | **0** (only `useRecentlyVisited.ts:77` title map) | 177 |
| `/academics/calendar` | `routes/calendar/index.tsx` (564 LOC: set current year, advance status). Shadowed by the shell's static route | – | – | – | **KILL** (flag-dead). Check that set-current and advance-status exist in `/academics/setup/year` first; they do not yet (read-only), so this folds into D2 | – | shadowed | 184 |
| `/academics/classrooms` (layout) | `<Outlet/>` | – | – | – | – | – | – | 195 |
| `/academics/classrooms/` | `routes/classrooms/index.tsx:57-67`. Phone: `PhoneClassrooms`, attendance → `PhoneAttendanceBoard`/`PhoneMonthlyReport`. Desktop: `ClassroomsTab`/`GradebookTab`/`PoliciesTab`/`DesktopAttendanceTab`. Phone gradebook/policies fall through to desktop | teacher, principal | Classes; today's attendance board | D | CORE | Same | sb 486, dock, +10 in | 202 |
| `/academics/classrooms/create` | `ClassroomFormPage mode=create` | principal | New section | S/T | SETUP | Desk | in ×5 | 210 |
| `/academics/classrooms/report-card` | `routes/grades/report-card.tsx`. **US A–F/GPA** (34-46, 83-91), wrong for PABSON | – | – | – | **KILL** (result cards live under exams `ResultCardsTab`). See open question Q4 | – | in ×1, desktop only (`StudentPanel.tsx:357`) | 217 |
| `/academics/classrooms/$sectionId` | `routes/classrooms/$sectionId.tsx`. Phone: `PhoneClassroom` → `PushedClassroom`. Desktop: tabs. `?mode=` → roll call (`PhoneRollCall`/`DesktopRollCall`), marks, roster | teacher | Class home; take attendance | D | CORE | Same | in ×many, Today deck | 224 |
| `/academics/classrooms/$sectionId/edit` | `ClassroomFormPage` | principal | Edit section | T | SETUP | Desk | in ×5 | 233 |
| `/academics/exams` | `routes/exams/index.tsx:8-10`: `PhoneExams` / `ExamsPage` | principal, teacher | Exams by stage | W/T | CORE | Same | sb 505, dock, +4 in | 324 |
| `/academics/exams/new`, `/academics/exams/$examId/edit` | `ExamFormPage` | principal | Schedule an exam | T | SETUP | Desk | in | 333, 340 |
| `/academics/exams/$examId` | `ExamDetailPage`. Phone: `PhoneExam`, marks → `PhoneMarkEntry`. Desktop: `ExamHero` + tabs | teacher, principal | Enter marks; publish | T (bursts) | CORE | Same (marks); Desk (subjects, cards) | in | 346 |
| `/academics/curriculum` | `routes/curriculum/index.tsx:37-41`: `PhoneCurriculum` (portrait) / `CurriculumTabs` | principal | Courses, grade map, standards | T | SETUP | Desk (phone: courses read) | sb 495, PortraitOverview.tsx:146 | 399 |
| `/academics/curriculum/$courseId` | `CourseDetailW4Page` (`acadCourseDetail:'all'`). `legacy/CourseDetailPage.tsx` (763 LOC) is dead | principal | Course detail | T | SETUP (+ **KILL** the legacy file) | Desk | in | 407 |
| `/academics/curriculum/create`, `/$courseId/edit` | `CourseFormPage` | principal | Add course | S | SETUP | Desk | in | 421, 428 |
| **17 legacy redirects:** `/students/profiles`, `/students/import/iemis`, `/reports/government`, `/scheduling`, `/scheduling/$sectionId`, `/grades`, `/attendance`, `/attendance/dashboard`, `/schedules`, `/timetables`, `/gradebooks`, `/assessments`, `/grade-levels`, `/courses`, `/standards`, `/sections/$sectionId/roster`, `/rostering` | `beforeLoad` redirect; 14 also declare `component: () => null` | – | – | – | **KILL**. Only `/gradebooks` is still linked (`S/components/home/QuickActionsWidget.tsx:95,123`; `useRecentlyVisited.ts:79,218` mock list); repoint first | – | 0 (16 of 17) | 150-389 |

### 2.4 Finance router: `F/router.tsx` (30 routes, basepath `/finance`)

| Route | Renders (phone ↔ desktop) | Persona | Job | Freq | Bucket | Stance | Nav entries | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/finance` | `routes/overview.tsx:46-51`: `PortraitOverview` / `PhoneOverview` / `DesktopOverview` | principal, accountant | Money at a glance | D/W | CORE | R+1 | sb 170/573, dock, TodayDeck.tsx:156, +4 | 58 |
| `/finance/invoices` | `PhoneInvoices` / `DesktopInvoices` | accountant | Find invoices | D | CORE | Same | sb 580, dock, +10 in | 68 |
| `/finance/invoices/$invoiceId` | `InvoiceDetailPage` (always `MobilePageFrame`, :169) | accountant | Invoice record | D | CORE | R+1 | in ×~20 | 77 |
| `/finance/invoices/generate` | `BillStudentsPage` | accountant | Bill students | T | SETUP | Desk | in ×7 | 90 |
| `/finance/invoices/repeats` | `RepeatsPage` | accountant | Repeating bills | T | SETUP | Desk | in ×3 | 104 |
| `/finance/payments` | `PhonePayments` / `DesktopPayments` | accountant | Today's collections | D | CORE | Same | sb 582, dock L1 (accountant), +6 | 119 |
| `/finance/payments/record` | `PhoneCounter` / `TakePaymentPage`, both on `useTakePayment` | accountant | **Take a payment** | D | CORE | Same | in ×14, Today card | 127 |
| `/finance/payments/$paymentId/receipt` | `FinanceReceiptPage` (`PhoneReceipt` at :213) | accountant | Receipt | D | CORE | Same | in ×12 | 150 |
| `/finance/accounts` | `PhoneAccounts` / `DesktopStudentAccounts` | accountant | Find who owes | D | CORE | Same | sb 581, dock L1 (accountant), Today | 163 |
| `/finance/accounts/$studentId` | `PhoneAccount` / `DesktopStudentAccount` | accountant | Student account | D | CORE | R+1 | in ×~15 | 173 |
| `/finance/agreements`, `/create`, `/$agreementId`, `/$agreementId/change` | `AgreementsListPage`, `NewAgreement`, `AgreementDetailPage`, `ChangeTermsPage` | accountant | Payment plans | W/T | SETUP | Desk | sb 583, in | 185-213 |
| `/finance/credit-notes`, `/new` | `CreditNotesPage`, `CreditNoteFormPage` | accountant | Credits | W/T | SETUP | Desk | sb 584, in | 220, 227 |
| `/finance/configuration/fee-structures` (+ `/new`, `/$feeId/edit`, `/$feeId/price`) | `FeeStructuresPage` in `SetupFrame` (pushed `MobilePageFrame` on an upright phone); forms full page | accountant, principal | Fee setup | S/T | SETUP | Desk | sb 591, sheet, useGettingStarted.ts:154, in | 235-254 |
| `/finance/configuration/discount-rules` (+ `/new`, `/$ruleId/edit`) | `DiscountRulesPage` in `SetupFrame`; forms | accountant | Discount setup | S/T | SETUP | Desk | sb 592, sheet | 261-274 |
| `/finance/configuration/payment-gateways` | `routes/configuration/payment-gateways.tsx` (114 LOC) | admin | Online payment gateway | S | **KILL or LINK** (Q2): orphan | Desk | **0** (only `nav.json:85,189` and tests) | 281 |
| **6 redirects:** `/invoices/bulk-generate`, `/dashboard`, `/billing`, `/billing/invoices`, `/billing/payments`, `/billing/accounts` | `beforeLoad` redirect | – | – | – | **KILL**. Repoint the shell first: `AdminCommandCenter.tsx:424`, `useHomeData.ts:264`, `RecentActivityFeed.tsx:110-111` link `/finance/billing`; `useRecentlyVisited.ts:81-85,204` lists `/finance/billing*`, `/finance/dashboard`, `/finance/ledger` (no route) | – | shell ×3 | 112-320 |

### 2.5 People router: `P/router.tsx` (7 routes, basepath `/people`)

| Route | Renders (phone ↔ desktop) | Persona | Job | Freq | Bucket | Stance | Nav entries | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/people` | `routes/overview.tsx:379-383`: `PortraitPeople` / `PhonePeople` / `DesktopOverview` | principal, admin | Who's in, away, can't sign in | D | CORE | R+1 | sb 163/616, dock, TodayDeck.tsx:165 | 38 |
| `/people/staff` | `PhoneStaff` / `DesktopStaff` | principal, admin | Staff directory | W | CORE | Same | sb 624, dock | 45 |
| `/people/staff/new`, `/people/staff/$staffId/edit` | `StaffFormPage` | admin | Add or edit staff | T | SETUP | Desk | in | 53, 68 |
| `/people/staff/$staffId` | `PhonePerson`/`PhoneSignIn`/`PhonePersonRecord` ↔ `DesktopStaffDetail` (detail.tsx:1347-1355) | principal | Staff record | W | CORE | R+1 | in | 60 |
| `/people/leave` | `PhoneLeave`/`PhoneRecordLeave` ↔ `DesktopLeave` | principal | Approve or record leave | D | CORE | Same | sb 633, dock | 76 |
| `/people/attendance` | `PortraitAttendance`/`PhoneAttendance` ↔ `DesktopAttendance` | principal, office | Staff register | D | CORE | Same | sb 642 (`requiresSchoolFeature`), dock | 84 |

### 2.6 Analytics router: `apps/analytics/src/router.tsx` (10 routes, all unreachable)

`/analytics`, `/dashboard`, `/comparisons`, `/custom` and `/reports` render placeholders. The overview shows hard-coded figures `'2,847'` and `'$1.2M'` (`routes/overview.tsx:24-51`), and the other pages say "Placeholder Chart Area" (`comparisons/index.tsx:139`) and "Placeholder Builder Area" (`custom/index.tsx:164`). `/enrollment`, `/attendance`, `/performance`, `/finance` and `/dashboards` render `null`.

**None can load in production:**

- The shell's `LOADERS` lists only academics, people and finance (`S/lib/app-modules.ts:5-9`).
- `apps/shell/package.json` has no `@edforge/analytics` dependency.
- `/analytics/$` renders the parked placeholder (`S/router.tsx:947`).

**Bucket: KILL** the whole app (2,122 LOC plus 135 test LOC). It can be revived from git, as `docs/deferred/parked-mfes.md` already records for three other prototype apps. That doc's wording ("Module Federation remote unregistered") is stale since #751.

### 2.7 Totals

| Router | Route defs | Redirect-only | Null / placeholder | Bucket KILL |
| --- | ---: | ---: | ---: | ---: |
| shell | 66 | 9 | 2 (`/settings/` index, `/analytics/$`) | 17 |
| academics | 40 | 17 | 0 | 21 |
| finance | 30 | 6 | 0 | 6 (+1 if gateways are killed) |
| people | 7 | 0 | 0 | 0 |
| analytics | 10 | 0 | 5 null + 5 placeholder | 10 |
| **Total** | **153** | **32** | **12** | **54 KILL rows; ≈ 50–52 net removable (§0)** |

**Six more routes act as redirects in production:**

- `/settings/auth-debug` (production build);
- `/academics/students/enrollment` (`<Navigate>`);
- `/academics/calendar` (flag `'all'`);
- `/settings/school/year` (flag `'all'`);
- `/settings/organization/schools/$schoolId` (legacy link);
- `/schools` on desktop.

---

## 3. Settings and the duplicate-entry link map

### 3.1 Every Settings or setup item, its one canonical home, and the action

Rule (D1): **Settings = You + organization-wide admin.** Module setup lives in its module and is *linked*, never re-hosted. HIG ST-1/ST-2 (`edforge-apple-hig-system.md` §11.11) already say this.

The **School profile** cards that link to module setup are links, not re-hosting, so they stay (with one label fix). The two duplicate *nav* entries go.

| Item | ONE canonical home | Other entry points today | Action |
| --- | --- | --- | --- |
| Your profile | `/settings/account` | sb 347; menu `UserMenu.tsx:85`; sheet "You" | Keep. On desktop the avatar menu is the account surface (§7.1), so the Settings sidebar group "You" stays as Settings' own list. That is one home per viewport, not a second home. |
| Preferences | `/settings/preferences` | sb 354; sheet "You" | Keep |
| Sign-in & security | `/settings/security` | sb 361; menu 88; Home signal; account.tsx:103 | Keep. The signal is a deep link (ST-6) |
| **School year (planner)** | **`/academics/setup/year`** | 1. sb Settings › This school › "Calendar & terms" (`sidebar-modules.ts:379-386`) → redirect<br>2. sb Academics › Setup (530)<br>3. phone sheet `school-setup` (868)<br>4. Settings School-profile cards (`overview.tsx:150,187,195,238`; `PhoneSchoolOverview.tsx:119-226`, 5 links to the *old* URL)<br>5. Getting-started (`useGettingStarted.ts:135`, old URL)<br>6. landscape Settings root (`PhoneSettingsRoot.tsx:35-39,107`)<br>7. Today deck (`TodayDeck.tsx:62`) | **Remove** the Settings "Calendar & terms" item. **Repoint** the 4+5+1 links from `/settings/school/year` to `/academics/setup/year`. Keep 2, 3 and 7. Also fixes a permission mismatch: the item needs `view settings:school`, but the destination needs `edit scheduling` (`year/index.tsx:36,40`) |
| Old year wizard (writes: terms, holidays, school day, bells) | **none after D2** (writes move into `/academics/setup/year` and `/periods`) | `/settings/school/year` with the hatch; "Open/Edit in the old planner" (`DesktopPlanner.tsx:68`, `PhonePlanner.tsx:207`, `DesktopPeriods.tsx:30`, `PhonePeriods.tsx:46-47`) | **Merge then delete** (W1-F): 2,823 + 1,246 + 1,037 LOC (`S/pages/settings/school/year/*`, `S/components/settings/academic-setup/*`, `S/components/settings/bell-schedule/*`, `RebuildCalendarCard`, `BlocksPanel`, `BlockDrawer`, all imported only by the old planner, verified by grep). Also fix the two hatch labels ("Open in…" vs "Edit in…") meanwhile |
| Academic-year status (set current, advance) | `/academics/setup/year` (after D2) | remote `/academics/calendar` CalendarModule (`A/routes/calendar/index.tsx`, 564 LOC, shadowed) | Kill the remote page in the same PR as D2 |
| Periods and bells | `/academics/setup/periods` | old planner `SchoolDayStep` (writes) | As above |
| Grades and classes | `/academics/setup/grades` | sb 547; sheet; School-profile card (`overview.tsx:312`); `SchoolWizard.tsx:194` (create-time patch); Curriculum › Grade levels tab (`GradeMapTab`, grade × subject map; a different job) | Keep the card as a link. Keep the wizard. No change |
| Rooms and departments | `/academics/setup/rooms` | sb 555; sheet; card (`overview.tsx:318`) | Keep the card as a link |
| School week (days) | `/academics/setup/year` › `SchoolWeekSheet` (`year/index.tsx:118`) | `ConfigurationTab` editor (flag-dead, `ConfigurationTab.tsx:89`; `PhoneSchoolAbout.tsx:212`); old planner `SchoolDayStep` | Delete the flag-dead editor (W1-C) |
| Attendance policy | `/settings/school/attendance` | sb 390; card overview.tsx:320; People "turn on" links via the **legacy** `/settings/organization/schools/$id?tab=attendance` (`P/routes/attendance.tsx:123`, `phone/PhoneAttendance.tsx:125`, `phone/PortraitAttendance.tsx:93`) | Keep it in Settings: it is school-wide policy that switches a People feature (ST-1). **Repoint** People's 3 links straight to `/settings/school/attendance`, then kill the legacy route. People `/people/attendance` is a *different job* (the daily register), not a duplicate |
| School profile | `/settings/school` | sb 374; `OneSchool.tsx`; breadcrumb | Keep. It is the organization-wide school identity and readiness page |
| About the school | `/settings/school/about` | cards only | Keep. Rename the desktop field "Display name" to match the phone's "Full name" (§10) |
| Branding | `/settings/branding` | sb 398; card overview.tsx:326 | Keep the card as a link |
| Activity log | `/settings/audit` | sb 443; card overview.tsx:329; PhoneSchoolOverview.tsx:291 | Keep the card as a link |
| Workspace | `/settings/workspace` | sb 412; SchoolWizard.tsx:258; onboarding `WorkspaceConfirmStep` (first-run confirm, a different moment) | Keep |
| Organization | `/settings/organization` | sb 419; SchoolSwitcher "Manage schools" (138); `/schools` desktop redirect; +10 in-page | Keep. The switcher link is the account surface (§7.1). `/schools` on desktop should become a real Schools overview (Q5), not a redirect into Settings, which repeats HIG §11.7's defect on desktop |
| District / LEA detail | `/settings/organization` (Sheet) | `/settings/organization/$orgType/$orgId` (0 inbound) | **Merge** into the organization page, then delete the route and 588 LOC |
| Fee structures, discount rules | `/finance/configuration/*` | sb Finance › Configuration; sheet `finance-setup` | Keep. Not re-hosted in Settings |
| Payment gateways | `/finance/configuration/payment-gateways` | **none** | Q2: link it from Finance › Configuration (admin only) or delete |
| Users & access, Roles | `/people/access`, `/people/roles` | sb People › Access; sheet; 4 in-page deep links | Keep. Already moved out of Settings by #711 PR-5; delete the 4 + 1 old redirects (W1-B) |
| Auth debug | DEV only | – | Keep (already gated) |

**Settings after D1** has nine rows in three groups plus Activity log:

- **You:** Your profile · Preferences · Sign-in & security.
- **This school:** School profile · Attendance policy · Branding.
- **Organization:** Workspace · Organization.

That is one fewer row than today, and every remaining row is ST-1 "general, rarely changed". The sidebar comment's "ten rows" is already wrong: there are 9 + Activity log today (`sidebar-modules.ts:327`).

### 3.2 The claim "no link ever appears twice"

`S/config/sidebar-modules.ts:328-331`, repeated in `SettingsPage.tsx:4-5`, says the claim holds. **It holds inside the Settings module only.** Across navigation homes it fails in seven places:

| # | Duplicate | Evidence | Verdict |
| --- | --- | --- | --- |
| 1 | School year: Settings › "Calendar & terms" and Academics › Setup › "School year" | 382 vs 530 (same destination while `calendarHomes:'all'`) | **Real duplicate.** Remove the Settings item (D1) |
| 2 | `/calendar` in the Home group and in the Academics group | 177 vs 514 | **Real duplicate** on desktop. Keep one: Home group, as a top-level place. Academics links to it from the overview (phone spec §6.7) |
| 3 | Profile and security in the Settings sidebar and in the avatar menu | sb 347/361 vs `UserMenu.tsx:85,88` | Acceptable as "account surface + Settings list", if desktop Settings becomes reachable *only* from the avatar menu (§7.1). Today it is also a top-level sidebar item (187) |
| 4 | Organization in the sidebar and the SchoolSwitcher | 419 vs `SchoolSwitcher.tsx:138` | Acceptable (switcher shortcut) |
| 5 | Grades, rooms, attendance, branding and audit as sidebar items *and* School-profile cards | `overview.tsx:305-329` | Acceptable: cards are links to the canonical home |
| 6 | Student and parent portal items in two sidebar modules | `home-student` 209-228 vs `student-portal` 723-742; `home-parent` 266-299 vs 762-795 | **Real duplicate.** Goes with P10 (D5) |
| 7 | Landscape Settings root keeps `school-year`; the sheet also has `academics-year` | `PhoneSettingsRoot.tsx:35-39` | Goes with #1 |

### 3.3 Phone account sheet gaps

- Admins and principals get the three setup groups but **no "You" group** (`sidebar-modules.ts:876-881`). Profile and security are reachable only via the "All settings" row (`PhoneAccountSheet.tsx:240-244`), which contradicts phone spec §6.6. Fix in W4.
- The **school row does not open the Schools hub** (`PhoneAccountSheet.tsx:178-204`), although `phone-persona.ts:63` says it should. On a phone, `/schools` is reachable only from the landscape `TodayHeader.tsx:57`. Fix in W4.

---

## 4. Top-of-page clutter audit

### 4.1 Above-the-fold census (from source; not pixel-measured)

Columns:

- **Figures** = numbers shown before the first actionable row. Month strips count about 2 figures per tile.
- **Controls** = interactive controls above the content.
- **Taps** = taps or clicks to the primary job.
- **Blocking reads** = queries fired on mount that gate the first useful paint, excluding the shell's 8 boot queries (`S/lib/shell-context.tsx:155-310`).

**Budget:** ≤ 4 blocking reads, 0 per row (HIG P6).

| Screen | Viewport | Figures | Controls | Taps | Blocking reads (and violations) | Evidence |
| --- | --- | ---: | ---: | ---: | --- | --- |
| Home admin | 1280×800 | 4 KPIs + 2 widget metrics (attendance shown **twice**) | ~4 (guide, attention pill) | – | 7 + `/users` up to 5 pages after idle | `AdminCommandCenter.tsx:211-231,350,407`; `useHomeData.ts`; `useAccessSignals.ts:36-38` |
| Home admin | 375×812 | 1 per card, 5 swipe cards | 1 | 1 (card button) | ≤ 6 (shared caches) | `PortraitToday.tsx:83-92`; `today-cards.ts:181-186` |
| Home teacher | 1280×800 | 3 KPIs; **two different "today's attendance"** (completion vs present rate) | 0 | – | **1 roster read per section** (`useDistinctStudentCount`, `TeacherDashboard.tsx:471-477`): per-row fan-out | `TeacherDashboard.tsx:64,70-76,88-118,155` |
| Home teacher | 375×812 | 1 per card | 1 | 1 | 4 | `PortraitToday.tsx:134-143` |
| Home accountant | 1280×800 | **same as admin**: no accountant view on desktop | ~4 | 2+ (via sidebar) | as admin | `HomePage.tsx:67` (administrator category) |
| Home accountant | 375×812 | 1 per card; "Take a payment" first | 1 | 1 | 3 | `PortraitToday.tsx:223-226` |
| Academics overview | 1280×800 | 0 before actions, then FactsLine 5, pipeline, trend | 3 | 2 (attendance) | 5 exam-context + 4 overview + **per-exam fan-out** (`useExamCourses.ts:45-57`, `useResultCards.ts:67-79`); `/schools/:id/staff` read and **unused** | `OverviewToday.tsx:86-135`; `useAcademicsOverviewV2.ts:125-185` |
| Academics overview | 375×812 | 4 tiles + per-grade bars | 0 | 3 | 4–6, no per-row | `PortraitOverview.tsx:108-192` |
| Students | 1280×800 | ~13 (tab counts + PulseBand) | ~25 (4 tabs, 3 links, search, select, toggle, export, ~13 grade chips, more) | 1 | drains every page of `/academics/students?limit=200`; **per-section rosters, per-family members, per-50 trends** | `StudentsTab.tsx:232-366`; `useStudentsData.ts:95-99,129,157-163`; `useStudentRates.ts:7-24` |
| Students | 375×812 | 2 rows + total | 2 (search, filter) | 1 | 4–5, limit 25, server filters | `PhoneStudents.tsx:146-190` |
| Classrooms | 1280×800 | ~8 (PulseBand) | ~26 | 1 | all sections + all courses + staff + calendar + policies + periods; **per-open-classroom** roster/grades/attendance | `ClassroomsTab.tsx:214-389`; `useClassroomsData.ts:166-177` |
| Classrooms | 375×812 | 0 (group headers) | 2 | 2 | `usePhoneClasses`, no per-row | `PhoneClassrooms.tsx:232-272` |
| Attendance board | 1280×800 | ~6 | ~11 | 1 | `useClassroomsData` fan-out + trends per 50 students | `AttendanceTab.tsx:139,186-317` |
| Attendance board | 375×812 | 1 line | 2 | 1 | 5, no per-row | `PhoneAttendanceBoard.tsx` |
| Roll call | both | counts | desktop ~14, phone 2–3 | 1 save | 5 (`useRollCall.ts:66-73`) | `TakeAttendanceStep.tsx:155-238`; `PhoneRollCall.tsx:51,258` |
| Exams | 1280×800 | ~20 (month strip, meters, flags) | ~20 | 2 (marks) | 5 context + year exams + **per-draft courses, per-ready result cards** | `ExamsBand.tsx:62-150`; `ExamsToolbar.tsx:26-58` |
| Exams | 375×812 | 0 (stage groups) | 2 | 2 | same minus staff | `PhoneExams.tsx:168-210` |
| Finance overview | 1280×800 | **~40** (month strip ×13 + Money in, Billed, Owed now ages) | 5 + 13 month buttons | 1 (Take a payment) | **9 hooks, 6 of them drain every page** (invoices up to 100 × 200 rows, payments, accounts, agreements, fees, 3 open-invoice reads) | `F/routes/overview.tsx:70-82`; `OverviewBand.tsx:61-136`; `useFinanceYear.ts:34-45` |
| Finance overview | 375×812 | 2 tiles | 1 (search) | 2 (search → account) | 3 | `F/routes/phone/PortraitOverview.tsx:88-142` |
| Take payment | 1280×800 | 1 ("N payments today") | 2 | 3 (pick payer, amount, Record) | 3, then **all `/payments` pages once a payer is picked** (`useTakePayment.ts:161`). Student search fires **per keystroke** with no debounce (`bill/WhoField.tsx:46`; `useSearchStudents`, `finance-services/hooks/usePayments.ts:952-958`) | `TakePaymentPage.tsx:36-46` |
| Take payment | 375×812 | 0 | 1 (search) | 3 | 1–2 (`limit=1` account lookup) | `useTakePayment.ts:80,159-172` |
| Invoices | 1280×800 | ~35 | 6 band + ~11 toolbar | 1 (quick look) | year invoices (all pages) + periods + fees + school | `InvoicesBand.tsx`; `InvoicesToolbar.tsx:35-92` |
| Invoices | 375×812 | 1 line | 2 | 1 (opens the **account**, not the invoice, `PhoneInvoices.tsx:186`) | 2 | `PhoneInvoices.tsx` |
| Payments | 1280×800 | ~30 | 6 + 8 | 1 | all payments pages + 2 summaries | `PaymentsBand.tsx:159-203`; `payments/index.tsx:252-280` |
| Payments | 375×812 | 1 line | 2 | 1 | 3 | `PhonePayments.tsx` |
| Accounts | 1280×800 | ~12 | ~13 | 1 | **7 reads, 5 drain every page** | `F/routes/billing/accounts/index.tsx:64-70` |
| Accounts | 375×812 | 1 line | 2 | 1 | 2, server-paged | `PhoneAccounts.tsx:69-70` |
| People overview | 1280×800 | ~10 | 3 | 1 | **all `/staff` pages + all `/academics/sections` pages + all `/users` pages** + leave + year + config + audit | `P/hooks/usePeopleData.ts:203-244` |
| People overview | 375×812 | 2 cards | 0 | 1 | roster + 2 | `PortraitPeople.tsx:66-72` |
| Staff | 1280×800 | ~8 (leads) | ~14 | 1 | roster | `staff.tsx:164-331` |
| Staff | 375×812 | 0 | 2 (search has no debounce and fires from 1 character, `PhoneStaff.tsx:164-165`) | 1 | roster | `PhoneStaff.tsx` |
| Staff attendance | 1280×800 | 5 + day strip | ~35 (one button per day) | 0 | 4 | `P/routes/attendance.tsx` |
| Access | 1280×800 | ~6 | ~6 | 1 | `/users` ×2 | `AccessPulse.tsx:76-113` |

**H4 verdict: confirmed in substance, with corrections.**

- Desktop Students, Classrooms, Exams, Invoices, Payments and the Finance overview each open with a band of 8–40 figures and 11–26 controls. The phone list does the same job with one search, one filter button, chips and 0–2 figures.
- The fold was **not measured**. Whether the first row sits below 800 px is for the annotation session (§12) to confirm on screen.
- Correction to the hypothesis: the desktop toolbars are **not** the shared `DataTable` toolbar. They are page-built `SearchPill` + `PillSelect` + page chip classes (finance `components/shared/chip-styles.ts`, people `staff.tsx:42-44`).
- **Desktop Take payment is already clean** (2 controls). The problem there is network, not layout.

### 4.2 KPI × screen matrix (H1)

**●** = figure shown; **◐** = same label, different definition.

| Figure | Home desktop | Home phone (Today) | Module overview desktop | Module overview phone | List bands (desktop) | Phone list | Dock badge |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Attendance today % | ● KPI and ● widget (`AdminCommandCenter.tsx:177,407`); teacher ◐ completion vs present (`TeacherDashboard.tsx:70-76` vs `64`) | ● admin/principal brand card | ● Academics FactsLine (`OverviewToday.tsx:104-113`) | ● per-grade bars (`PortraitOverview.tsx:150-189`; low at 88, `lib/grade-sections.ts:213`) | ● Students "Today" (`StudentsTab.tsx:232-293`), ● Attendance "At school %" (`AttendanceTab.tsx:236-285`) | – | – |
| Classes marked / not marked | – | ● "X of Y classes marked" (admin); ● "Not marked yet" (principal) | – | ● Classes tile note | ● Classrooms "taken of expected" (`ClassroomsTab.tsx:214-297`), ● Attendance "Taken" | ● group headers | ● |
| Students enrolled | ● "Enrolled this year" | – | ● FactsLine "Students" | ● tile "Students" | ● tab count + "Enrolled" (`students/index.tsx:74-79`) | ● total line | – |
| "Classes" count | ● "Active classrooms" | – | ◐ active sections (`OverviewToday.tsx:109`) | ◐ grade sections (`PortraitOverview.tsx:96`) | ◐ all of the year's sections (`classrooms/index.tsx:77-78`) | – | – |
| At-risk / low attendance | – | – | ◐ `<80`, 90 days (`OverviewToday.tsx:63`) | ◐ `<80` (`PhoneOverview.tsx:35`) | ◐ `<90`, 30 days (`packages/config/src/attendance.ts:6-7`) | – | – |
| Owed / overdue | ● "Owed now" (`AdminCommandCenter.tsx:211-231`) + Financial overview widget | ● accountant "Overdue" | ● Finance "Owed now" with ages (`OverviewBand.tsx`) | ● "Not due yet" / "Overdue" tiles; ◐ landscape uses `yearMoneyOf` | ● Invoices "Late, whole school"; ● Accounts "Owed now" | ● Accounts header | – |
| Overdue age buckets | – | – | ◐ `ageBuckets` (`F/lib/finance/accounts.ts:29-44`) | ◐ `owedByAge` (`F/lib/finance/summary.ts:106-117`); ◐ Needs-you >30 (`needs-you.ts:104`) vs >60 (`year-money.ts:22`) | ● | – | – |
| Collected today | – | ● admin "Fees today"; ● accountant "Collected today" | ● "Money in · period" | ● landscape Today line | ● Payments "Cash in the drawer, today" | – | – |
| Staff who can't sign in | ● via signal (`useAccessSignals.ts`) | ● admin "Staff sign-ins" card | ● People "Logins" | ● Needs you, first row | ● Staff "Logins" / To do; ● Access pulse | ● PhoneStaff group | ● |
| ◐ "can't sign in" definition | – | – | ◐ `roster.ts:261` | ◐ `list-filters.ts:28` (none, invited, disabled) | – | ◐ `badges.ts:8` (none, invited) | – |
| Results to publish | – | ● "Exams" card | ● to-do, pipeline | ● tile "Exams" | ● Exams flags "ready" | ● "Ready to publish" group | – |
| Staff in today / away | – | card defined but **never fed** (`PortraitToday.tsx:103-108`) | ● "working today" | ● "In today" ◐ denominators differ (`PortraitPeople` via `attendance.ts:66-69` vs `PhonePeople.tsx:42-46`) | ● Staff "Working today" | – | – |

**H1 verdict: confirmed.**

- On desktop, Home repeats Enrolled, Today's attendance and Owed now from the module overviews and list bands, and shows attendance twice on the same screen.
- "Staff who can't sign in" and "results to publish" repeat across Home (phone, and desktop via the signal), the module overview *and* the list band.
- **Worse than the hypothesis:** five figures carry the same label with different definitions (◐). So the same school can show two different "today's attendance" or "can't sign in" numbers depending on viewport and screen.

### 4.3 The rule

1. **One home per figure.**
   - **Home (Today)** holds the *one* decision metric per module that a persona must act on today, as the phone deck does. Examples: classes not marked, collected today, staff who can't sign in, results ready.
   - **The module overview** holds that module's breakdown: attendance by grade, ages of overdue, the exam pipeline.
   - **List pages hold no KPI band.** A list may show *one* summary line ("₹ X owed by N accounts"), which opens a summary sheet or disclosure with the rest.
2. **Decision metric, then action, then the rest.** Each figure comes with its verb ("4 classes not marked · See who"). A figure with no action is secondary and goes behind disclosure.
3. **One definition.** Every figure in the ◐ rows gets a single function in `packages/config` (thresholds) or the module's `lib/` (derivations), used by both layouts (W2).
4. **Desktop may show more, not different.** At ≥1024 px, the module overview may lay the phone groups out in a grid and show charts inline. It never introduces a second number for the same label.

---

## 5. Shared-logic check (H2)

**H2 verdict: confirmed, with a good pattern to copy.** Desktop Take payment, as the brief suggested, is the model. It is verified with one defect.

### 5.1 Good: one view-model, two layouts (keep and copy)

| Screen | Shared hook / builder | Evidence |
| --- | --- | --- |
| Take payment | `useTakePayment` (+ `pay-model`'s `allocate`, `owedLines`, `receiptPlan`) feeds both | `TakePaymentPage.tsx:24,38`; `PhoneCounter.tsx:35,49`; `useTakePayment.ts:34`. **Defect:** totals diverge. Phone `owedAll` counts duplicate lines (`PhoneCounter.tsx:57`); desktop excludes them (`TakePaymentPage.tsx:46`). Late totals exist only on phone (58-60) |
| Roll call | `useRollCall` | `TakeAttendanceStep.tsx:57-58` |
| Mark entry | `useMarkSheet` | `MarksTab.tsx:52-57` |
| Exam detail | `useExamDetail` + abilities | `ExamDetailPage.tsx:38-44,68-69` |
| Exams list | `buildExamsView` | `PhoneExams.tsx:81-91` / `ExamsPage.tsx:67-70` |
| Payments list | `useSchoolPaymentHistory` + `buildPaymentsView` + `paymentTwins` | `PhonePayments.tsx:87,99,102` / `payments/index.tsx:73,92,100` |
| Receipt, student account | `usePaymentReceipt`; `owedItems(openInvoicesOf(), previousBalanceOf())` | `receipt.tsx:68,213`; `PhoneAccount.tsx:56` / `$studentId.tsx:245-247` |
| Classroom people/progress, monthly report | `usePeopleData`, `useProgressData`, `groupByGrade` | `PeopleTab.tsx:53,169`; `ProgressTab.tsx:69,332`; `lib/school/monthly-report.ts:65` |

### 5.2 Duplicated derivations (both sides cited)

| # | Figure / logic | Phone side | Desktop side | Effect |
| --- | --- | --- | --- | --- |
| 1 | Classroom "taken today" | `usePhoneClasses.ts:124`; `PhoneClassrooms.tsx:212-216`; `PhoneAttendanceBoard.tsx:107`; `PhoneClassroom.tsx:93-98` | `classroomToday` (`A/lib/school/attendance.ts:18-28`); `useClassroomGlance.ts:166` | Three rules. A class can be "Taken" on one screen and "In progress" on another |
| 2 | Recorded count / fallback | `usePhoneClasses.ts:122`; `PhoneOverview.tsx:192` (`?? present+absent+late+excused`) | `useClassroomsData.ts:194-196`; `OverviewToday.tsx:60` (`?? 0`); `useStudentsData.ts:123` (`?? present+absent+excused`) | Three fallbacks |
| 3 | School day / "meets today" | `usePhoneClasses.ts:96-97,107-109`; `PhoneAttendanceBoard.tsx:87-88` | `useClassroomsData.ts:134-145,199` | Three sources of truth |
| 4 | Grade grouping of classes | `PhoneAttendanceBoard.tsx:112-118`, `PhoneClassrooms.tsx:199-203` | `groupTiles` (`AttendanceTab.tsx:158`) | Same algorithm twice, plus a variant |
| 5 | Classroom title | `usePhoneClasses.ts:114`; `PhoneAttendanceBoard.tsx:102` | `useClassroomsData.ts:204` | Expression written 3× |
| 6 | Student list grouping, filter, default status | `PhoneStudents.tsx:88-92,115-124` (server filters; default active) | `StudentsTab.tsx:119,142,145` (client `filterStudents`; default active + pending) | **Different default lists** |
| 7 | Enrolment stage counts, pending | `PhoneEnrollments.tsx:42,49-51` | `stageCounts` (`lib/school/enrollments.ts:83-87`); `EnrollmentsTab.tsx:100` | Different pending source |
| 8 | Exam list buckets (`draftIds`, `readyIds`) | `PhoneExams.tsx:74-78` | `ExamsPage.tsx:60-64`; `OverviewToday.tsx:44-48` | Copied 3× |
| 9 | Roll-call search, sort, unmarked | `PhoneRollCall.tsx:82-86,112-115` | `filterRoll`/`sortRoll` (`lib/progress-steps.ts:100-122`); `TakeAttendanceStep.tsx:71-79` vs `useRollCall.ts:142` | Phone search also matches roll number; desktop does not |
| 10 | At-risk thresholds | `PhoneOverview.tsx:35` (`<80`) | `OverviewToday.tsx:63` (`<80`), Students `<90` (`packages/config/src/attendance.ts:6-7`), grade bar 88 (`lib/grade-sections.ts:213`) | Three thresholds |
| 11 | Finance overdue ages | `owedByAge` (`F/lib/finance/summary.ts:106-117`); `yearMoneyOf` (`finance-services/utils/year-money.ts:19-30`) | `ageBuckets` (`F/lib/finance/accounts.ts:29-44`) | Two bucketers. The Needs-you threshold is >30 on portrait (`needs-you.ts:104`) and >60 on landscape (`year-money.ts:22`) |
| 12 | Finance overview data source | server summaries (`PortraitOverview.tsx:88-92`) | full client reads (`F/routes/overview.tsx:70-82`) | The same "Owed now" can differ in timing and scope |
| 13 | Invoices view inputs | `NO_FEES` (`PhoneInvoices.tsx:54,82`); status rewrite (`F/lib/phone-list-filters.ts:159-166`) | `onceFees` (`DesktopInvoices` :99-103,120); `invoice-view.ts:116-120` | Phone cannot flag duplicate one-off fees |
| 14 | Accounts list | `useStudentAccountsInfinite` + `accountGroups`; grade order `phone-list-filters.ts:226-233` | `useSchoolStudentAccounts` (full read) + `buildAccountsView`; `generate-invoice/selection.ts:94-99` | Two hooks, two grade sorts |
| 15 | Optional fees | `PhoneOptionalFees.tsx:35,47` | `AccountOptionalFees.tsx:41,43` | Filters repeated |
| 16 | "Can't sign in" | `P/lib/people/list-filters.ts:28`; `P/routes/phone/badges.ts:8` | `P/lib/people/roster.ts:261` | Three definitions; one drops `disabled` |
| 17 | Staff "in today" | `PhonePeople.tsx:42-46` (denominator = entries marked) | `attendance.ts:66-69` (denominator = register lines) used by `PortraitPeople` | Two phone layouts disagree |
| 18 | Staff attendance save + 409 | `PhoneAttendance.tsx:95-102` | `P/routes/attendance.tsx:90-95` | Duplicated write logic |
| 19 | Leave window merge; create-then-approve; decision loop | `PhoneLeave.tsx:63-74`; `PhoneRecordLeave.tsx:73-80`; `LeaveDecisionSheet.tsx:52-53` | `leave.tsx:70-93,151-158`; `LeaveQuickLook.tsx:64-65` (verbatim) | Duplicated |
| 20 | Staff row lookup; held/addable roles | `person.ts:17`; `PhoneSignIn.tsx:77` | `detail.tsx:1190-1191`; `SchoolRolesCard.tsx:46-48` | The phone copy omits `leaves` |

**What to do:** one view-model hook or pure builder per screen, named after the screen, returning the figures *and* the filtered rows. Both layouts import it. The model to copy is `useTakePayment`/`pay-model`, with `PhoneCounter`'s total fixed. Waves W2-A to W2-E list the files (§9).

---

## 6. Assets to keep and extend

### 6.1 Desktop assets to carry DOWN (to tablet and phone)

| Asset | Where it lives | Carry down how |
| --- | --- | --- |
| Full-page create/edit with a summary rail | `ClassroomFormPage` (`GuidedFormLayout` + `SummaryRail`), `ExamFormPage`, `CourseFormPage`, `AddStudentPage`, `FeeFormPage`, `StaffFormPage` | Keep as full pages on every viewport. A pushed screen *is* a full page. On phone, the rail collapses into a `StickySaveBar` and the section strip into a `GroupedList` index. Do not rewrite them as phone sheets |
| Row quick-look (`?sel=`) | `QuickLookPanel` (`UI/page-kit/QuickLookPanel.tsx:7,44,110`), already a Sheet on phone | Make it the standard "secondary metadata" surface on every list (disclosure rule §7.3) |
| Router-validated filter state | `validate*Search` (finance `lib/finance/search.ts`, people `lib/people/search.ts`, academics `lib/exams/search.ts`) | The single URL contract for both layouts (§7.2) |
| Presets | `TablePresetTabs` (`TablePreset { value; label; count?; tone? }`, `UI/data-table/TablePresetTabs.tsx:13-34`). Unused in product today | Becomes the list's "views" (≤3 on phone as a `SegmentedControl` per P7; tabs on desktop). Maps today's desktop status chips |
| Server search | `useServerSearch` (300 ms, ≥2 chars, `?q`; `UI/data-table/hooks/useServerSearch.ts:4-5,30-37`). Its only consumer is the orphan `/academics/teachers` | Becomes the one search hook. It needs an `AbortSignal` passed to the query (it cancels nothing today) |
| Bulk select + selection bar | `SelectionContextBar` (`ExamsPage.tsx:187-203`), Students bulk bar (`StudentsTab.tsx:370-405`) | Desktop and tablet only. On phone, `MobileCardRow` `selectable` exists for the few bulk jobs |
| Export | Band "Export" buttons | Move into the list's ⋯ menu on every viewport |

### 6.2 Phone assets to carry UP (to tablet and desktop)

| Asset | Where it lives | Carry up how |
| --- | --- | --- |
| Today per role (deck + Needs you + day list) | `S/components/home/phone/PortraitToday.tsx`, `TodayDeck.tsx`, `TodayLists.tsx`, `today-cards.ts` | Desktop Home = the same cards in a grid (2–4 across), with Needs you beside the day list (D3). Feed the 5 cards that are defined but **never fed**, or drop them (`comingUp`, `staffAway`, `marks`, `yourStudents`, `dueWeek`; `PortraitToday.tsx:103-108,184-187,230-234`) |
| Persona places (3–5) | `deriveDock` (`S/lib/phone-dock.ts`), `phone-persona.ts:56-70` | The same function drives the tablet rail and the desktop sidebar's top section (§7.1) |
| One list toolbar | `ListToolbar` + `FilterSheet` + `useListFilters` + `RemovableFilterChips` (`UI/hig/*`) | The desktop toolbar becomes the same component, widened: search, filter popover (the same `FilterGroup`s), chips. No 4–6 dropdown row |
| Pushed screens with one primary action | `MobilePageFrame.primaryAction` → dock pill; `StickySaveBar` | Desktop record pages keep one primary button in the header and a sticky save bar on long forms. Today roll call uses a plain sticky div (`TakeAttendanceStep.tsx:273`) |
| Server-paged lists at 25 | `MobileCardList` `hasMore`/`onLoadMore`/`pageSize`; `useStudents` limit 25; `useStudentAccountsInfinite` | Desktop lists page on the server too (D4) |
| Status tones | `StatusBadge` tones | One tone map per status, shared (§10 shows today's divergence) |

---

## 7. Unified adaptive UX blueprint (phone ↔ tablet ↔ desktop, PWA or browser)

### 7.1 One navigation grammar

**Today there are four systems, and they disagree:**

- **Phone portrait:** the dock (`deriveDock`).
- **Phone landscape:** inline tabs from `phone-persona.ts:56-70`.
- **Tablet:** the 68 px rail.
- **Desktop:** the 240 px sidebar.

Tablet and desktop both read `SIDEBAR_MODULES` (`S/components/layout/AppShell.tsx:107-131`), not the persona places. So a teacher's phone shows *Today · Classes · Students*. The same teacher's laptop shows a Home sidebar of *Academics · People · Finance · Calendar · Settings*, filtered by ABAC, plus module sidebars with Overview and Setup groups.

**The blueprint:**

| Layer | Phone portrait (≤767) | Tablet (768–1023) | Desktop (≥1024) | Source of truth |
| --- | --- | --- | --- | --- |
| **Places** (3–5 per persona) | Glass dock, Level 1 | Rail, top section, icons | Sidebar, top section, icon + label | `deriveDock(pathname, search, persona, counts)`, extended to return the Level-1 places for every layout. Persona tabs: §10.3 of the HIG doc and phone spec §4.2 |
| **Module sections** (Level 2) | Dock Level 2 (Overview + 3) | Rail second group when inside a module | Sidebar second group when inside a module (same 4 items) | Also `deriveDock`. The desktop module sidebars shrink to the same 4 items, so Curriculum, Agreements, Credit notes and Repeats become links from the overview and their list (Q3) |
| **Account surface** (profile, school switch, setup by module, appearance, language, sign out, "All settings") | Account sheet (`PhoneAccountSheet`) | Avatar menu → the same groups (popover) | Avatar menu → the same groups (popover) | `accountSheetGroups(persona)` (`sidebar-modules.ts:886-904`), already "adds no link of its own". Desktop `UserMenu` today shows only profile, security and "All settings" (`UserMenu.tsx:85-93`); it should render the same groups |
| **Settings** | Pushed list from "All settings" | Settings sidebar group | Settings sidebar group (the 9 rows of §3.1) | `settingsModule`, reached only from the account surface. Not a top-level sidebar item (today it is one: `sidebar-modules.ts:184-188`) |
| **Pushed record / task** | Dock: back + primary pill (+1 secondary), or hidden on task screens | Header back + one primary button | Header back + one primary button; sticky save bar on forms | `MobilePageFrame` phone-chrome slot (`@edforge/config/phone-chrome`), read by the desktop header too |

**What this removes:**

- The three setup groups in module sidebars. They live only in the account surface, exactly as on phone. The module overview keeps one tertiary "Set up in …" row.
- The top-level Settings item.
- The duplicate Calendar item.
- The duplicate portal modules.

**What stays desktop-richer:**

- Labels next to icons.
- A second group when inside a module.
- Room for the Settings list.

**PWA / browser:** the installed PWA (`manifest.json`, `display: standalone`, `start_url: /home`) and a browser tab render the same layouts. In standalone mode the phone has no browser back, so every pushed screen keeps its in-app back (already true via `MobilePageFrame.back`). Add `shortcuts` to the manifest per HIG G-11 (Take attendance, Take a payment, Find a student). These are deep links into existing routes; no new screens.

### 7.2 One data-view contract

**Today:**

- Phone lists use `ListToolbar` + `FilterSheet` + `useListFilters`, with filters encoded into one `filters=` param (`UI/hig/filters.ts:103-131`).
- Desktop lists use page-built bands, `SearchPill` (no debounce; writes the URL on every keystroke), `PillSelect` and chips, with discrete validated params. On Classrooms, some filters are local state that is not in the URL (`ClassroomsTab.tsx:138-145`).
- **No shared column or field spec exists.** `MobileCardRow` takes free-form `title`/`meta`/`trailing`.

**The contract** lives in `packages/ui` next to `hig/filters.ts`. It is a shape, not a framework:

```ts
// One spec per list, owned by the module (e.g. F/lib/finance/payments-list.ts).
export interface ListSpec<Row, Q extends ListQuery = ListQuery> {
  id: string                                   // 'finance.payments', also the persistence key
  /** Server-paged read: 25 per page; the same queryKey on every viewport. */
  query: (q: Q, page: { cursor?: string; limit: 25 }) => UseQueryOptions<Page<Row>>
  /** Router search contract: discrete keys, parsed by the list's validate*Search. */
  search: { validate: (raw: Record<string, unknown>) => Q; toSearch: (q: Q) => Record<string, string | undefined> }
  text?: { key: 'q'; minChars: 2; debounceMs: 300; server: boolean }  // useServerSearch, with AbortSignal
  views?: TablePreset[]                        // ≤3 on phone (SegmentedControl, P7); tabs on desktop
  filters: FilterGroup<Row>[]                  // UI/hig/filters.ts:69-76 — FilterSheet on phone, popover on desktop
  fields: FieldSpec<Row>[]
  rowHref: (row: Row) => string                // pushed record (phone) / full page (desktop)
  quickLook?: (row: Row) => ReactNode          // QuickLookPanel: Sheet on phone, side panel on desktop
  summary?: (page: Page<Row>, totals?: unknown) => { line: string; detail?: ReactNode }  // one line + disclosure (§4.3)
  empty: { title: string; action?: { label: string; href: string } }
}

export interface FieldSpec<Row> {
  id: string
  label: string                                // i18n key; the same word on both layouts
  value: (row: Row) => ReactNode               // shared formatter (money, BS date, status tone)
  card: 'title' | 'meta' | 'trailing' | 'none' // MobileCardRow slot (UI/hig/MobileCardRow.tsx:20-48)
  column?: { width?: string; align?: 'start' | 'end'; sortKey?: string }  // DataTable ColumnDef
  priority: 1 | 2 | 3                          // tablet drops 3; phone shows card slots only
}
```

**Which existing primitive implements each part:**

| Contract part | Phone | Tablet / desktop | Exists today |
| --- | --- | --- | --- |
| Toolbar | `ListToolbar` (`UI/hig/ListToolbar.tsx:18-37`) | The same `ListToolbar`, widened, plus a filter popover with the same sections | ✔ phone; desktop variant needs a layout prop |
| Filters | `FilterSheet` + `useListFilters` (`UI/hig/ChoiceSheets.tsx:73-119`, `useListFilters.ts:38-77`) | `FilterSheet` as a popover/side sheet; `FilterSelect` (`UI/data-table/FilterSelect.tsx:29-42`) for a single dimension | ✔ |
| Chips | `RemovableFilterChips` | same | ✔ |
| Views / presets | `SegmentedControl` (≤3) | `TablePresetTabs` | ✔ (unused in product) |
| Search | `SearchBar` (300 ms / 2 chars) | `useServerSearch` | ✔ (add `AbortSignal`; retire per-keystroke `SearchPill` writes and `WhoField`'s undebounced search) |
| Rows | `MobileCardList` + `MobileCardRow` | `DataTable` (`UI/data-table/types.ts:220-370`) with `columns` derived from `fields[].column` | ✔ |
| Paging | `MobileCardList` `hasMore`/`onLoadMore` | `DataTable` `serverPagination` | ✔ |
| Quick look | `QuickLookPanel` → Sheet | `QuickLookPanel` | ✔ |
| URL | `validate*Search` + `navigate(replace)` | same | ✔ desktop; phone moves from `filters=` to discrete keys |

**Two calls this section makes:**

1. **URL keys are discrete and validated, not the `filters=` blob.** Desktop deep links, Today's "Needs you" links (`/finance/accounts?chip=late`) and the router validators already use discrete keys. That leaves ten phone lists to migrate, against about fifteen desktop lists.
2. **Rows come from the server, 25 at a time, where the endpoint pages.** Summary figures come from the existing summary endpoints, not from draining every page. The finance and academics summaries already exist and the phone already uses them.

### 7.3 One progressive-disclosure rule

On every viewport, a screen shows in this order:

1. **The decision metric**, in one line or one card.
2. **The primary action**: dock pill or sticky bar on phone; one header button on desktop.
3. **The list or task.**

Everything else sits **one tap away, in the same place on every viewport**:

| Secondary content | Surface |
| --- | --- |
| Band breakdowns (ages, month strips, method splits) | "Summary" disclosure under the summary line; a sheet on phone, an inline expandable panel on desktop |
| Ed-Fi identifiers, EMIS codes, internal IDs | Record "Details" group (pushed) / quick-look panel |
| Audit trail, history, "who changed it" | Record ⋯ → History sheet (people already has `PersonHistory`) |
| Export, Print, Month report | ⋯ menu |
| Setup ("Fee structures are set up in …") | One tertiary row → the account surface |

### 7.4 P10 (parent and student portals) inside the same model

**The current portals are not ported.** The phone spec already says they are "thrown away" (§6.9). They duplicate their sidebar modules (§3.2 #6) and link to a missing route (`/student-portal/assignments`, `StudentDashboard`:59, `QuickActionsWidget.tsx:168`).

P10 uses the same grammar:

- **Places:** `deriveDock` gains `parent` and `student` personas (parent: Today · Fees · Attendance · Results; student: Today · Results · Attendance). The tablet rail and desktop sidebar follow the same rule.
- **Data views:** fees, attendance and results are `ListSpec`s, reusing finance and academics formatters and status tones.
- **View-models:** the parent's fee screen reads the same `owedItems`/`openInvoicesOf` builder as `PhoneAccount`. Attendance and results read the same grade and threshold functions as staff screens (W2).
- **No third UI system:** no `pages/parent-portal/*`-style bespoke layout, no `DynamicPageLayout` parent home (`HomePage.tsx:85-94`).

---

## 8. Constraints and performance budget (Nepal 4G, mid-range Android, web)

### 8.1 The budget, tied to this audit

| Budget (HIG P6) | Where it is broken today | Recommendation that fixes it, without adding a waterfall |
| --- | --- | --- |
| ≤ 4 reads blocking first useful paint | Desktop Finance overview: 9 hooks, 6 draining every page (`F/routes/overview.tsx:70-82`). Desktop Accounts: 7, with 5 drains. People overview: drains staff, sections and users (`usePeopleData.ts:203-244`). Academics overview: 9+ plus per-exam fan-out | D4: server summaries + 25-row pages, as the phone already does |
| 0 requests per list row | Teacher Home: a roster per section (`TeacherDashboard.tsx:471-477`). Students: rosters per section, members per family, trends per 50 (`useStudentsData.ts:129,157-163`; `useStudentRates.ts:7-24`). Classrooms: per-open-classroom reads (`useClassroomsData.ts:166-177`). Academics overview and Exams: per-exam courses and result cards | View-models read aggregate endpoints. Where none exists, file a backend gap (as the phone spec does) and show the figure behind disclosure, so it does not block |
| 1 write per intent | Holds today: roll call batch, payment. The `useOfflineAttendance` header says it "auto-saves to server every 30 seconds" (`A/hooks/useOfflineAttendance.ts:1-10`) | Verify the 30 s autosave sends only while dirty (Q6) |
| Lists server-paged at 25 | Every desktop list except Payments' month view drains every page | D4 |
| Search 300 ms, ≥2 chars, cancel the previous | `WhoField` fires per keystroke (`bill/WhoField.tsx:46`), across 6 finance pages. `SearchPill` writes the URL per keystroke. `PhoneStaff` searches from 1 character with no debounce (`PhoneStaff.tsx:164-165`). `useServerSearch` never aborts (no `AbortController` in `UI/data-table`, `hig`, `page-kit`) | One search hook (§7.2) with `signal` passed to `queryFn` |
| No polling | Bounded job polls exist (`A/hooks/useStudents.ts:598,646`, 2 s; `useExams.ts:93`; `useReportingSnapshots.ts:68`). Signed-link refresh is behind off flags (`useStudentDocuments.ts:18`, `useClassworkAttachments.ts:18`) | Acceptable as bounded task polls. Note them as exceptions in the budget |
| No third bootstrap wave | The shell boots 8 queries (`shell-context.tsx:155-310`). Today adds a second wave. Home desktop adds `/users` (up to 5 pages) after idle (`useAccessSignals.ts:36-38`) | Desktop Home = Today (D3) reuses the Today wave and the dock-badge caches (`useHomeData.ts:742-748`). The People sign-in count comes from `/staff/summary`, as phone does, not `/users` × 5 |
| `/home` phone JS 1,132 KB / 17 calls (targets ≤ 350 KB, ≤ 8) | – | Deleting `AdminCommandCenter`, `TeacherDashboard`, `StudentDashboard` and the four landscape Today variants (D3) shrinks the Home chunk; one Today serves every width |

### 8.2 PWA, CacheStorage and sign-out

**H5 verdict: confirmed, with a caveat.** There is no service worker, no `workbox`, no `persistQueryClient` and no IndexedDB anywhere outside `node_modules`. The React Query cache is memory-only (`S/lib/query-client.ts:66`). **But the browser does hold student and payment data:**

| Store | What | Cleared on sign-out? |
| --- | --- | --- |
| `localStorage` `attendance:{school}:{section}:{date}` | studentId, status, notes, excuse reason, kept 7 days (`A/hooks/useOfflineAttendance.ts:19-34,53`) | **No** |
| `localStorage` mark drafts | enrolment ids and marks (`A/components/exams/detail/marks/mark-draft.ts:41`) | **No** |
| `sessionStorage` onboarding | first/last/display name, school name (`S/components/onboarding/OnboardingFlow.tsx:72`) | **No** (tab-scoped) |
| `sessionStorage` payment callback | full `VerifyPaymentResponse` (`S/pages/payments/callback.tsx:80`) | **No** (tab-scoped) |
| `localStorage` auth | `{isAuthenticated, user:{id, tenantId, globalRole}}` only (`S/stores/auth.store.ts:62-73,281`) | Yes |
| Recently visited (titles may name students) | `useRecentlyVisited.ts:120-142` | Yes (`S/lib/user-scope.ts:10-15`) |
| `edforge-active-school-{userId}`, calendar layers, page preferences, table state (`dt:*`) | UI state | No (no PII) |

**The plan (W5) for a service worker that precaches the app shell, with zero PII in CacheStorage:**

1. **Precache only build assets:** `index.html`, hashed JS and CSS, self-hosted fonts, icons, `manifest.json`. Use a build-time manifest of hashed filenames. Navigations get network-first with the cached shell as the offline fallback.
2. **Never cache API traffic.** The worker passes through any request to the API origin (and any `Authorization`-bearing request) with no `cache.put`. A test asserts that `caches` contains only same-origin static paths after a signed-in session.
3. **Offline drafts stay in `localStorage`, scoped and cleared.** Key the attendance drafts and mark drafts by `userId` + `tenantId`. `resetUserScopedState` (`user-scope.ts:10-15`) removes keys with the `attendance:` and mark-draft prefixes. A draft that belongs to another user is ignored on load.
4. **On sign-out or user change:** the current code already cancels and clears queries and resets recent pages and signal acks (`auth.store.ts:93,98,230-259`). Add: drafts (step 3), `sessionStorage` onboarding and payment-callback keys, and `edforge-active-school-*`. Then post a `clear-runtime` message to the service worker. It has no runtime cache to clear under rule 2, but it must answer so the shell can assert it.
5. **Tenant switch:** no tenant-switch code exists (no match for switchTenant or changeTenant). A tenant change is a sign-out plus sign-in, so step 4 covers it.
6. **Update flow:** the existing `chunk-error-handler.ts` reload covers stale chunks. The service worker uses `skipWaiting` only after the shell shows "New version available" (the `RemoteModuleError` copy exists, `S/router.tsx` RemoteModuleError).

---

## 9. Recommended execution waves

Each PR runs the frontend gates (`pnpm turbo typecheck && pnpm turbo lint && pnpm vitest run`) and the CI e2e smoke (`PLAYWRIGHT_START_SERVER=1 pnpm test:e2e:smoke`). Screens that change get a phone and desktop screenshot on the internal-dev test tenant. **No PR touches the backend repo, i18n keys for live copy (except deleting dead keys), or `package.json` pins** unless a row says so.

### W1: deletions and merges (negative LOC first)

| PR | Scope | Files | Expected Δ LOC | Risk | Verification | Must not touch |
| --- | --- | --- | ---: | --- | --- | --- |
| **W1-A** Analytics | Delete `apps/analytics`, `analyticsModule` and its `detectModuleFromPath` mapping. `/analytics/$` redirects to `/home`. Update `docs/deferred/parked-mfes.md` (archive pointer) | `apps/analytics/**`; `S/config/sidebar-modules.ts:680-706,838,964`; `S/router.tsx:141-159,947-951`; workspace config | −2,250 (incl. tests) | Low: unreachable | gates; `rbac-sidebar.spec.ts` | the other modules' `LOADERS` |
| **W1-B** Redirects past sunset | Remove academics' 17 redirects (after repointing `/academics/gradebooks` in `QuickActionsWidget.tsx:95,123` and `useRecentlyVisited.ts` mock entries). Remove finance's 6 (after repointing `/finance/billing` in `AdminCommandCenter.tsx:424`, `useHomeData.ts:264`, `RecentActivityFeed.tsx:110-111`). Remove shell `MOVED_FROM_SETTINGS` (4), `/settings/notifications`, `/general`, `/security-policies`, `/organization/schools`, `/people/new`. Keep the `?tab=` map only if Q1 says so | the three routers; `useRecentlyVisited.ts` | −350 | Low–medium: external bookmarks land on `NotFound` (Q1) | gates; route tests updated | live routes |
| **W1-C** Flag-dead branches | Delete `A/routes/curriculum/legacy/CourseDetailPage.tsx` and the `acadCourseDetail` switch. Delete the unused `acadOverviewToday` flag. Delete the `calendarHomes` off-branches: `ConfigurationTab.tsx:89` school-days editor, `PhoneSchoolAbout.tsx:212`, `CalendarRoute.tsx:19-22` NotFound branch, sidebar `requiresCalendarFlag`. Delete the shell `/academics/calendar` route and repoint `AttendanceTab.tsx:211` to `/calendar` | as listed; `packages/config/src/{acad,calendar}-flags.ts` | −1,000 | Low (flags are `'all'`) | gates | the remote `CalendarModule` (W1-F) |
| **W1-D** Orphans | Delete `/academics/students/enrollment` and `/academics/classrooms/report-card` (US A–F/GPA; result cards live under exams). Gate `/dev/design-system` registration on `import.meta.env.DEV`. Delete `/academics/teachers` + `components/teachers/*` (Q3). Repoint People's 3 attendance links to `/settings/school/attendance`, then delete `/settings/organization/schools/$schoolId` + `legacy-link.tsx` (check that `audit-log`/`about` tab links have no other callers). Payment gateways per Q2 | as listed | −700 (−820 if gateways are killed) | Low | gates | `DataTable` itself (still used by `OrgNetworkManager`, `LeaveManagement`) |
| **W1-E** Settings dedupe (D1) | Remove Settings › "Calendar & terms" (`sidebar-modules.ts:379-386`). Repoint the 10 links to `/settings/school/year` (overview.tsx ×4, PhoneSchoolOverview.tsx ×5, useGettingStarted.ts:135) to `/academics/setup/year`. Remove the landscape Settings root `school-year` row. Remove the Academics-group Calendar item (514). Merge `/settings/organization/$orgType/$orgId` into the organization page's Sheet, then delete the route | sidebar config; Settings pages; `education-org-detail.tsx` | −650 | Medium: permission mismatch fixed (needs `edit scheduling`) | gates; `sidebar-i18n-coverage.test.ts`; screenshot Settings at both widths | the old planner |
| **W1-F** Old planner (D2) | Port writes (terms, holidays, school day, bell sets) into `/academics/setup/year` and `/periods`, then delete `S/pages/settings/school/year/*`, `components/settings/academic-setup/*`, `components/settings/bell-schedule/*`, `RebuildCalendarCard`, `BlocksPanel`, `BlockDrawer`, the hatch (`search.ts:39-50`), `legacy-redirect.tsx`, the remote `A/routes/calendar/index.tsx`, and `/settings/school/year` | as listed | −5,700 (+ new write UI, est. +1,200 = net ≈ −4,500) | **High**: year setup is the start-of-year critical path | gates; unit tests of the ported writes; manual run on internal-dev with a throwaway year | none of the read paths of `/calendar` |

### W2: shared view-model extractions (one per screen, both layouts import it)

| PR | Extraction | Duplications removed (§5.2 #) | Δ LOC | Risk | Verification |
| --- | --- | --- | ---: | --- | --- |
| **W2-A** `classroomToday` model | One module: taken, recorded, meets today, school day, title, grade grouping. Used by `useClassroomsData`, `usePhoneClasses`, `PhoneAttendanceBoard`, `PhoneClassroom`, `useClassroomGlance` | 1–5 | −250 | Medium: changes visible counts to one rule (Q7 picks the rule) | unit tests on the model; snapshot both boards |
| **W2-B** Attendance thresholds + recorded fallback | `packages/config/src/attendance.ts` exports at-risk, low and grade-bar thresholds and `recordedOf()` | 2, 10 | −40 | Low | unit |
| **W2-C** Students, enrolments, exams list models | `studentsListModel` (server filters, default status per Q7), `stageCounts` used by phone, `examBuckets` used ×3, roll-call search/sort via `lib/progress-steps.ts` | 6–9 | −200 | Medium | unit + existing vitest |
| **W2-D** Finance | One `owedAges()` (retire `ageBuckets` or `owedByAge`), one Needs-you threshold, `onceFees` on phone, one grade order, optional-fee filters, **fix `PhoneCounter` totals** | 11–15 | −200 | Medium (money figures) | unit; reconcile against the dashboard summary endpoint |
| **W2-E** People | One `cantSignIn()`, one `inToday()`, shared save+409, leave merge, create-then-approve, decision loop, row lookup, held/addable roles | 16–20 | −250 | Low–medium | unit |

### W3: the data-view contract and the desktop round

| PR | Scope | Δ LOC | Risk | Verification | Must not touch |
| --- | --- | ---: | --- | --- | --- |
| **W3-A** `ListSpec` + adapters | Types (§7.2), a desktop `ListToolbar` layout, `FieldSpec` → `MobileCardRow`/`DataTable` columns, `useServerSearch` with `AbortSignal` | +350 | Low | unit; dev page | existing lists |
| **W3-B** Payments on the contract (pilot) | Payments already shares its builder. Desktop band → summary line + disclosure; discrete URL keys on phone | −150 | Medium | screenshots; e2e smoke | take payment |
| **W3-C** Invoices, Accounts (D4: server paging) | the same, plus the summary endpoint instead of drains | −400 | Medium–high (totals) | reconcile figures with the server summary | – |
| **W3-D** Students, Classrooms, Exams, Staff, Leave | the same; kill per-row fan-out (backend gaps filed where needed) | −800 | High (largest screens) | per-list screenshots, budget packet (calls + KB) | – |
| **W3-E** Desktop Home = Today (D3) | Deck grid + Needs you + day list at ≥768. Delete `AdminCommandCenter`, `TeacherDashboard`, `StudentDashboard` and the widget set once replaced. Add the accountant's desktop Today | −1,500 | High: the first screen | design-canvas approval first (§12); Home e2e | – |
| **W3-F** Navigation grammar | `deriveDock` places drive rail and sidebar. Setup groups move to the avatar menu. Settings leaves the top level | −150 | High (every page) | `mobile-chrome.spec.ts`, `rbac-sidebar.spec.ts` updated | – |

### W4: remaining parity (§10 lists each item)

- Status-tone unification.
- Wording pairs.
- Missing empty, loading and error states.
- `presentation="auto"` on squeezed modals and drawers.
- The attendance page title on phone.
- Access cards by default on phone.
- The account sheet "You" group and the school row → `/schools`.

These are small PRs, each **< 150 LOC**, and each low risk.

### W5: PWA shell service worker + PII hygiene (§8.2)

One PR for the scoped drafts plus sign-out clears, then one PR for the service worker. Verify with a test that inspects `caches.keys()` and entries after a signed-in session.

---

## 10. Phone vs desktop mismatch, for every kept page

**Scope.** Every DAILY CORE and PERIODIC SETUP / BULK page from §2. For each page, the table compares what the shipped phone design (P0–P9) does with what desktop does today. A dimension that matches on both sides is omitted.

**Call key**

- **(a)** desktop should adopt the phone pattern.
- **(b)** phone should adopt the desktop pattern.
- **(c)** the difference is justified by the viewport.

### 10.1 Cross-cutting patterns (they recur on most pages)

| # | Dimension | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- | --- |
| X1 | Navigation | Persona dock, 3–5 places (`deriveDock`) | Module sidebars from `SIDEBAR_MODULES`; setup groups re-hosted per module | **(a)** | `S/lib/phone-dock.ts`; `S/components/layout/AppShell.tsx:107-131` |
| X2 | Page title | `MobilePageFrame` large title (`UI/hig/MobilePageFrame.tsx:255-260`) | Mostly an `sr-only` h1 + breadcrumbs (`SettingsFrame`, `S/components/settings/SettingsShared.tsx:339-363`; list pages such as `StudentsTab`, `F/routes/billing/payments/index.tsx:202`). Records and forms use a visible text-2xl/3xl h1. **Three styles** | **(a)** for lists (one visible title: the band heads already act as one). **(c)** for records (desktop keeps the record header) | as cited |
| X3 | Above the content | 0–2 figures, then search + filter | Band of 6–40 figures + 11–26 controls (§4.1) | **(a)** | §4.1 |
| X4 | List toolbar | `ListToolbar` + `FilterSheet` + chips; `filters=` blob in the URL | `SearchPill` (no debounce) + `PillSelect`s + page chip classes (finance `components/shared/chip-styles.ts:2-4` h-8; people `staff.tsx:42-44` h-9); discrete URL keys; some local state (`ClassroomsTab.tsx:138-145`) | **(a)** toolbar shape, **(b)** URL keys (§7.2) | as cited |
| X5 | Primary action | Dock pill **is never used** in finance or people (0 `primaryAction` uses). Root-chrome `trailing` is **not drawn upright** (`MobilePageFrame.tsx:89-90,245-255`), so "+" / "Take a payment" vanish on upright Payments, Staff and Leave | Band-head or header buttons | **Fix phone** (spec says pushed screens declare the action; root lists need the action somewhere visible). **(c)** for placement | as cited |
| X6 | Save | `StickySaveBar` | Plain sticky divs (`TakeAttendanceStep.tsx:273`), hand-rolled `fixed inset-x-0 bottom-0` (`P/routes/attendance.tsx:222-228`), `sticky bottom-0 -mx-6` (`StaffFormPage.tsx:772`), Save in an `xl:sticky` aside that is not sticky below xl (`MoneyPanel.tsx:193`; fee/discount/credit-note forms) | **(a)**: one `StickySaveBar` on long forms at every width | as cited |
| X7 | Overlays | Sheets, `presentation="auto"` (people uses it on all 10 Modals) | Finance passes `presentation` **nowhere** (8 Modal/Drawer calls). 10 hand-rolled `fixed inset-0` dialogs (`CancelInvoiceDialog.tsx:68`, `RefundPaymentDialog.tsx:175-181`, `EndAgreementDialog.tsx:106-107` `max-w-3xl`, `PreviousDuesDialog.tsx:78`, `ApplyCreditNoteDialog.tsx:108`, `CancelCreditNoteDialog.tsx:47`, `FeeActionDialog.tsx:61`, `DeleteDiscountRuleDialog.tsx:44`, `AgreementActiveDialog.tsx:83`, `AdjustChargeDialog`). Shell: 11 access dialogs, rooms drawer/modals, `TwoStepSetupModal` | **(a)**: `Modal`/`Drawer` with `presentation="auto"` everywhere. Hand-rolled dialogs → `Modal` (HIG P3) | as cited |
| X8 | Status components | `StatusBadge` tones; sometimes raw `state-*` classes | Bespoke chips: `TodayChip` (`A/components/school/Chips.tsx:11-16`), `ExamStatusChip`, `StudentStatusBadge`, `FinanceStatusChip`, people `SOFT` raw `state-*` (`P/components/people-ui/tones.ts:11-18`) | **(a)/(b) by status → one tone map per status** (§10.3) | as cited |
| X9 | Loading / error / empty / offline | Frame `state` + `onRetry`, `GroupedListSkeleton`, `MobileCardList state`, `ListFilterEmpty`, `EmptyState`; `OfflineBanner` on 7 finance phone files | Hand-rolled `<p role="status">`, `role="alert"` cards, `emptyText` props. **Missing error states** (Students, Classrooms, Academics overview, desktop staff-attendance reads). Desktop year error has **no retry** (`S/pages/academics-setup/year/index.tsx:78-80`). **No `OfflineBanner` on any desktop page or any People screen** | **(a)**: one state kit (`EmptyState`, `ErrorState` with retry, skeletons) at every width; `OfflineBanner` in the shell, not per screen | as cited |
| X10 | Quick look | None on phone lists (rows push the record) | `?sel=` quick-look panels on lists | **(c)**: phone pushes, desktop peeks. The same `QuickLookPanel` already becomes a Sheet if used | `UI/page-kit/QuickLookPanel.tsx` |
| X11 | Create/edit full pages | Phone renders the desktop full page unchanged for students/new, classrooms/create, exams/new, course detail, staff/new, fee/discount/credit-note forms, invoices/generate, agreements | Full pages with `SummaryRail` / aside | **(c)** for the page model (full page = pushed screen). **(b→a fix)**: on phone the aside and rail must collapse into a `StickySaveBar`, and fixed widths must go (`w-48` `StaffFormPage.tsx:520`, `grid-cols-12` `FeeFormPage.tsx:214`, `w-56`/`w-72`/`w-80` search pills) | as cited |
| X12 | Landscape | Separate landscape views with divergent wording and figures ("Classrooms" vs "Classes"; >60 vs >30 days) | – | **(c) → Q8**: retire landscape-only views | §5.2 #11; `PhoneOverview.tsx:244-248` |

### 10.2 Page by page

#### Home `/home` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Title | "Today" large title | Greeting topbar, no h1 | **(a)**: the school + date header (HIG §11.5) at every width | `PortraitToday.tsx:256`; `S/components/layout/Header.tsx:12-31` |
| Above content | Swipe deck of 4–5 cards, then Needs you, then the day list | Getting started, attention pill, 4-KPI `StatBand`, widget grid | **(a)** (D3) | `today-cards.ts:181-186`; `AdminCommandCenter.tsx:294-350` |
| Persona | Accountant gets their own Today | Accountant gets the admin command centre | **(a)** | `HomePage.tsx:67` |
| Gate | Phone Today only with persona + active school; otherwise the desktop page squeezed | – | **Fix phone**: Today with a "pick a school" state | `HomePage.tsx:62` |
| States | `DeckCardSkeleton`, `GroupedListSkeleton`, "Not available" | `SectionErrorBoundary`; no-school plain `<p>` (277-283) | **(a)** | `TodayDeck.tsx:24-30` |
| Wording | "Needs you", "Attendance", "Overdue", "Your day", "Just now" | "need attention", "Today's attendance", "Owed now", "My Sections", "Recent activity" | **(a)** phone words | `homeV2.headerZone.needAttention` vs `phoneToday.needs.title` |

#### Academics overview `/academics` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Title | "Academics" frame | `PageHero` greeting | **(a)** | `PortraitOverview.tsx:107`; `OverviewToday.tsx:86-95` |
| Body | 4 tiles + attendance by grade + setup row | To-dos, FactsLine, exam pipeline, trend, at-risk | **(a)** layout, desktop widened to a grid; **(c)** charts inline at ≥1024 | `PortraitOverview.tsx:108-192`; `OverviewToday.tsx:102-135` |
| Primary action | none upright; landscape "Edit" | "Enrol student", "Take attendance" | **(b)**: phone gets "Take attendance" as the primary (it is the daily job) | `OverviewToday.tsx:91-92` |
| Loading / error | Pending figures; no error state | Plain text loading; no error state | **Both fix (X9)** | `PortraitOverview.tsx:35-47`; `OverviewToday.tsx:102` |
| Wording | Portrait "Classes" vs landscape "Classrooms" | "Enrol student" | **(a)** one word ("Classes" per phone spec §6.2) | `PhoneOverview.tsx:244-248` |

#### Students `/academics/students` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Above content | Families and Enrollments rows + total | 4 tabs + PulseBand (~13 figures) | **(a)**: tabs stay (≤3 views + "Guardians" as a filter), band → summary line | `PhoneStudents.tsx:168-179`; `StudentsTab.tsx:232-293` |
| Toolbar | Search + Class/Status sheet | Search, status select, group toggle, Export, ~13 grade chips, bulk bar | **(a)** toolbar; **(c)** bulk bar desktop-only | `StudentsTab.tsx:313-405` |
| Default list | Active | Active + pending | **One rule (Q7)** | `PhoneStudents.tsx:88-92`; `StudentsTab.tsx:119` |
| Paging | Server, 25 | Drains every page + per-row fan-out | **(a)** | `useStudentsData.ts:95-99` |
| Status | No badge on the row | `StudentStatusBadge` | **(b)**: phone shows the status when not active | `StudentStatusBadge.tsx:11-16` |
| States | `MobileCardList` empty/error; `ListFilterEmpty` | Hand-built empty div, `<p>` no-match, **no error** | **(a)** | `StudentsTab.tsx:419-429` |
| URL | `q` + `filters` | `q`, `status`, `grade`, `check`, `group`, `sel` | **(b)** discrete keys | as cited |

#### Student record `/academics/students/$studentId` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Header | Pushed frame; actions in a ⋯ menu | `ProfileHeader` visible h1 + tabs | **(c)** | `$studentId.tsx:340-377` |
| Tabs | Results and Classes exist on phone | Results and Classes fall back to Overview on desktop | **(b)**: desktop gets the Results and Classes tabs | `$studentId.tsx:165` |
| States | Frame loading; shared `NotFound` | `ProfileLoadingState`, `ProfileErrorState` | **(c)** (equivalent) | `$studentId.tsx:209-250` |

#### Admit / add student `/academics/students/new` (SETUP, Desk)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Page | Desktop page unchanged; `AdmitSheet` for pending students | Full page, section strip, sticky aside "Admit {name}" | **(c)** full page; **fix phone**: aside → `StickySaveBar` | `AddStudentPage.tsx:373-379,718-723` |
| Wording | – | "Enrol student" → "Add student" → "Admit {name}": three verbs for one flow | **One verb** ("Admit") | `moduleOverview.today.enrol`; `school.students.addStudent`; `school.students.add.admit` |

#### Classes `/academics/classrooms` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Title / word | "Classes" (portrait), "Classrooms" (landscape) | "Classrooms" + 4 tabs | **(a)** one word, "Classes" | `PhoneClassrooms.tsx:232-236`; `classrooms/index.tsx:111-121` |
| Above content | 0 figures; groups "Not marked yet" / "Marked today · N" | PulseBand + ~26 controls | **(a)** | `ClassroomsTab.tsx:214-389` |
| Primary action | none | "New classroom" | **(c)**: a setup action, so desktop header only; phone gets it from the ⋯ menu | `classrooms/index.tsx:122-127` |
| Status | "Not taken" = **warning**, taken = **success** | `TodayChip`: not taken = **crayon-blue**, taken = **teal** | **(b→a)**: one tone, warning for not taken (it needs action) | `PhoneClassrooms.tsx:212-216`; `Chips.tsx:11-16` |
| Gradebook / policies tabs | Fall through to desktop on phone | Tabs | **(c)** Desk stance for gradebook and policies | `classrooms/index.tsx:57-67` |
| States | `MobileCardList` error | **No error state** | **(a)** | – |

#### Attendance board `?tab=attendance` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Frame | No `MobilePageFrame` (renders in a div) | Page tabs + day header | **Fix phone**: frame with title "Attendance" | `classrooms/index.tsx:62-65` |
| Day | Day Sheet with a date input | prev/next | **(c)** | `AttendanceTab.tsx` |
| Grouping | none | status/grade/teacher segmented control | **(c)** desktop-only extra | `AttendanceTab.tsx:306-311` |
| Above content | 1 line | PulseBand (~6) + ~11 controls | **(a)** | `AttendanceTab.tsx:186-317` |

#### Classroom and roll call `/academics/classrooms/$sectionId` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Header | Pushed, avatar stack | Cover-image banner h1; Active/Closed chip from inline classes | **(c)** banner; **(a)** chip → `StatusBadge` | `PushedClassroom.tsx:133`; `$sectionId.tsx:284-305` |
| Primary action | Dock pill "Take attendance" + "Enter marks" | Tile links "Take attendance" / "Record marks" | **(a)**: one primary button in the desktop header | `PushedClassroom.tsx:102-116` |
| Roll-call controls | Day, ⋯ (all present / clear), search > 25 | ~14: day controls, search, 4 filter tabs, sort, layout, bulk buttons | **(a)**: keep search + one filter at ≥1024 | `PhoneRollCall.tsx:51,258`; `TakeAttendanceStep.tsx:155-238` |
| Default mark | Present | Unmarked | **(a)** (Q: confirm in the annotation session) | `TakeAttendanceStep.tsx:57` |
| Save | `StickySaveBar` with counts | Plain sticky div, "Save attendance" | **(a)** | `PhoneRollCall.tsx:261-275`; `TakeAttendanceStep.tsx:273` |
| Not found | not verified | Hand-built div | **(a)** `EmptyState` | `$sectionId.tsx:183-202` |
| Wording | "Enter marks"; title "Attendance" | "Record marks"; "Take attendance" | **(a)** "Enter marks"; title "Take attendance" (verb) everywhere | `classrooms.pushed.enterMarks` vs `school.classrooms.record` |

#### Exams `/academics/exams` and exam `/academics/exams/$examId` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Above content | Stage groups, 0 figures | `ExamsBand`: month strip, meters, flags (~20) | **(a)** | `ExamsBand.tsx:62-150` |
| Status | **All statuses neutral** | 5 crayon tones | **(b)** | `PhoneExams.tsx:118`; `ExamStatusChip.tsx:7-13` |
| Model | 4 stages (ready / marking / coming / published) | 5 statuses + action chips | **(a)**: stages are the job; statuses go into the quick look | `PhoneExams.tsx:53-58`; `ExamsToolbar.tsx:26-58` |
| Toolbar | Stage, Grade | term, grade, type, sort, group, status chips, action chip | **(a)** | as cited |
| Loading / error | Frame state + retry | `<p role=status>`; `InlineAlert` + retry | **(a)** for loading | `ExamsPage.tsx:160-184` |
| Marks | Segmented todo/done/check, pickers, `StickySaveBar` | Search, subject, section, grade, chips, "below" chip | **(c)** filter extras at desktop; **(a)** for save | `PhoneMarkEntry.tsx:144-300`; `MarksTab.tsx:80-114` |
| Wording | "paper" | "subject" | **One word** | as cited |
| Subjects / cards tabs | Desktop layout on phone | Tabs | **(c)** Desk stance | `ExamDetailPage.tsx:68-89` |

#### Curriculum `/academics/curriculum` (SETUP, Desk)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Views | Courses only, portrait only, search only | 3 tabs (Courses, Grade levels, Standards) | **(c)** | `curriculum/index.tsx:31-41`; `PhoneCurriculum.tsx:63-79` |
| Landscape | Gets desktop tabs | – | **Fix** with Q8 | `curriculum/index.tsx:40` |

#### Finance overview `/finance` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Above content | Search + 2 tiles (upright); collected card (landscape) | `OverviewBand` (~40 figures) | **(a)** | `F/routes/phone/PortraitOverview.tsx:121-196`; `OverviewBand.tsx:61-136` |
| Primary action | Upright: none (search only); landscape: Take a payment | Export audit, Take a payment, Bill students | **(b)**: phone gets "Take a payment" | `PhoneOverview.tsx:69`; `F/routes/overview.tsx:175-187` |
| Overdue tone | Landscape **warning**, upright **danger** | Danger in the band | **One tone: danger** (`finance-status.ts:12`) | `PhoneOverview.tsx:83`; `PortraitOverview.tsx:121` |
| Data | Server summaries | 6 full drains | **(a)** | §4.1 |
| Wording | "Not due yet" / "Overdue"; title "Finance" | "Owed now" with ages; title "Finance overview" | **(a)** "Overdue" for the late part; "Owed" = total | `overviewPage.portrait.*` vs `overviewPage.owed.*` |
| Offline | `OfflineBanner` | none | **(a)** (shell-level) | – |

#### Take a payment `/finance/payments/record` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Header | Pushed, back "Cancel" | h1 text-2xl | **(c)** | `PhoneCounter.tsx:94-109`; `TakePaymentPage.tsx:55` |
| Record button | `StickySaveBar` | `MoneyPanel` button in an `xl:sticky` rail (not sticky below xl) | **(a)** below xl | `MoneyPanel.tsx:193-194`; `TakePaymentPage.tsx:129` |
| Search | `SearchBar`, 300 ms / 2 chars | `WhoField`, per keystroke | **(a)** | `bill/WhoField.tsx:46` |
| Owed total | Includes duplicate lines | Excludes duplicates | **(b)**: phone excludes duplicates | `PhoneCounter.tsx:57`; `TakePaymentPage.tsx:46` |
| Late totals | Shown | Not shown | **(a)** | `PhoneCounter.tsx:58-60` |
| Wording | "Who is paying"; "Find a student by name or number" | "Who is paying?"; "Search a student or a family" | **One string** (desktop's, since family search is real) | `takePayment.phone.*` vs `takePayment.find*` |

#### Invoices `/finance/invoices` and invoice `/finance/invoices/$invoiceId` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Primary action (list) | **None** | Export, Take a payment, Bill students | **(b)**: phone gets "Bill students" in ⋯ (setup action), and rows push the **invoice** | `PhoneInvoices.tsx:138-186` |
| Row target | Opens the student **account** | Quick look, then the invoice | **(b)** | `PhoneInvoices.tsx:186` |
| Wording | "Overdue", "Overdue more than 30 days" | "Late", "Late, whole school" | **One word: "Overdue"** | `phoneLists.invoices.overdue` vs `invoicesMonth.chips.late` |
| Detail record | One component, hidden-title frame, desktop skeleton, side `Drawer` for payment, hand-rolled dialogs, `<table>` line items with no card fallback | `lg:` 2-column | **Fix phone** (X7, X11): line items as rows, Drawer `auto` | `$invoiceId.tsx:121-317`; `InvoiceLineItemsCard.tsx:52` |
| Wording (detail) | – | "Record Payment" (only place) vs "Take a payment" elsewhere | **One verb: "Take a payment"** | `recordPayment.title` |

#### Payments `/finance/payments` and receipt `/finance/payments/$id/receipt` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Primary action | `trailing` Take a payment, **hidden upright** | Band buttons | **Fix phone** (X5) | `PhonePayments.tsx:261` |
| Receipt action | `StickySaveBar` Share + Download; void in ⋯ | Header PDF button; void in menu | **(c)** | `PhoneReceipt.tsx:60-70`; `ReceiptDetailHeader.tsx:65,123` |
| Cancelled label | "Voided" | "Cancelled" (header chip) but "Voided" (list) | **One word: "Voided"** | `ReceiptDetailHeader.tsx:79`; `PhoneReceipt.tsx:51,81` |
| Void verb | "Void receipt" | "Void Payment" | **"Void receipt"** | `receiptDetail.phone.void.action` vs `paymentsList.voidPayment` |
| Receipt states | Inherits desktop skeleton before branch | `ReceiptDetailSkeleton` | **Fix phone**: frame state | `receipt.tsx:99-100,213` |

#### Student accounts `/finance/accounts` and account `/finance/accounts/$studentId` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Primary action (list) | **None** | Take a payment | **(b)** (an upright accountant reaches it from Today; admins have no way) | `accounts/index.tsx:155` |
| Paging | Server, 50 | Full drain | **(a)** (25) | `PhoneAccounts.tsx:69-70` |
| Wording | "Accounts"; "Paid up"; "Search by name or student number" | "Student accounts"; "Nothing owed"; "Search a child" | **One set**: "Student accounts", "Paid up", "Search by name or student number" | `phoneLists.accounts.title`, `accountsList.phone.paidUp` vs `accountsList.*` |
| Account primary | `StickySaveBar` Take a payment when owed | Header button | **(c)** | `PhoneAccount.tsx:84-92`; `AccountHeader.tsx:135` |
| Optional fees | Sheet + picker + confirm sheet | Inline confirm row; hand-rolled `PreviousDuesDialog` | **(c)** inline on desktop; **(a)** dialog → `Modal` | `PhoneOptionalFees.tsx:96-134`; `PreviousDuesDialog.tsx:78` |
| Status | Raw `state-success-fg` "In credit" | Band / `FinanceStatusChip` | **(a)** tone map | `PhoneAccounts.tsx:82` |

#### Finance setup and bulk (SETUP, Desk): `invoices/generate`, `agreements/*`, `credit-notes/*`, `configuration/*`

| Page | Phone treatment | Problem on phone | Call | Evidence |
| --- | --- | --- | --- | --- |
| `/finance/invoices/generate` | None | Desktop grid; 4 Modals with no presentation; `w-56` pill | **(c)** Desk; on phone show read-only status + "open on a larger screen" (as `PhoneSchoolAbout` does) | `BillStudentsPage.tsx:130-292`; `FeeList.tsx:139` |
| `/finance/agreements` (+ create, detail, change) | None | `w-80` pill, fixed 240 px grid, `min-w-max` table, 560 px form basis, `max-w-3xl` hand-rolled dialog | **(c)** Desk; phone gets a read-only agreement list and detail (parents ask at the counter) | `AgreementsList.tsx:100-124`; `create.tsx:61`; `EndAgreementDialog.tsx:106` |
| `/finance/credit-notes` (+ new) | None | `min-w-max` table, hand-rolled dialogs, Create in a non-sticky aside | **(c)** Desk | `CreditNotesList.tsx:62-63`; `CreditNoteFormPage.tsx:185-187` |
| `/finance/configuration/fee-structures` (+ forms) | Frame only | Desktop content inside the frame: `min-w-max` table, `w-72` pill, `grid-cols-12` month strip, Save in aside | **(c)** Desk; read-only rows on phone | `FeesList.tsx:50-125`; `FeeFormPage.tsx:214,242` |
| `/finance/configuration/discount-rules` (+ forms) | Frame only | `min-w-max` table, hand-rolled delete dialog | **(c)** Desk | `DiscountRulesList.tsx:46-47`; `DeleteDiscountRuleDialog.tsx:44` |

#### People overview `/people` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Above content | 2 stat cards ("In today", "Away"), Needs you (sign-in first) | `PulseBand`: "On staff", "Set up to work", "Logins" | **(a)** | `PortraitPeople.tsx:88-142`; `P/routes/overview.tsx:183-197` |
| Primary action | Landscape "+"; upright none | Message staff, Record leave, Add staff | **(b)** "Record leave" on phone (a daily job) | as cited |
| States | Frame state; **no `OfflineBanner`** | Error block, `<p role=status>` | **(a)** | `overview.tsx:81-86,255` |
| "In today" | Two denominators across phone layouts | "working today" | **One function** (§5.2 #17) | – |

#### Staff `/people/staff`, staff record, staff form (CORE / SETUP)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Primary action | `trailing` "+" **hidden upright** | "Add staff" | **Fix phone** (X5) | `PhoneStaff.tsx:152-158` |
| No login / invited tone | **warning** "No sign-in" | **neutral** "No login" | **(b→a)**: warning (blocks attendance and marks; PE-1) | `badges.ts:8`; `parts.tsx:112` |
| Suspended tone | danger | `TodayChip` danger, `StaffStatusBadge` **warning** | **One: danger** | `badges.ts:5`; `StaffStatusBadge.tsx:25` |
| Wording | "No sign-in", "New" | "No login", "New this year" | **One: "Can't sign in"** (the phone spec's own word), "New this year" | `staffList.phone.*` vs `login.none`, `chips.new` |
| Record status pill | Raw `state-danger-*` classes | `TodayChip`, `StaffStatusBadge` | **(a)** `StatusBadge` | `PhonePerson.tsx:111` |
| Record edit | "Edit record" | "Edit details" | **One verb** | `profile.phone.editRecord` vs `profile.edit` |
| `/people/staff/new` | No phone treatment; hand-rolled sticky bar; `w-48` input | Full page | **(c)** full page; **fix** `StickySaveBar` and widths | `StaffFormPage.tsx:370-772` |

#### Leave `/people/leave` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Record leave | Pushed screen + `StickySaveBar` | Inline side panel (`?rec`) | **(c)** | `PhoneRecordLeave.tsx:92,164`; `leave.tsx:351-353` |
| Primary action | "+" **hidden upright** | "Record leave" | **Fix phone** (X5) | `PhoneLeave.tsx:140-146` |
| Status | `StatusBadge` via `STATE_TONE` (duplicated in `PhonePersonRecord.tsx:28`) | Raw `state-warning-fg` text + `Chip` | **(a)** one tone map | `PhoneLeave.tsx:48`; `LeaveList` :126-130 |

#### Staff attendance `/people/attendance` (CORE)

| Aspect | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| Save | `StickySaveBar` "Save staff attendance" | Hand-rolled fixed bar "Save {date}" | **(a)** | `PhoneAttendance.tsx:170-175`; `P/routes/attendance.tsx:222-228` |
| Day picking | Day sheet | 31 day buttons | **(a)** | – |
| On-leave tone | **warning** | **neutral** | **One** (neutral: leave is expected, not a problem) | `PortraitAttendance.tsx:140`; `P/lib/people/attendance.ts:15` |
| Read errors | Frame error + retry | **None** (save toasts only) | **(a)** | `P/routes/attendance.tsx:97,101` |
| Wording | "Staff attendance"; "Not in" / "Leave" | "Attendance"; "Absent" / "On leave" | **(a)** title "Staff attendance"; **(b)** "Absent" / "On leave" | `attendance.phone.*` vs `attendance.status.*` |

#### Settings and setup pages (SETUP)

| Page | Phone | Desktop | Call | Evidence |
| --- | --- | --- | --- | --- |
| `/settings/school` | Pushed, school name as title; Meter + rows; no NextSteps, Facts or branding; status dot raw `state-*-mark` | `sr-only` h1 "School overview"; NextSteps, YearStrip, 6 AreaCards, `StatusBadge` | **(c)** richer desktop; **(a)** status → `StatusBadge` | `PhoneSchoolOverview.tsx:43-47,337`; `overview.tsx:94,190-193,305-329` |
| `/settings/school/about` | Name-only edit ("open this page on a larger screen") | Full form, `UnsavedChangesBar`; plain `animate-pulse` loading | **(c)** Desk stance; **(a)** shared skeleton | `PhoneSchoolAbout.tsx:73-270`; `ConfigurationTab.tsx:176` |
| Wording (about) | "Full name", "Address" | "Display name", "Location and contact" | **One set** ("Full name", "Address") | `schoolPages.phone.nameSheet.*` vs `schoolProfile.fields.name` |
| `/settings/school/attendance` | **No visible title** (frame without `back`) | Breadcrumb names it | **Fix phone** | `S/pages/settings/school/attendance.tsx:40` |
| `/settings/workspace` | `StickySaveBar`, PickerSheet, frame state + retry | `UnsavedChangesBar`, Select, error card "Retry" | **(c)** controls; same i18n key for "Discard" | `workspace.tsx:74-83,295-301`; `PhoneWorkspace` 75-82,130-140 |
| `/settings/organization` | SearchBar "Find a school or {local}"; ⋯ "Add to the organization"; empty = bare `<p>` | Search "Find a school, code or {local}"; raw `<table>`; "New school" / "Add {local}"; empty `SettingsCard` | **(c)** layout; **(a)** empty state; **one** placeholder string | `organization.tsx:88-175`; `PhoneOrganization` 154-185 |
| `/settings/preferences` | Frame error + retry | Card "Try Again" | **One retry label** ("Try again") | `preferences.tsx:96-132` |
| `/settings/account`, `/security`, `/people/roles`, `/academics/setup/grades` | One responsive layout (pushed frame via `back`) | same | **Same** ✔ (fix `TwoStepSetupModal` presentation, X7) | `account.tsx:237`; `security.tsx:488`; `TwoStepSetupModal.tsx:63` |
| `/academics/setup/rooms` | Grid adapts; Drawer/Modals not `auto` | – | **Fix phone** (X7) | `RoomsCard.tsx:246`; `DepartmentsCard.tsx:217` |
| `/academics/setup/year` | Pushed, back "Academics"; months by term; actions in a "More" sheet; **no `StatusBadge`**; error + retry | Visible h1, `StatusBadge`, year select, old-planner button, 5 figures, timeline; error **no retry** | **(b)** status badge on phone; **(a)** retry and months-by-term on desktop | `PhonePlanner.tsx:103-207`; `DesktopPlanner.tsx:50-141`; `year/index.tsx:71,78-80` |
| `/academics/setup/periods` | Subtitle hours; old planner as a row | h1 + table + old-planner button | **(c)**; "Edit in…" vs "Open in…" until D2 | `PhonePeriods.tsx:20,46`; `DesktopPeriods.tsx:21-86` |
| `/people/access` | Frame on phone, but the **table is the default view**; Invite in a pagebar; 11 Modals not `auto` | Table/cards toggle; Invite button | **Fix phone**: cards by default on phone, Invite as a pushed form or sheet (X7) | `access.tsx:79,272-276`; `PeopleViews.tsx:40-41,90` |
| `/calendar` | Pushed, 3 views, layers in a sheet, **no search** | 5 views, sidebar mini-month + layers, search | **(c)** views and sidebar; **(b)** search on phone (Q in §12) | `S/pages/calendar/index.tsx:337-381`; `UI/calendar/CalendarToolbar.tsx:38,383-397` |

### 10.3 One tone per status (the colour table W4 implements)

| Status | Phone today | Desktop today | One tone |
| --- | --- | --- | --- |
| Class attendance not taken | warning | crayon-blue | **warning** |
| Class attendance taken | success | crayon-teal | **success** |
| Exam draft / scheduled / in progress / closed / published | neutral (all) | neutral / blue / orange / violet / teal | **desktop's** (`lib/exams/status.ts:10-16`) on both |
| Invoice overdue | danger (upright), warning (landscape) | danger | **danger** |
| Staff can't sign in | warning | neutral | **warning** |
| Staff suspended | danger | danger / warning | **danger** |
| Staff on leave (attendance) | warning | neutral | **neutral** |
| Payment voided / cancelled | neutral "Voided" | neutral "Cancelled" | neutral **"Voided"** |
| School status (active/paused/closed) | raw dot classes | `StatusBadge` `SCHOOL_STATUS_TONE` | `StatusBadge` |

### 10.4 Wording pairs to unify (phone word ↔ desktop word → one)

| Concept | Phone | Desktop | One word |
| --- | --- | --- | --- |
| Class section | Classes | Classrooms | Classes |
| Marks entry | Enter marks | Record marks | Enter marks |
| Admit flow | (AdmitSheet) | Enrol student / Add student / Admit {name} | Admit student |
| Money owed and late | Overdue | Late / Owed now | Owed (total) · Overdue (late part) |
| Take payment | Take a payment | Take a payment / Record Payment (invoice) | Take a payment |
| Zero balance | Paid up | Nothing owed | Paid up |
| Cancelled payment | Voided / Void receipt | Cancelled / Void Payment | Voided / Void receipt |
| Staff sign-in | No sign-in | No login | Can't sign in |
| Staff attendance title | Staff attendance | Attendance | Staff attendance |
| Absent / on leave | Not in / Leave | Absent / On leave | Absent / On leave |
| Edit staff | Edit record | Edit details | Edit details |
| Today needs | Needs you | need attention | Needs you |
| Retry | (frame) / Retry | Try Again / Retry | Try again |
| Marks dimension | paper | subject | Q for the annotation session |

---

## 11. Open questions for the CEO

The code cannot decide these.

| # | Question | Why it matters | Default if unanswered |
| --- | --- | --- | --- |
| Q1 | Do old URLs (`/finance/billing`, `/academics/gradebooks`, `/settings?tab=…`) need to keep working for printed guides or bookmarks? | Decides whether W1-B deletes the redirects or keeps a small compatibility map | Delete the redirects, keep the 15-key `?tab=` map one more release |
| Q2 | Is the online payment-gateway setup (`/finance/configuration/payment-gateways`) a V1 feature? | It is fully built (114 LOC plus services) but has no link | Link it under Finance › Configuration for admins |
| Q3 | Is a separate "Teachers" view needed, or is `/people/staff` (filter Role = Teachers) enough? Do Curriculum, Agreements, Credit notes and Repeats need a sidebar place, or can they be links from their module overview and list? | `/academics/teachers` is orphaned. Module sidebars must shrink to 4 places to match the dock | Kill Teachers. Curriculum, Agreements and Credit notes become links |
| Q4 | Is the A–F/GPA classroom report card (`A/routes/grades/report-card.tsx:34-46`) ever used for PABSON? | It is US-style. PABSON uses exam result cards (`ResultCardsTab`) | Kill it |
| Q5 | Should desktop get a real Schools overview for multi-school admins, the hub widened, instead of redirecting `/schools` into Settings › Organization? | HIG §11.7 calls the redirect a defect on phone; desktop repeats it | Yes: the hub, widened, under the same `/schools` route |
| Q6 | Does the roll call's 30-second server autosave (`useOfflineAttendance`) count as "1 write per intent"? | It is a write on a timer | Keep it, but only while dirty and offline-recovering; confirm in code during W2 |
| Q7 | Which single rule is right for "class attendance taken"? Any record, all students recorded, or `classroomToday`'s rule? Which default student list: active, or active + pending? Which at-risk threshold: 80 or 90, over which window? | W2 must pick one. Today, three rules show different numbers | Taken = every enrolled student has a mark. List default = active. At-risk = < 80 % over the term |
| Q8 | Should the phone keep its landscape variants (`PhoneOverview`, `SchoolToday`, `TeacherToday`, `AccountantToday`, the inline tabs)? Or should landscape use the tablet layout? | Landscape doubles the phone view count, and its figures already diverge from portrait (the Needs-you threshold is >30 vs >60) | Landscape uses the portrait layout with the inline bar; delete the landscape-only views in W3 |
| Q9 | Desktop Take payment drains all `/payments` once a payer is picked (`useTakePayment.ts:161`). What is that history for on the desktop counter? | It is the slowest read on the busiest screen | Replace it with the account's last N payments |

---

## 12. Prep for the annotation session (after the W1 pruning lands)

The owner will walk a preview environment page by page, annotating screens, controls and flows. Those pages are then designed from the annotations. This section sets that session up. **Nothing here is built now.**

### 12.1 Ground rules

- **Environment:** the preview deployment of `main` after W1 merges, signed in to the **internal-dev test tenant only**. Never the pilot tenant, never production data.
- **Roles:** use the test tenant's account for each persona. Personas follow the e2e fixture roles in `docs/testing/agent-e2e-guide.md`: `TenantAdmin`, `Principal`, `Teacher`, `Accountant`, `Parent`, `Student`. Writes are fine on internal-dev for validation; no settings or flag flips.
- **For each page, review it at:**
  - 375 × 812 (phone, PWA installed if possible);
  - 820 × 1180 (tablet);
  - 1280 × 800 (laptop).
- **Annotate in three colours:** keep · change · remove.
- **For each page, record:**
  - the decision metric and the primary action the owner expects (§7.3);
  - every figure the owner would remove from the top of the page (§4.1 lists them);
  - any §10 mismatch row where the owner disagrees with the (a)/(b)/(c) call.
- **Screenshots** taken during the session stay out of the repo unless they show generic sample data only.

### 12.2 Review order, persona and the questions to decide

The order is by daily frequency × persona reach (§1). Paths are preview URL paths.

| # | Page (path) | Sign in as | Questions the owner decides on this page |
| ---: | --- | --- | --- |
| 1 | `/home` | `Principal`, then `TenantAdmin`, `Teacher`, `Accountant` | 1. On a laptop, should Home be the phone's Today deck, widened (D3), or keep a KPI band?<br>2. Which one figure per module belongs on Today, and which move to the module overview (§4.2)?<br>3. What should an accountant's desktop Home be? Today it is the admin's<br>4. The five Today cards that are never fed (`comingUp`, `staffAway`, `marks`, `yourStudents`, `dueWeek`): feed them or drop them?<br>5. Greeting ("Good morning") or the school name and date (HIG §11.5) at the top? |
| 2 | `/academics/classrooms` → a class → take attendance (`?tab=progress&mode=attendance`) | `Teacher`, then `Principal` | 1. Is "Classes" or "Classrooms" the word, everywhere?<br>2. One rule for "taken" (Q7): which?<br>3. Desktop roll call: keep the ~14 controls, or match the phone (day, ⋯, search > 25, sticky Save)?<br>4. Should students default to present on desktop too (phone does, `TakeAttendanceStep.tsx:57`)?<br>5. "Not taken": warning (phone) or blue (desktop)? |
| 3 | `/finance/payments/record` | `Accountant` | 1. Is the desktop counter's layout right as it is (it is the cleanest desktop page)?<br>2. Should the payer's full payment history load on the counter (Q9)?<br>3. Do duplicate fee lines count in "owed" (phone yes, desktop no)?<br>4. Where does "Send to guardians" go while it is backend-pending? |
| 4 | `/finance` | `Accountant`, then `Principal` | 1. Which single figure leads: Collected today, Overdue, or Owed now?<br>2. Month strip: keep on desktop, or move it behind "Summary"?<br>3. Should "Take a payment" be the primary action here on every viewport (the phone has only a search)?<br>4. Needs-you threshold for late invoices: > 30 or > 60 days? |
| 5 | `/academics/students` | `Principal`, then `Teacher` | 1. Default list: active only, or active + pending (they differ today)?<br>2. Which of the ~25 desktop controls stay above the list (search, Class, Status, Export)?<br>3. Should the PulseBand ("Today", "To check") become a summary line + disclosure?<br>4. Should Families and Enrollments be tabs (desktop) or rows (phone) on both? |
| 6 | `/finance/accounts`, `/finance/invoices`, `/finance/payments` | `Accountant` | 1. Server-paged lists with a summary line instead of the band (D4): yes?<br>2. On phone an invoice row opens the student account (`PhoneInvoices.tsx:186`); should it open the invoice?<br>3. One set of status chips per list, or a filter sheet on desktop too?<br>4. "Owed now" vs "Overdue": one word or two meanings? |
| 7 | `/academics/exams` → an exam → marks | `Principal`, then `Teacher` | 1. Should the phone show the five status colours (it flattens them to neutral)?<br>2. Stage groups (phone) or status chips (desktop) as the one model?<br>3. Desktop month strip and meters: keep, or move behind disclosure?<br>4. "Paper" or "subject" in the marks picker? |
| 8 | `/people`, `/people/staff`, `/people/leave`, `/people/attendance` | `Principal`, then `TenantAdmin` | 1. "Can't sign in": should it include disabled accounts (three definitions today)?<br>2. "In today" denominator: register lines or marked entries?<br>3. Desktop staff attendance: a 31-button day strip, or a day picker as on phone?<br>4. The permanently disabled "Import" and the "Coming soon" Pending chips: hide until built? |
| 9 | `/academics` | `Principal` | 1. Desktop: hero greeting + FactsLine, or the phone's four tiles + attendance by grade, widened?<br>2. Which reads can go (staff is read and unused)?<br>3. Is a "Set up in…" row enough, given setup leaves the sidebar (§7.1)? |
| 10 | Account surface: avatar menu (desktop), account sheet (phone), `/settings` | `TenantAdmin`, then `Teacher` | 1. Approve the D1 Settings list (§3.1)<br>2. Should the desktop avatar menu carry the same setup groups as the phone sheet?<br>3. Should admins get a "You" group in the sheet?<br>4. Should the school row open the Schools hub? |
| 11 | `/settings/school`, `/settings/school/about`, `/settings/school/attendance`, `/settings/workspace`, `/settings/organization` | `TenantAdmin` | 1. The phone edits only the school name ("open on a larger screen"): is that acceptable (Desk stance)?<br>2. Attendance policy: stays in Settings (school-wide), or moves to People?<br>3. Desktop `/schools`: a real overview (Q5)?<br>4. Branding: Settings or Organization? |
| 12 | `/academics/setup/year`, `/periods`, `/grades`, `/rooms` | `Principal` | 1. D2: what must the new planner write before the old one goes (terms, holidays, bells, set current)?<br>2. Desktop planner: 5 figures + timeline, or the phone's months by term?<br>3. Rooms: side drawer on phone, or a pushed form? |
| 13 | `/finance/configuration/fee-structures`, `/discount-rules`, `/finance/invoices/generate`, `/finance/agreements`, `/finance/credit-notes` | `Accountant` | 1. Desktop-first with a read-only phone view: agreed for each?<br>2. Payment gateways: link or remove (Q2)?<br>3. Which backend-pending buttons should hide rather than toast? |
| 14 | `/people/access`, `/people/roles` | `TenantAdmin` | 1. Phone default: cards instead of a table?<br>2. Invite: a pushed form on phone instead of a centred dialog?<br>3. Is Roles a page, or help text inside Access? |
| 15 | `/calendar` | `Principal`, then `Teacher` | 1. Should Calendar be a dock place (phone spec D5)?<br>2. Phone search: needed?<br>3. Five views on desktop vs three on phone: keep? |
| 16 | `/parent-portal`, `/student-portal` (today's, for reference only) | `Parent`, `Student` | 1. Confirm the P10 places (§7.4)<br>2. What does a parent do first: fees, attendance or results?<br>3. Should the portal work for a parent with two children at different schools? |

### 12.3 Prototype first, or small fix only

The design-canvas rule ("prototype before build") applies to every page whose *layout model* changes. Pages that change only tokens, words or a missing state go straight to small PRs.

| Needs a design-canvas prototype before any build | Small fixes only (W4) |
| --- | --- |
| Desktop Home = Today, all four staff personas (#1). Largest change, first screen | Status-tone unification: classroom "not taken", exam statuses, school status dot (§10) |
| Desktop list data view: one board for Students and one for Payments, showing band → summary line + disclosure, toolbar, card ↔ table (#5, #6). It becomes the template for every list | Wording pairs (§10.4) |
| Module overviews at desktop width: Academics, Finance, People (#4, #8, #9) | Missing states: Students, Classrooms and Academics-overview error states; desktop year error retry; organization phone empty state |
| Navigation grammar: sidebar/rail driven by persona places, and the avatar menu as the account surface (#10) | `presentation="auto"` on the rooms drawer and modal, `TwoStepSetupModal` and the 11 access dialogs |
| Desktop roll call and marks entry, aligned to the phone (#2, #7) | Attendance-policy page title on phone; Access cards by default on phone |
| Desktop Schools overview (Q5) | Account sheet "You" group for leads; school row → `/schools` |
| P10 portals (#16): second design round, already planned (#768) | Debounce `WhoField`; `PhoneStaff` search ≥ 2 characters, 300 ms |
| The new year planner with writes (#12, D2) | Repoint the dead `/finance/billing` and `/academics/gradebooks` links (part of W1-B) |

---

## Appendix A: SHA, commands and how counts were derived

**Audited SHA:** `f06fb18f0f37862dc3134997cd6815eb886f1241` (`origin/main` at 2026-12-05, `git fetch origin main && git rev-parse origin/main`). Worktree on branch `docs/screen-pruning-unification-audit`.

| Count | Value | How |
| --- | --- | --- |
| Route definitions | **153** | `grep -c "createRoute(" apps/*/src/router.tsx`: shell 63, academics 40, finance 30, people 7, analytics 10. Shell line 660 sits inside `Object.entries(MOVED_FROM_SETTINGS).map` and makes 4 routes, so shell = 66. Cross-checked against each `addChildren` tree. Root routes (5) not counted |
| Redirect-only routes | **32** | Routes whose `beforeLoad` always throws `redirect` and have no page: shell 9 (627, 635, 4 × 652-667, 677, 751, 924), academics 17 (`grep -c "throw redirect"` = 17), finance 6 |
| De-facto redirects in prod | **6** | Traced by hand: `/settings/auth-debug`, `/academics/students/enrollment`, `/academics/calendar`, `/settings/school/year`, `/settings/organization/schools/$schoolId`, `/schools` (desktop) |
| Null / placeholder routes | 12 | Analytics 5 `() => null` + 5 placeholder pages; shell `/settings/` index; `/analytics/$` parked |
| Phone-only files | **78 files, 13,502 LOC** | `find apps packages \( -name 'Phone*.tsx' -o -path '*/phone/*' \) -type f`, excluding tests (42 test files), then `wc -l`. Shell 24/4,794 · academics 27/4,309 · people 15/2,202 · finance 10/1,873 · packages 2/324 |
| Phone/desktop branch points | shell 20, academics 18, finance 11, people 7, packages 13 | `grep -rlE "useIsPhone\|useShellLayout\|phone-portrait"`, non-test. **Excluding phone-only files:** shell 17, academics 14, finance 8, people 5. The brief's 16/12/7/5 is close; the difference is files added since |
| Stat-band users | 21 files | `grep -rlE "<(StatBand\|StatCard\|StatTile\|StatStrip\|KpiCard\|…)\b"`. Product (non-landing, non-dev, non-analytics) users: `AdminCommandCenter`, `TeacherDashboard`, `ParentOverviewPage`, `FeeStatStrip`, `StudentHomePage`, academics `OverviewTab` (profile), `routes/calendar`, `routes/teachers`, `PortraitPeople`, finance `InvoiceSummaryBand`, `ReceiptSummaryBand`, `PaymentStateDetail`, finance `PortraitOverview`. The desktop list "bands" (`OverviewBand`, `InvoicesBand`, `PaymentsBand`, `AccountsBand`, `StaffBand`, `ExamsBand`, `PulseBand`) are separate components, not `StatBand` |
| `TablePresetTabs` consumers | **1** (dev page) | `grep -rln TablePresetTabs apps packages`, excluding `packages/ui` itself. **Refutes** the brief's "3 Finance components" |
| `DataTable` consumers | 3 | `TeacherTable.tsx:15` (orphan page), `OrgNetworkManager.tsx:22`, `LeaveManagement.tsx:29` |
| Old planner chain | **5,106 LOC** | `wc -l`: `pages/settings/school/year/*` 2,823 (11 files) + `components/settings/{academic-setup,bell-schedule}/*` 1,246 + `RebuildCalendarCard` 119 + `BlocksPanel` 358 + `BlockDrawer` 560. Importers checked per file by `grep -rln "/<Name>'"`: each is imported only from the old planner or from each other. `MonthGrid` (337) is excluded because it is exported via `components/calendar/index.ts` |
| Analytics | 2,122 LOC + 135 test LOC | `find apps/analytics -name '*.ts*'` + `wc -l`. Unreachable: `S/lib/app-modules.ts:5-9`, `apps/shell/package.json` |
| Inbound-link checks | – | For every KILL row: `grep -rn "<path literal>"` across `apps/` and `packages/` (the `to:`, `href` and `navigate` forms, plus the `_splat` form for remote paths), excluding tests. Results are in each row's "Nav entries" cell |
| Service worker / persistence | 0 | `grep -rnE "serviceWorker\|workbox\|persistQueryClient\|createSyncStoragePersister\|indexedDB\|idb-keyval"` outside `node_modules`: no hits. Storage writes from `grep -rnE "(localStorage\|sessionStorage)\.setItem\|persist\("` |
| Flags | `calendarHomes: 'all'`; `acadCourseDetail: 'all'`; `acadOverviewToday: 'all'` (unread); 15 academics flags `'off'` | `packages/config/src/calendar-flags.ts:14-16`; `packages/config/src/acad-flags.ts:19-37` |

**Hypotheses, plainly:**

- **H1 confirmed, and worse.** Five figures share a label but not a definition (§4.2).
- **H2 confirmed.** Take payment is the good pattern, with a totals bug (§5).
- **H3 mixed:**
  - Orphaned, confirmed: `/academics/teachers`, `/academics/students/enrollment`, `/finance/configuration/payment-gateways`.
  - In-page only, desktop only: `/academics/students/reports`, `/academics/classrooms/report-card`.
  - **Refuted as orphan:** `/academics/calendar`. It is linked (`AttendanceTab.tsx:211`) but redirects to `/calendar`, and the remote page behind it is unreachable.
  - `/dev/design-system` *route* ships in prod and the page refuses to render.
- **H4 confirmed in substance**; the fold itself was not measured, and the toolbars are not the shared `DataTable` (§4.1).
- **H5 confirmed** (no service worker, no persister), but student attendance drafts, mark drafts and payment and onboarding data sit in web storage and survive sign-out (§8.2).

**Method:** the code was read in three areas: (1) shell, Settings and navigation, (2) academics, and (3) finance, people, analytics and the `packages/ui` data-view primitives. Every claim that carries a file:line comes from a cited trace; these were re-checked a second time: route counts, flag values, phone footprint, orphans, `TablePresetTabs`, `WhoField`, old-planner importers, storage and sign-out.
