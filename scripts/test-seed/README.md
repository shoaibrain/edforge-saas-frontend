# Test-tenant seed

Fills the test tenant (`dev-pabson-primary`) with a realistic, fully synthetic
school so every area can be tested end to end: academics, timetable, attendance,
marks and result cards, calendar, finance and billing, persona views and RBAC.
No real person's data is used. Issue: shoaibrain/edforge#1725.

## What it builds (school `QASARAS`, year 2083)

| Step | Result |
|---|---|
| `retire` | Switches the throwaway `QA1203 …` school to inactive (never deletes) |
| `rooms` | One classroom per homeroom (NA, NA2, LKG-A, UKG-A, 1A … 10A, 3B) |
| `courses` | Nursery–UKG, 1–3, 4–8 and 9–10 subject sets; existing courses only get their grade list widened |
| `sections` | A section per homeroom × subject, Sun–Fri in one period of the band's shift (Day: Nursery–3, Morning: 4–10). Teachers are planned clash-free; new teachers are created only when nobody is free. The teacher persona owns grade 4–8 Mathematics; when the persona logins are re-created, a re-run moves those classes to the newest live Agent Teacher. |
| `students` | 18 students per homeroom (fewer where hand-made QA students already sit), each with one guardian, a school-year enrolment and every subject of the homeroom |
| `fees` | Monthly tuition, quarterly exam fee and computer lab fee per band (NPR) |
| `invoices` | Monthly invoices for Bhadra–Mangsir 2083 per band (bulk generate as a background job, then issued) |
| `payments` | Most invoices paid by cash, eSewa, Khalti or bank transfer; some partial; Mangsir mostly unpaid, so dues and overdue views have data |
| `attendance` | Roll call for each homeroom on every school day of the last 20 (holidays and Saturdays skipped) when the student was on the roster that day, with a few chronic absentees. The API never backdates a classroom roster, so a fresh seed gets today only; run this step each school day to build history. |
| `exams` | First and Second Terminal exams, all subjects, marks for every student, closed and published |

Synthetic people: Nepali-style names from fixed lists, phones in the unallocated
`9700…` block, emails on `example.com`. Seeded records carry `SEED83-` in their
student number or staff id, which is how a re-run finds them.

## Safety

- The runner refuses unless the signed-in tenant id matches the pinned hash of the
  test tenant (same pin as `scripts/test-personas`) and its name is
  `dev-pabson-primary`. The check runs before any write.
- Every step finds before it creates, so a re-run converges and never duplicates.
- Dry run is the default.

## Run

In a tab on edforge.app signed in as a test-tenant admin, run the output of:

```bash
node scripts/test-seed/page-snippet.mjs
```

then, in the page:

```js
await edforgeSeed({ dryRun: true }).run()              // counts only
await edforgeSeed({ dryRun: false }).run(['rooms', 'courses', 'sections'])
await edforgeSeed({ dryRun: false }).run(['students', 'fees', 'invoices', 'payments', 'attendance', 'exams'])
```

From Node, pass any `api(method, path, body, headers)` that calls `/api` as a test-tenant
admin (for example the admin persona from `scripts/test-personas`) to
`createSeed({ api, dryRun: false }).run()`.

Tests: `pnpm vitest run scripts/test-seed`.
