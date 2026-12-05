// Module overviews (P-3) and the pages that become links from them (Q3).
// Every figure comes from F in shared.mjs, so an overview, Today and the
// lists show the same number for the same fact (L-1…L-4).
import { A, av, cc, frame, header, icon, list, money, table, toolbar } from './kit.mjs'
import { F, navFor } from './shared.mjs'

const tile = (t, first) =>
  A(t.to, 'tile', `${cc(t.hue, t.icon)}<span class="k">${t.k}</span><span class="v">${t.v}</span><span class="d"${t.tone ? ` style="color:var(--${t.tone}-fg);font-weight:600"` : ''}>${t.d}</span>`, first ? 'data-row="1"' : '')
const tiles = (ts) => `<div class="tiles">${ts.map((t, i) => tile(t, i === 0)).join('')}</div>`
const sec = (title, body, small = '', more = '') => `<section><h2 class="sh" style="flex-wrap:wrap;row-gap:0"><span style="white-space:nowrap">${title}</span>${small ? `<small style="white-space:nowrap">${small}</small>` : ''}${more}</h2>${body}</section>`
const layout = (dev, left, right) => (dev === 'ph' ? left + right : `<div class="cols${dev === 'dt' ? ' w' : ''}">${`<div>${left}</div>`}${`<div>${right}</div>`}</div>`)

// ---- Academics -------------------------------------------------------------

// [grade, classes, marked, % present when every class has marked]
export const GRADES = [
  ['Nursery', 2, 2, 96], ['LKG', 2, 0], ['UKG', 2, 0], ['Grade 1', 3, 3, 95], ['Grade 2', 3, 2], ['Grade 3', 3, 3, 97], ['Grade 4', 3, 0],
  ['Grade 5', 3, 0], ['Grade 6', 3, 0], ['Grade 7', 4, 2], ['Grade 8', 4, 2], ['Grade 9', 4, 0], ['Grade 10', 4, 0],
]

function gradeRow([g, n, m, pct], to) {
  let bar, val
  if (m === n) {
    bar = `<span class="bar"><i style="width:${pct}%${pct < 80 ? ';background:var(--gold)' : ''}"></i></span>`
    val = `<b>${pct}%</b> <span class="t-2">present</span>`
  } else if (m === 0) {
    bar = '<span class="bar" style="background:none"></span>'
    val = '<span class="t-warn" style="font-weight:600">Not taken</span>'
  } else {
    bar = `<span class="bar" style="background:repeating-linear-gradient(90deg,var(--tert) 0 6px,transparent 6px 9px)"></span>`
    val = `<span class="t-2">${m} of ${n} classes</span>`
  }
  return A(to('classes'), 'grow', `<span class="gn">${g}</span>${bar}<span class="gv">${val}</span>`)
}

export function academicsOverview(dev, to, { persona = 'principal', navExtra = {}, back, backTo, sub } = {}) {
  const body = `${header({ title: 'Academics', back, backTo, sub })}
${tiles([
  { hue: 'teal', icon: 'cap', k: 'Students', v: F.active, d: '12 joined this term', to: to('students') },
  { hue: 'blue', icon: 'board', k: 'Classes', v: F.classes, d: `${F.classes - F.classesMarked} not marked today`, tone: 'warn', to: to('classes') },
  { hue: 'violet', icon: 'clip', k: 'Exams', v: F.results, d: 'results ready to publish', tone: 'info', to: to('exams') },
  { hue: 'gold', icon: 'book', k: 'Curriculum', v: '48', d: 'courses · 3 to check', to: to('curriculum') },
])}
${layout(
  dev,
  sec('Attendance by grade', `<div class="gl">${GRADES.map((g) => gradeRow(g, to)).join('')}</div>`, `${F.marked} of ${F.enrolled} marked · ${F.classesMarked} of ${F.classes} classes`),
  sec('Calendar', list([
    { lead: '<span class="val" style="width:64px;font-weight:600;color:var(--tx)">22 Mang</span>', title: 'Parent–teacher meeting', sub: 'All grades · 1:00 to 4:00', to: to('calendar') },
    { lead: '<span class="val" style="width:64px;font-weight:600;color:var(--tx)">11 Pou</span>', title: 'Third-term exams begin', sub: 'Grades 1 to 10 · 7 days', to: to('calendar') },
  ])) +
  sec('Set up', list([
    { lead: cc('teal', 'cal'), title: 'School year', sub: '2083 open · 2084 setting up', pill: ['warn', '3 of 6 ready'], to: to('year') },
    { lead: cc('blue', 'clock'), title: 'Periods and bells', sub: '3 bell sets · 8 periods', to: to('periods') },
    { lead: cc('violet', 'board'), title: 'Grades and classes', sub: `13 grades · ${F.classes} classes`, to: to('grades') },
    { lead: cc('gold', 'school'), title: 'Rooms and departments', sub: '32 rooms · 6 departments', to: to('rooms') },
  ])),
)}`
  return frame(dev, navFor(persona, to, { module: 'academics', place: 'overview', ...navExtra }), body)
}

