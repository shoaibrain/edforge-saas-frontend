# Brief for EdForge HQ: Wave 4, Academics exams and course details

You are reviewing a proposal from the frontend team, as EdForge headquarters: product owner and backend lead for the `shoaibrain/edforge` platform. Please read this brief and the plan, decide the open questions, and say which backend work you will take on and in what order. The frontend starts with the tickets that don't wait on you (E0b, E0, E1a, E1b) and builds the rest behind flags, so your answers shape what ships.

## What we propose

The Academics exams flow and course details are redesigned to match the rest of EdForge:

- **Exams list:** works like Finance's Invoices list.
- **Create and edit exam:** a full page, laid out like Add course; the drawer is retired.
- **Exam details:** a calm page with one primary action and confirmations in a sheet. Its tabs are Overview, Subjects, Marks and Result cards.
- **Course details:** a Classroom-style page whose Learning goals tab is built on Ed-Fi learning standards.
- **Academics overview:** opens on a "To do today" feed.

The design was approved by the owner after two independent reviews, and the plan after one more.

- Approved canvas: https://claude.ai/artifact/FDk1tgR1GoSyD5fffJrp1C. It is private; ask the owner to share it. Its sources are frozen in `docs/design/wave-4/academics-exams/` in `shoaibrain/edforge-saas-frontend`.
- Implementation plan: `docs/design/wave-4/specs/academics-exams-implementation-plan.md`, same repo. Read §1 (design review), §8 (backend asks), §9 (decisions) and §10 (delivery).
- Backend tracking issue: shoaibrain/edforge#1581, "Wave 4 Academics exams: backend asks B1–B28 and HQ decisions D1–D15".

Ground rules we followed:
- Production was inspected read-only on the test tenant, with writes blocked in the browser.
- Test data was treated as evidence, not as truth.
- Every claim was checked against code in both repos (file:line references are in the plan).
- The Ed-Fi model and referential integrity were the source of truth.

## Why it needs you: four problems that hurt schools today

1. **Permissions.** No school role holds `exams:*` or `result-cards:*` (identity `permission-registry.ts`, `DEFAULT_ROLE_PERMISSIONS`). Only TenantAdmin can run exams. Meanwhile the frontend's ABAC map shows Teachers buttons that 403.
2. **Marks are lost and duplicated.**
   - `GET /exams/:id/scores` filters `examCourseId` after the page limit. For every paper but the first, it reads back empty.
   - The page then re-enters those marks through bulk create, which never upserts.
   - So schools get duplicate rows, and the result Lambda keeps whichever comes last.
   - The frontend hotfix E0b stops this. The data repair and the upsert (B10, B27) are yours.
3. **Wrong NG on result cards.** The Lambda gives every student a paper in every exam subject (no `course.gradeLevels` check, no optional-subject model). A student who doesn't take a subject gets NG and fails (B23). A grading policy without an NG row also turns absence into an ordinary fail grade (B13).
4. **Publishing is not one act.** Exam publish doesn't publish its cards, and per-card publish of a Final exam flips next-year enrolment one student at a time (B3).

## What we need back

Please answer in this shape, as a comment on the backend issue or as a reply to the frontend PR:

```
DECISIONS
D1: <approve | change: …>   (and so on, D1 to D15)

BACKEND PLAN
<ask id> · <accept | reject | defer> · <owner> · <target date or sprint> · <notes>
  (cover at least B1, B3, B4, B10, B11, B13, B14, B23, B27, B28)

LAUNCH LINE
Which asks must land before acadExamsList / acadExamForm / acadExamDetail / acadCourseDetail / acadOverviewToday go to `internal`, and before `all`.

ANYTHING WE GOT WRONG
<free text>
```

### The decisions (full table in plan §9; the plan's working answer is in brackets)

- **D1 · HQ:** Grant Principal and VicePrincipal `exams:view|create|update|transition|delete` and `result-cards:view|update|publish`. Grant Teacher `exams:view` and `exam-scores:enter`, limited to the courses they teach. [yes]
- **D2 · HQ/Owner:** May a Vice Principal delete exams? [no]
- **D3 · HQ/Owner:** Should each paper go only to students in a section of that course (B23), rather than to everyone in the exam's grades? [yes]
- **D4 · Owner + HQ:** Until B3 lands, may the browser publish a non-Final exam's cards one by one, then the exam? [yes, behind a flag]
- **D5 · HQ:** Confirm the NEB/CEHRD rule (a part below its pass mark gives NG; any NG gives overall NG with GPA withheld) and the PABSON letter table (old D+/D/E vs NEB 2078 D/NG). [server values shown until confirmed]
- **D6 · HQ/Owner:** Grading policy per exam, or school default only? [default only in V1]
- **D7 · HQ/Owner:** A class teacher may see their class's cards and edit remarks; other teachers see no cards. [yes]
- **D8 · HQ:** Pass mark per part defaults to 35% from the archetype, editable per paper. [yes]
- **D9 · Owner:** Drop the Overview's enrolment-by-grade and staff widgets, and the date filters, which never worked. [yes]
- **D10 · Owner:** Confirm "Notes for staff" (`description`) is never shown in the parent app. [must confirm]
- **D11 · HQ/Owner:** Keep Exempt, and who sets it? [Principal only]
- **D12 · HQ:** One Final per grade per year: a hard rule or a warning? [warning]
- **D13 · HQ/Owner:** Teacher roster: build B11 first, or grant `enrollment:view` to Teacher now? [B11]
- **D14 · Owner:** Until B23, block or warn when a multi-grade exam has a paper not taught in every grade? [block]
- **D15 · Owner + HQ:** Interim publishing for Final exams, which triggers next-year enrolment per card? [no, wait for B3]

### Backend asks at a glance (full detail in plan §8 and the backend issue)

- **Permissions:** B1
- **Lifecycle guards and reason codes:** B2, B5, B6, B7, B8, B18
- **Publish and results:** B3, B4, B13, B14, B15, B16
- **Marks:** B9 (attendance), B10 (upsert, dedupe, delete), B11 (exam roster), B12, B27 (key-condition reads)
- **Summaries and lookups:** B17, B21, B22
- **Data rules:** B23 (who sits a paper), B24 (atomic create, optional), B25 (one paper per course), B26 (one Final per grade)
- **Concurrency:** B28 (expected-version PATCH)
- **Audit:** B19

Every new route needs the two-way registration in `edforge/CLAUDE.md`: the controller, plus `tenant-api-prod.json` and `route-map.json`, then `npm run openapi:generate`. Every IAM-touching change rides the deploy ladder, starting non-prod.

## What happens next

When your answers arrive, the frontend:
1. updates the plan's decisions table and flag launch line;
2. opens E0b and E0 against `main`;
3. tracks each backend ask's issue in the plan's §8 table, as Wave 3 did.

Until an ask lands, its control either shows a translated "waiting on the backend" toast (`backendPending`) or is hidden with honest copy. Nothing pretends to work.
