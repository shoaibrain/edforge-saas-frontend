// P-2 · List board: Students, Payments, Staff (D4, L-5, L-9, §6.5, §7.2).
// Round 2: tablet and desktop keep the existing desktop list pages.
import { EXT } from './kit.mjs'
import { paymentsFilter, paymentsList, receipt, staffList, studentRecord, studentsFilter, studentsList, studentsSummary } from './shared.mjs'

const IDS = ['students', 'students-filter', 'students-filtered', 'students-summary', 'students-empty', 'student', 'payments', 'payments-summary', 'payments-filter', 'payments-filtered', 'receipt', 'staff']
const to = (k) => (IDS.includes(k) ? k : EXT)

const intro = `<h2>P-2 · List board: Students, Payments, Staff</h2>
The list template for every list page (Students, Classrooms, Exams, Invoices, Student accounts, Payments, Staff, Leave, Users &amp; access). <b>Round 2:</b> tablet and desktop keep the list pages EdForge already has; only the phone gets the compact list.<br><br>
<b>Tablet and desktop: the existing page, kept.</b> In order:<br>
1. The header line: title, a short description and today’s date, with Export and the primary action. Line tabs where the page has them (Students · Families · Guardians · Enrollments).<br>
2. The pulse band (page-kit <code>PulseBand</code>): progress first and flags second. Each flag is a colour-coded filter with a count, pressed while it filters.<br>
3. The pill toolbar: the search pill, then filter pills (<code>PillSelect</code>: the name quiet, the value bold, gold while it narrows the list). Sort, the view switch and Export sit on the right. Each pill opens its own menu, so there is no single filter button.<br>
4. Preset chips with counts (grades, methods, departments), the “Showing …” note and Show all, then the colour key (“Dates in BS”).<br>
5. The table: uppercase column heads, group rows (by grade, by day), checkboxes, and a pager with rows per page.<br>
Tablet uses the same page with fewer columns and keeps the glass dock. Desktop uses the existing shell: top bar with the school switcher, breadcrumb and avatar; sidebar with “← Today”, the module’s Overview plus three places, and its setup group.<br><br>
<b>The figures follow L-1 to L-4:</b> 212 of 598 marked · 14 of 40 classes; Mangsir NPR 18,42,500 from 412 payments; 52 staff, 49 in, 3 away, 6 can’t sign in. They are the same on Today and the overviews.<br>
<b>Phone (approved in round 1):</b> one summary line (the band one tap away under Summary), search with a filter button and removable chips, card rows, and “Show 25 more”.<br>
<b>Same on every width:</b> rows are real links (L-5), server paging, and the same URL keys, so crossing 768 px keeps the filters (#752 LAY-11).`

