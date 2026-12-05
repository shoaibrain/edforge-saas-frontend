// P-2 · List board: Students + Payments (D4, L-5, L-9, §6.5, §7.2).
import { EXT } from './kit.mjs'
import { paymentsFilter, paymentsList, receipt, studentRecord, studentsFilter, studentsList, studentsSummary } from './shared.mjs'

const IDS = ['students', 'students-filter', 'students-filtered', 'students-summary', 'students-empty', 'student', 'payments', 'payments-summary', 'payments-filter', 'payments-filtered', 'receipt']
const to = (k) => (IDS.includes(k) ? k : EXT)

const intro = `<h2>P-2 · List board: Students and Payments</h2>
The one list data view (phone spec §6.5, audit §7.2) on every width. It becomes the template for every list (Classrooms, Exams, Invoices, Accounts, Staff, Leave, Users &amp; Access).<br><br>
<b>Order on every width (§7.3):</b> title and one primary action → <b>one summary line</b> (at most two figures, the band’s breakdown one tap away under “Summary”) → search with the <b>filter button beside it</b> and removable chips, <b>pinned while scrolling</b> → rows → <b>server paging at 25</b> (D4). <b>Rows are real links</b> (L-5): open in a new tab, copy the link, keyboard focus.<br><br>
<b>Phone:</b> card rows; “Show 25 more”. <b>Tablet (widened phone):</b> the same card rows with one more field per row and a chevron; the filter sheet. <b>Desktop:</b> the same fields as table columns (FieldSpec <code>column</code>), the filter sheet as a popover under the button, page controls. Same URL keys on every width, so crossing 768 px keeps the filters (#752 LAY-11).`

export default {
  dir: 'P-2-list-board',
  title: 'P-2 · List board: Students + Payments (wave 5)',
  intro,
  introText: 'P-2 · The list board. Summary line + disclosure, search with the filter button beside it, chips, toolbar pinned while scrolling, rows that are real links, server paging at 25. Card rows on phone and tablet, table on desktop, same fields and URL keys.',
  questions: [
    '**Students summary line.** “598 active students · 14 absent today”, with the age/grade breakdown under Summary. Is “absent today” the right second figure, or “31 with fees overdue”?',
    '**Phone and tablet paging.** “Show 25 more” appends the next page; desktop pages with ‹ ›. Agreed, or page on every width?',
    '**Payments default.** The list opens on the current BS month (Mangsir) with the month total in the summary line. Or should it open on Today?',
  ],
  screens: [
    { id: 'students', group: 'Students', title: '1 · Students', why: 'Title + Admit student; “598 active students · 14 absent today” + Summary; search + filter button; 25 rows; paging. Replaces the 46-call, 20,550 px page with ≈ 25 rows from one paged read.', render: (d) => studentsList(d, to) },
    { id: 'students-summary', group: 'Students', title: '2 · Summary opened', why: 'The band’s figures (by grade, joined, left, fees overdue) move behind “Summary”: an inline panel on every width. Rows stay where they were.', render: (d) => studentsSummary(d, to) },
    { id: 'students-filter', group: 'Students', title: '3 · Filters', why: 'The same groups on every width: Class, Status, Show. OR within a group, AND across. “Show 9 results” counts live. A popover on desktop, a sheet on tablet and phone.', render: (d) => studentsFilter(d, to) },
    { id: 'students-filtered', group: 'Students', title: '4 · Filtered (Fee overdue)', why: 'The filter button turns tint with a count; the chip removes the filter; the summary line restates the population (“9 of 598 active students · fee overdue”).', render: (d) => studentsList(d, to, { filtered: true }) },
    { id: 'students-empty', group: 'Students', title: '5 · No match', why: 'Never blank: names the cause and offers “Clear filters”.', render: (d) => studentsList(d, to, { empty: true, filtered: true }) },
    { id: 'student', group: 'Students', title: '6 · A row opens the record', why: 'Rows are links to the student’s page: pushed with “‹ Students” on phone and tablet, a full page on desktop. Take a payment is the record’s action.', render: (d) => studentRecord(d, to) },
    { id: 'payments', group: 'Payments', title: '7 · Payments', why: 'Title + Take a payment (now visible on phone too, X5); “Mangsir: NPR 18,42,500 · 412 payments” + Summary; rows grouped by BS day on phone and tablet, a When column on desktop. Server paged, no /payments drain.', render: (d) => paymentsList(d, to) },
    { id: 'payments-summary', group: 'Payments', title: '8 · Summary opened', why: 'Method split and the day strip, behind Summary instead of above the list (the desktop band’s month strip).', render: (d) => paymentsList(d, to, { summaryOpen: true }) },
    { id: 'payments-filter', group: 'Payments', title: '9 · Filters', why: 'Method, Day, Class.', render: (d) => paymentsFilter(d, to, 'accountant') },
    { id: 'payments-filtered', group: 'Payments', title: '10 · Filtered (Cash, Today)', why: 'Chip, count on the button, and the summary line restates what is shown.', render: (d) => paymentsList(d, to, { filtered: true }) },
    { id: 'receipt', group: 'Payments', title: '11 · A row opens the receipt', why: 'The receipt is a real URL (it is sent to guardians, Q1: never moves).', render: (d) => receipt(d, to) },
  ],
}