// ---- Finance ---------------------------------------------------------------

export function financeOverview(dev, to) {
  const owed = `<div class="gl" data-row="1"><div style="padding:14px 16px 12px;display:flex;flex-direction:column;gap:2px"><span class="t-2" style="font-size:13px;font-weight:600">Owed</span><span style="font-size:${dev === 'ph' ? 28 : 30}px;line-height:36px;font-weight:700;letter-spacing:-.02em">NPR ${F.owed}</span><span class="t-2" style="font-size:13px">Open invoices plus previous dues</span></div>
<div class="split">${A(to('invoices'), '', `<span class="t-2" style="font-size:13px;font-weight:600">Not due yet</span><b style="font-size:17px">NPR ${F.notDue}</b><span class="t-2" style="font-size:13px">${F.notDueInv} invoices</span>`)}${A(to('accounts'), '', `<span class="t-bad" style="font-size:13px;font-weight:600">Overdue</span><b class="t-bad" style="font-size:17px">NPR ${F.overdue}</b><span class="t-2" style="font-size:13px">${F.overdueAcc} accounts</span>`)}</div></div>`
  const paid = `<div class="gl" style="padding:14px 16px;display:flex;flex-direction:column;gap:8px"><span class="t-2" style="font-size:13px;font-weight:600">Paid so far this year</span><span style="font-size:${dev === 'ph' ? 28 : 30}px;line-height:36px;font-weight:700;letter-spacing:-.02em">${F.paidPct}% <small style="font-size:17px;font-weight:600;color:var(--tx2)">of the value billed</small></span><span class="bar" style="flex:none"><i class="g" style="width:${F.paidPct}%"></i></span><span class="t-2" style="font-size:13px">NPR ${F.collectedYear} collected of NPR ${F.billed} billed for 2083</span></div>`
  const search = A(to('take'), 'search', `${icon('search', 18, 2)}<span>Find a student to take a payment</span>`, 'style="margin:4px 0 14px"')
  const figures = dev === 'ph' ? `${owed}<div style="height:12px"></div>${paid}` : `<div class="grid2">${owed}${paid}</div>`
  const needs = sec('Needs you', list([
    { lead: cc('red', 'coins'), title: `${F.over30} accounts overdue more than 30 days`, to: to('accounts') },
    { lead: cc('blue', 'file'), title: 'Grade 9 Poush invoices not issued', to: to('invoices') },
    { lead: cc('gold', 'receipt'), title: '2 cheques to deposit', to: to('payments') },
    { lead: cc('violet', 'copy'), title: '3 fees billed twice to review', to: to('repeats') },
  ]))
  const today = sec('Collected today', list([
    { lead: av('Asha Karki'), title: 'Asha Karki', sub: 'Grade 6 A · Cash · 11:05', amt: money(12500), to: to('receipt') },
    { lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Bank · 10:31', amt: money(24000), to: to('receipt') },
    { lead: av('Chandra Magar'), title: 'Chandra Magar', sub: 'Grade 4 A · Cash · 10:12', amt: money(8200), to: to('receipt') },
  ]), `${money(F.collectedToday)} · ${F.paymentsToday} payments`, A(to('payments'), 'more', 'See all'))
  const also = sec('Also in Finance', list([
    { lead: cc('teal', 'cal'), title: 'Agreements', sub: 'Payment plans · 12 active', to: to('agreements') },
    { lead: cc('orange', 'receipt'), title: 'Credit notes', sub: `4 open · ${money(38500)}`, to: to('credit-notes') },
    { lead: cc('violet', 'copy'), title: 'Fees billed twice', sub: '3 to review', to: to('repeats') },
  ]))
  const setup = sec('Set up', list([
    { lead: cc('gold', 'coins'), title: 'Fee structures', sub: 'Nursery to Grade 10 · 2083', to: to('fees') },
    { lead: cc('blue', 'sliders'), title: 'Discount rules', sub: '6 rules · siblings, staff, merit', to: to('discounts') },
  ]))
  const body = `${header({ title: 'Finance' })}${search}${figures}${layout(dev, needs + today, also + setup)}`
  return frame(dev, navFor('principal', to, { module: 'finance', place: 'overview' }), body)
}

// ---- People ----------------------------------------------------------------

export function peopleOverview(dev, to) {
  const body = `${header({ title: 'People' })}
${tiles([
  { hue: 'teal', icon: 'userCheck', k: 'In today', v: `${F.staffIn} <small style="font-size:17px;color:var(--tx2)">of ${F.staff}</small>`, d: 'signed in by 9:40', to: to('staff-attendance') },
  { hue: 'orange', icon: 'away', k: 'Away', v: F.away, d: '2 sick · 1 casual', tone: 'warn', to: to('leave') },
  { hue: 'red', icon: 'key', k: 'Can’t sign in', v: F.cantSignIn, d: 'staff not invited yet', tone: 'bad', to: to('staff') },
  { hue: 'blue', icon: 'file', k: 'Leave requests', v: 1, d: 'to decide', tone: 'info', to: to('leave') },
])}
${layout(
  dev,
  sec('Needs you', list([
    { lead: cc('orange', 'key'), title: `${F.cantSignIn} staff can’t sign in`, sub: 'They can’t take attendance or enter marks until invited', pill: ['info', 'Invite'], to: to('staff') },
    { lead: cc('blue', 'away'), title: 'Kamala Shrestha asks for 2 days’ leave', sub: '24 and 25 Mangsir · casual', to: to('leave') },
  ])) +
  sec('Away today', list([
    { lead: av('Ramesh Adhikari'), title: 'Ramesh Adhikari', sub: 'Mathematics · sick leave until 23 Mangsir', pill: ['warn', 'Sick'], to: to('staff-member') },
    { lead: av('Sunita Gautam'), title: 'Sunita Gautam', sub: 'Nepali · sick leave today', pill: ['warn', 'Sick'], to: to('staff-member') },
    { lead: av('Bishnu Thapa'), title: 'Bishnu Thapa', sub: 'Accounts office · casual leave today', pill: ['neu', 'Casual'], to: to('staff-member') },
  ])),
  sec('Set up', list([
    { lead: cc('teal', 'shield'), title: 'Users and access', sub: `${F.staff - F.cantSignIn} of ${F.staff} staff can sign in`, to: to('access') },
    { lead: cc('violet', 'lock'), title: 'Roles', sub: '5 roles · what each can see and change', to: to('roles') },
  ])),
)}`
  return frame(dev, navFor('principal', to, { module: 'people', place: 'overview' }), body)
}

// ---- Pages that become links (Q3) ------------------------------------------

const COURSES = [
  ['Science', 'Grade 7', 5, 'Nirmala Subedi'], ['Mathematics', 'Grade 7', 6, 'Ramesh Adhikari'], ['English', 'Grade 7', 5, 'Kamala Shrestha'],
  ['Nepali', 'Grade 7', 5, 'Sunita Gautam'], ['Social Studies', 'Grade 7', 4, 'Hem Raj Bhatt', 'To check'], ['Computer', 'Grade 7', 2, 'Suman Karki'],
  ['Health and Physical', 'Grade 7', 2, 'Dilip Rana'], ['Science', 'Grade 8', 5, 'Nirmala Subedi'], ['Mathematics', 'Grade 8', 6, 'Ramesh Adhikari'],
  ['Optional Mathematics', 'Grade 9', 4, 'Ramesh Adhikari', 'To check'], ['Account', 'Grade 9', 4, 'Bishnu Thapa', 'To check'], ['Science', 'Grade 9', 5, 'Prem Ojha'],
]

export function curriculum(dev, to) {
  const sum = `<div class="sum"><b>48 courses</b><span>· Nursery to Grade 10 · 3 to check</span></div>`
  const tb = toolbar({ placeholder: 'Search courses', filterTo: null })
  const head = header({ title: 'Curriculum', back: 'Academics', backTo: to('academics'), action: dev === 'dt' ? A(to('course-new'), 'btn pri', `${icon('plus', 18, 2.4)}Add course`) : A(to('course-new'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="Add course" style="background:var(--tint);color:#fff;border-radius:22px"') })
  let rows
  if (dev === 'dt') {
    rows = table(
      [{ label: 'Course', w: '2fr' }, { label: 'Grade', w: '1fr' }, { label: 'Periods a week', w: '1fr', r: true }, { label: 'Teacher', w: '1.6fr' }, { label: '', w: '0.9fr', r: true }],
      COURSES.map((c) => ({ to: to('course'), cells: [`<span class="nm"><span>${c[0]}</span></span>`, `<span class="c2">${c[1]}</span>`, c[2], `<span class="c2">${c[3]}</span>`, c[4] ? `<span class="pill warn">${c[4]}</span>` : ''] })),
    )
  } else {
    rows = list(COURSES.map((c, i) => ({ to: to('course'), title: `${c[0]} · ${c[1]}`, sub: `${c[2]} periods a week · ${c[3]}`, pill: c[4] ? ['warn', c[4]] : null, first: i === 0, chev: dev === 'tb' })))
  }
  return frame(dev, navFor('principal', to, { module: 'academics', place: 'overview' }), `${head}${sum}${tb}${rows}<div class="more-btn">12 of 48 · Show 25 more</div>`)
}

const AGREEMENTS = [
  ['Manish Basnet', '9 A', 31500, 3, '30 Mangsir'], ['Hari Neupane', '8 A', 22400, 2, '30 Mangsir'], ['Anisha Gurung', '7 B', 18200, 2, '15 Poush', 'Ends this month'],
  ['Yubraj Ghimire', '6 A', 14800, 2, '15 Poush'], ['Jeevan Lama', '10 A', 12000, 1, '30 Mangsir', 'Ends this month'], ['Deepa Rai', '2 B', 9600, 2, '15 Poush'],
  ['Rohit Shakya', '4 B', 6400, 1, '30 Mangsir'], ['Sagar Dahal', '10 B', 27000, 3, '15 Poush'],
]

export function agreements(dev, to) {
  const total = AGREEMENTS.reduce((a, r) => a + r[2], 0)
  const sum = `<div class="sum"><b>12 active agreements</b><span>· ${money(total + 61100)} still to pay</span></div>`
  const tb = toolbar({ placeholder: 'Search agreements', filterTo: null })
  const head = header({ title: 'Agreements', sub: 'Payment plans', back: 'Finance', backTo: to('finance'), action: dev === 'dt' ? A(to('agreement-new'), 'btn pri', `${icon('plus', 18, 2.4)}New agreement`) : A(to('agreement-new'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="New agreement" style="background:var(--tint);color:#fff;border-radius:22px"') })
  let rows
  if (dev === 'dt') {
    rows = table(
      [{ label: 'Student', w: '2fr' }, { label: 'Class', w: '0.7fr' }, { label: 'Instalments left', w: '1.1fr', r: true }, { label: 'Next due', w: '1fr' }, { label: 'Still to pay', w: '1.1fr', r: true }, { label: '', w: '1.2fr', r: true }],
      AGREEMENTS.map((r) => ({ to: to('agreement'), cells: [`<span class="nm">${av(r[0])}<span>${r[0]}</span></span>`, `<span class="c2">${r[1]}</span>`, r[3], `<span class="c2">${r[4]}</span>`, `<b>${money(r[2])}</b>`, r[5] ? `<span class="pill info">${r[5]}</span>` : ''] })),
    )
  } else {
    rows = list(AGREEMENTS.map((r, i) => ({ to: to('agreement'), lead: av(r[0]), title: r[0], sub: `Grade ${r[1]} · ${r[3]} left · next ${r[4]}`, amt: money(r[2]), pill: r[5] && dev === 'tb' ? ['info', r[5]] : null, first: i === 0, chev: dev === 'tb' })))
  }
  return frame(dev, navFor('principal', to, { module: 'finance', place: 'overview' }), `${head}${sum}${tb}${rows}<div class="more-btn">8 of 12 · Show 4 more</div>`)
}
