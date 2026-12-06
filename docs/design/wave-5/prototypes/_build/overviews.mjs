// Module overviews (P-3) and the pages that become links from them (Q3).
// Every figure comes from F in shared.mjs, so an overview, Today and the
// lists show the same number for the same fact (L-1…L-4).
import { A, EXT, act, av, cc, dtable, frame, header, icon, list, listHead, lkey, money, nm, pillbar, presets, psel, pulse, secAct, spill, toolbar, vseg, wide } from './kit.mjs'
import { F, navFor } from './shared.mjs'

const tile = (t, first) =>
  A(t.to, 'tile', `${cc(t.hue, t.icon)}<span class="k">${t.k}</span><span class="v">${t.v}</span><span class="d"${t.tone ? ` style="color:var(--${t.tone}-fg);font-weight:600"` : ''}>${t.d}</span>`, first ? 'data-row="1"' : '')
const tiles = (ts) => `<div class="tiles">${ts.map((t, i) => tile(t, i === 0)).join('')}</div>`
const sec = (title, body, small = '', more = '') => `<section><h2 class="sh" style="flex-wrap:wrap;row-gap:0"><span style="white-space:nowrap">${title}</span>${small ? `<small style="white-space:nowrap">${small}</small>` : ''}${more}</h2>${body}</section>`
const layout = (dev, left, right) => (dev === 'ph' ? left + right : `<div class="cols${dev === 'dt' ? ' w' : ''}">${`<div>${left}</div>`}${`<div>${right}</div>`}</div>`)

// ---- Academics -------------------------------------------------------------

// [grade, classes, marked, % present when every class has marked]
export const GRADES = [
  ['Nursery', 2, 2, 96], ['LKG', 2, 0], ['UKG', 2, 0], ['Grade 1', 3, 3, 96], ['Grade 2', 3, 2], ['Grade 3', 3, 3, 96], ['Grade 4', 3, 0],
  ['Grade 5', 3, 0], ['Grade 6', 3, 0], ['Grade 7', 4, 2], ['Grade 8', 4, 2], ['Grade 9', 4, 0], ['Grade 10', 4, 0],
]

function gradeRow([g, n, m, pct], to) {
  let bar, val
  if (m === n) {
    bar = `<span class="bar"><i style="width:${pct}%${pct < 80 ? ';background:var(--gold)' : ''}"></i></span>`
    val = `<b>${pct}%</b> <span class="t-2">present</span>`
  } else if (m === 0) {
    bar = '<span class="bar" style="background:none"></span>'
    val = '<span class="t-warn" style="font-weight:600">Not marked</span>'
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
  { hue: 'blue', icon: 'board', k: 'Classrooms', v: F.classes, d: `${F.classes - F.classesMarked} not marked today`, tone: 'warn', to: to('classes') },
  { hue: 'violet', icon: 'clip', k: 'Exams', v: F.results, d: 'results ready to publish', tone: 'info', to: to('exams') },
  { hue: 'gold', icon: 'book', k: 'Curriculum', v: '48', d: 'courses · 4 to check', to: to('curriculum') },
])}
${layout(
  dev,
  sec('Attendance by grade', `<div class="gl">${GRADES.map((g) => gradeRow(g, to)).join('')}</div>`, `${F.marked} of ${F.enrolled} marked · ${F.classesMarked} of ${F.classes} classes`),
  sec('Calendar', list([
    { lead: '<span class="val" style="width:72px;font-weight:600;color:var(--tx)">22 Mangsir</span>', title: 'Parent–teacher meeting', sub: 'All grades · 1:00 to 4:00', to: to('calendar') },
    { lead: '<span class="val" style="width:72px;font-weight:600;color:var(--tx)">11 Poush</span>', title: 'Third-term exams', sub: 'Grades 1 to 10 · 11 to 17 Poush', to: to('calendar') },
  ])) +
  sec('Set up', list([
    { lead: cc('teal', 'cal'), title: 'School year', sub: '2083 open · 2084 setting up', pill: ['ok', '4 of 4 ready'], to: to('year') },
    { lead: cc('blue', 'clock'), title: 'Periods and bells', sub: '3 bell sets · Primary, Upper, Friday', to: to('periods') },
    { lead: cc('violet', 'board'), title: 'Grades and classes', sub: `13 grades · ${F.classes} classes`, to: to('grades') },
    { lead: cc('gold', 'school'), title: 'Rooms and departments', sub: '32 rooms · 6 departments', to: to('rooms') },
  ])),
)}`
  return frame(dev, navFor(persona, to, { module: 'academics', place: 'overview', ...navExtra }), body)
}

// ---- Finance ---------------------------------------------------------------

export function financeOverview(dev, to) {
  const owed = `<div class="gl" data-row="1"><div style="padding:14px 16px 12px;display:flex;flex-direction:column;gap:2px"><span class="t-2" style="font-size:13px;font-weight:600">Owed</span><span style="font-size:${dev === 'ph' ? 28 : 30}px;line-height:36px;font-weight:700;letter-spacing:-.02em">NPR ${F.owed}</span><span class="t-2" style="font-size:13px">This year’s open invoices · previous dues NPR ${F.prevDues} on ${F.prevAcc} accounts are kept apart</span></div>
