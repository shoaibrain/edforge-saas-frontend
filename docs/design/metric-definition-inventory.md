# EdForge metric-definition inventory

**Status:** working contract for the epic-lock reconciliation slice
**Evidence:** `production-authenticated-readonly` plus current source traces
**Rule:** do not force different scopes to produce the same number. Give each scope an explicit name, denominator, time window, inclusion rule, owner, and test.

## 1. Why this comes before visual fan-out

The pilot showed that several pages present different numbers for apparently identical labels. Some are genuine definition bugs; others are meaningful differences obscured by generic labels such as Active, Collected, Classrooms, and Needs you.

The implementation sequence is therefore:

1. Reconcile definitions and state semantics.
2. Centralize the corresponding domain selectors/read models.
3. Add cross-surface fixtures and tests.
4. Only then apply the shared presentation patterns broadly.

A clean decision band over an ambiguous number is not an improvement.

## 2. Academics and student metrics

### 2.1 Exams and result cards

| Metric | Current evidence | Required canonical contract |
| --- | --- | --- |
| **Results built** | `resultsBuilt()` in `apps/academics/src/lib/exams/buckets.ts` and `examResultsReady()` in `apps/shell/src/lib/today-cards.ts` both recognize `status === 'closed'` and `resultGenerationStatus === 'generated'`. | Closed exam with generated results, regardless of whether result cards remain to publish. This is a separate metric from Ready to publish. |
| **Ready to publish** | Home uses `examResultsReady()` and counts every results-built exam. Academics uses `examBuckets()`, which additionally requires draft result cards left, or an unknown card count. This explains the observed 8 versus 7 class of mismatch. | **Results built AND draft cards still to publish.** An exam with zero draft cards is not ready. An unknown card count must not silently become zero; preserve the existing Academics rule that an uncounted exam still counts and mark its card total as incomplete. Home and Academics must consume one shared exam-domain selector. |
| **Result cards to publish** | `listedDraftCards()` reads `resultCardsDraftCount` on the exam list; no per-exam card read. | Sum draft cards only across ready exams. Show `+` when the server says the count is capped. If any ready exam lacks a count, show the exam count but mark the card total as incomplete rather than returning 0. |
| **Published** | Exam pipeline distinguishes published exams from ready exams. | Exam status is `published`; generated results alone do not mean published. |

**Required tests:**

- Two results-built exams, one with zero draft cards: Results built = 2; Ready to publish = 1 on Home, Academics, Exams list, dock, and badge.
- Unknown draft-card count: exam remains ready; card total says it is incomplete, never zero.
- Published exam with generated results: does not appear in Ready to publish.

### 2.2 Student identity and enrollment scopes

| Metric | Current evidence | Required canonical contract |
| --- | --- | --- |
| **Active student records** | `studentsListModel()` counts records whose `statusGroup()` is active, independently of selected-year enrollment. This can legitimately exceed current-year enrollment. | Student records with active status under the shared status mapping. Label **Active student records** when the number includes records outside the selected year. Do not label it Enrolled this year. |
| **Enrolled this year** | Home and overview use `totalEnrolled`; the Students hero uses the enrollment summary for the selected year. | Students with an accepted/current enrollment in the selected academic year, under the server's enrollment rule. Label **Enrolled this year** and name the year in the supporting context. |
| **Students in the current list scope** | `studentsListModel(..., status)` separately computes the active headline and the currently filtered scope. | The count after Status, grade, check, and search filters. Always name the scope in the pager; never substitute it for Active student records or Enrolled this year. |
| **Students marked today** | `schoolMarked(summary)` uses the school's enrolled denominator, not the sum of classroom rosters. | Marked students / students expected for attendance today under the server's Today rule. Do not infer the denominator from a capped list or classroom roster total. |
| **Students at risk** | Academics reads `useAtRiskStudents()` with a term-derived span and filters `attendanceRate < 90`. Students computes `studentChecks()` from per-row `attendanceRate`. These are different read paths and can differ in inclusion rules. | Active students whose term-to-date attendance rate is below 90%, using one canonical server/read-model span and the same recorded-day eligibility rule. Students with no recorded days show **Not taken**, not 0%, and are not silently treated as failures. Confirm whether a minimum number of recorded days is required and put that policy in one place. |

**Required tests:**

- Active record with no selected-year enrollment counts in Active student records but not Enrolled this year.
- A filtered list pager cannot change either headline metric.
- No attendance records produces Not taken, not 0% and not an automatic at-risk flag.
- The same student fixture yields the same at-risk count on Academics, Students, and any Today signal.

### 2.3 Classroom scopes

