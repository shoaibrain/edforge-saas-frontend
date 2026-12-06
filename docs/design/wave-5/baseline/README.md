# Production UI baseline — 2026-12-06

What edforge.app shows today, captured from the internal-dev test tenant as TenantAdmin, light theme. It is the "before" for every wave-5 prototype (issue #780). Each prototype starts from these boards and must answer the findings below.

- **Widths:** phone 375×812, tablet 820×1180, desktop 1280×800. The desktop boards are the pane's 800×500 render of a 1280×800 viewport.
- **Masking:** person names became "Person NN", "Teacher A" or "Staff A". Emails became `name@example.test`, student numbers `SCH-2026-00001`, and the greeting shows "Admin". Avatar initials and test-data labels (W1QA-…, "Smoke", "Seedfamily", "QA Freeze") were left as they are. **They are test noise; never copy them into a prototype.** Use clean synthetic Nepali data.
- **Not captured:** the profile page, because it shows the operator's own details in form fields.

## 1. Board index and what happens to each screen

Disposition comes from the audit (PR #778) and the decisions on #780:
- **CORE**: stays and gets redesigned.
- **SETUP**: stays and gets linked from its module.
- **KILL**: deleted in S1, with a redirect.
- **REDIR**: already a redirect.

| Screen | Route | Phone | Tablet | Desktop | Disposition | Replaced by |
| --- | --- | --- | --- | --- | --- | --- |
| Home / Today | `/home` | phone/01 | tablet/01 | desktop/01 | CORE | **P-1** desktop Home = Today widened |
| Academics overview | `/academics` | phone/02 | – | desktop/02 | CORE | **P-3** |
| Students | `/academics/students` | phone/03 | tablet/02 | desktop/03 | CORE | **P-2** list board |
| Classrooms (Classes) | `/academics/classrooms` | phone/04 | tablet/03 | desktop/04 | CORE | P-2 pattern + **P-3** |
| Classrooms › Attendance tab | `?tab=attendance` | – | – | desktop/24 | CORE (merges into the overview) | **P-3** |
| Classroom detail | `/academics/classrooms/:id` | phone/05 | – | desktop/05 | CORE | **P-5** |
| Roll call | `…/:id?tab=progress&mode=attendance` | phone/06 | tablet/04 | desktop/06 | CORE | **P-5** |
| Classroom progress / marks | `…/:id?tab=progress` | phone/07 | – | – | CORE | **P-5** |
| Exams | `/academics/exams` | phone/08 | – | desktop/07 | CORE | P-2 pattern |
| Student detail | `/academics/students/:id` | phone/20 | – | desktop/19 | CORE | P-2 detail pattern |
| Curriculum | `/academics/curriculum` | – | – | desktop/20 | SETUP (a link, not a sidebar place) | P-4 |
| Finance overview | `/finance` | phone/09 | tablet/05 | desktop/08 | CORE | **P-3** |
| Take a payment | `/finance/payments/record` | phone/10 | tablet/07 | desktop/09 | CORE | P-1/P-3 (counter) |
| Invoices | `/finance/invoices` | phone/11 | tablet/06 | desktop/10 | CORE | P-2 pattern |
| Payments | `/finance/payments` | phone/12 | – | desktop/11 | CORE | **P-2** list board |
| Accounts | `/finance/accounts` | phone/13 | – | desktop/12 | CORE | P-2 pattern |
| Fee structures | `/finance/configuration/fee-structures` | – | – | desktop/21 | SETUP | P-4 |
| Bill students | `/finance/invoices/generate` | – | – | desktop/22 | CORE flow | P-2/P-3 |
| People overview | `/people` | phone/14 | tablet/08 | desktop/13 | CORE | **P-3** |
| Staff | `/people/staff` | phone/15 | – | desktop/14 | CORE | P-2 pattern |
| Users & access | `/people/access` | – | – | desktop/23 | SETUP (moves to Settings per D1) | P-4 |
| Settings hub | `/settings` (desktop → `/settings/account`) | phone/16 | – | – | CORE | **P-4** |
| School settings ("School overview") | `/settings/school` | – | – | desktop/15 | SETUP (loses its dashboard, D1) | P-4 |
| School year (new planner) | `/academics/setup/year` | phone/17 | tablet/09 | desktop/16 | CORE | **P-8** |
| Calendar | `/calendar` | phone/18 | – | desktop/17 | CORE | P-4 (chrome) |
| Schools | `/schools` | phone/19 (real hub) | – | desktop/18 (redirects to Organization) | CORE | **P-6** |

**Already gone or going** (no board needed):

| Route | Treatment |
| --- | --- |
| `/analytics` | "coming soon" → KILL, redirect to Home |
| `/academics/teachers` | live duplicate of Staff → KILL, redirect to `/people/staff?role=teacher` |
| `/academics/classrooms/report-card` | orphan → KILL, redirect to Students |
| `/people/attendance` | empty page → hide, redirect to People |
| `/dev/design-system` | stub in the prod bundle → remove from prod |
| `/finance/configuration/payment-gateways` | stays unlinked (Q2) |
| `/finance/billing`, `/academics/gradebooks` | already REDIR; keep them for good (Q1) |

## 2. Navigation baseline: phone dock vs desktop sidebar

| Module | Phone dock (4 places) | Desktop sidebar today |
| --- | --- | --- |
| Shell | Today · Academics · People · Finance + account avatar | Home · Academics · People · Finance · Calendar · Settings |
| Academics | Overview · Students · Classes · Exams | Overview · Students · Classrooms · Curriculum · Exams · Calendar + SETUP: School year & terms · Periods and bells · Grades and classes · Rooms and department (**10**) |
| Finance | Overview · Payments · Invoices · Accounts | Overview + BILLING: Invoices · Student Accounts · Payments · Agreements · Credit Notes + CONFIGURATION: Fee Structures · Discount Rules (**8**) |
| People | Overview · Staff · Leave | Overview · Staff · Leave + ACCESS: Users & access · Roles & permissions (**5**) |
| Settings | Hub: YOU / THIS SCHOOL / ORGANIZATION | The same three groups as a sidebar. "School year & terms" also appears under Academics › Setup, so it has **two homes** |
| Calendar | Schedule · Day · Month | No module sidebar; Day · Week · Month · Year · Schedule |

The phone Settings hub is already the D1 shape. The phone People and Finance overviews already say "set up in Settings" for access and for fees.

## 3. Live findings the prototypes must resolve

L-1…L-14 are on #780 (final spike comment). This round added L-15…L-27 and sharpened earlier findings.

| # | Finding (live evidence) | Owner |
| --- | --- | --- |
| L-1 | **"Owed"/"overdue" has two computations.** By invoice: overdue 31.3 L on 167 invoices (phone Finance, desktop Invoices). By account age: 60+ days 38.2 L + 31–60 + 1–30 ≈ 39.2 L (desktop Finance, Accounts). Total owed is ≈2.52 Cr on the phone Finance overview but 2.66 Cr on phone Accounts and desktop: **two definitions inside one device** | S2 + P-3 |
| L-2 | **Attendance today is shown three ways:** "91% · 35 of 269 students marked" (phone Today); "91.4% · taken in 3 of 10 classrooms" (desktop Home); "92.1% · 38 of 71 students marked" (Classrooms › Attendance) | S2 + P-1 |
| L-15 | **Four student counts:** 269 enrolled · 276 active (phone list, Bill students) · 321 active or pending · 586 records | S2 + P-2 |
| L-16 | **The same classroom has two titles:** section name on phone ("ECD UKG SECTION A"), course name on desktop and on the roll-call back link ("World Around US") | P-5 |
| L-17 | **Two at-risk thresholds:** 90% on Students, classroom Progress and "missing 10%"; 80% on the Home trend chart's target line | S2 (decision below) |
| L-18 | Classroom Progress has H1 "Progress" plus H2 "Progress" | P-5 |
| L-19 | **Phone Invoices totals cover only the loaded page:** "50 invoices … loaded so far · NPR 15,599 still owed on them" | S3 (B-4) + P-2 |
| L-20 | Calendar labels the Term 3 **exam week** as "Term 3 · 21 to 30 Poush" | P-8 |
| L-21 | Schools hub shows fees "39.6 lakh of 3.0 crore" against 2.62 Cr billed on desktop Finance for the same school and year | S2 + P-6 |
| L-22 | **Classroom counts:** 10 on desktop vs "Classes 9" on phone; "3 of 10 taken" vs "Marked today · 4 classes" | S2 |
| L-23 | **"Ready to publish" mixes exams and cards:** 8 or 10 exam results (phone Today) vs 116 cards (desktop Exams) vs 20/14/11 cards per exam (desktop Academics) | P-3 |
| L-24 | `/settings/school` header shows "—" for Students, Staff and Classes while the page fetches all three | S1 (D1) |
| L-25 | Organization: "17 schools in 6 districts" above a table that says "No district · 17 schools" | P-6 |
| L-26 | Organization shows a US education authority (a Texas URL) on a PABSON tenant | P-6 / backend seed |
| L-27 | Desktop student detail shows "Term GPA / Cum. GPA" tiles on a PABSON tenant: US-style, the same family as the Q4 report card | S1 + P-2 |
| – | **Roll call marks differ:** P/A/L on phone, P/A/L/E/R + note on desktop | P-5 |
| – | **Dark hero banner** on desktop classroom detail only; no other screen uses it | P-5 |
| – | **TO DO / TO CHECK chip panels** on Students, Classrooms, Exams, Invoices, Payments, Accounts, Fee structures, Curriculum, Staff, Access, mostly data-quality items. The list board needs one pattern for "things to fix" | P-2 |

## 4. Decision updated by this round

**Q7 at-risk threshold: 90%, not 80%.**
- Production already uses 90% in three places and 80% only on one chart line.
- Changing to 80% would mean more work and would move numbers operators already know.
- So: at-risk = **below 90% term-to-date**, and the Home chart's target line moves to 90%.
- The rest of Q7 stands: taken = every enrolled student marked; the headline reads "N of M marked"; the list defaults to active.

**Roll-call marks: one set everywhere.**
- P, A and L are always visible.
- E and R sit behind one "more" control, on phone and desktop alike.
- P-5 confirms what R means from the code before drawing it.

## 5. Performance baseline (for the S3 exit check)

Desktop 1280 (tablet 820 is the same):

| Route | Calls | Settle |
| --- | ---: | ---: |
| Home | 19 | 4.0 s |
| Students | 46 | 5.1 s |
| Classrooms | 50 | 7.2 s |
| Classrooms › Attendance | 55 | 6.8 s |
| Finance | 36 | 7.1 s |
| Accounts | 32 | 5.7 s |
| Invoices | 21 | 6.6 s |
| Fee structures | 21 | 6.8 s |
| Bill students | 26 | 6.9 s |

Phone 375:

| Route | Calls | Settle |
| --- | ---: | ---: |
| Home | 15 | 3.9 s |
| Students | 14 | 2.2 s |
| Finance | 13 | 2.3 s |

The shell baseline is about 12 calls on every route.
