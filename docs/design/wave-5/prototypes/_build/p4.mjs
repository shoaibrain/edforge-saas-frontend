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
• <b>Level 1</b> is the role’s places: Today, Academics, People and Finance for an admin or principal; Today, Classes and Students for a teacher; Today, Payments and Accounts for an accountant.<br>
• <b>Level 2</b> is a module’s Overview plus three places. Academics: Students, Classrooms, Exams. Finance: Payments, Invoices, Accounts. People: Staff, Leave, Attendance.<br>
• <b>Pushed</b> screens (a record, a classroom, Curriculum, Agreements) keep the module’s place lit and add “‹ back”.<br><br>
<b>Desktop, 1024 px and up: the existing shell, kept (round 2).</b><br>
• The top bar has the school switcher (it opens /schools for a multi-school admin, P-6), the breadcrumb (or “Good morning” and the BS date on Today) and the avatar menu.<br>
• The sidebar at Level 1 lists the role’s places, then Calendar and Settings as they are today.<br>
• Inside a module the sidebar shows “← Today”, the module name, Overview plus three places (Q3) and the module’s setup group (D1): Academics › Setup, Finance › Configuration, People › Access.<br>
• Edits open as side panels, and each list keeps its pill filters (P-2).<br><br>
<b>Phone, under 768 px, and tablet, 768 to 1023 px: the glass dock.</b> It shows Level 1 with the account circle, Level 2 with a lead circle back to Today, and pushed screens with back plus the screen’s main action. On a tablet, list pages use the desktop list page with fewer columns (band, pills, presets, table), not the phone’s card rows. Other pages are the phone layout widened.<br><br>
<b>Settings = You + organization-wide admin (D1):</b> the account circle (phone, tablet) and the avatar (desktop) open the same groups: You, This school, Organization. Desktop keeps its Settings page in the sidebar; it already has those groups. Module setup is not repeated in Settings: it lives in each module and only links from there.`

export default {
  dir: 'P-4-navigation',
  title: 'P-4 · Navigation grammar and the tablet breakpoint (wave 5)',
  intro,
  introText: 'P-4 · Navigation grammar. Level 1 = the role’s places; Level 2 = a module’s Overview + 3; pushed = back + the screen’s action. Desktop ≥ 1024 keeps the existing shell: top bar (school switcher, breadcrumb, avatar), sidebar with ← Today, Overview + 3 places and the module’s setup group. Phone and tablet use the glass dock; tablet list pages use the desktop list page with fewer columns. Account = You, This school, Organization (D1).',
  questions: [
    '**Tablet list pages.** “New: tablet” said a tablet gets the widened phone layout. Round 2 keeps the dock on tablets but gives list pages the desktop list page with fewer columns (band, pill filters, presets, table), as the app already does at 768 px and up. Confirm.',
    '**Landscape tablets (1180 × 820).** By width they are desktop, so they would get the shell with the sidebar (option A). Or keep the dock at any tablet width (option B)? The list page is the same either way; only the navigation differs (screen 8).',
    '**Place names.** The boards keep the existing names: Classrooms for the admin place (URL /academics/classrooms) and Student accounts as the Finance page title. The phone dock shows “Accounts” for space. Use one name on every width?',
    '**Pushed screens on desktop.** The sidebar keeps the module’s place lit (Classrooms for Class 7 B), the breadcrumb ends with the page, and the dock’s main action (“Take attendance”) moves to the header. Confirm.',
  ],
  screens: [
    { id: 'today-admin', group: 'One flow, three widths', title: '1 · Level 1: Today', why: 'Level 1. Phone and tablet: the dock’s four places and the account circle. Desktop: the existing shell, with the school switcher, “Good morning, Rajan” and the BS date in the top bar, and the same four places in the sidebar with the same badges, plus Calendar and Settings. Click Academics to go down a level.', render: (d) => today(d, 'admin', to) },
    { id: 'academics', group: 'One flow, three widths', title: '2 · Level 2: inside Academics', why: 'Level 2. The dock swaps to the module’s four places with a lead circle back to Today. On desktop the sidebar becomes “← Today”, Academics, Overview, Students, Classrooms, Exams, then the Setup group (School year, Periods and bells, Grades and classes, Rooms and departments). That is the existing sidebar, minus Curriculum and Calendar (Q3). The breadcrumb reads Today › Academics.', render: (d) => academicsOverview(d, to) },
    { id: 'classes', group: 'One flow, three widths', title: '3 · Level 2 place: Classrooms', why: 'A Level 2 place in the P-2 list page. <b>Tablet and desktop:</b> the existing Classrooms page. The band: Attendance today 14 of 40 classrooms, 212 of 598 students; Marks this term; Seats flags. Then the Teacher, Status and Sort pills and the By classroom / List switch, grade presets with counts (they add up to 40), and the table grouped by grade with each classroom’s Today and Marks. <b>Phone:</b> “Not marked yet” first, then “Marked today”. Every row opens the classroom.', render: (d) => classesList(d, to) },
    { id: 'classroom', group: 'One flow, three widths', title: '4 · Pushed: Class 7 B', why: 'Pushed. Phone and tablet: “‹ Classrooms” and the dock becomes back + “Take attendance” + an “Enter marks” circle. Desktop: the sidebar keeps Classrooms lit, the breadcrumb reads Today › Academics › Classrooms › Class 7 B, and both actions sit in the header.', render: (d) => classroom(d, to) },
    { id: 'account-admin', group: 'Account and Settings (D1)', title: '5 · Account: sheet and avatar menu', why: 'The account circle opens a sheet on phone and tablet. On desktop the avatar in the top bar opens the same rows as a menu: You (profile, preferences, sign-in), This school (profile, attendance policy, branding), Organization (workspace, organization, activity log). Module setup appears only as links to its module (D1). Desktop also keeps Settings in the sidebar.', render: (d) => account(d, to) },
    { id: 'classes-teacher', group: 'Other roles', title: '6 · Teacher: Classes', why: 'A teacher has three Level 1 places (Today, Classes, Students) and no Level 2. Classes shows their day in time order with what each period still needs, then the rest of the week. The desktop sidebar has the same three, plus Calendar and Settings.', render: (d) => teacherClasses(d, to) },
    { id: 'accounts', group: 'Other roles', title: '7 · Accountant: Student accounts', why: 'An accountant’s Level 1 places are Today, Payments and Accounts. <b>Tablet and desktop:</b> the existing Student accounts page. The band: Owed NPR 1.85 crore = not due 1.52 crore + overdue 32.6 lakh, by age; owed by grade (adds up to 1.85 crore); To do flags. Then the Grade and Sort pills, presets (All 598 · Owes 341 · Late 46 · Previous dues 18 · Paid up 257, where 341 + 257 = 598), and the table. Enrolled students only, the same 598 as the Students list (L-4). <b>Phone:</b> the compact list.', render: (d) => accountsList(d, to) },
    { id: 'landscape', group: 'Breakpoint question', title: '8 · Tablet in landscape: which layout?', why: 'A tablet held sideways is 1180 px wide. Option A follows the width rule: the desktop shell with the top bar and sidebar. Option B keeps the dock. The Students page is the existing list page either way; only the navigation differs. Portrait tablets keep the dock in both options.', devices: ['tl', 'tw'], render: (d) => asDevice(d, (x) => studentsList(x, to)) },
  ],
}
