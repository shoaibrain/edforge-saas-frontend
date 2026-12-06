// P-3 · Module overviews: Academics, Finance, People (L-1…L-4, D1, Q3, Q7, "New: owed").
import { EXT } from './kit.mjs'
import { academicsOverview, agreements, curriculum, financeOverview, peopleOverview } from './overviews.mjs'

const IDS = new Set(['academics', 'finance', 'people', 'curriculum', 'agreements'])
const to = (k) => (IDS.has(k) ? k : EXT)

const intro = `<h2>P-3 · Module overviews</h2>
Each module opens on one overview, the same page on every width: large title, the module’s figures, what needs you, then the module’s own setup. Every figure appears once, with the same number Today and the lists show (L-1…L-4).<br><br>
<b>Finance:</b> one “Owed” figure, NPR 1.85 crore, defined once as open invoices plus previous dues, and split into Not due yet (1.52 crore) and Overdue (32.6 lakh), which add up to it (L-1, “New: owed”). “Paid so far this year” is by value: 23%, NPR 55.4 lakh of 2.40 crore billed (L-3).<br>
<b>Academics:</b> tiles for the four places, then attendance by grade with the Today rule: a percentage only for a grade where every class has marked, “Not taken” or “2 of 4 classes” otherwise (Q7, L-2).<br>
<b>People:</b> In today 49 of 52, Away 3 (49 + 3 = 52), and the 6 staff who can’t sign in first in Needs you.<br><br>
<b>Setup lives in its module (D1):</b> School year, Periods and bells, Grades and classes, Rooms under Academics; Fee structures and Discount rules under Finance; Users and access, Roles under People. Settings keeps only You and organization-wide rows (P-4).<br>
<b>Links, not places (Q3):</b> Curriculum, Agreements, Credit notes and Fees billed twice (the Repeats review) open from the overview as pushed pages with “‹ Academics” or “‹ Finance”; the module’s four places stay the dock’s four (screens 4 and 5).`

export default {
  dir: 'P-3-module-overviews',
  title: 'P-3 · Module overviews (wave 5)',
  intro,
  introText: 'P-3 · Module overviews: Academics, Finance, People. One figure per fact: Owed NPR 1.85 crore = Not due 1.52 crore + Overdue 32.6 lakh; 23% paid by value; attendance by grade with no % until a grade has marked; In today 49 of 52. Module setup stays in its module (D1). Curriculum and Agreements open as links (Q3).',
  questions: [
    '**Attendance by grade, partly marked.** A grade where some classes have marked shows “2 of 4 classes”, with no percentage, the same rule as the Today headline (Q7). Keep, or show the partial percentage in grey?',
    '**“Fees billed twice”** is the plain name used for the Repeats review page (each student and fee billed more than once in the year). Keep the name, or keep “Repeats”?',
    '**Finance overview for the principal.** The principal sees Finance with the same figures as the admin. Should a principal see Finance at all, or only Academics and People?',
    '**Users and access stays under People** (it moved out of Settings in #711, and the audit keeps it there). Confirm it is not part of “Settings = You + org-wide admin” (D1).',
  ],
  screens: [
    { id: 'academics', group: 'Overviews', title: '1 · Academics', why: 'Four tiles: Students, Classrooms and Exams open the module’s places, and Curriculum opens as a link. Attendance by grade uses the Today rule: “96% present” only for grades where every class has marked; “Not taken” in warning ink, or “2 of 3 classes”. The section header repeats the Today figure exactly: 212 of 598 marked · 14 of 40 classes. Setup rows for the year planner (P-8), periods, grades and rooms live here, not in Settings (D1). Desktop: the same page in the existing shell, with the Academics sidebar (← Today, Overview plus three places, Setup); tablet: tiles four across with the dock.', render: (d) => academicsOverview(d, to) },
    { id: 'finance', group: 'Overviews', title: '2 · Finance', why: 'One Owed figure, NPR 1.85 crore, defined on the page as open invoices plus previous dues, split into Not due yet 1.52 crore (412 invoices) and Overdue 32.6 lakh (46 accounts). The parts add up to the whole; production showed 2.51, 2.66 and 2.7 crore on three screens (L-1). Paid so far is by value: 23%, 55.4 lakh of 2.40 crore (L-3; production said “3% paid”). Agreements, Credit notes and Fees billed twice are links (Q3); fee structures and discount rules are Finance setup (D1).', render: (d) => financeOverview(d, to) },
    { id: 'people', group: 'Overviews', title: '3 · People', why: 'In today 49 of 52, Away 3, Can’t sign in 6, Leave requests 1: the four tiles add up and match Today. Needs you puts the six staff who can’t sign in first because they block attendance and marks. Users and access and Roles are People setup. No “Coming soon” card.', render: (d) => peopleOverview(d, to) },
    { id: 'curriculum', group: 'Links, not places (Q3)', title: '4 · Curriculum, opened from Academics', why: 'Curriculum is no longer a place in the sidebar or dock. It opens from the Academics tile with “‹ Academics”, and Overview stays lit. <b>Tablet and desktop:</b> the existing list page (P-2): the band (48 courses by stage, 45 in the timetable, To check flags), search and Teacher pills, grade presets with Grade 7 pressed (“Showing 7 of 48”), and the table grouped by grade. <b>Phone:</b> the compact list with the Grade 7 chip.', render: (d) => curriculum(d, to) },
    { id: 'agreements', group: 'Links, not places (Q3)', title: '5 · Agreements, opened from Finance', why: 'Agreements (payment plans) open from “Also in Finance” with “‹ Finance”. Credit notes and Fees billed twice open the same way. Finance keeps four places: Overview, Payments, Invoices, Accounts. <b>Tablet and desktop:</b> the existing list page: the band (12 active, 10 on track and 2 behind; NPR 2,03,000 still to pay of 4,12,000 agreed; To do flags), the Status pill, the presets and the table. <b>Phone:</b> the compact list.', render: (d) => agreements(d, to) },
  ],
}
