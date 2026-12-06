// Writes <dir>/README.md from the prototype module, its fold.json and the canvas link.
// Usage: node readme.mjs p8
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CANVAS = JSON.parse(readFileSync(join(HERE, 'canvases.json'), 'utf8'))
const AO = '`useAcademicsOverview`', HD = 'shell `useHomeData`'
// Where each figure comes from in the live app (traced for round 3). Status: exists / derivable (computed on the device from reads the app already makes) / backend needed.
const SOURCES = {
  common: [
    ['Students marked of enrolled; classes marked of classes', '`useAttendanceOverview` → `/academics/attendance/overview` (`todaySummary`, `sectionCompletion`); ' + HD + ' `useClassesNotMarkedCount` applies the expected-today rule', 'Exists'],
    ['Active enrolled (272) and per grade', AO + ' `useEnrolledThisYear` → `/academics/dashboard/overview` (`totalEnrolled`, `byGradeLevel`)', 'Exists'],
  ],
  p1: [
    ['Fees today, payment count, cash and bank', '`counterDay()` over `useSchoolPaymentHistory` (whole list); `usePaymentsSummary` gives the total without the method split', 'Derivable'],
    ['Late, 64 accounts; owe and never paid; billed twice', '`buildAccountsView` (`accounts-view.ts`): `band`, `flags.never_paid`, `flags.repeats`', 'Derivable (already computed on Student accounts)'],
    ['Payments that may be paid twice', '`samePaymentTwice()` (`lib/finance/signals.ts`)', 'Derivable'],
    ['Staff can\'t sign in; away; leave to decide', '`/staff/summary` (`useStaffCantSignIn`); `usePeopleRoster` `rosterCounts.away`; People `needsYou` requests', 'Exists / derivable (Today would load the whole roster; a count read is a backend ask)'],
    ['Results to publish', HD + ' `useExamsToPublishCount` → `/academics/exams?status=closed`', 'Exists'],
    ['Teacher: Up next, Your day, roll call state', '`teacherDay()` (`lib/teacher-day.ts`) from class periods, the teacher\'s sections and attendance items', 'Derivable (already on the phone)'],
    ['Marks entered of total', '`classroomMarks` over `useBulkSectionGrades` (one call per classroom)', 'Derivable'],
    ['Coming up', 'School calendar dates and grading periods (the planner reads)', 'Derivable; one upcoming-events read is a backend ask'],
  ],
  p2: [
    ['Students list, flags and attendance column', '`useStudentsData` drains `useStudents` (200 a page) on the device; `useStudentRates` → `/academics/attendance/student-trends`', 'Exists (30-day rate, below 90% flag, as today)'],
    ['Payments month list, strip, flags', '`useSchoolPaymentHistory` drains all pages (no date filter yet); `buildOverview` per month; `samePaymentTwice()`', 'Exists / derivable; server paging is a backend ask'],
    ['Receipt: invoices paid, still owed', 'The payment’s allocations and the child’s open invoices (`useSchoolOpenInvoices`)', 'Exists'],
    ['Staff band, chips, Role and Login pills', '`usePeopleRoster` (`/staff`, leave, `/users`, sections) and `rosterCounts`', 'Derivable (already computed)'],
  ],
  p3: [
    ['Finance: owed, ages, previous dues, chips', '`buildAccountsView` over student accounts, open invoices and agreements; `/student-accounts/summary` for the header', 'Derivable (server-side ageing is pending in the backend)'],
    ['Finance: paid so far, month strip', '`useDashboardSummary` (`collectionRate`); `buildOverview` over year invoices and payments', 'Exists / derivable'],
    ['People: working today, away, logins, leave', '`usePeopleRoster` and `rosterCounts`; People `needsYou`', 'Derivable (already computed)'],
    ['Academics: exams to publish, marks', HD + ' exams-to-publish; `classroomMarks`', 'Exists / derivable'],
    ['Agreements: instalment late', '`useSchoolAgreements`', 'Exists'],
  ],
  p4: [
    ['Badges = Needs you counts', 'The same reads as P-1 per persona', 'Exists / derivable'],
    ['Classrooms list: today and marks', '`useClassroomsData` (attendance items, `classroomMarks`)', 'Derivable (already computed)'],
    ['Student accounts page', '`buildAccountsView`, as P-3', 'Derivable (already computed)'],
  ],
  p5: [
    ['Roll call: roster, absence reasons, lock time', 'Section roster and the attendance write; reasons and lock window from the attendance policy', 'Exists'],
    ['Marks: AB/EX, totals, average', 'Exam marks read and write (`MarksTab` / `RecordMarksStep`; one path to keep)', 'Exists'],
  ],
  p6: [
    ['Schools the admin can open', '`useSchoolChoices` → `/schools?tenantId=`', 'Exists'],
    ['Per-school figures', '`useSchoolPulses` runs each school\'s Today reads, 4 at a time, up to `HUB_FIGURES_MAX = 10`', 'Derivable up to 10 schools; an organization summary read is a backend ask beyond that'],
  ],
  p8: [
    ['Years, terms, closures', '`usePlannerData`: academic years, grading periods, school calendar', 'Exists'],
    ['Bell sets and periods', '`useBellSchedules`, `useClassPeriods`', 'Exists'],
    ['Year readiness (4 of 4 ready)', '`yearStatus` / `yearFigures` (`plan.ts`), `useYearSetup`', 'Derivable; there is no single readiness flag'],
    ['Open 2084 from 1 Baishakh', 'Year create and activate writes', 'Exists; a scheduled open is a backend ask'],
  ],
}
const plain = (s) => s.replace(/<br\s*\/?>/g, ' ').replace(/<code>(.*?)<\/code>/g, '`$1`').replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

