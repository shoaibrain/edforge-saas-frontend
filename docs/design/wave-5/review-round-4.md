# Wave 5 design, round 4: rebaselined against production

Round 4 starts every prototype from production as it is today. The source is the baseline in [`baseline/`](baseline/README.md): 53 boards (20 phone, 9 tablet, 24 desktop), captured on the internal-dev test tenant as TenantAdmin in light theme. That folder is now merged into this branch, so the Today boards ship beside the Proposed boards.

This page lists what was rebaselined, which findings each prototype closes, what is deferred and why, and the decisions that need the owner.

## Rules applied to every prototype

- **Today beside Proposed.** Every Proposed board now has a Today row: the matching baseline board at the same width (phone 375, tablet 820, desktop 1280). Under it, a "What changed and why" strip cites the L-numbers it closes. A screen with no baseline board shows "Not captured" and says why. Each prototype README has a Today table built from the same data.
- **Production's words.** The boards use the real nav labels, page titles, list columns, status pills and presets, and the NPR lakh/crore and BS date formats. A label changes only where the change is a cited decision. For example, Classrooms is the one name, and the Home place is called Today.
- **Synthetic data at production scale.** The boards use invented Nepali names at production magnitudes:
  - 272 enrolled;
  - 10 classrooms;
  - NPR 2.61 crore billed this year;
  - 24 staff.

  None of the test labels from the baseline boards appear.
- **One truth per figure.** Every figure that appears on more than one board comes from one source file, and `node checks.mjs` checks that the parts add up to their wholes:
  - grades add up to enrolled;
  - owed = not due + late;
  - the late ages add up to late;
  - the month strip adds up to collected this year;
  - payment methods add up to the month's total;
  - today's payment rows add up to cash and bank;
  - the stages add up to enrolled.

  The checks pass.
- **At risk = below 90% this term** (Q7 updated). This applies to the Students flag, the key, the summary line and the Home chart's target line.
- **The post-trim product (S1).** None of the killed places appears in any nav, link, tile or empty state: Teachers, Analytics, Report card, GPA tiles, `/people/attendance`, the design system page and Payment gateways. Curriculum, Agreements, Credit notes and Fees billed twice are links from their module, not sidebar places.

## Findings closed

| Finding | Where it is closed | How |
| --- | --- | --- |
| **L-1** Owed | P-1 accountant, P-2 Payments, P-3 Finance, P-4 Accounts | Owed = this year's open invoices = not due + late (NPR 2.00 crore = 1.69 crore + 31.4 lakh). Late is aged 1–30, 31–60 and 60+ days. Earlier years' dues are shown apart. The same figure and split appear on Today, Finance and Student accounts, on every width. |
| **L-2** Attendance today | P-1, P-3, P-4 Classrooms, P-5 saved | One sentence everywhere: "113 of 272 marked · 4 of 10 classrooms taken". There is no percentage until every enrolled student is marked. The done state reads "272 of 272 marked · 94% present · 16 absent". |
| **L-15** Student counts | P-2 Students, P-4 Accounts | One headline, "272 active". The other scopes live in the Status pill. |
| **L-16** Classroom title | P-4, P-5 | The title is the classroom's name (Grade 7 A) on every surface and every back link. Grade and class teacher form the subtitle. |
| **L-17** At-risk threshold | P-1, P-2 filtered, P-3 | One threshold, below 90%, on the flag, the key, the summary and the chart. |
| **L-18** Duplicate heading | P-5 classroom and marks | Each section has one heading ("Science marks", not Progress / Progress). |
| **L-19** Phone totals cover only loaded rows | P-2 Payments | The total is the server's figure for the month, with "25 of 186" under the list. |
| **L-20** Exam week labelled as the term | P-8 2084 | The term is a band (Third term, 1 Kartik to 30 Poush). The exam week is its own row: "Exam week · Third term · 11 to 17 Poush". |
| **L-21** Schools fees disagree with Finance | P-6 | Each school's fees are Finance's figures for the same school and year. |
| **L-22** Classroom counts | P-2, P-3, P-4, P-6 | 10 classrooms everywhere, and "N of M taken" uses the same M. |
| **L-23** Ready to publish | P-1, P-3 | The label names what is ready: exams or report cards, never both under one word. |
| **L-24** "—" tiles on School profile | P-3, P-4 Settings › This school | The dashboard tiles and the duplicate school-year strip are gone. The page shows who the school is, its settings as rows, and "Set up in Academics / Finance". |
| **L-25** "6 districts" vs "No district" | P-6 | Every school has its district, and the header counts them ("3 schools in 3 districts"). |
| **L-26** US education authority | P-6 | The group's association is PABSON. |
| **L-27** GPA tiles | P-2 Student detail | Removed. The record opens on today, then the term (attendance against 90%, the published report). |

## What was rebaselined, by prototype

### P-1 Home = Today widened
- **Today boards:** phone/01, tablet/01, desktop/01.
- **Closes:** L-1, L-2, L-17, L-23.
- **Wide Today:** now drawn in the owner's band grammar with no cards. The strip depends on the role:
  - admin and principal: one tile per classroom;
  - teacher: the day's periods;
  - accountant: the day's payments.
