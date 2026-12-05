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
One grammar on every width. <b>Level 1</b> is the role’s places: Today, Academics, People, Finance for an admin or principal; Today, Classes, Students for a teacher; Today, Payments, Accounts for an accountant. <b>Level 2</b> is a module’s four places: Overview plus three (Academics: Students, Classes, Exams; Finance: Payments, Invoices, Accounts; People: Staff, Leave, Attendance). <b>Pushed</b> screens (a record, a class, Curriculum or Agreements) keep the module’s place and add “‹ back”.<br><br>
<b>Breakpoints (“New: tablet”):</b> phone under 768 px and tablet 768 to 1023 px use the glass dock: Level 1 with the account circle, Level 2 with a lead circle back to Today, pushed with back plus the screen’s main action. Tablet is the phone widened: more columns, card rows, sheets; no tables and no sidebar. Desktop from 1024 px puts the same places in a sidebar: Level 1 items, and inside a module its four places as a second group; the account button sits at the bottom. Edits open as side panels, filters as popovers, the main action moves into the header.<br><br>
<b>Settings = You + organization-wide admin (D1):</b> the account circle (phone, tablet) or account button (desktop) opens the same three groups: You, This school, Organization. Module setup is not repeated there; it links to Academics, Finance and People. Curriculum, Agreements, Credit notes and Fees billed twice are links from their overview (P-3), not places (Q3).`

export default {
  dir: 'P-4-navigation',
  title: 'P-4 · Navigation grammar and the tablet breakpoint (wave 5)',
  intro,
  introText: 'P-4 · Navigation grammar. Level 1 = the role’s places; Level 2 = a module’s Overview + 3; pushed = back + the screen’s action. Phone < 768 and tablet 768–1023: the glass dock (tablet = phone widened). Desktop ≥ 1024: the same places in a sidebar. Account sheet / popover = Settings: You, This school, Organization (D1). Open question: landscape tablets (1180 wide).',
  questions: [
    '**Landscape tablets (1180 × 820).** By width they are desktop (≥ 1024), so they would get the sidebar and tables (option A). The decision says “a tablet gets the widened phone layout”, which points to option B: the dock and card rows at any tablet width. Which one? (screen 8 shows both.)',
    '**Desktop account popover vs a Settings page.** The boards use the popover as the Settings index on desktop, the same rows as the phone’s account sheet. Keep, or also give desktop a full Settings page with the same three groups?',
    '**Pushed screens on desktop.** The sidebar keeps the module’s place lit (Classes for Class 7 B) and the page shows “‹ Classes”; the dock’s main action (“Take attendance”) moves to the header. Confirm.',
  ],
  screens: [
    { id: 'today-admin', group: 'One flow, three widths', title: '1 · Level 1: Today', why: 'Level 1: the dock’s four places and the account circle (phone, tablet); the same four as sidebar items with the same badges (desktop). Click Academics to go down a level.', render: (d) => today(d, 'admin', to) },
    { id: 'academics', group: 'One flow, three widths', title: '2 · Level 2: inside Academics', why: 'Level 2: the dock swaps to the module’s four places with a lead circle back to Today. On desktop the sidebar keeps Level 1 and adds the module’s four places as a second group. Curriculum is a tile, not a place (Q3).', render: (d) => academicsOverview(d, to) },
    { id: 'classes', group: 'One flow, three widths', title: '3 · Level 2 place: Classes', why: 'A Level 2 place: “Not marked yet” first, then “Marked today”, with the same 26 and 14 as Today and the Academics overview. Desktop shows a table; tablet and phone show card rows. Every row is a link.', render: (d) => classesList(d, to) },
    { id: 'classroom', group: 'One flow, three widths', title: '4 · Pushed: Class 7 B', why: 'Pushed: “‹ Classes” and the class’s secondary line. The dock becomes back + “Take attendance” + an “Enter marks” circle. On desktop the sidebar keeps Classes lit and both actions sit in the header.', render: (d) => classroom(d, to) },
    { id: 'account-admin', group: 'Account and Settings (D1)', title: '5 · Account: sheet and popover', why: 'The account circle opens a sheet on phone and tablet; the account button opens a popover beside the sidebar on desktop. The same rows on both: You (profile, preferences, sign-in), This school (profile, attendance policy, branding), Organization (workspace, organization, activity log). Module setup appears only as links to its module (D1: one home per setting).', render: (d) => account(d, to) },
    { id: 'classes-teacher', group: 'Other roles', title: '6 · Teacher: Classes', why: 'A teacher has three Level 1 places (Today, Classes, Students) and no Level 2. Classes shows their day in time order with what each period still needs, then the rest of the week. The desktop sidebar has the same three items.', render: (d) => teacherClasses(d, to) },
    { id: 'accounts', group: 'Other roles', title: '7 · Accountant: Accounts', why: 'An accountant has Today, Payments and Accounts as Level 1 places. Accounts defaults to the accounts of enrolled students (598, the same as the Students list; production listed 559 accounts against 269 students: L-4), with a filter for the rest. Overdue 46 accounts, NPR 32.6 lakh: the Finance overview’s figure.', render: (d) => accountsList(d, to) },
    { id: 'landscape', group: 'Breakpoint question', title: '8 · Tablet in landscape: which layout?', why: 'A tablet held sideways is 1180 px wide. Option A follows the width rule (≥ 1024 = desktop: sidebar, table). Option B follows “a tablet gets the widened phone layout”: dock, card rows, the same as portrait. Asked on #780; the boards assume portrait tablets use option B either way.', devices: ['tl', 'tw'], render: (d) => asDevice(d, (x) => studentsList(x, to)) },
  ],
}