export default {
  dir: 'P-2-list-board',
  title: 'P-2 · List board: Students, Payments, Staff (wave 5)',
  intro,
  introText: 'P-2 · The list board, round 2. Tablet and desktop keep the existing list pages: header line, pulse band with flags, pill toolbar (search pill, filter pills that turn gold, sort, view, Export), preset chips with counts, colour key, table with group rows and a pager. The phone keeps the round-1 compact list. Students, Payments and Staff are drawn.',
  questions: [
    '**D4 on desktop and tablet.** D4 replaced the bands with a summary line. Round 2 keeps the pulse band, flags and presets on desktop and tablet, as they ship today, and keeps D4’s server paging. Only the phone uses the summary line. Confirm that D4 now applies to the phone only.',
    '**Desktop page size.** The existing pager offers 25, 50 and 100 rows per page. The boards use 50 for Students and Payments and 25 for Staff and Student accounts. Should every list default to the same size?',
    '**Student status default.** The real page defaults to “Active and pending” (601). The boards default to “Active” so the list says 598, like Today and the overviews (L-4). Pending applications stay on the Enrollments tab. Agreed?',
    '**Phone summary line.** “598 active students · 14 absent today”. Is “absent today” the right second figure?',
  ],
  screens: [
    { id: 'students', group: 'Students', title: '1 · Students', why: '<b>Tablet and desktop:</b> the existing Students page.\n• Line tabs: Students 598 · Families · Guardians · Enrollments 3.\n• The band: Enrolled 598 by stage; Today 212 of 598 marked · 14 of 40 classes, with no percentage until every class has marked (Q7); To check flags.\n• The pill toolbar: search pill, Status pill, By grade / By family, Export.\n• Grade presets with counts, which add up to 598. The colour key.\n• The table grouped by grade: Student, Class, Guardian, Attendance bar, Fees owed, Today. Paged at 50. Tablet drops the Guardian column.\n<b>Phone:</b> the round-1 list, with one summary line and Summary.', render: (d) => studentsList(d, to) },
    { id: 'students-summary', group: 'Students', title: '2 · Phone: Summary opened', why: 'Phone only. The band’s figures sit one tap away under “Summary”. Tablet and desktop show the band itself (screen 1).', devices: ['ph'], render: (d) => studentsSummary(d, to) },
    { id: 'students-filter', group: 'Students', title: '3 · Filters', why: '<b>Tablet and desktop:</b> each filter pill opens its own menu, here Status (Active 598, Pending 3, Left or graduated 41, All 642). The flags and presets filter in one click.\n<b>Phone:</b> the filter sheet with Class, Status and Show. The groups match the desktop pills and flags.', render: (d) => studentsFilter(d, to) },
    { id: 'students-filtered', group: 'Students', title: '4 · Filtered: below 80% attendance', why: '<b>Tablet and desktop:</b> the “9 Below 80%” flag is pressed. The table shows the 9, grouped by grade. The note reads “Showing 9 of 598 · Below 80%” with Show all.\n<b>Phone:</b> the same filter as a removable chip, with the count on the filter button. The summary line restates it: “9 of 598 active students · below 80% this term”.', render: (d) => studentsList(d, to, { filtered: true }) },
    { id: 'students-empty', group: 'Students', title: '5 · No match', why: 'Never blank. It names the cause (the search and the pressed flag) and offers Clear search and Show all.', render: (d) => studentsList(d, to, { empty: true, filtered: true }) },
    { id: 'student', group: 'Students', title: '6 · A row opens the record', why: 'Rows are links to the student’s page. Phone and tablet push it with “‹ Students”. On desktop it is a full page; the breadcrumb and the sidebar keep Students lit. Take a payment is the record’s action.', render: (d) => studentRecord(d, to) },
    { id: 'payments', group: 'Payments', title: '7 · Payments', why: '<b>Tablet and desktop:</b> the existing Payments page.\n• The band: the year chip and month strip; Collected in Mangsir, NPR 18,42,500 from 412 payments, split by method; the cash drawer, NPR 1,12,000 today; To check flags.\n• The toolbar: search pill, Month pill (gold: it narrows the list), Sort.\n• Method presets: All 412 · Cash 301 · Bank 98 · Cheque 13.\n• The table grouped by BS day. Today: 23 payments, NPR 1,84,500, the same as Today’s card.\n<b>Phone:</b> the summary line and the rows grouped by day.', render: (d) => paymentsList(d, to) },
    { id: 'payments-summary', group: 'Payments', title: '8 · Phone: Summary opened', why: 'Phone only. The method split, the day strip and the cash drawer, behind Summary.', devices: ['ph'], render: (d) => paymentsList(d, to, { summaryOpen: true }) },
    { id: 'payments-filter', group: 'Payments', title: '9 · Filters', why: '<b>Tablet and desktop:</b> the Month pill’s menu (All year, or a month).\n<b>Phone:</b> the filter sheet with Method, Month and Class.', render: (d) => paymentsFilter(d, to, 'accountant') },
    { id: 'payments-filtered', group: 'Payments', title: '10 · Filtered: cash in Mangsir', why: 'The Cash preset is pressed: “Showing cash in Mangsir 2083 · 301 payments”. Today’s cash rows add up to the drawer, NPR 1,12,000. Phone shows the same as a chip and a summary line.', render: (d) => paymentsList(d, to, { filtered: true }) },
    { id: 'receipt', group: 'Payments', title: '11 · A row opens the receipt', why: 'The receipt is a real URL. It is sent to guardians, so it never moves (Q1).', render: (d) => receipt(d, to) },
    { id: 'staff', group: 'Staff', title: '12 · Staff', why: '<b>Tablet and desktop:</b> the existing Staff page under People.\n• The band: On staff 52 by department; Today 49 in, 3 away; To do flags (6 can’t sign in, 1 leave to decide, 2 documents missing).\n• The pills: Department, Sign-in, Sort; the List / Cards switch.\n• Presets: All 52 · Teaching 44 · Support 7 · Leadership 1, and the “Can’t sign in 6” alert chip.\n• The table: Name, Department, Sign-in, Today, Joined (BS).\n<b>Phone:</b> the compact list.\nThe figures match People and Today.', render: (d) => staffList(d, to) },
  ],
}