- **Done state:** the text is fixed.

### P-2 List board and Quick look
- **Today boards:**
  - Students: phone/03, desktop/03;
  - Payments: phone/12, desktop/11;
  - Staff: phone/15, desktop/14;
  - Student detail: phone/20, desktop/19.
- **Closes:** L-1, L-15, L-17, L-19, L-27.
- **One "things to fix" pattern:** the TO DO / TO CHECK chip panels become one band column, **To fix**, in every list. Each item filters the list.

### P-3 Module overviews
- **Today boards:** phone/02, 09, 14; desktop/02, 08, 13, 24.
- **Closes:** L-1, L-2, L-17, L-22, L-23, L-24.
- **Classrooms › Attendance** (desktop/24) merges into the Academics overview.
- **New screen, "Academics at scale":** a school with 114 sections and long names.
  - Up to 12 classrooms: one tile per classroom.
  - Above 12: one row per grade, with one square per section in three states (taken, not marked, 3 or more absent), least-taken first.
  - Desktop shows two columns; phone and tablet use short names.
- **The Finance tablet board:** rebuilt after the owner's comment that production's version was neglected.

### P-4 Navigation and Settings (D1)
- **Today boards:** phone/16; desktop/15, 23; Accounts phone/13, desktop/12. The sidebars board sits beside desktop/02.
- **Closes:** L-1, L-2, L-15, L-16, L-22, L-24.
- **Users & access and Roles & permissions** move from People to Settings › Organization.
- **`/settings/school`** loses its dashboard.
- **School year** has one home, under Academics › Setup. Settings links to it.
- **New board, "Sidebars: today and after the trim"** (desktop only): draws the trim side by side.

  | Module | Today | After the trim |
  | --- | --- | --- |
  | Academics | 10 entries | 5 places + 4 in Setup |
  | Finance | 8 entries | 4 places + 2 in Setup |
  | People | 5 entries | 3 places |

### P-5 Classroom, roll call and marks
- **Today boards:** phone/05, 06, 07; tablet/04; desktop/05, 06.
- **Closes:** L-2, L-16, L-18.
- **Classroom page:** the dark hero banner is dropped. The page uses the system's band, like every other screen.
- **Roll call:** P, A and L are always visible, on phone and desktop alike. Excused, Remote and a note sit behind one ⋯ control:
  - on the phone, a sheet;
  - on wide screens, a menu beside the row.
- **Meaning of R:** taken from the code (`apps/academics/src/components/attendance/attendanceStatus.ts`). R = Remote (joined from home), which counts as present. E = Excused, counted apart.

### P-6 Schools
- **Today boards:** phone/19, desktop/18.
- **Closes:** L-21, L-22, L-25, L-26.
- **One shape on every width:** the hub. Today the phone has a hub but desktop redirects to Organization. Now the desktop switcher's "All schools" opens the hub too.
- **Layout:** the hub is a group band, then one row per school.

### P-8 Year planner
- **Today boards:** phone/17, 18; tablet/09; desktop/16, 17.
- **Closes:** L-20.
- **One home:** the planner lives under Academics. Settings only links to it.

### P-7 P10 boards
- Not rebaselined. It still waits for #768.

## Deferred, with the reason

- **No baseline board exists for:**
  - P-8's editor screens and the "Start 2084" dialog: production creates a year in the old planner, which was not captured;
  - P-2's receipt: not captured;
  - P-4's teacher view: the baseline was taken as the organization admin;
  - P-4's tablet-landscape board: not captured in landscape;
  - P-5's combined group of more than 30: production has no combined group.

  These screens show "Not captured" with the reason. A later capture can fill them without changing the boards.
- **Invoices and Accounts have no Today board in P-2.** Invoices (phone/11, desktop/10) and Accounts (phone/13, desktop/12) are cited in the what-changed text but not drawn: P-2 draws one list of each kind, and P-4 carries the Accounts board.
- **P-7** waits for #768.

## Decisions for the owner

1. **Excused and Remote behind ⋯.** R is drawn as Remote (counts as present) and E as Excused (counted apart), as in `attendanceStatus.ts`. Confirm that these are the words teachers should see.
2. **Users & access and Roles & permissions under Settings › Organization.** These leave the People sidebar, which keeps Overview, Staff and Leave. Confirm that admins expect to find accounts in Settings.
3. **The band grammar everywhere.** This round applies the no-card band to:
   - the overviews;
   - wide Today;
   - the classroom page (replacing the dark hero);
   - Schools;
   - the Settings identity strip.

   Confirm that it is the system pattern, so that slicing can build it once in the page kit.
4. **The scale strip.** The proposal is tiles up to 12 classrooms, and grade rows of squares above that. Confirm the threshold of 12 and the three square states.
5. **"To fix" as the name** of the one things-to-fix column, replacing TO DO and TO CHECK.
6. **`/schools` has one shape:** the hub on every width. The desktop redirect to Settings › Organization goes away, so Organization keeps only settings.

Nothing is merged or deployed. The branch stops here for owner review.
