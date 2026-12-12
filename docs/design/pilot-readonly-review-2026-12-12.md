# Pilot production read-only UI/UX review — 12 December 2026

**Evidence:** `production-authenticated-readonly`
**Authorization:** owner-requested read-only inspection of `edforge.app`
**Privacy:** aggregate observations only; school, student, guardian, and staff identities are intentionally omitted
**Scope:** scale-sensitive staff surfaces, not a complete application audit

## 1. Method and limits

One Chromium tab inspected an existing authorized production session. No credentials were entered, no forms were submitted, no roles or school data were changed, and no failures were injected.

Observed viewport: **1000 × 700**, light theme. Evidence included full-page screenshots, accessibility snapshots, rendered text, DOM metrics, and console/network inspection where needed. Screenshots remain local review artifacts and are not committed.

Routes inspected:

- `/home`
- `/academics`
- `/academics/classrooms`
- `/academics/students`
- `/people`
- `/finance`
- `/schools`

The harness held the browser at 1000 × 700. Authenticated phone layouts were **not inspected**. Any phone-specific production claim remains unverified and requires a seeded hosted-preview matrix.

This is a pilot school with test/QA-shaped data. Counts are useful for evaluating scale, definitions, and hierarchy, not for judging school operations or data quality.

## 2. What is already working

### Calm decision bands are emerging in production

Today, Academics, People, Finance, Students, and Schools already use grouped summary bands with short labels, strong figures, and action links. This validates the approved band grammar. The work is refinement and reconciliation, not another visual replacement.

### Today is already role/task framed

The production destination is named **Today** and presents attendance, fees, staff sign-ins, exams, and Needs you. The Home → Today decision is therefore consistent with the live direction.

### Finance puts the counter action first

“Find a student to take a payment” is the first Finance input. The amount shown for Today agrees between Home and Finance in the inspected session.

### People is compact and humane

The staff summary, initials strip, leave timeline, and empty-leave state are calm and readable. The page also points access administration to Settings, consistent with the approved information-architecture direction.

### Operational list summaries are close to the target

Students already has a summary band and a **To fix** column with actionable filters. This is a good incumbent pattern to extend rather than replace.

### A Schools hub already exists

The group summary, school tiles, per-school rows, and organization links are present. The approved one-hub direction is feasible without introducing a new destination.

## 3. Production findings

### F1 · P1 — Figure scope and definitions disagree across surfaces

The following appeared in one read-only session:

| Figure | Observed values |
| --- | --- |
| Exams ready to publish | Today: **8**; Academics: **7** |
| Classroom count | Today: **14**; Classrooms and Students summary: **12** |
| Students below 90% / at risk | Academics: **20**; Students To fix: **24** |
| Student count on one page | Header: **276 active**; Students tab and Enrolled summary: **269** |
| Finance collected | Summary: **NPR 7.0 lakh**; monthly figures total roughly **NPR 18.0 lakh**; method figures total roughly **NPR 18.1 lakh** |
| Group versus school students | Schools group total: **232 active**; the selected school's Students page alone: **276 active** |
| Conditions needing attention | Schools: **0 items / Nothing needs you**; Today, People, and Finance show multiple actionable conditions |

Some differences may be legitimate scopes—active versus enrolled, invoice versus account, current-year billing versus all receipts—but the interface does not make those scopes clear enough.

**Design consequence:** implement the metric contract before visual fan-out. Every figure needs a name, definition, denominator, inclusion rule, time scope, owning view-model, and cross-surface test. Where scopes intentionally differ, the label must say so.

### F2 · P1 — The attendance backlog is organized by repeated dates instead of actionable classrooms

Academics reports **“67 classrooms over the last 5 school days”** while the school summary reports 14 classrooms. The 67 is a count of classroom-day instances, not unique classrooms.

Each date repeats many of the same classroom links, with additional classrooms hidden behind “and N more.” For a principal or vice principal, this creates a long, repetitive backlog and makes repeated non-completion hard to see.

**Design consequence:** label the unit honestly (classroom-days) and make **By classroom** the default backlog view. Show each classroom once, its missing-day pattern across the last five school days, its streak/count, and the next attendance action. Offer **By date** as a secondary view for daily operational review.

### F3 · P1 — No-school and working states need semantic reconciliation

On the same no-school day:

- Today and Academics correctly say **No school / No school today**.
- Students says **0 of 269 marked · 0 present · 0 absent**, which reads like a meaningful zero rather than an inapplicable day.
- People reports **19 of 19 working today**, which may mean scheduled/employed rather than physically present but does not make that distinction explicit.

**Design consequence:** define separate states for `not scheduled`, `not marked yet`, `partially marked`, `fully marked`, and `not applicable`. Use “Scheduled,” “Rostered,” or another precise term when “working” does not mean observed presence.