<div class="split">${A(to('invoices'), '', `<span class="t-2" style="font-size:13px;font-weight:600">Not due yet</span><b style="font-size:17px">NPR ${F.notDue}</b><span class="t-2" style="font-size:13px">due later this year</span>`)}${A(to('accounts'), '', `<span class="t-bad" style="font-size:13px;font-weight:600">Late</span><b class="t-bad" style="font-size:17px">NPR ${F.overdue}</b><span class="t-2" style="font-size:13px">${F.overdueAcc} accounts · ${F.over60Acc} over 60 days</span>`)}</div></div>`
  const paid = `<div class="gl" style="padding:14px 16px;display:flex;flex-direction:column;gap:8px"><span class="t-2" style="font-size:13px;font-weight:600">Paid so far this year</span><span style="font-size:${dev === 'ph' ? 28 : 30}px;line-height:36px;font-weight:700;letter-spacing:-.02em">${F.paidPct}% <small style="font-size:17px;font-weight:600;color:var(--tx2)">of the value billed</small></span><span class="bar" style="flex:none"><i class="g" style="width:${F.paidPct}%"></i></span><span class="t-2" style="font-size:13px">NPR ${F.collectedYear} collected of NPR ${F.billed} billed for 2083</span></div>`
  const search = A(to('take'), 'search', `${icon('search', 18, 2)}<span>Find a student to take a payment</span>`, 'style="margin:4px 0 14px"')
  const figures = dev === 'ph' ? `${owed}<div style="height:12px"></div>${paid}` : `<div class="grid2">${owed}${paid}</div>`
  const needs = sec('Needs you', list([
    { lead: cc('red', 'coins'), title: `${F.overdueAcc} accounts late`, to: to('accounts') },
    { lead: cc('gold', 'receipt'), title: '2 payments may be paid twice', to: to('payments') },
    { lead: cc('orange', 'alert'), title: `${F.neverPaid} children owe and have never paid`, to: to('accounts') },
    { lead: cc('violet', 'copy'), title: `${F.billedTwice} children billed twice to review`, to: to('repeats') },
  ]))
  const today = sec('Collected today', list([
    { lead: av('Asha Karki'), title: 'Asha Karki', sub: 'Grade 6 A · Cash · 11:05', amt: money(12500), to: to('receipt') },
    { lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Bank · 10:31', amt: money(24000), to: to('receipt') },
    { lead: av('Chandra Magar'), title: 'Chandra Magar', sub: 'Grade 4 A · Cash · 10:12', amt: money(8200), to: to('receipt') },
  ]), `${money(F.collectedToday)} · ${F.paymentsToday} payments`, A(to('payments'), 'more', 'See all'))
  const also = sec('Also in Finance', list([
    { lead: cc('teal', 'cal'), title: 'Agreements', sub: 'Payment plans · 12 active', to: to('agreements') },
    { lead: cc('orange', 'receipt'), title: 'Credit notes', sub: `4 open · ${money(38500)}`, to: to('credit-notes') },
    { lead: cc('violet', 'copy'), title: 'Fees billed twice', sub: `${F.billedTwice} children to review`, to: to('repeats') },
  ]))
  const setup = sec('Set up', list([
    { lead: cc('gold', 'coins'), title: 'Fee structures', sub: 'Nursery to Grade 10 · 2083', to: to('fees') },
    { lead: cc('blue', 'sliders'), title: 'Discount rules', sub: '6 rules · siblings, staff, merit', to: to('discounts') },
  ]))
  const body = `${header({ title: 'Finance' })}${search}${figures}${layout(dev, needs + today, also + setup)}`
  return frame(dev, navFor('admin', to, { module: 'finance', place: 'overview' }), body)
}

// ---- People ----------------------------------------------------------------

export function peopleOverview(dev, to) {
  const body = `${header({ title: 'People' })}