The word **Classrooms** currently covers several different sets. Keep them distinct:

| Metric | Definition and label |
| --- | --- |
| **Open classrooms** | The year's sections that are open under the server dashboard rule. Use this label when consuming `activeSectionsCount`; do not assume it equals today's attendance-eligible set. |
| **Active classrooms this year** | Sections active in the selected year under the Classrooms list's rule. Label the year and filter explicitly. |
| **Classrooms expected today** | Sections expected to take attendance today under the selected academic year, schedule, register policy, and school calendar. This is the denominator for `taken / total` on Today. |
| **Classrooms in the backlog** | Unique `sectionId` values with at least one unmarked owed attendance day in the backlog window. This is not the sum of rows across dates. |
| **Classroom-days in the backlog** | Sum of unmarked section/date instances across the window. Label **classroom-days**, never classrooms. |

**Required tests:**

- A section not expected today remains in Active classrooms this year but is excluded from Classrooms expected today.
- One classroom missing on five days contributes 1 unique classroom and 5 classroom-days.
- Daily backlog totals 14 + 14 + 14 + 13 + 12 produce 67 classroom-days and 14 unique classrooms.

## 3. Attendance and working-state model

### 3.1 Required states

| State | Meaning | Presentation |
| --- | --- | --- |
| `not_scheduled` | The section/class has no attendance obligation on that date. | No class today / Not scheduled; never count it as missing. |
| `no_school` | The school calendar says there is no instructional day. | No school today; do not show zero present/absent as if attendance failed. |
| `not_marked` | Attendance was owed but no register was saved. | Not marked; eligible for backlog. |
| `partial` | Some, but not all, expected students/classes are marked. | Show marked/expected and remaining count; no final attendance percentage. |
| `complete` | Every expected student/class is marked. | Only now may a present percentage appear. |
| `unavailable` | The state could not be read. | Attendance unavailable, with Retry; never convert to 0 or an empty backlog. |
| `not_applicable` | The metric does not apply to this section/date/role. | Say why in plain words and exclude from the denominator. |

### 3.2 Working versus present

People's staff summary can describe active employment without proving observed presence. When that is the data source, prefer **Scheduled**, **Rostered**, or **On staff** over **Working today** or **Present**. Use observed attendance only when the data actually records it.

### 3.3 No-school invariant

When `isInstructionalDay === false`, every surface must derive the same no-school presentation. Students must not show `0 marked · 0 present · 0 absent`; Academics and Today already show the correct no-school language and should remain the reference behavior.

## 4. Attendance backlog read-model

The current `Backlog` model is date-first (`days[].rooms[]`). Retain it for the By date view, but derive a classroom-first model for the default view.

```text
AttendanceBacklog
  windowDays: number
  classroomDays: number
  uniqueClassrooms: number
  days: BacklogDay[]
  classrooms: BacklogClassroom[]

BacklogClassroom
  sectionId: string
  name: string
  gradeLabel: string | null
  teacherName: string | null
  days: Array<{
    date: string
    state: not_scheduled | no_school | not_marked | partial | complete | unavailable | not_applicable
  }>
  missingCount: number
  consecutiveMissing: number
  latestMissingDate: string | null
```

Rules:

- Group by `sectionId`, never by classroom name.
- Compute `classroomDays` from date/section instances and `uniqueClassrooms` from the section map.
- Default backlog order: longest consecutive missing streak, then latest missing date, then the school's classroom order.
- Default display order for grades: the school's configured grade order, not alphabetical guessing from a classroom name.
- Combined-grade sections appear in one Combined group and are counted once; do not duplicate them across grade groups.
- By classroom answers **“Which classrooms repeatedly owe attendance?”**
- By date answers **“Who was not marked on this particular day?”**
- The primary action opens the classroom's latest unmarked day, not a generic classroom overview.
- The full Classrooms list remains separate; the overview links to it rather than duplicating it.

## 5. Finance metrics

The source comments already establish the important distinction: dashboard collection is money applied to current-year invoices; payment summaries count money received in a period. The UI must stop calling both simply Collected.

