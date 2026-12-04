# Production spike: phone and desktop review after #753 (2026-12-04)

Evidence-only record for HQ. It proposes no fixes: another agent verifies each item and files tickets in order.

## Scope and method

- **Build under review:** production `edforge.app`, frontend `0cbe2b90` (#753, deployed 2026-12-04 15:08 UTC), backend edforge#1608 (runner build 23).
- **Tenants:**
  - **Test:** the internal-dev test tenant.
  - **Pilot:** the PABSON pilot school, read-only (pages, tabs and menus opened; nothing saved). The pilot is a once-a-day attendance school with 610 students, 116 classrooms, 24 staff and one school in its organization.
- **Viewports:** phone 375×812 and desktop 1440×900, in the Claude desktop app's browser pane (Chromium) over fast Wi-Fi.
- **Measurements:** made in the page with `performance` entries and DOM queries.
- **Route sweep:** every link in each module's sidebar (35 routes), plus `/schools` and `/analytics`.
- **Component paths:** traced from the routers (`apps/shell/src/router.tsx` and the MFE `router.tsx` files) where the column names a file. "Route component" means the trace stopped at the route component.
- **No names:** no student, staff or tenant identifiers are recorded. The pilot is not named.

Severity: **S1** wrong data or data loss · **S2** broken or blocked flow · **S3** misleading or confusing · **S4** noise or polish.

## Cross-cutting

| ID | Sev | Finding | Evidence | Where |
|---|---|---|---|---|
| X-1 | S1 | **The BS date is one day ahead** on every screen: "19 Mangsir 2083" on 4 Dec 2026 (correct: 18). The calendar draws Mangsir 2083 as starting on Nov 16 (correct: Nov 17). | Both tenants, both viewports | The frontend pins `@aibrains/shared-types ^0.108.0` in 10 `package.json` files; the corrected table is in 0.109.0 (edforge#1608). |
| X-2 | S3 | **AD year labels on a BS school:** "School year 2026-2027", "Exams · academic year 2026-2027", the Classrooms year picker "2026-2027", and the fees card "2026-2027". | Pilot | Year, Exams, Classrooms, Today |
| X-3 | S3 | **Labels disagree** between the sidebar, the breadcrumb and the h1. | Both tenants, desktop | See the table below. |
| X-4 | S4 | Helper paragraphs under headings and cards: on Settings ("You and your organization's admins can see these…"), the Academics hub ("Cards follow the school year. Tap Edit…"), and the Calendar layers ("Exams, fee due dates and staff leave join the calendar later"). | Both | Settings, Academics hub, Calendar |
| X-5 | S3 | **"Coming soon" is still shipped:** the `/analytics` page ("Analytics is coming soon … temporarily unavailable", with a 3-item sidebar module), and the People hub's Teaching load card ("Periods a week · Coming soon"). | Both | Analytics module; `apps/people/src/routes/overview` |

**X-3 detail:**

| Sidebar | Breadcrumb | h1 |
|---|---|---|
| Periods and bells | Periods | Periods and bells |
| Grades and classes | Grades and classes | Grade levels |
| School year & terms | School year & terms | School year 2083 / 2026-2027 |
| School profile | (school name) | School overview |
| Attendance policy | Attendance policy | Attendance rules |
| Activity log | Activity | Activity |
| Users & access | Users & access | Users & Access |
| Student Accounts, Credit Notes, Fee Structures, Discount Rules (Title Case; Finance only) | Student Accounts / Fee Structures | sentence case |

## Phone shell

| ID | Sev | Finding | Evidence | Where |
|---|---|---|---|---|
| SH-1 | S4 | **The dock is a flat, opaque strip.** The active tab is shown only by tint and stroke width. There are no badges, although "Needs you" counts exist on every hub. All five items are the same 75 px width with permanent labels. | Computed style: `background rgb(14,19,18)`, `backdrop-filter: none`, `box-shadow: none`, `position: static`, 1 px top border at 7 % alpha. Height 54 px; items 75×53; no badge element. | `apps/shell/src/components/layout/TabBar.tsx:83` (classes), `:96–99` (items), `apps/shell/src/lib/phone-persona.ts` (tab set) |
| SH-2 | S3 | **Today opens with a date line and a school switcher.** "Friday, 19 Mangsir 2083" sits above "<school> ›", and the switcher is shown in an organization with one school. Together they take the top 76 px before any content. | `h1` top 32, bottom 76; the h1 is inside a button with a chevron. Pilot Settings › Organization shows "1 school". | `apps/shell/src/components/layout/TodayHeader.tsx` |
| SH-3 | S3 | **Two title styles across sibling hubs.** Students uses a compact centred "Students ⌄"; Academics and Exams use a large left title. "+" takes a full 50 px row on Students. | Test, phone | Academics MFE (route components) |
| SH-4 | S3 | **The Academics sections (Students, Classrooms, Exams, Curriculum) are reachable only from a chevron on the title.** The sheet mixes these daily destinations with four setup rows (year, periods, grades, rooms) and scrolls past the fold. | Test, phone | Academics title menu |
| SH-5 | S4 | **Opening a classroom shows a blank page for about 1 s.** The "Classrooms ⌄" title stays and there is no back row. | Test, phone | `/academics/classrooms/:id` |
| SH-6 | S3 | **Toasts sit over the bottom action bar** and block "Save" until each one is closed. One save produces two toasts ("Attendance saved" and "Attendance saved for 3 students: …"). | Test, phone, attendance | Roll call (see AC-1) |

## Network: what a 4G user in Nepal gets

**Measured** on `/home`, phone, pilot, warm HTTP cache (no service worker):

**Static assets:**
- JS: 15 files, **752 KB compressed / 2.8 MB decoded**.
  - The two largest chunks: 376 KB and 225 KB compressed (1.44 MB and 0.89 MB decoded).
- CSS: 44 KB. Font: 47 KB.
- So a cold first visit downloads about **870 KB** before any data.
- `navigator.serviceWorker.controller` is null: no offline shell, and a repeat visit relies on the HTTP cache only.

**API: 17 requests in two waves.**
- **Wave 1** starts at 260 ms. It is 9 parallel bootstrap calls (`users/me`, permissions, preferences, tenant, settings, schools, the current year, configuration, and security sessions). TTFB per call:

  | Call | TTFB |
  |---|---|
  | `security/sessions` | 2.48 s |
  | `users/me` | 1.48 s |
  | tenant | 1.23 s |
  | configuration | 1.19 s |
  | the rest | 0.8–1.1 s |

- **Wave 2** (the page data) starts at **2,065 ms**. It begins only after `users/me` returns (at about 1.75 s) and a lazy chunk loads (`3873.js` at 1,749 ms). Its calls: `attendance/overview` 0.68 s, `users` 0.73 s, `finance dashboard/summary` 0.38 s, then `attendance/alerts` at 2,757 ms.
- The last data arrives at **3.27 s on fast Wi-Fi**. The response bodies are small: 27 KB compressed in all. **The time is server latency and request chaining, not bandwidth.**
- Elsewhere: `/finance/invoices` took about 4.1 s to settle on the pilot and still showed a skeleton after 3.5 s on the test tenant. Hubs run 3–4 requests each, and typical calls take 1.0–2.4 s.

**Published Nepal mobile figures** (the only sourced ones found; samples are small and dated):
- **Latency** (Speedchecker, 2021): Nepal Telecom 145 ms, Ncell 172 ms ([nepalitelecom.com](https://nepalitelecom.com/2021/05/speedchecker-releases-nepali-telcos-mobile-data-speeds.html)).
- **Download** (NTA test, 2022): Ncell 17.2 Mbps average, Nepal Telecom higher ([nepalitelecom.com](https://nepalitelecom.com/2022/06/ntc-tops-the-mobile-data-speeds-nta-report.html)).
- **Experience:** Opensignal 2023 rated Nepal "Very Poor" (<40) on its experience score ([Opensignal](https://insights.opensignal.com/2023/11/01/mobile-network-experience-varies-significantly-across-south-asia)).
- **Ookla:** dropped Nepal from its 2025 mobile index over inconsistent data ([nepalitelecom.com](https://www.nepalitelecom.com/2025/06/nepal-out-of-ookla-mobile-broadband-speed-index.html)).
- **Coverage:** Kathmandu Post, Apr 2026, reports slow speeds and patchy coverage despite 4G growth ([Kathmandu Post](https://kathmandupost.com/science-technology/2026/04/14/4g-keeps-growing-fast-in-nepal-while-users-still-face-slow-speeds-and-patchy-coverage)).

**Estimate, not measured.** The pane cannot throttle, and no real-device test was run. The estimate is the measured waterfall plus transfer time and extra round trips:

| Profile (assumed) | Cold first load: 870 KB plus ~3 RTT setup | Plus 2 API waves at +1 RTT each | Home data visible |
|---|---|---|---|
| Typical 4G: 10 Mbps, 150 ms RTT | ~0.7 s + 0.45 s | 3.27 s + 0.3 s | **≈ 4.7 s** |
| Weak 4G: 2 Mbps, 300 ms RTT | ~3.5 s + 0.9 s | 3.27 s + 0.6 s | **≈ 8.3 s** |

This excludes JS parse and execute time for 2.8 MB on a mid-range Android phone, which was not measured and adds to both rows. **N-1 (S2):** a real-device measurement on Nepal 4G (or Chrome's throttling on a mid-range Android) is needed to confirm.

## Today: `/home`

Route component `apps/shell/src/pages/HomePage`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| T-1 | S1 | Pilot, phone | "1 of 116 classes marked · 57.7% present · usually 87.7%". The school's attendance policy is once a day (Settings › Attendance policy), but the denominator is 116 subject classrooms. 57.7 % comes from the single class marked. |
| T-2 | S1 | Pilot | **Attendance figures disagree across screens on the same evening.** Today (phone): 1 of 116 marked, 57.7 %. Classrooms (desktop, about 21:40 NPT): "0 of 116 classrooms expected today have taken it". Home desktop trend: "57.7 % to 100.0 %, average 81.7 %". The Academics hub shows 0 % for every unmarked grade (A-1). |
| T-3 | S3 | Test, phone | The hero says "1 of 10 classes marked" but its button says "See the 9 classes". "94.1% present · usually 94.1%" repeats itself. |
| T-4 | S4 | Both, phone | "Also now" rows are 3–5 lines of prose each ("Outstanding overdue amount requires follow-up", "93 students below 90% attendance over the last 30 days / Today 57.7% present · 30-day average 81.7%"). |
| T-5 | S3 | Test, phone | The h1 is the school's short code ("dev-pabson-school"), not its name. |
| T-6 | S3 | Both, desktop | No h1. The pilot's desktop Home has 1,296 words and **zero h2/h3**: one undivided block for screen readers. |
| T-7 | S4 | Test, phone | "This year so far" has one item, then empty space. |

## Academics

### Hub: `/academics`

Route component `apps/academics/src/routes/overview`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| A-1 | S1 | Pilot, phone | "Nursery is lowest today at 0%": every grade not yet marked shows **0 %**, and Grade 6 shows 100 %. During load the same card first said "No grade has attendance taken yet today". Test tenant: "Attendance today · 6% present" while Today said 94.1 %. |
| A-2 | S3 | Both, desktop | The h1 is "Good evening, <user name>", a greeting, not the page name. |
| A-3 | S4 | Pilot, phone | The term month strip squeezes 12 three-letter labels into one line, and they collide ("BhaAswKar"). |
| A-4 | S3 | Test, phone | The term card shows a raw exam name ("P15a 0785633 letter_gpa"; test data). "Closing the year: final exam marks / publish / promote" appears in Term 3 of 4. |
| A-5 | S4 | Test, phone | The avatar stack's initials are clipped ("AS AS +2"). |

### Students: `/academics/students`

Route component `apps/academics/src/routes/students`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| ST-1 | S3 | Test, phone | Compact centred title (see SH-3). "+" sits on its own 50 px row. A 60 px sticky search. Page 2,076 px. |
| ST-2 | S3 | Test, desktop | **4,764 words in one render.** No pagination visible on first load. The pilot desktop page has 2,650 words. |

### Classrooms: `/academics/classrooms`

Route component `apps/academics/src/routes/classrooms`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| C-1 | S1 | Pilot | **The seat count multiplies students:** "71% of 5190 seats filled" for 610 students. Seats are summed over 116 subject classrooms (about 8 per student). "2 under 40%". |
| C-2 | S2 | Pilot, phone | **116 rows, one per subject × grade-section** ("English — LKG 'A'"), every one "Not taken". The page is 8,108 px and 1,193 words. The rows sit under a "PLAYGROUP" heading that mixes Nur, LKG and UKG, and are sorted by subject, not by grade-section. |
| C-3 | S3 | Pilot, desktop | **All 116 cards render at once:** 4,388 words, 464 links (4 per card) and 241 ellipsis-truncated text nodes. |
| C-4 | S3 | Pilot, desktop | A real data warning is shown: "5 students are in classrooms whose course doesn't take their grade", across five UKG 'B' subject classrooms. It is evidence for C-2 and has no fix path in the flow. |
| C-5 | S4 | Test, phone | The "Not taken" pill is ambiguous. Long course names are filed under the wrong grade ("Sixth Grade - Environment…" under Grade 4; test data). |

### Classroom detail and attendance: `/academics/classrooms/:id?tab=progress&mode=attendance`

Phone roll call: `apps/academics/src/components/classrooms/progress/steps/attendance/{PhoneRollCall.tsx,useRollCall.ts}`.

**AC-1 (S1): false "Someone else saved this day", then an offer to delete the saved marks.** Reproduced on the test tenant, phone, in a 3-student classroom on a day with nothing saved:
1. All three students start as Present ("Everyone starts present"). Mark student B Absent, pick the reason Medical, tap "Save 3 marks". `POST /api/academics/section-attendance/bulk` sends 3 records and returns 201. After a reload, the server holds 2 present and 1 absent.
2. Immediately after the save: "Someone else saved this day since you opened it: <student A>, <student C>. Your changes are kept." A and C now read as unmarked. The footer reads "0 present · 1 absent · 0 late · 2 not marked · Not saved yet · Save 2 marks".
3. Tapping "Save 2 marks" opens "Clear 2 saved marks? … will show as not marked". **"Clear and save" would remove A's and C's present marks.** Stopped at "Keep them".

Code path (`useRollCall.ts` on origin/main):
- `defaulting` requires `server.size === 0` (line 127). After the save the server has rows, so the students left at the default have no draft entry and fall back to `emptyEntry()`.
- `changedIds` then includes them, and `rollConflicts(loaded, server, changedIds)` flags them, because `loaded` is the empty snapshot taken at open (line 141).
- `clearedOnServer` proposes clearing them.
- `loaded` is reset only when `!dirty` (line 137), which never becomes true.
- `defaultPresent` is passed only for phones (`TakeAttendanceStep.tsx:57`), so the desktop roll call does not follow this path.

The copy is `classrooms.progress.roll.conflict` in `packages/i18n/src/locales/en/academics.json:3810`.

Classroom detail: a clean layout (Today / Class / Progress grouped rows, 812 px, 34 words). This is the reference screen for the phone pattern.

### Exams: `/academics/exams`

Route component `apps/academics/src/routes/exams`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| E-1 | S2 | Pilot | "No exams this year" in week 7 of Term 3. Every term shows 0 exams, including Terms 1 and 2, which have finished. |
| E-2 | S3 | Test, phone | Each row shows two statuses ("Ready to publish" plus a "Closed" pill). No grouping by stage. |
| E-3 | S3 | Pilot | Term names repeat their ranges, and the names disagree with the dates: "First Term (Baisakh-Asar)" runs 15 Baishakh – 8 Shrawan. "Baisakh" and "Baishakh" are both used. |

### Curriculum: `/academics/curriculum`

Route component `apps/academics/src/routes/curriculum`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| CU-1 | S3 | Both, phone | **A desktop dashboard on the phone:** the test tenant page is 7,680 px, 895 words and 64 taps; the pilot page is **12,308 px and 1,240 words** (61 courses). It has cards in cards (Catalog, Grades covered, To check), filter rows, and a legend before the list. "Add course" takes its own row, and the "Grade levels" tab label wraps. |
| CU-2 | S4 | Pilot, desktop | Course titles truncated ("English Grammar & Comp…"). |

## Calendar: `/calendar`

Route component `apps/shell/src/pages/calendar/CalendarRoute.tsx`; sidebar config `apps/shell/src/config/sidebar-modules.ts`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| CA-1 | S2 | Both, desktop | **No app navigation.** The Main navigation sidebar has 1 item ("Home"). Cause: `calendarModule` has `groups: []` (`sidebar-modules.ts:804–810`), and `detectModuleFromPath` maps `/calendar` to it (`:901`). The page also renders its own "Calendar sidebar" `aside`, giving two left columns, one of them nearly empty. |
| CA-2 | S3 | Both, desktop | Calendar is listed in the Academics sidebar (`sidebar-modules.ts:500–507`) and on Home. Clicking it from Academics switches to the empty calendar module, so the user leaves Academics. |
| CA-3 | S3 | Both, desktop | **The header title is ellipsis-truncated in every view at 1440 px:** "Mang…", "Nov 16 – De…", "14 – 20 Mangs…", "Apr 14, 2026 – Apr 1…". The h1, the AD subtitle, Today, the arrows, search and the view switcher share one row. |
| CA-4 | S3 | Test | Holidays show as "Holiday · closed" with no name. |
| CA-5 | S2 | Pilot | **Empty calendar:** the day view shows "School day · nothing else today", and the month view has no closures, no exam weeks and no events. |
| CA-6 | S3 | Both, phone | Pushed with "‹ Today" as the back target, even when opened from the account sheet. |
| CA-7 | S4 | Both | The layer panel promises features that aren't there ("Exams, fee due dates and staff leave join the calendar later"). |

## Academics setup

### School year & terms: `/academics/setup/year`

Route component `SchoolYearPlannerPage`, views `apps/shell/src/pages/academics-setup/year/{DesktopPlanner,PhonePlanner}.tsx`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| Y-1 | S1 | Pilot | **No holidays loaded:** "302 school days planned · 0 days closed · 0 of 4 terms with an exam week". Every month says "no days closed", so Dashain and Tihar count as school days. |
| Y-2 | S2 | Both | "Open in the old planner — Terms, holidays and the year itself are still changed there." See DC-1. |
| Y-3 | S3 | Both | "Locked while 2083 is open": the school week can't be changed without closing the year. |
| Y-4 | S3 | Pilot, desktop | The month strip pairs BS and AD abbreviations ("Bai Apr, Jes May…"). The year runs 15 Baishakh – 30 Chaitra; Term 1 starts on the 15th, the test tenant's on the 2nd. |
| Y-5 | S3 | Both | `/settings/school/year` redirects here (`legacy-redirect.tsx`), and the sidebar switches from Settings to Academics. |

### Periods and bells: `/academics/setup/periods`

Route component `apps/shell/src/pages/academics-setup/periods`.

| ID | Sev | Tenant / view | Finding |
|---|---|---|---|
| P-1 | S1 | Pilot | **The default bell schedule is a stub:** "Regular Day · bell schedule · 1 period · 10:00 to 10:45 · Default". The real sets are "Lower" (7 periods, 12:15–5:00) and "Nepal Standard (Sun–Fri)" (6 periods, 10:00–3:45). |
| P-2 | S3 | Pilot | The header says "School hours 10:00 to 5:00, taken from the sets", which mixes two different schedules. |
| P-3 | S3 | Test | A period set named "No set". "Periods" and "bell schedules" are presented as two concepts. |
| P-4 | S2 | Both | "Edit in the old planner — Periods and bell schedules are still changed there." See DC-2. |

### Grades and classes: `/academics/setup/grades`; Rooms and departments: `/academics/setup/rooms`

`SchoolGradesPage`, `SchoolRoomsPage`. Label mismatches only (X-3). The pilot's sidebar truncates "Rooms and department…".

## People

| ID | Sev | URL | Tenant / view | Finding |
|---|---|---|---|---|
| PE-1 | S2 | `/people` | Pilot | **22 of 24 staff can't sign in:** "21 people to invite", "3 people to remind", "21 numbers to add". The page says "Teachers need a sign-in to take attendance and enter marks". This is the evidence behind A-1, C-2 and E-1 being empty. |
| PE-2 | S3 | `/people` | Pilot, desktop | Teaching load card: "Periods a week · Coming soon" (X-5). |
| PE-3 | S4 | `/people` | Test | "Needs you" has 5 rows, all account housekeeping. "1 of 12 teachers has a timetable" is mostly a hint. |
| PE-4 | S4 | `/people/staff` | Both | "Needs attention" repeats the hub's "Needs you" block. |

Route components: People hub `apps/people/src/routes/overview`; Staff `apps/people/src/routes/staff`.

## Finance

| ID | Sev | URL | Tenant / view | Finding |
|---|---|---|---|---|
| F-1 | — | `/finance` | Pilot | **In daily use:** 4 payments today. The screen is clean: search to take a payment, Collected, Today, Needs you. |
| F-2 | S4 | `/finance` | Both | One summary card holds both "NPR 2.2 crore / 23.3 lakh not due yet" and "NPR 31.9 lakh overdue". |
| F-3 | S2 | `/finance/invoices` | Both | **Slowest screen:** still a skeleton after 3.5 s (test); about 4.1 s to settle (pilot). Invoice calls take 1.1–1.4 s and are chained. |
| F-4 | S3 | `/finance`, `/finance/payments`, `/finance/agreements` | Pilot, desktop | Real values are truncated: receipt numbers ("Cash · RCP-61A-2612-00…"), invoice references on Payments, and dates in Agreements (136 truncated nodes, e.g. "12 Mangsir 2083"). |
| F-5 | S4 | sidebar | Both | Title Case labels (X-3). |

Route components: Overview `apps/finance/src/routes/overview`; Invoices `apps/finance/src/routes/billing/invoices/index`; Payments `routes/billing/payments/index`; Agreements `routes/billing/agreements/index`.

## Settings and organization

| ID | Sev | URL | Tenant / view | Finding |
|---|---|---|---|---|
| SE-1 | S4 | `/settings` | Both, phone | Helper paragraphs under each group (X-4). The school's full name is repeated in a helper line. Pushed with "‹ Today" as the back target. |
| SE-2 | S3 | `/schools` | Both, desktop | Redirects to Settings › Organization. On the test tenant the page says "17 schools in 6 districts", and its table says "No district · 17 schools". |
| SE-3 | S4 | `/settings/audit` | Test | An activity row reads "Status: Pending → " with an empty target value. |
| SE-4 | S4 | `/settings/branding`, sidebar | Pilot, desktop | The school name is truncated in the sidebar header and in Branding. |

Route components: `apps/shell/src/pages/SettingsPage`, `pages/settings/organization`, `pages/settings/school/overview`.

## Dead code and links to the old planner

The owner's direction: none of this is to be carried.

| ID | What | Where (origin/main `0cbe2b90`) |
|---|---|---|
| DC-1 | "Open in the old planner" on the School year page, desktop and phone. | `apps/shell/src/pages/academics-setup/year/DesktopPlanner.tsx:68`, `PhonePlanner.tsx:195,206`; copy `packages/i18n/src/locales/en/calendar.json:122–123` |
| DC-2 | "Edit in the old planner" on Periods and bells, desktop and phone. | `apps/shell/src/pages/academics-setup/periods/DesktopPeriods.tsx:30`, `index.tsx:95,108`, `PhonePeriods.tsx:45–46`; copy `calendar.json:199–200` |
| DC-3 | The old planner (15 non-test files). It is the only UI for the PABSON 4-term template (`TermsStep.tsx`) and the holiday-seed import (`HolidaysPanel.tsx`, `HolidaysStep.tsx`), so those capabilities have to exist in the new pages before the tree can be removed. | `apps/shell/src/pages/settings/school/year/*`, `apps/shell/src/components/settings/academic-setup/*` |
| DC-4 | `calendarHomes` is `'all'` (`packages/config/src/calendar-flags.ts`) and production ignores overrides, so every flag-off branch is dead. | `academics-setup/year/legacy-redirect.tsx:17`, `router.tsx:850`, `academics-setup/year/index.tsx:27`, `periods/index.tsx:25`, `calendar/CalendarRoute.tsx:19`, `settings/tabs/ConfigurationTab.tsx:89` and `settings/phone/PhoneSchoolAbout.tsx:212` (old school-days editor), `layout/PhoneAccountSheet.tsx:123`, `hooks/useSecureNavItems.ts:21,46`, `config/sidebar-modules.ts:89,169,507,524,534`, `packages/config/src/calendar-flags.ts`, `packages/abac/src/calendar-flag.ts` |
| DC-5 | "legacy" files that are still routed or imported. | `apps/shell/src/pages/settings/school/legacy-link.tsx`, `apps/shell/src/pages/academics-setup/year/legacy-redirect.tsx`, `apps/academics/src/routes/curriculum/legacy/CourseDetailPage.tsx`, `packages/forms/src/sections/AddressFieldsLegacy.tsx` (+ the deprecated `AddressSection` alias) |
| DC-6 | `@deprecated` exports still present (11 markers). | `apps/academics/src/hooks/useStudents.ts:525`, `services/academics.service.ts:758`, `lib/classroom-colors.ts:54`, `packages/types/src/tenant.ts:105`, `packages/ui/src/components/data-table/DataTableToolbar.tsx:72,260`, `data-table/types.ts:80,329`, `packages/forms/src/sections/index.ts:16`, `AddressSection.tsx:2` |
| DC-7 | Analytics "coming soon" module and routes (X-5). | `analyticsModule` in `sidebar-modules.ts`; `/analytics`, `/analytics/dashboard` |

## Calendar programme status (for HQ)

**Live:**
- The `/calendar` page, school year and terms, periods and bells, holidays (`GET /schools/:id/holidays`), and `generate-calendar`.
- The school week, through `PATCH /schools/:id/configuration`.
- The only calendar switch is the frontend's `calendarHomes: 'all'`; there are no backend calendar flags.

**Seeding:**
- The tenant seeder writes settings only; no calendar data.
- PABSON holiday seeds `pabson-npl-2083.json` and `-2084.json` exist in `@aibrains/shared-types`, alongside the identity `holiday-seeds` controller. They are applied only from the old planner (DC-3), and the import adds days one at a time.
- A second holiday source, `identity data/holidays/np-2026-2027.json`, disagrees with them.
- Pilot fixtures are in the pilot fixture folder under `packages/pilot-fixtures/pilots/` (backend repo): a bell schedule, 12 BS months and consolidated holidays.
- The operator script `scripts/pilot-greenlight/seed-pilot-calendar.ts` (backend) takes a tenant ID, a school ID and a TenantAdmin JWT, and has `--dry-run`.
- The execution plan requires seeded holidays to carry `source.status` (edforge#1603, SEED-01).

**Setup order** (from `GET /schools/:id/activation-requirements`): `academic_year_active → current_academic_year → grading_periods → calendar_generated → bell_schedule`.

**Ordering constraint:** holiday dates should be loaded only after the frontend is on shared-types 0.109 (X-1). Until then every seeded date displays a day off.

## Owner direction recorded on 2026-12-04 (to be designed; no design here)

- **No pilot bias.** Every finding above is filed as a product rule for any school. The pilot only shows where a new school gets stuck.
- **The phone is a native-feeling app,** aligned with Apple HIG, not a responsive desktop page. The dock (SH-1) should become smarter and more alive in a deterministic way: active state, counts, and persona-aware tabs. The Today top bar (SH-2) should go, with no configuration surface in the daily path.
- **Dead code is removed, not carried** (DC-1..7).
- **Avatar images don't show on the phone.** Noted by the owner; not investigated in this spike.