### F4 · P2 — Long school names need wrapping and variable-height presentation

A long Nepali school name is truncated in a school tile at the inspected width. Truncation removes meaningful identity and is especially risky for Devanagari names.

**Design consequence:** allow two-line names and variable-height tiles/rows. Do not make ellipsis the only way to distinguish schools. At larger school counts, prefer the grouped list over fixed-width tiles.

### F5 · P2 — Finance duplicates some visualizations and detail tables by default

Finance presents collection/owed charts and also their corresponding detail tables in the same expanded flow. The information is useful, but showing both by default lengthens the decision path.

**Design consequence:** keep the decision visualization first and move row-level detail behind an explicit disclosure or quick look. Preserve exact counter amounts where precision matters; use lakh/crore summaries for year-scale scanning.

### F6 · P2 — The scale model must distinguish personal workload from school-wide oversight

The pilot has 12 classrooms in the detailed list and 14 in Today, while its five-day backlog contains 67 classroom-day instances. A fixed tile threshold cannot serve both a teacher's assigned workload and a principal's school-wide responsibility.

**Design consequence:** adopt the persona-aware scale model in §4.

## 4. Approved scale model, refined by the pilot

### Teacher and other assigned-class staff

The unit is **My classrooms**, not the school.

- Prioritize today's schedule and incomplete tasks.
- Show assigned sections only, ordered by next period, unmarked attendance, or marks remaining.
- Up to **12 assigned classrooms**, compact tiles are appropriate when they aid recognition.
- Above 12, use grouped rows/list search rather than enlarging the tile wall.
- A full-time teacher working an eight-hour day needs a chronological day view plus task exceptions, not the principal's school matrix.

### Principal and vice principal

The unit is **the school**, organized progressively:

1. **School summary:** classes marked/total, students marked/total, absence exceptions, and backlog count with honest units.
2. **Needs-attention filter:** Backlog, Today, At risk, All.
3. **Grade groups:** school-configured grade order, with sections and counts per grade.
4. **Section states:** compact cells or rows for taken, not marked, and meaningful absence; selecting one pushes the classroom.
5. **Backlog views:** By classroom by default, By date optionally.
6. **Healthy groups last or collapsed:** never let healthy sections hide the classes needing action, but keep their counts visible for completeness.

Above 12 sections school-wide, do not show a full tile wall. Use grade-grouped rows and section states. At very large scale, preserve the same hierarchy and filters rather than inventing a denser dashboard.

### Organization admin

The unit is **the group of schools**.

- Start at the Schools hub.
- Compare school-level conditions and drill into one school.
- Then use that school's grade → section hierarchy.
- Never show every classroom across every school in one undifferentiated screen.

### Other staff personas

Show role-relevant subsets: assigned students/classes, the current school summary where permitted, or a read-only aggregate. Do not default every staff member to the principal's oversight matrix.

### Dedicated Classrooms list versus overview

The full Classrooms list can remain a searchable/filterable table with all active sections. The overview should summarize and deep-link, not duplicate that entire list. “View all classrooms” connects the two.

## 5. Effect on the seven approved decisions

| Decision | Pilot-informed disposition |
| --- | --- |
| Decision bands | **Confirmed by production direction.** Refine the incumbent bands; do not replace them. |
| Home → Today | **Already visible in production.** Continue. |
| Roll-call E/R disclosure | **Not inspected.** Remains approved from the design boards; validate in seeded task review. |
| Access under Settings | **Already reflected in production links.** Continue, with admin findability checks. |
| 12-classroom threshold | **Confirmed only for a teacher's assigned-class presentation.** School-wide roles use the progressive model in §4. |
| “To fix” | **Already present in Students.** Extend carefully to other operational lists. |
| One Schools hub | **Already present.** Retain, but reconcile its group figures and Needs-you aggregation before calling it complete. |

## 6. Gate before locking the epic

The seven decisions are approved. The implementation epic should not be considered locked until:

1. The metric-definition inventory resolves F1 or explicitly names each intentional scope difference.
2. The principal/VP backlog model in §4 is prototyped with anonymized production-scale fixtures.
3. No-school/working state semantics are written into the shared state contract.
4. Long-name behavior is verified in English and Nepali.
5. Authenticated phone evidence is captured in a seeded hosted preview at 375/390px and 727 × 400 landscape.
6. The owner reviews the updated scale model and phone evidence.

Only then should the shared patterns fan out across the remaining modules.

Follow-up artifacts now ready for owner review:

- `docs/design/metric-definition-inventory.md` covers item 1 and the state contract in item 3.
- `docs/design/prototypes/principal-classroom-backlog/` covers item 2 with interactive By classroom and By date compositions, rendered boards, and validation measurements.
