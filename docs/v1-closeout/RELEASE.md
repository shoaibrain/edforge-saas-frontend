# V1 release notes

The V1 close-out (plan #780, epic #783) on the integration PR #978. Sprints
S0 to S14, one commit per ticket; the per-ticket ledger is
[PROGRESS.md](PROGRESS.md), the rollout and rollback plan is
[ROLLOUT.md](ROLLOUT.md), and the notes for school operators (en and ne) are
in [OPERATOR-NOTES.md](OPERATOR-NOTES.md).

## What changed, by sprint

| Sprint | Issue | What changed |
| --- | --- | --- |
| S0 | #784 | Rails: the integration branch, the request-budget harness, the route inventory, the preview harness and signed-in screens |
| S1 | #785 | Students read, mark correction, shared-device purge on sign-out, the payment counter, a real PWA |
| S2 | #786 | Dead routes and pages pruned; every legacy URL redirects (table below) |
| S3 | #787 | One truth per figure: each number on a page has one source, and a figure the backend cannot give is left out, never shown as 0 |
| S4 | #788 | Request budget: every core route measured and its budget lowered to the count (e2e/request-budgets.json only goes down) |
| S5 | #789 | The year planner (P-8) with writes: terms, holidays and closures |
| S6 | #790 | The page kit: band, To fix, list spec, pager, Quick look, list states, overview kit, scale strip |
| S7 | #791 | Navigation by persona (admin, principal, teacher, accountant) and the tablet rail (P-4) |
| S8 | #792 | Every list on the list board (P-2): students, staff, invoices, accounts, classrooms, exams, leave, users |
| S9 | #793 | Today on every width (P-1), per persona |
| S10 | #794 | Module overviews (P-3): Academics, Finance, People |
| S11 | #795 | Classroom, roll call and marks (P-5) |
| S12 | #796 | The schools hub on every width (P-6) |
| S13 | #797 | Parity and polish: one tone per status, error and empty states, dialogs as sheets on a phone, search that waits and cancels, no fixed widths on phone forms, sticky save bars, in-app confirm |
| S14 | #798 | V1 stable: axe clean on the core routes in light and dark, Devanagari digits under `ne`, the reduced-transparency fallback, signed-in visual baselines, a smoke per core route and persona, a bundle budget |

### Round 4 (live review, backend #1628)

- **Today** is built from what the person does at the active school (lead,
  teach, money, staff), not one persona. "Your classes today" reads the dated
  timetable, with times and cover.
- **Sidebar** folds to the icon rail (⌘\ or Ctrl+\); the calendar folds it
  by default below 1280 px.
- **Settings**: Your profile and School profile are each one read-first page
  with a panel editor per group. The profile adds a photo and the Nepal
  address (province, district, municipality, ward, landmark). School profile
  adds the attendance backlog window. Organization adds archive, restore and
  a delete that shows what would go first.
- **Finance**: the overview has charts (owed by age, with due today apart;
  collected by school month; paid by method). Student accounts has Late:
  the late families ranked by the server, with who to call. Family
  agreements is a place in the sidebar.
- **Academics**: the overview by grade, term progress and the exams
  pipeline; one Families tab.
- **Calendar**: the month takes the full width; exams, fee due dates and
  staff leave are layers; Subscribe gives a link for a calendar app.
- **Schools** show their logos.

## Legacy URLs

Every old URL keeps working and lands on its new place
(`e2e/tests/legacy-urls.spec.ts` checks each one).

| Old URL | Now |
| --- | --- |
| `/settings?tab=account` | `/settings/account` |
| `/settings?tab=profile` | `/settings/account` |
| `/settings?tab=preferences` | `/settings/preferences` |
| `/settings?tab=notifications` | `/settings/preferences` |
| `/settings?tab=security` | `/settings/security` |
| `/settings?tab=workspace` | `/settings/workspace` |
| `/settings?tab=organization` | `/settings/organization` |
| `/settings?tab=branding` | `/settings/branding` |
| `/settings?tab=access` | `/settings/organization/access` |
| `/settings?tab=users` | `/settings/organization/access` |
| `/settings?tab=people` | `/settings/organization/access` |
| `/settings?tab=roles` | `/settings/organization/roles` |
| `/settings?tab=rbac` | `/settings/organization/roles` |
| `/settings?tab=audit` | `/settings/audit` |
| `/settings?tab=activity` | `/settings/audit` |
| `/settings/access` | `/settings/organization/access` |
| `/settings/roles` | `/settings/organization/roles` |
| `/settings/school/grades` | `/academics/setup/grades` |
| `/people/access` | `/settings/organization/access` |
| `/people/roles` | `/settings/organization/roles` |
| `/settings/school/rooms` | `/academics/setup/rooms` |
| `/settings/school/year?step=day` | `/academics/setup/periods` |
| `/settings/school/year?step=terms` | `/academics/setup/year?panel=terms` |
| `/settings/school/year?step=holidays` | `/academics/setup/year?panel=holidays` |
| `/settings/school/year` | `/academics/setup/year` |
| `/settings/notifications` | `/settings/preferences` |
| `/settings/general` | `/settings/preferences` |
| `/settings/security-policies?tab=assignments` | `/settings/organization/access` |
| `/settings/security-policies` | `/settings/organization/roles` |
| `/settings/organization/schools` | `/settings/school` |
| `/people/new` | `/academics/students/new` |
| `/academics/scheduling` | `/academics/classrooms` |
| `/academics/scheduling/$sectionId` | `/academics/classrooms/$sectionId` |
| `/academics/schedules` | `/academics/classrooms` |
| `/academics/timetables` | `/academics/classrooms` |
| `/academics/rostering` | `/academics/classrooms` |
| `/academics/sections/$sectionId/roster` | `/academics/classrooms/$sectionId?tab=people` |
| `/academics/grades` | `/academics/classrooms?tab=gradebook` |
| `/academics/gradebooks` | `/academics/classrooms?tab=gradebook` |
| `/academics/assessments` | `/academics/classrooms?tab=gradebook` |
| `/academics/attendance` | `/academics/classrooms?tab=attendance` |
| `/academics/attendance/dashboard` | `/academics/classrooms?tab=attendance` |
| `/academics/grade-levels` | `/academics/curriculum?tab=grade-levels` |
| `/academics/courses` | `/academics/curriculum?tab=courses` |
| `/academics/standards` | `/academics/curriculum?tab=standards` |
| `/academics/students/profiles` | `/academics/students` |
| `/academics/students/import/iemis` | `/academics/students/import` |
| `/academics/teachers` | `/people/staff?job=teacher` |
| `/academics/classrooms/report-card` | `/academics/students` |
| `/academics/reports/government` | `/academics/students/reports` |
| `/academics/calendar` | `/calendar` |
| `/finance/dashboard` | `/finance` |
| `/finance/billing` | `/finance/invoices` |
| `/finance/billing/invoices` | `/finance/invoices` |
| `/finance/billing/payments` | `/finance/payments` |
| `/finance/billing/accounts` | `/finance/accounts` |
| `/finance/invoices/bulk-generate` | `/finance/invoices/generate?mode=batch` |
| `/analytics/$` | `/home` |

## Known backend gaps

The UI leaves these figures out rather than show a made-up number. Each needs
a field or endpoint on the backend; none blocks V1.

| Where | Left out | Needs |
| --- | --- | --- |
| Payments | The page reads the school's payments in pages of 200 (three pages on the parity school) | `from`/`to` on `GET /finance/schools/:s/payments`, plus month and method totals |
| Request budget | Nine routes stay above 15 reads; each is listed on #873 with its remaining calls | The backend asks on #873 (#633 stays open) |
| Student accounts | Late-age To fix | A late-age filter, or the oldest overdue days per account |
| Student accounts, fee structures | Billed per fee and Never billed on the late-age board; fee Delete | A per-fee usage summary |
| Receipt | "Paid by · relation" | The payer on the receipt or payment |
| Students list | "N of M classrooms taken", the phone's today pill | A field on the list read |
| Classrooms list | "N of M present" | A policy-applied present count |
| Student record | The room | A field on the profile |
| Today, accountant; Finance overview | "May be paid twice", "Never paid" | Count fields on the dashboard summary |
| Today, admin and principal | Principal "Staff away", Coming up | A source among Today's reads |
| Today, teacher | "Marks to enter", "Your students" | Per-teacher endpoints |
| Today (Round 4) | Teaching summary (R4B-2), students to follow up (R4B-3), attendance backlog items (R4B-4) | Live on the backend; phone `/home` has no request headroom, so each waits for a read to be removed or merged |
| Leave | A substitute on approval (LEAVE_SUBSTITUTE_INVALID) | No substitute picker in the UI yet |
| Scheduling (not built on the backend) | Part-day cover, future-dated changes, the staff-exit handover, the student clash check, the student and parent timetable (403 TIMETABLE_STAFF_ONLY) | Backend work |

## Baseline vs now

Calls per route against `docs/design/wave-5/baseline/README.md` §5. The
baseline was a live crawl; "now" is the request budget measured on the
production build with the parity school mocked at scale
(`e2e/request-budgets.json`), so settle times are not comparable and are not
given. The live crawl on the internal-dev preview is the owner's (below).

Desktop 1280:

| Route | Baseline | Now |
| --- | ---: | ---: |
| Home | 19 | 18 |
| Students | 46 | 20 |
| Classrooms | 50 | 17 |
| Classrooms › Attendance (now the Academics overview) | 55 | 19 |
| Finance | 36 | 13 |
| Accounts | 32 | 14 |
| Invoices | 21 | 16 |
| Fee structures | 21 | 13 |
| Bill students | 26 | 19 |

Phone 375:

| Route | Baseline | Now |
| --- | ---: | ---: |
| Home | 15 | 15 |
| Students | 14 | 14 |
| Finance | 13 | 13 |

## Final crawl

| Check | Where | Result |
| --- | --- | --- |
| Smoke (`--project=smoke`) | local production build, mocked parity school | 137 / 137 passed |
| Core route × persona smokes (`pnpm test:e2e:persona`, `@persona-smoke`, in the full suite) | local production build, mocked parity school | 64 / 64 passed (16 routes × 4 personas) |
| Request budget and legacy URLs | local production build, mocked | 76 / 76 passed; no budget raised |
| axe (WCAG 2.0/2.1 A, AA), 16 core routes × 375/1280 × light/dark | local production build, mocked | 0 violations (baseline was 142 + 14 nodes) |
| Visual baselines, 16 core routes × 375/1280 × light/dark | CI production build, mocked | 64 baselines from the GitHub runner (Visual Regression on #978) |
| Bundle budget (`pnpm bundle:budget`) | local production build | 2219 KB gzipped (main 2302.7), largest chunk 370.3 KB, 5 over 150 KB: within budget |
| Unit (vitest), typecheck, lint | sandbox | 7403 / 7403 green; typecheck 30/30; lint 0 errors |
| Live crawl on the internal-dev preview (signed in, masked) | internal-dev | PENDING OWNER / BROWSER QA |
