# Platform walkthrough: how EdForge works on a phone today

A live walkthrough of `edforge.app` on the **internal-dev tenant** (production infrastructure, test schools and people), 30 Nov 2026, at 390 × 844 and 360 × 740 in dark mode. It records:

- how the app is put together;
- what each screen loads;
- which flows were run end to end;
- every defect found.

It feeds [§11.15](../edforge-apple-hig-system.md#1115-live-walkthrough-checklist), the [backlog](fix-and-polish-backlog.md) and the [round 3 screens](../mobile-prototypes/round3/README.md).

Hygiene: no tenant IDs, people or school names from the tenant appear here. API paths have IDs replaced by `:id`. No records were saved: the attendance flow was run up to Save and reverted.

## 1. How the app is put together

**Shell and modules.**

- The shell (`apps/shell`) owns the app bar, the tab bar, the account sheet, Today and Settings.
- Academics, Finance and People are Module Federation remotes. Each one mounts its own TanStack router with a basepath (`/academics`, `/finance`, `/people`).
- Every router uses the browser history, and each one wraps `history.pushState` and `replaceState`. That is why a navigation the shell starts is also seen by the remote that is still on screen (§11.1).

**Navigation on a phone.**

- **Tabs per role** (`apps/shell/src/lib/phone-persona.ts`):
  - teacher: Today · Classes · Students;
  - principal: Today · Academics · People · Money;
  - organization admin: Today · Schools · People · Money;
  - accountant: Today · Payments · Accounts.
- **App bar:** in a module, it names the section with ▾, which opens the section sheet. The avatar opens the account sheet: profile, school switcher, EN/ने, dark mode, Settings rows, sign out.
- **Task screens** (`isTaskScreen`) hide the tab bar: a classroom step (`?mode=`) and the payment counter.
- **Back.** Settings pages show "‹ Settings". Module push screens draw their own back row under the app bar (constraint C1), so a classroom shows the app bar and a back row (96px of chrome).

**Start-up.** A cold load makes about 11 shell calls before any screen data. Screens then add their own calls. Client-side navigation after start-up only adds the new screen's calls; a classroom page added 2.

| Call | Why |
| --- | --- |
| `/api/users/me`, `/api/users/me/permissions`, `/api/users/:id`, `/api/users/:id/preferences` | who you are, what you may open, language and theme |
| `/api/users/:id/security/sessions` | sign-in sessions, **not needed for first paint** (XC-06) |
| `/api/tenants/:id`, `/api/tenants/:id/settings` | tenant and workspace (regional) settings |
| `/api/schools`, `/api/schools/:id/academic-years`, `…/academic-years/current`, `/api/schools/:id/configuration` | school list, years, school setup |

## 2. Flows run

### 2.1 Leave a module from the account sheet (L1)

From `/finance/payments`: avatar → Preferences.

- **Result:** `/finance/settings/preferences` (the Finance 404). On the first, manual tap the navigation was lost instead, and the page stayed on Payments.
- **History calls recorded during the tap:**
  1. `pushState` (same URL): the sheet's own entry.
  2. `back()`: the sheet closes.
  3. `pushState /settings/preferences`: the shell navigates.
  4. `replaceState /finance/settings/preferences`: the Finance router rewrites the path under its basepath.
  5. `popstate`, which lands on the wrong URL.
- **Fix:** SH-01 (PR-S1). The account sheet must close for navigation without `back()`, and remotes must ignore paths outside their basepath.

### 2.2 Take attendance (teacher and principal)

Classrooms → class → Take attendance → mark → Save.

- **Classrooms list** (`/academics/classrooms`): passes every standard check. Classes are grouped by grade, with a taken count per class. Screen calls: `/api/academics/courses`, `/api/academics/sections`, `/api/academics/attendance/overview` (one read for every class count).
- **Classroom root:** grouped Today / Class / Progress rows. Two problems:
  - the app bar says "Classrooms ▾" and the back row says "‹ Classrooms";
  - the lower half of the screen is empty ("No empty slabs", AC-09).

  Calls: `/api/academics/sections/:id`, `/api/academics/section-attendance`.
- **Take attendance** (`?tab=progress&mode=attendance`):
  - The tab bar is hidden. P/A/L segments are 44 × 38 each, and a sticky Save bar shows live counts.
  - The step adds 4 reads: staff, grading policies, `attendance/presence-locks` and grading periods.
  - Tapping A marks absent at once, with no reason sheet, and the bar updates ("7 present · 1 absent").
- **Defects (AC-08):**
  - Back reads "‹ Progress": the URL's tab, not where the teacher came from.
  - Students already marked in another class today are greyed and locked, but the bar counts them as "7 not marked".
- **Save:** not pressed. The change was reverted, so nothing was written.

### 2.3 Take a payment (accountant)

`/finance/payments/record` at 360 × 740.

- **Search first:** "Find a student by name or number". It passes every standard check: tab bar hidden, controls ≥ 44px, fields 16px.
- **Polish:** the rest of the screen is blank until you type. The CashierToday prototype puts "Just now" payments and the drawer total there (FI-09).

## 3. Screens measured at 390 × 844

"Under 44" counts visible controls shorter than 44px. "API" is the cumulative fetch count after the screen settled from a cold load.

| Screen | Sideways scroll | Tables | Under 44 / controls | API | Main problems |
| --- | --- | --- | --- | --- | --- |
| Today (admin, 16 schools) | no | 0 | – | – | "Your other schools" lists every school with only its code and "Setting up", pushing "To check" far down (TD-07). The brand card loads as a blank slab (TD-05). |
| Settings › Organization | **yes** | 1 | 37 / 49 | – | Status and actions cut off. Summary starts " · 16 schools" (tenant name empty). Empty districts listed before the group holding every school. The Schools tab is highlighted while the bar says "‹ Settings" (SH-02, SH-09, TD-04). |
| Students › Families | **yes** | 0 | 9 / 26 | – | Tab strip runs off screen; three tinted action buttons; the list starts below the fold (AC-07). |
| Students › Guardians | **yes** | 1 | 56 / 64 | – | 3-column table. Its strongest signal (502 of 506 not linked) sits in a band (AC-07). |
| Students › Enrollments | **yes** | 1 | 46 / 72 | – | 6-column table, 205 clipped elements. The active tab is off screen. Five tiles show "•••" while loading (AC-07). |
| Money overview | no | 0 | 11 / 24 | – | All band: year chip, Today chip, three action buttons in a clipped row, a 12-month chart whose month letters overlap, "Counting…" for seconds (FI-06, FI-08). |
| Payments | no (clipped) | 1 | 31 / 32 | 18 | 6-column table in 340px, each cell about 40px. Method chips past the right edge. Chart labels overlap (FI-01, FI-08). |
| Invoices | no (clipped) | 1 | 7 / 20 | 21 | 7-column table in 340px with overflow hidden: invoice numbers break apart, names shrink to "A…", Paid and Still owed overlap, Status is cut to "Iss". Data is unreadable (**FI-01, P0**). |
| Classrooms | no | 0 | 0 / 12 | 17 | Passes. |
| Classroom root | no | 0 | 1 / 6 | 20 | Double chrome, empty lower half (AC-09). |
| Take attendance | no | 0 | 14 / 64 | 28 | Back label, locked-row count (AC-08). |
| Take a payment (360) | no | 0 | 0 / 2 | – | Passes; blank below the search (FI-09). |

**Not walked yet** (XC-02 continues):

- People (staff, person, leave);
- exams and mark entry;
- student profile;
- Settings root, school page, Preferences and Security;
- 727 × 400, iPad, light theme and `ne`.

## 4. What should be reorganized

These are the structural changes the screens above argue for. The round 3 artboards draw them.

1. **Settings is never a destination tab.** The admin's Schools tab opens the Settings › Organization table today. Schools becomes a hub of what is happening in each school, and Organization stays a Settings page (T2, S1).
2. **Module sections without tab strips.** Students' Families, Guardians and Enrollments become a Records group on the Students screen, each pushing a list (S2–S5). The same pattern serves any module with sibling sections.
3. **Bands become a sentence and one number.** The finance and students bands stack five to seven stat tiles and a 12-month chart above the list. On a phone, each becomes one summary line or a single card with a ring or bar, and the list starts in the first screen (M1–M3, S3–S5).
4. **Money is read, then acted on.** Overview leads with student search (the counter), then collected of billed, today, "needs you", then the sections (M1).
5. **Task screens have one bar.** A step drops the shell app bar, names the place it came from, and keeps the save visible (F1, §11.10).