for (const key of process.argv.slice(2)) {
  const P = (await import(`./${key}.mjs`)).default
  const dir = join(HERE, '..', P.dir)
  const fold = JSON.parse(readFileSync(join(dir, 'fold.json'), 'utf8'))
  const f = (id, d) => {
    const x = fold.find((r) => r.id === id)?.fold.find((r) => r.dev === d)
    if (!x) return '–'
    return `${x.titleVisible ? 'title ✓' : 'title ✗'} · row y ${x.firstRow ?? '–'}${x.firstRow !== null && !x.aboveFold ? ' ✗' : ''}`
  }
  const g = (s, d) => (s.scrolled && (s.devices || ['ph', 'tb', 'dt']).includes(d) ? 'drawn scrolled to the list' : f(s.id, d))
  const rows = P.screens.map((s) => `| [${s.title}](boards/${s.id}.png) | ${g(s, 'ph')} | ${g(s, 'tb')} | ${g(s, 'dt')} |`).join('\n')
  const why = P.screens.map((s) => `- **${s.title}.** ${plain(s.why || '')}`).join('\n')
  const md = `# ${P.title}

| | |
| --- | --- |
| **Status** | Round 4, for owner review: rebaselined against production ([\`review-round-4.md\`](../../review-round-4.md), [\`baseline/\`](../../baseline/README.md)). Nothing is built from it until the owner approves it. |
| **Canvas** | ${CANVAS[key] ? `[${P.title}](${CANVAS[key]}) (private Design canvas; press Play on “Start here”)` : 'to be published'} |
| **Clickable HTML** | [\`index.html\`](index.html): open it in a browser; switch Phone 375 / Tablet 820 / Desktop 1280 / All three at the top; every link in a frame moves to its screen |
| **Boards** | [\`boards/\`](boards/): one PNG per screen with the three frames side by side |
| **Issue** | #780 (final spike analysis: decisions D1–D5, Q1–Q9, owed/accounts/tablet) |

${plain(P.intro)}

## Screens and the fold check

Measured in each frame at its real size (phone 375×812, tablet 820×1180, desktop 1280×800) by \`_build/shoot.mjs\`: whether the page title is visible, and the y of the first data row from the top of the frame. A row y under the frame height means it sits above the fold.

| Screen | Phone 375×812 | Tablet 820×1180 | Desktop 1280×800 |
| --- | --- | --- | --- |
${rows}

## Today in production, and what changed

Each screen sits beside the matching production board from [\`baseline/\`](../../baseline/README.md) (captured on the internal-dev test tenant as the organization admin; names masked). L-numbers are the live findings in the baseline README, §3.

| Screen | Today boards | Closes | What changed and why |
| --- | --- | --- | --- |
${P.screens.filter((s) => s.today).map((s) => `| ${s.title} | ${Object.values(s.today).length ? Object.values(s.today).map((x) => `[${x}](../../baseline/${x})`).join(', ') : 'not captured'} | ${(s.closes || []).join(', ') || '–'} | ${plain(s.changed || '')} |`).join('\n')}

## What each screen answers

${why}
## Data sources

Where each figure comes from in the live app. **Derivable** means the page computes it on the device from reads the app already makes.

| Figure | Source today | Status |
| --- | --- | --- |
${[...(['p1', 'p2', 'p3', 'p4'].includes(key) ? SOURCES.common : []), ...(SOURCES[key] || [])].map((r) => `| ${r.join(' | ')} |`).join('\n')}
${P.questions ? `\n## Calls the docs don't cover (asked on #780)\n\n${P.questions.map((q) => `- ${q}`).join('\n')}\n` : ''}
## Rebuild

\`\`\`bash
node docs/design/wave-5/prototypes/_build/build.mjs ${key} && node docs/design/wave-5/prototypes/_build/shoot.mjs ${P.dir} && node docs/design/wave-5/prototypes/_build/readme.mjs ${key}
\`\`\`

All names, schools, amounts and dates are invented sample data.
`
  writeFileSync(join(dir, 'README.md'), md)
  console.log('wrote', join(dir, 'README.md'))
}
