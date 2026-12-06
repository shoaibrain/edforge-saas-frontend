// P-4 · Navigation grammar: Level 1 / Level 2 / pushed, the account surface,
// Settings = You + organization-wide admin (D1), personas, and the tablet
// breakpoint ("New: tablet").
import { EXT, asDevice } from './kit.mjs'
import { today, studentsList } from './shared.mjs'
import { academicsOverview } from './overviews.mjs'
import { account, accountsList, classesList, classroom, teacherClasses } from './nav.mjs'

const IDS = new Set(['today-admin', 'academics', 'classes', 'classroom', 'account-admin', 'classes-teacher', 'accounts', 'landscape'])
const to = (k) => (IDS.has(k) ? k : k === 'account' ? 'account-admin' : EXT)

const intro = `<h2>P-4 · Navigation grammar</h2>
One grammar on every width.<br>
• <b>Level 1</b> is the role’s places: Today, Academics, People and Finance for an admin; Today, Academics and People for a principal; Today, Classrooms and Students for a teacher; Today, Payments and Student accounts for an accountant (with “Also in Finance” links to Invoices, Agreements, Credit notes and Fee structures).<br>
• <b>Level 2</b> is a module’s Overview plus three places. Academics: Students, Classrooms, Exams. Finance: Payments, Invoices, Accounts. People: Staff, Leave, Attendance.<br>
• <b>Pushed</b> screens (a record, a classroom, Curriculum, Agreements) keep the module’s place lit and add back.<br><br>
<b>The shell per width (round 3, as the app does today):</b><br>
• <b>Desktop, 1024 px and up</b> (and a landscape tablet, 1180): top bar with the school switcher menu, breadcrumb and avatar menu; 240 px sidebar.<br>
• <b>Tablet, 768 to 1023 px:</b> top bar with a compact switcher beside the breadcrumb; 68 px icon rail with the same places and badges. List pages are the desktop list pages with fewer columns; edits open as side panels; secondary header actions sit behind More. All targets are 44 px.<br>
• <b>Phone, under 768 px:</b> the glass dock: Level 1 with the account circle, Level 2 with a lead circle back to Today, pushed screens with back plus the main action.<br>
On wide screens the breadcrumb replaces the in-page back link, and a pushed screen’s main action moves to the header.<br><br>
<b>The sidebar follows the persona</b> (a change from today’s single sidebar): see the persona table in the README for what each role sees, which item is lit for each URL, and the badges. <b>Home is renamed Today.</b><br>
<b>Settings = You + organization-wide admin (D1):</b> the account circle (phone) and the avatar (desktop, tablet) open the same groups: You (with Appearance and Language), This school, Organization. Module setup lives in each module.`

