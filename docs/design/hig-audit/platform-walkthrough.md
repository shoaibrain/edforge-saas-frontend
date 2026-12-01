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

## 5. Second pass, 1 Dec 2026: the rest of the app

The same internal-dev tenant, 390 × 844 unless stated. Nothing was saved: the theme was changed in this browser only and restored.

### 5.1 Screens

| Screen | Sideways | Tables | Under 44 / controls | What happens on a phone |
| --- | --- | --- | --- | --- |
| People overview (`/people`) | no | 0 | 11 / 12 | Three stacked summary panels with category-coloured bars and hued action buttons. "Needs you" starts below the fold on a 2,356px page. Calls: staff, school leave, people audit, sections. |
| Staff (`/people/staff`) | no | 0 | 21 / 36 | Three panels and five colour-coded "to do" chips come before the list (3,117px page). Rows are 102px buttons, not links. **Tapping a person sets `?sel=` and opens the quick look 3,089px down the page, out of sight: nothing visible happens.** |
| Person (`/people/staff/:id`) | **yes** | 0 | 14 / 20 | The readiness rows read well. A 6-tab strip runs off the edge, and there is no back button (the bar only says "Staff ▾"). |
| Leave (`/people/leave`) | no (clipped) | 0 | 13 / 39 | The day strip is clipped (48 elements past the edge). Weekday labels are all caps. AD dates sit beside the BS month. 33 uppercase elements. |
| Staff attendance | no | 0 | – | Off for this school; a clear empty state with a link to turn it on in the school's settings. |
| Exams (`/academics/exams`) | box scrolls | 1 | 31 / 36 | The term strip truncates to "Ter…". Four filter pills and seven chips come before a 534px table in a sideways box (the dates column alone is 255px). **Tapping an exam opens its quick look 3,146px down.** |
| Mark entry (`?tab=marks`) | no | 0 | 3 / 13 | **Passes:** To do / Done / Check segments, a subject picker, number fields at 16px, a "locked because Closed" note, no tab bar. Every row repeats "Grade 12", which the title already says. |
| Students (`/academics/students`) | no | 0 | 0 / 29 | **Passes:** grouped by grade, 25 rows as links. There is no way from here to Families or Enrollments. |
| Student profile | no (clipped) | 1 | 1 / 11 | No back button. A 6-tab strip with icons runs off the edge. Four stat tiles, a full-size chart with axes, and a 4-column "current classes" table. |
| Settings (`/settings`) | no | 0 | 1 / 11 | **Passes:** the grouped list with live values (the reference screen). |
| Preferences | no | 0 | 4 / 5 | Passes. Appearance already offers **Light / Dark / This device**. The segmented control is under 44px. |
| School overview (`/settings/school`) | no (clipped) | 0 | 1 / 22 | A desktop header squeezed into a phone: the name wraps to three lines and the address to five. Students, Staff and Classes show only dashes. The month-card strip is clipped (58 elements); "School day 10:00 AM –" is cut off. |
| Sign-in & security | no | 0 | 0 / 7 | Passes. |
| Section sheet | – | – | – | Works and sizes to its content. It lists Overview, Students, Classrooms, Curriculum and Exams, plus Setup. **Families and Enrollments are not listed**, so on a phone they can't be reached at all. |
| School switcher | – | – | – | Search, monograms, a check on the current school. It **truncates long school names** with "…", and its "Setting up" chips are still teal. |

### 5.2 Other sizes and themes

- **Landscape 727 × 400:** the shell is right: one 44px bar, tabs inline, no bottom bar. But the Today card fills about 70% of the 356px of visible height. Invoices' first screen is all band chart, with month names cut to "Ba…", "Je…".
- **iPad 820 × 1180:** desktop layouts throughout. Today shows the desktop dashboard with a "Good evening" greeting (removed for phones in §10.2) and a cramped Finance column. Invoices is a 678px table with **138 truncated cells**, and 75 of 88 controls are under 44px on a touch screen.
- **Light theme:** the Today card's headline ("90.5% present") renders in the dark text colour on the teal gradient: **2.27:1 and 1.44:1**, against 4.5:1 needed. It is barely readable for every light-mode user.
- **Nepali:** not walked. The language is a saved account preference, and the server overrides a local switch. Changing it changes the account's setting, which needs the owner's OK; a separate test account would avoid that.
- **Focus ring:** after every navigation the content area shows a teal focus outline on touch and mouse, not only for the keyboard.

### 5.3 The pattern behind the worst bugs

The desktop "quick look" pattern (`?sel=` opening an aside beside the list) survives on phones. With no room beside the list, the aside renders at the end of the page, thousands of pixels down, so tapping a row appears to do nothing. Seen on Staff and Exams; the same code path exists for Students and the Finance lists. §5.4 already says "on phones `?sel=` is ignored and nothing renders inline": that rule must reach every module, not only People.

### 5.4 Nepali (`ne`)

Walked on 1 Dec with the owner's account switched to Nepali through the account sheet, then switched back to English (checked after a reload).

**What works**

- Real translations throughout: tabs, Today, attendance, Students, Settings, Staff.
- Noto Sans Devanagari loads.
- Money reads "रू २.६ करोड".
- BS dates appear in Devanagari.
- The attendance hint and save bar are translated.
- P/A/L become उ / अ / ढि.
- Staff uses Devanagari digits throughout.

**What breaks**

| Finding | Where | Backlog |
| --- | --- | --- |
| Mixed numerals. Latin digits sit beside Devanagari on the same screen: the attendance save bar ("8 उपस्थित · 0 अनुपस्थित · 7 नराखिएका"), the Students count (271), and the Finance chart labels ("11.0L", "2.6Cr", Latin abbreviations next to "रू ३९,१७,४०३"). | attendance step, Students, Finance overview | XC-09 |
| Devanagari below 13px: 14 text pieces on Today. | Today | XC-10 |
| Group headers keep the English treatment: 12px with 0.3px letter-spacing (the CSS uppercase does nothing to Devanagari). | Settings and other grouped lists | XC-01 (R3-1) |
| The attendance P/A/L segments are 38px wide in every language, under the 44px floor. | attendance step | AC-14 |
| The Finance overview's three action buttons wrap to two lines and the third is clipped at the edge. | `/finance` | FI-11 |
| The Workspace row shows the raw timezone ID "Asia/Kathmandu" (in English too). | Settings | SH-14 |
| A "To check" description truncates. | Today | TD-13 |
| The Finance tab reads "पैसा" (Money). | tab bar | SH-10 |
| Locked attendance rows count as "नराखिएका" (not marked), the same as in English. | attendance step | AC-08 |