| Metric | Current source and meaning | Required label/contract |
| --- | --- | --- |
| **Billed this year** | Dashboard summary's selected-year invoices issued, partly paid, paid, or overdue, net of credits. | **Billed this year**, with the year named. |
| **Collected on this year's invoices** | `owed.paidSoFar.collected`: what has been paid on the selected year's invoices so far. | **Collected on this year's invoices**. It is not total money received in the period. |
| **Paid so far (%)** | `paidSoFar.rate`: collection on this year's invoices divided by this year's billed amount. | **Paid so far**, by value. Keep the denominator visible. Do not calculate it from receipt-period totals. |
| **Received this year/period** | `monthlyCollections` and `paymentsByGatewayAmount`: payments received in the period, net of completed refunds; voided, pending, and failed payments hold no money. | **Received this year** or **Received in <period>**. It can include money for other invoice years and therefore need not equal Collected on this year's invoices. |
| **Received today** | `receivedOf(todaySummary)`: net money received on the school-calendar day. | **Received today**, with completed/partially refunded payment rules explicit in the read model. |
| **Owed** | `owedSummary`: current-year open invoices = not due + late. | **Owed = this year's open invoices**, always with not due + late visible or available. Previous dues stay separate. |
| **Late invoices** | Count of late invoices and their amount/ages. | **Late invoices**, never conflated with accounts. |
| **Late accounts** | Count of unique student accounts late by the selected age threshold. | **Accounts late 31+ days** (or the chosen threshold). Keep invoice and account counts separate. |
| **Previous dues** | `previousBalanceOutstanding` and optional account count. | **Previous dues, kept apart** from this year's owed. |

**Required tests:**

- A receipt for a previous-year invoice increases Received this period but not Collected on this year's invoices.
- Monthly and method totals reconcile to Received this period, not necessarily to Paid so far.
- Owed always equals not due + late within rounding; previous dues are excluded.
- Today on Home and Finance uses the same Received today value and timezone.

## 6. Schools/group metrics

| Metric | Current evidence | Required canonical contract |
| --- | --- | --- |
| **Group students** | `studentsOf()` uses today's enrolled count or students in the year's open classrooms; `groupTotals()` sums per-school values. The Students page can separately count active student records. | Use **Enrolled this year** for the group when summing selected-year enrollment. Do not label that total Active student records. Keep per-school parts visible so the total is auditable. |
| **Group attendance** | `groupTotals()` excludes no-school schools and requires ready states before summing marked/enrolled or classrooms. | Sum only applicable school days, with the schools included in the denominator explicit. If no school is in session, show No school today rather than 0. |
| **Group fees paid** | `groupTotals()` sums the same per-school `collected` and `billed` values used by the owed model. | **Collected on this year's invoices / Billed this year**, by value. Do not substitute receipt-period totals. |
| **Group needs you** | `pulseNeedsYou()` currently depends on each school's attendance/marks moment. Other Today signals can exist while Schools says zero. | Aggregate the same attendance, staff sign-in, finance, and exam signals shown on Today, or explicitly label the narrower scope. “Nothing needs you” must only appear after every included signal has been read successfully. |
| **District count** | `districtsOf()` returns a completeness flag. | Claim a complete district count only when every school names a district; otherwise say which schools are missing it. |
| **School names** | `shortNames()` removes shared prefixes; long Devanagari names can still overflow. | Preserve distinguishing words, allow two lines and variable heights, and never make ellipsis the only means of identification. |

**Required tests:**

- Group enrollment equals the sum of the displayed per-school parts.
- One school with no attendance data cannot silently shrink the group denominator or produce a confident zero.
- A school with a finance/staff/exam signal contributes to Group needs you.
- A long Nepali school name remains identifiable at 390px and 1000px.

## 7. Canonical fixture pack

Before UI implementation, create one anonymized fixture pack covering:

1. Results-built exams with draft, zero-draft, unknown-count, and published cases.
2. Active student records with and without selected-year enrollment.
3. Students with no attendance records, partial records, and rates immediately above/below 90%.
4. Open, active, expected-today, combined-grade, and not-scheduled sections.
5. Fourteen classrooms producing 67 classroom-days over five dates: 14 + 14 + 14 + 13 + 12.
6. No-school, not-scheduled, not-marked, partial, complete, and unavailable states.
7. Current-year invoice collection plus a previous-year receipt so Paid so far and Received differ intentionally.
8. Multiple schools with different needs, one with a long Nepali name, and one with a missing district.

This pack should drive selector tests, the two backlog compositions, and subsequent seeded preview evidence. It contains no production identities.

## 8. Epic-lock evidence required from this inventory

- [ ] Ready-to-publish selectors agree on every surface.
- [ ] Active student records and Enrolled this year are named distinctly.
- [ ] At-risk inclusion rules agree and no-record students show Not taken.
- [ ] Classroom scope names are explicit.
- [ ] Attendance states share one semantic model and no-school never appears as a failed zero.
- [ ] Paid so far and Received are labeled as different measures.
- [ ] Group figures reconcile to their per-school parts and needs include the intended domains.
- [ ] By classroom and By date backlog compositions pass desktop, tablet, phone, keyboard, long-name, and overflow review.