export default {
  dir: 'P-4-navigation',
  title: 'P-4 · Navigation grammar and the tablet breakpoint (wave 5)',
  intro,
  introText: 'P-4 · Navigation grammar. Level 1 = the role’s places; Level 2 = a module’s Overview + 3; pushed = back + the screen’s action. Desktop ≥ 1024 (and landscape tablets) keep the top bar and 240 px sidebar; portrait tablets keep the top bar and the 68 px icon rail; only phones get the dock. The sidebar follows the persona. Account = You, This school, Organization (D1).',
  questions: [
    '**Persona sidebars.** Today every role sees the same sidebar with items hidden. The boards give each role its own places (README table). Confirm the change.',
    '**Place names.** Classrooms for every role (the teacher’s “Classes” is renamed), and Student accounts, with “Accounts” as the phone dock’s short label. Both are deliberate changes from round 1. Agreed?',
    '**Pushed screens on wide screens.** The sidebar or rail keeps the place lit (Classrooms for Class 7 B), the breadcrumb ends with the page, and the main actions sit in the header. Confirm.',
  ],
  screens: [
    { id: 'today-admin', group: 'One flow, three widths', title: '1 · Level 1: Today', why: 'Level 1. Phone: the dock’s four places and the account circle. Tablet: the icon rail with the same places and badges, and the compact switcher in the top bar. Desktop: the existing shell, with the school switcher, “Good morning, Rajan” and the BS date in the top bar, and the same four places in the sidebar with the same badges, plus Calendar and Settings. Click Academics to go down a level.', render: (d) => today(d, 'admin', to) },
    { id: 'academics', group: 'One flow, three widths', title: '2 · Level 2: inside Academics', why: 'Level 2. The phone dock swaps to the module’s four places with a lead circle back to Today; the tablet rail does the same, with Today as its first item. On desktop the sidebar becomes “← Today”, Academics, Overview, Students, Classrooms, Exams, then the Setup group (School year, Periods and bells, Grades and classes, Rooms and departments). That is the existing sidebar, minus Curriculum and Calendar (Q3). The breadcrumb reads Today › Academics.', render: (d) => academicsOverview(d, to) },
    { id: 'classes', group: 'One flow, three widths', title: '3 · Level 2 place: Classrooms', why: 'A Level 2 place in the P-2 list page. <b>Tablet and desktop:</b> the existing Classrooms page. The band: Attendance today 14 of 40 classrooms, 212 of 598 students; Marks this term; Seats flags. Then the Teacher, Status and Sort pills and the By classroom / List switch, grade presets with counts (they add up to 40), and the table grouped by grade with each classroom’s Today and Marks. <b>Phone:</b> “Not marked yet” first, then “Marked today”. Every row opens the classroom.', render: (d) => classesList(d, to) },
    { id: 'classroom', group: 'One flow, three widths', title: '4 · Pushed: Class 7 B', why: 'Pushed. Phone: “‹ Classrooms” and the dock becomes back + “Take attendance” + an “Enter marks” circle. Tablet and desktop: the sidebar keeps Classrooms lit, the breadcrumb reads Today › Academics › Classrooms › Class 7 B, and both actions sit in the header.', render: (d) => classroom(d, to) },
    { id: 'account-admin', group: 'Account and Settings (D1)', title: '5 · Account: sheet and avatar menu', why: 'The account circle opens a sheet on the phone. On tablet and desktop the avatar in the top bar opens the same rows as a menu: You (profile, preferences, sign-in), This school (profile, attendance policy, branding), Organization (workspace, organization, activity log). Module setup appears only as links to its module (D1). Desktop also keeps Settings in the sidebar.', render: (d) => account(d, to) },
    { id: 'classes-teacher', group: 'Other roles', title: '6 · Teacher: Classrooms', why: 'A teacher has three Level 1 places (Today, Classrooms, Students) and no Level 2. Classrooms shows their day in time order on the Upper bells (P-8) with what each period still needs, then the rest of the week, Monday to Friday (Friday is the short day). The desktop sidebar and tablet rail have the same three, plus Calendar and Settings.', render: (d) => teacherClasses(d, to) },
    { id: 'accounts', group: 'Other roles', title: '7 · Accountant: Student accounts', why: 'An accountant’s Level 1 places are Today, Payments and Student accounts, plus “Also in Finance” links. <b>Tablet and desktop:</b> the live Student accounts page. The band: Owed now NPR 1.85 crore by 341 of 598 children, by age (not due 1.52 crore · 1–30 days 12.0 lakh · 31–60 8.4 · 60+ 12.2), previous dues 4.1 lakh kept apart; Most late by grade; To do (12 over 60 days late, 2 billed twice, 5 never paid). Chips: Owes 341 · Late 46 · Previous dues 18 · On an agreement 12 · Nothing owed 257 · All 598 (341 + 257 = 598, the Students list’s 598, L-4). Columns: Child, Owed, How late, Previous dues, Paid this year, Last payment. <b>Phone:</b> each row says “Owes 26,200 · 18,200 late”.', render: (d) => accountsList(d, to) },
    { id: 'landscape', group: 'Breakpoints', title: '8 · Tablet in landscape: the desktop shell', why: 'Decided in round 3: a tablet held sideways is 1180 px wide, so it follows the width rule and gets the desktop shell, as the app does today (top bar and 240 px sidebar). Portrait tablets (768–1023) keep the top bar and the 68 px icon rail. Only phones (below 768) get the dock.', devices: ['tl'], render: (d) => asDevice(d, (x) => studentsList(x, to)) },
  ],
}