${tiles([
  { hue: 'teal', icon: 'userCheck', k: 'Working today', v: `${F.staffIn} <small style="font-size:17px;color:var(--tx2)">of ${F.staff}</small>`, d: 'checked in by 9:40', to: to('staff-attendance') },
  { hue: 'orange', icon: 'away', k: 'Away', v: F.away, d: '2 sick · 1 casual', tone: 'warn', to: to('leave') },
  { hue: 'red', icon: 'key', k: 'Can’t sign in', v: F.cantSignIn, d: 'no login, or invited and not joined', tone: 'bad', to: to('staff') },
  { hue: 'blue', icon: 'file', k: 'Leave requests', v: 1, d: 'to decide', tone: 'info', to: to('leave') },
])}
${layout(
  dev,
  sec('Needs you', list([
    { lead: cc('orange', 'key'), title: `${F.cantSignIn} staff can’t sign in`, sub: '4 invited and not joined · 2 with no login', pill: ['info', 'Invite'], to: to('staff') },
    { lead: cc('blue', 'away'), title: 'Kamala Shrestha asks for 2 days’ leave', sub: '24 and 25 Mangsir · casual', to: to('leave') },
  ])) +
  sec('Away today', list([
    { lead: av('Prem Ojha'), title: 'Prem Ojha', sub: 'Maths teacher · sick leave until 23 Mangsir', pill: ['warn', 'Sick'], to: to('staff-member') },
    { lead: av('Gopal Bista'), title: 'Gopal Bista', sub: 'Social studies teacher · sick leave today', pill: ['warn', 'Sick'], to: to('staff-member') },
    { lead: av('Durga Kunwar'), title: 'Durga Kunwar', sub: 'Librarian · casual leave today', pill: ['neu', 'Casual'], to: to('staff-member') },
  ])),
  sec('Set up', list([
    { lead: cc('teal', 'shield'), title: 'Users & access', sub: `${F.staff - F.cantSignIn} of ${F.staff} staff can sign in`, to: to('access') },
    { lead: cc('violet', 'lock'), title: 'Roles', sub: '5 roles · what each can see and change', to: to('roles') },
  ])),
)}`
  return frame(dev, navFor('principal', to, { module: 'people', place: 'overview' }), body)
}

// ---- Pages that become links (Q3) ------------------------------------------
// Same list grammar as every list: phone keeps the round-1 list; tablet and
// desktop keep the existing page (band, pills, presets, table).

// Courses per grade: adds up to 48.
const COURSE_COUNTS = [['Nursery', 2], ['LKG', 2], ['UKG', 2], ['Grade 1', 3], ['Grade 2', 3], ['Grade 3', 3], ['Grade 4', 3], ['Grade 5', 3], ['Grade 6', 3], ['Grade 7', 7], ['Grade 8', 7], ['Grade 9', 5], ['Grade 10', 5]]
const COURSES = [
  ['Science', 'Grade 7', 5, 'Nirmala Subedi'], ['Mathematics', 'Grade 7', 6, 'Sita Karki'], ['English', 'Grade 7', 5, 'Dilip Rana'],
  ['Nepali', 'Grade 7', 5, 'Hem Raj Bhatt'], ['Social Studies', 'Grade 7', 4, 'Gopal Bista', 'Periods short'], ['Computer', 'Grade 7', 2, 'Suman Karki'],
  ['Health and Physical', 'Grade 7', 2, 'Ramesh Adhikari'],
]
const STAGES = 'Pre-primary 6 · Grades 1–5 15 · 6–8 17 · 9–10 10'

export function curriculum(dev, to) {
  const nav = navFor('principal', to, { module: 'academics', place: 'overview', crumbs: [['Today', to('today')], ['Academics', to('academics')], ['Curriculum']] })
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>7 of 48 courses</b><span>· Grade 7</span></div>`
    const tb = toolbar({ placeholder: 'Search courses', count: 1, chips: ['Grade 7'], filterTo: EXT })
    const head = header({ title: 'Curriculum', back: 'Academics', backTo: to('academics'), action: A(to('course-new'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="Add course" style="background:var(--tint);color:#fff;border-radius:22px"') })
    const rows = list(COURSES.map((c, i) => ({ to: to('course'), title: c[0], sub: `${c[2]} periods a week · ${c[3]}`, pill: c[4] ? ['warn', c[4]] : null, first: i === 0 })))
    return frame(dev, nav, `${head}${sum}${tb}${rows}<div class="more-btn">All 7 shown</div>`)
  }
  const head = listHead({ title: 'Curriculum', back: ['Academics', to('academics')], desc: '· 48 courses · Second term', actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu'))}${act(to('course-new'), 'Add course', 'plus', 'pri')}` })
  const band = pulse({
    head: '<span>Year <b>2083/84</b></span><span>· 13 grades</span>',
    sections: [
      { tone: 'violet', label: 'Courses', value: 48, unit: 'across 13 grades', bar: [[6, 'done'], [15, 'done'], [17, 'part'], [10, 'rest']], barLabel: 'By stage', caption: STAGES },
      { tone: 'teal', label: 'In the timetable', value: 45, unit: 'of 48 courses have all their periods', bar: [[45, 'done'], [3, 'rest']], barLabel: '45 of 48 placed', caption: '214 periods a week', go: ['Timetable', EXT] },
      { tone: 'orange', label: 'To check', flags: [{ tone: 'orange', count: 3, label: 'Periods short' }, { tone: 'gold', count: 1, label: 'No syllabus' }] },
    ],
  })
  const tb = pillbar(`${spill('Search courses or teachers')}${psel({ label: 'Teacher', value: 'Any' })}`, vseg([['By grade', true], ['List', false]]))
  const chips = presets([['All', 48, false], ...COURSE_COUNTS.map(([g, n]) => [g, n, g === 'Grade 7'])], { showing: 'Showing 7 of 48', note: 'Grade 7', all: EXT })
  const key = lkey(['<b>PERIODS</b>', 'a week, as set in the timetable', '<span class="pill warn">Periods short</span>', 'fewer periods placed than the course needs'], '')
  const cols = [{ label: 'Course', w: 'minmax(0,1.6fr)' }, { label: 'Teacher', w: 'minmax(0,1.5fr)' }, { label: 'Periods a week', w: 'minmax(0,1fr)', r: true }, { label: 'Classrooms', w: 'minmax(0,1fr)', tb: false }, { label: '', w: '120px', r: true }]
  const rows = COURSES.map((c) => ({ to: to('course'), cells: [nm(c[0], 'Compulsory', false), nm(c[3], '', true), c[2], '<span class="c2">7 A, 7 B, 7 C, 7 D</span>', c[4] ? `<span class="pill warn">${c[4]}</span>` : ''] }))
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: 'Grade 7', note: '7 courses · 4 classrooms', rows }], { check: false })}`)
}

const AGREEMENTS = [
  ['Manish Basnet', '9 A', 31500, 3, '30 Mangsir', 'Behind'], ['Sagar Dahal', '10 B', 27000, 3, '15 Poush'], ['Hari Neupane', '8 A', 22400, 2, '30 Mangsir', 'Behind'],
  ['Laxmi Bhandari', '6 B', 18500, 2, '15 Poush'], ['Kabita Tamang', '3 A', 18200, 2, '15 Poush', 'Ends this month'], ['Tenzing Sherpa', '9 B', 16200, 2, '15 Poush'],
  ['Gita Adhikari', '6 A', 14900, 2, '30 Mangsir'], ['Usha Joshi', '3 B', 14800, 2, '15 Poush'], ['Sushma KC', '2 A', 12000, 1, '30 Mangsir', 'Ends this month'],
  ['Kiran Chaudhary', '8 A', 11500, 1, '30 Mangsir'], ['Binod Acharya', '1 B', 9600, 2, '15 Poush'], ['Ritika Bajracharya', '5 A', 6400, 1, '30 Mangsir'],
]

export function agreements(dev, to) {
  const total = AGREEMENTS.reduce((a, r) => a + r[2], 0)
  const nav = navFor('admin', to, { module: 'finance', place: 'overview', crumbs: [['Today', to('today')], ['Finance', to('finance')], ['Agreements']] })
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>12 active agreements</b><span>· ${money(total)} still to pay</span></div>`
    const tb = toolbar({ placeholder: 'Search agreements', filterTo: EXT })
    const head = header({ title: 'Agreements', sub: 'Payment plans', back: 'Finance', backTo: to('finance'), action: A(to('agreement-new'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="New agreement" style="background:var(--tint);color:#fff;border-radius:22px"') })
    const rows = list(AGREEMENTS.map((r, i) => ({ to: to('agreement'), lead: av(r[0]), title: r[0], sub: `Grade ${r[1]} · ${r[3]} left · next ${r[4]}`, amt: money(r[2]), amtCls: r[5] === 'Behind' ? 't-bad' : '', first: i === 0 })))
    return frame(dev, nav, `${head}${sum}${tb}${rows}<div class="more-btn">All 12 shown</div>`)
  }
  const head = listHead({ title: 'Agreements', back: ['Finance', to('finance')], desc: '· payment plans · Sunday 21 Mangsir', actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu'))}${act(to('agreement-new'), 'New agreement', 'plus', 'pri')}` })
  const band = pulse({
    head: '<span>Year <b>2083/84</b></span>',
    sections: [
      { tone: 'violet', label: 'Active', value: 12, unit: 'agreements', bar: [[10, 'done'], [2, 'red']], barLabel: '10 on track, 2 behind', caption: '10 on track · 2 behind' },
      { tone: 'teal', label: 'Still to pay', value: money(total), unit: `of ${money(412000)} agreed`, bar: [[412000 - total, 'done'], [total, 'rest']], barLabel: 'Paid and still to pay', caption: `${money(412000 - total)} paid so far` },
      { tone: 'orange', label: 'To do', flags: [{ tone: 'red', count: 2, label: 'Behind' }, { tone: 'blue', count: 2, label: 'End this month' }] },
    ],
  })
  const tb = pillbar(`${spill('Search by student or guardian')}${psel({ label: 'Status', value: 'Active' })}`, psel({ label: 'Sort', value: 'Still to pay' }))
  const chips = presets([['Active', 12, true], ['Behind', 2, false], ['Ending this month', 2, false], ['Finished', 31, false]], { showing: 'Showing all 12 active' })
  const key = lkey(['<span class="pill bad">Behind</span>', 'an instalment is late', '<span class="pill info">Ends this month</span>', 'the last instalment is due this month'])
  const cols = [{ label: 'Student', w: 'minmax(0,1.7fr)' }, { label: 'Instalments left', w: 'minmax(0,1fr)', r: true }, { label: 'Next due', w: 'minmax(0,1fr)' }, { label: 'Still to pay', w: 'minmax(0,1fr)', r: true }, { label: '', w: '130px', r: true, tb: false }]
  const rows = AGREEMENTS.map((r) => ({ to: to('agreement'), cells: [nm(r[0], `Grade ${r[1]}`), r[3], `<span class="c2">${r[4]}</span>`, `<b class="${r[5] === 'Behind' ? 't-bad' : ''}">${money(r[2])}</b>`, r[5] ? `<span class="pill ${r[5] === 'Behind' ? 'bad' : 'info'}">${r[5]}</span>` : ''] }))
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: null, rows }])}`)
}
