// Screens shared by P-1…P-4: Today per role, the module overviews and the two
// list boards. Each takes `to(key)` → a screen id in the calling prototype, or
// null (then the control renders without a link).
import { A, EXT, act, av, cc, dtable, fpager, frame, go, header, icon, list, listHead, lkey, money, moreAct, secAct, nm, pillbar, pmenu, presets, psel, pulse, row, spill, table, toolbar, vseg, obtn, wide } from './kit.mjs'

export const PEOPLE = {
  admin: { who: 'Rajan Bista', role: 'Organization admin', initials: 'RB', persona: 'admin' },
  principal: { who: 'Sarita Pokharel', role: 'Principal', initials: 'SP', persona: 'admin' },
  teacher: { who: 'Nirmala Subedi', role: 'Teacher', initials: 'NS', persona: 'teacher' },
  accountant: { who: 'Prakash Rana', role: 'Accountant', initials: 'PR', persona: 'accountant' },
}
// One figure per fact: every screen reads these, so Today, the overviews and
// the lists can never disagree (L-1…L-4).
// Money words (one meaning each, see the wave glossary):
// Owed = this year's open invoices = not due + late. Late = past its due date
// (any number of days). Previous dues (carried from 2082) are kept apart.
export const F = {
  enrolled: 598, active: 598, marked: 212, classesMarked: 14, classes: 40, absentToday: 14,
  collectedToday: 184500, paymentsToday: 23, cashToday: 112000, bankToday: 72500,
  owed: '1.85 crore', notDue: '1.52 crore', poushInv: 386, overdue: '32.6 lakh', overdueAcc: 46, over60Acc: 12,
  late1: '12.0 lakh', late31: '8.4 lakh', late60: '12.2 lakh', prevDues: '4.1 lakh', prevAcc: 18,
  owes: 341, agreementAcc: 12, nothingOwed: 257, billedTwice: 2, neverPaid: 5,
  billed: '2.40 crore', collectedYear: '55.4 lakh', paidPct: 23, monthCollected: 1842500, monthPayments: 412,
  dueWeek: '4.8 lakh', dueWeekInv: 38, staff: 52, staffIn: 49, away: 3, cantSignIn: 6, results: 2, families: 389,
}
// Badges count only what that role's Needs you lists (review: no unexplained red).
export const BADGES = {
  admin: { academics: 26, people: 6, finance: 46, 'academics.classes': 26, 'academics.exams': 2, 'people.staff': 6, 'finance.accounts': 46 },
  principal: { academics: 26, people: 1, 'academics.classes': 26, 'academics.exams': 2, 'people.leave': 1 },
  teacher: { classes: 1 },
  accountant: { accounts: 46, payments: 2 },
}

export function navFor(personaKey, to, extra = {}) {
  const p = PEOPLE[personaKey]
  const links = {
    today: to(`today-${personaKey}`) ?? to('today'),
    academics: to('academics'), people: to('people'), finance: to('finance'),
    'academics.overview': to('academics'), 'academics.students': to('students'), 'academics.classes': to('classes'), 'academics.exams': to('exams'),
    'finance.overview': to('finance'), 'finance.payments': to('payments'), 'finance.invoices': to('invoices'), 'finance.accounts': to('accounts'),
    'people.overview': to('people'), 'people.staff': to('staff'), 'people.leave': to('leave'), 'people.attendance': to('staff-attendance'),
    classes: to('classes'), students: to('students'), payments: to('payments'), accounts: to('accounts'),
    account: to(`account-${personaKey}`) ?? to('account'),
    'also.Invoices': to('invoices'), 'also.Agreements': to('agreements'),
  }
  const badges = extra.done ? { ...BADGES[personaKey], academics: undefined, 'academics.classes': undefined } : BADGES[personaKey]
  return { persona: p.persona, who: p.who, role: p.role, initials: p.initials, links, badges, hide: personaKey === 'principal' ? ['finance'] : [], ...extra }
}

// ---- Today ----------------------------------------------------------------

function card(c) {
  const brand = c.hue === 'brand'
  const style = brand ? '' : `style="background:var(--${c.hue}-s);color:var(--${c.hue}-i)"`
  const chip = brand ? `<span class="cc">${icon(c.icon, 18, 2.2)}</span>` : `<span class="cc" style="background:var(--${c.hue})">${icon(c.icon, 18, 2.2)}</span>`
  // A card with no button is read-only (the principal's fees card: Finance is not theirs).
  const btn = c.btn ? A(c.to, 'btn', c.btn, brand ? '' : 'style="background:var(--card);color:var(--' + c.hue + '-i)"') : '<span style="font-size:13px;opacity:.8">For information · Finance is the accountant’s</span>'
  return `<div class="tc${brand ? ' brand' : ''}" ${style}${c.first ? ' data-row="1"' : ''}><div class="top">${chip}${c.label}</div><div><div class="fig">${c.fig}</div><div class="cap">${c.cap}</div></div>${btn}</div>`
}

export function todayCards(persona, to, variant = '') {
  const done = variant === 'done'
  const att = done
    ? { hue: 'brand', icon: 'clip', label: 'Attendance', fig: '94% <small>present</small>', cap: `562 of ${F.enrolled} students · all ${F.classes} classes marked`, btn: 'See the 36 absent', to: to('classes') }
    : { hue: 'brand', icon: 'clip', label: 'Attendance', fig: `${F.marked} <small>of ${F.enrolled} marked</small>`, cap: `${F.classesMarked} of ${F.classes} classes · ${F.classes - F.classesMarked} still to mark`, btn: `See the ${F.classes - F.classesMarked} classes`, to: to('classes') }
  const fees = { hue: 'gold', icon: 'coins', label: 'Fees today', fig: money(F.collectedToday), cap: `${F.paymentsToday} payments · ${F.overdueAcc} accounts late`, btn: 'Open Finance', to: to('finance') }
  const staff = { hue: 'orange', icon: 'key', label: 'Logins', fig: `${F.cantSignIn} staff`, cap: 'can’t sign in yet: no login, or invited and not joined', btn: 'Invite them', to: to('staff') }
  const exams = { hue: 'violet', icon: 'clip', label: 'Exams', fig: `${F.results} results`, cap: 'ready to publish · Second term, Grades 9 and 10', btn: 'Review', to: to('exams') }
  const coming = { hue: 'blue', icon: 'cal', label: 'Coming up', fig: '22 Mangsir', cap: 'Parent–teacher meeting · all grades · 1:00 to 4:00', btn: 'Open calendar', to: null }
  const away = { hue: 'orange', icon: 'away', label: 'Staff away', fig: `${F.away} staff`, cap: 'Prem Ojha and Gopal Bista sick · Durga Kunwar casual', btn: 'See who', to: to('leave') }
  const sets = {
    admin: [att, fees, staff, exams, coming],
    principal: [att, { ...fees, cap: `${F.paymentsToday} payments today`, btn: null, to: null }, exams, away, coming],
    teacher: [
      { hue: 'brand', icon: 'board', label: 'Up next', fig: 'Class 7 B', cap: 'Science · 10:30 · Room 12 · your class: roll call not taken', btn: 'Take attendance', to: to('rollcall') },
      { hue: 'violet', icon: 'pencil', label: 'Marks to enter', fig: '9 <small>of 15</small>', cap: 'Second term Science · Class 8 B', btn: 'Enter marks', to: to('marks') },
      { hue: 'blue', icon: 'clock', label: 'Your day', fig: '5 classes', cap: 'Free period 1:30 to 2:10 · last class 2:50', btn: 'See timetable', to: to('timetable') },
      { hue: 'orange', icon: 'userCheck', label: 'Your students', fig: '3 back', cap: 'after 3 or more days away · 7 B and 8 B', btn: 'See who', to: to('students') },
    ],
    accountant: [
      { hue: 'brand', icon: 'receipt', label: 'Take a payment', fig: `${F.paymentsToday} <small>payments today</small>`, cap: 'Search by student, guardian or class', btn: 'Find a student', to: to('take') },
      { hue: 'gold', icon: 'coins', label: 'Collected today', fig: money(F.collectedToday), cap: `Cash ${money(F.cashToday).slice(4)} · Bank ${money(F.bankToday).slice(4)}`, btn: 'See payments', to: to('payments') },
      { hue: 'red', icon: 'alert', label: 'Late', fig: `NPR ${F.overdue}`, cap: `${F.overdueAcc} accounts late · oldest 92 days`, btn: 'See accounts', to: to('accounts') },
      { hue: 'blue', icon: 'file', label: 'Due this week', fig: `NPR ${F.dueWeek}`, cap: `${F.dueWeekInv} invoices · Mangsir fees`, btn: 'See invoices', to: to('invoices') },
    ],
  }
  return sets[persona]
}

export function needsYou(persona, to, variant = '') {
  const notMarked = { lead: cc('violet', 'board'), title: `${F.classes - F.classesMarked} classes not marked yet`, to: to('classes') }
  const r = {
    admin: [
      notMarked,
      { lead: cc('orange', 'key'), title: `${F.cantSignIn} staff can’t sign in`, to: to('staff') },
      { lead: cc('gold', 'coins'), title: `${F.overdueAcc} accounts late`, to: to('accounts') },
      { lead: cc('violet', 'clip'), title: `${F.results} exam results ready to publish`, to: to('exams') },
    ],
    principal: [
      ...(variant === 'done' ? [] : [notMarked]),
      { lead: cc('violet', 'clip'), title: `${F.results} exam results ready to publish`, to: to('exams') },
      { lead: cc('orange', 'away'), title: '1 leave request to decide', to: to('leave') },
    ],
    teacher: [
      { lead: cc('teal', 'board'), title: 'Class 7 B roll call not taken', to: to('rollcall') },
      { lead: cc('violet', 'pencil'), title: '6 Science marks left in 8 B', to: to('marks') },
    ],
    accountant: [
      { lead: cc('red', 'coins'), title: `${F.overdueAcc} accounts late`, to: to('accounts') },
      { lead: cc('gold', 'receipt'), title: '2 payments may be paid twice', to: to('payments') },
      { lead: cc('orange', 'alert'), title: `${F.neverPaid} children owe and have never paid`, to: to('accounts') },
    ],
  }[persona]
  return r
}

// The teacher's Sunday, on the Upper bell set (P-8): P1 9:45, P2 10:30, P4 12:15,
// P5 1:30 (free), P6 2:10, P7 2:50. Roll call is daily, taken by the class teacher.
const tm = (t) => `<span class="val" style="width:52px;font-weight:600;color:var(--tx)">${t}</span>`
export const TEACHER_DAY = [
  { lead: tm('9:45'), title: 'Class 8 B · Science', sub: 'Period 1 · Room 12' },
  { lead: tm('10:30'), title: 'Class 7 B · Science', sub: 'Period 2 · Room 12 · your class', pill: ['warn', 'Roll call not taken'], rc: true },
  { lead: tm('12:15'), title: 'Class 9 A · Science', sub: 'Period 4 · Lab 2' },
  { lead: tm('1:30'), title: 'Free period', sub: 'Period 5 · 1:30 to 2:10' },
  { lead: tm('2:10'), title: 'Class 10 A · Science', sub: 'Period 6 · Lab 2' },
  { lead: tm('2:50'), title: 'Class 8 A · Science', sub: 'Period 7 · Room 12' },
]

function lower(persona, to) {
  if (persona === 'teacher')
    return [
      'Your day',
      [
        ...TEACHER_DAY.map((r) => ({ ...r, to: r.rc ? to('rollcall') : null })),
      ],
    ]
  if (persona === 'accountant')
    return [
      'Just now',
      [
        { lead: av('Asha Karki'), title: 'Asha Karki', sub: 'Grade 6 A · Cash · 11:05', amt: money(12500), to: to('receipt') },
        { lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Bank · 10:31', amt: money(24000), to: to('receipt') },
        { lead: av('Chandra Magar'), title: 'Chandra Magar', sub: 'Grade 4 A · Cash · 10:12', amt: money(8200), to: to('receipt') },
        { lead: av('Deepa Rai'), title: 'Deepa Rai', sub: 'Grade 2 B · Bank · 9:58', amt: money(15600), to: to('receipt') },
      ],
    ]
  return [
    'Coming up',
    [
      { lead: '<span class="val" style="width:72px;font-weight:600;color:var(--tx)">22 Mangsir</span>', title: 'Parent–teacher meeting', sub: 'All grades · 1:00 to 4:00' },
      { lead: '<span class="val" style="width:72px;font-weight:600;color:var(--tx)">30 Mangsir</span>', title: 'Poush fees due', sub: `${F.poushInv} invoices` },
      { lead: '<span class="val" style="width:72px;font-weight:600;color:var(--tx)">11 Poush</span>', title: 'Third-term exams', sub: 'Grades 1 to 10 · 11 to 17 Poush' },
      { lead: '<span class="val" style="width:72px;font-weight:600;color:var(--tx)">24 Poush</span>', title: 'Winter break', sub: 'Until 10 Magh' },
    ],
  ]
}

export function today(dev, personaKey, to, variant = '', overlay = '', navExtra = {}) {
  const persona = personaKey
  let cards = todayCards(persona, to, variant)
  // Tablet (2 × 2) and desktop (4 across) show four cards; a "Coming up" card repeats the list beside Needs you, so it is left out there.
  if (wide(dev)) cards = cards.filter((c) => c.label !== 'Coming up').slice(0, 4)
  const cardsHtml = `<div class="cards">${cards.map((c, i) => card({ ...c, first: i === 0 })).join('')}</div>${dev === 'ph' ? `<div class="dots">${cards.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}`
  const [lowTitle, lowRows] = lower(persona, to)
  const ny = `<section><h2 class="sh">Needs you</h2>${list(needsYou(persona, to, variant))}</section>`
  const lo = `<section><h2 class="sh">${lowTitle}</h2>${list(lowRows)}</section>`
  const body = `${header({ title: 'Today' })}${cardsHtml}${dev === 'ph' ? ny + lo : `<div class="cols${dev === 'dt' ? ' w' : ''}">${ny}${lo}</div>`}`
  return frame(dev, navFor(personaKey, to, { module: 'today', place: 'today', done: variant === 'done', ...navExtra }), body, overlay)
}

// ---- Lists ----------------------------------------------------------------
// Phone keeps the round-1 list (summary line, search + filter button, sheet,
// "Show 25 more"). Tablet and desktop keep the existing desktop list pages:
// header line, pulse band, pill toolbar, preset chips, colour key, table,
// pager (round-2 review: never one filter button on a big screen).

// Synthetic names: invented, deterministic.
const GIRLS = ['Aayusha', 'Anjali', 'Asmita', 'Barsha', 'Bipana', 'Dikshya', 'Elina', 'Grishma', 'Jenisha', 'Kripa', 'Manisha', 'Nisha', 'Prakriti', 'Rachana', 'Samikshya', 'Shreya', 'Sneha', 'Srijana', 'Trishna', 'Unnati', 'Yangchen', 'Aastha', 'Binita', 'Riya', 'Sonam', 'Pratiksha']
const BOYS = ['Aarav', 'Abhishek', 'Aditya', 'Bishal', 'Gaurav', 'Ishan', 'Kshitiz', 'Milan', 'Niraj', 'Prabin', 'Rohan', 'Sabin', 'Samir', 'Sandesh', 'Sudip', 'Sushant', 'Ujjwal', 'Yogesh', 'Pratik', 'Anup', 'Bikram', 'Rupesh', 'Saugat', 'Tenzin', 'Utsav', 'Pemba']
const SUR = ['Shrestha', 'Gurung', 'Thapa', 'Magar', 'Rai', 'Karki', 'Adhikari', 'Neupane', 'Pandey', 'Lama', 'Tamang', 'Bhandari', 'Basnet', 'Khadka', 'Poudel', 'Sharma', 'Shakya', 'Bajracharya', 'Dahal', 'Joshi', 'Ghimire', 'Chaudhary', 'Acharya', 'Maharjan', 'Bhattarai', 'Koirala', 'Sherpa', 'Bista', 'Ojha']
const DADS = ['Ram', 'Hari', 'Krishna', 'Shyam', 'Gopal', 'Bishnu', 'Dinesh', 'Ramesh', 'Suresh', 'Mahesh', 'Rajendra', 'Bimal', 'Sanjay', 'Kiran', 'Deepak', 'Nabin', 'Arjun']
const MUMS = ['Sita', 'Gita', 'Kalpana', 'Sabitra', 'Laxmi', 'Sunita', 'Kamala', 'Radha', 'Bina', 'Usha', 'Rekha', 'Mina', 'Sarala']
const pick = (xs, i) => xs[i % xs.length]
function person(i) {
  const g = i % 2 === 0
  const first = g ? pick(GIRLS, (i >> 1) * 7 + 3) : pick(BOYS, (i >> 1) * 5 + 1)
  const sur = pick(SUR, i * 11 + 4)
  const guardian = i % 3 === 0 ? [`${pick(MUMS, i * 3)} ${sur}`, 'Mother'] : [`${pick(DADS, i * 5)} ${sur}`, 'Father']
  return { name: `${first} ${sur}`, guardian }
}

// Enrolment by grade: adds up to 598 and to the band's four parts.
export const GRADE_COUNTS = [['Nursery', 28], ['LKG', 32], ['UKG', 34], ['Grade 1', 46], ['Grade 2', 42], ['Grade 3', 52], ['Grade 4', 52], ['Grade 5', 52], ['Grade 6', 48], ['Grade 7', 52], ['Grade 8', 48], ['Grade 9', 56], ['Grade 10', 56]]

// Page 1 of Students, by grade: Nursery A and B (28, both marked today: 27
// present, 1 absent = 96%), then LKG (not marked yet).
const FEES = { 5: 9600, 17: 14800, 33: 12000, 41: 18200 }
export const ROSTER = Array.from({ length: 50 }, (_, i) => {
  const p = person(i + 2)
  const cls = i < 14 ? 'Nursery A' : i < 28 ? 'Nursery B' : i < 44 ? 'LKG A' : 'LKG B'
  const roll = i < 14 ? i + 1 : i < 28 ? i - 13 : i < 44 ? i - 27 : i - 43
  const rate = i === 9 ? 84 : 86 + ((i * 37) % 14)
  const today = i >= 28 ? 'Not marked' : i === 11 ? 'Absent' : 'Present'
  return { ...p, cls, grade: i < 28 ? 'Nursery' : 'LKG', roll, rate, fee: FEES[i] || 0, today }
})
// Below 80% this term (the To check flag): 9 students across grades.
export const LOW = [
  ['Sabin Tamang', 'LKG A', 'LKG', 6, 74, 0, 'Not marked', ['Arjun Tamang', 'Father']], ['Deepa Rai', 'Grade 2 B', 'Grade 2', 9, 72, 9600, 'Absent', ['Man Kumari Rai', 'Mother']],
  ['Rabina Thapa', 'Grade 4 A', 'Grade 4', 3, 78, 0, 'Not marked', ['Bimal Thapa', 'Father']], ['Suraj Gurung', 'Grade 5 B', 'Grade 5', 12, 69, 15200, 'Not marked', ['Kiran Gurung', 'Father']],
  ['Pooja Bhattarai', 'Grade 6 C', 'Grade 6', 4, 76, 0, 'Not marked', ['Radha Bhattarai', 'Mother']], ['Aashish Rai', 'Grade 8 B', 'Grade 8', 15, 79, 0, 'Present', ['Deepak Rai', 'Father']],
  ['Manish Basnet', 'Grade 9 A', 'Grade 9', 16, 77, 31500, 'Not marked', ['Rajendra Basnet', 'Father']], ['Kritika Lama', 'Grade 9 B', 'Grade 9', 8, 71, 0, 'Not marked', ['Usha Lama', 'Mother']],
  ['Nischal KC', 'Grade 10 A', 'Grade 10', 11, 75, 12000, 'Not marked', ['Sanjay KC', 'Father']],
].map(([name, cls, grade, roll, rate, fee, today, guardian]) => ({ name, cls, grade, roll, rate, fee, today, guardian }))

const tone = (st) => (st === 'Present' ? 'ok' : st === 'Absent' ? 'bad' : 'warn')
const rateCell = (r) => `<span class="rate"><span class="bar"><i style="width:${r}%;background:${r >= 90 ? 'var(--teal)' : r >= 80 ? 'var(--gold)' : 'var(--red)'}"></i></span><span class="${r < 80 ? 't-bad' : ''}" style="${r < 80 ? 'font-weight:600' : ''}">${r}%</span></span>`
const sibCell = (i) => (i % 5 === 1 ? '<span class="pill" style="background:var(--tsoft);color:var(--tink)">1 sibling</span>' : i % 11 === 3 ? '<span class="pill" style="background:var(--tsoft);color:var(--tink)">2 siblings</span>' : '')

// Shared parts of the Students page on tablet and desktop.
function studentsBand(to, { flagOn } = {}) {
  return pulse({
    head: '<span>Year <b>2083/84</b></span><span>· 13 grades · 40 classes</span>',
    sections: [
      { tone: 'violet', label: 'Enrolled', value: F.enrolled, unit: 'students', bar: [[94, 'done'], [244, 'done'], [148, 'part'], [112, 'rest']], barLabel: 'By stage', caption: 'Pre-primary 94 · Grades 1–5 244 · 6–8 148 · 9–10 112' },
      { tone: 'teal', label: 'Today', value: F.marked, unit: `of ${F.enrolled} marked · ${F.classesMarked} of ${F.classes} classes`, bar: [[F.marked, 'done'], [F.enrolled - F.marked, 'rest']], barLabel: `${F.marked} of ${F.enrolled} marked`, caption: `${F.marked - F.absentToday} present · ${F.absentToday} absent`, go: ['Attendance', to('classes')] },
      { tone: 'orange', w: 1.35, label: 'To check', flags: [{ tone: 'red', count: 9, label: 'Below 80%', on: flagOn, to: to(flagOn ? 'students' : 'students-filtered') }, { tone: 'orange', count: 3, label: 'Not in a class' }, { tone: 'gold', count: 5, label: 'No guardian phone' }, { tone: 'gold', count: 2, label: 'Possible duplicates' }] },
    ],
  })
}
// The live page's columns (StudentsTab): Student, Classrooms, Guardian, Family,
// Attendance (this term), Status. No fees column: it would need the finance
// permission on an Academics page.
const studentsCols = [
  { label: 'Student', w: 'minmax(0,1.7fr)' }, { label: 'Classrooms', w: 'minmax(0,.8fr)', tb: false, ql: false }, { label: 'Guardian', w: 'minmax(0,1.3fr)' },
  { label: 'Family', w: 'minmax(0,.8fr)', tb: false, ql: false }, { label: 'Attendance', w: 'minmax(0,1fr)', ql: false }, { label: 'Status', w: '92px', r: true },
]
const studentCells = (s, i) => [nm(s.name, `${s.cls} · Roll ${s.roll}`), `<span class="c2">1 classroom</span>`, nm(s.guardian[0], s.guardian[1], false), sibCell(i + s.roll), rateCell(s.rate), '<span class="pill ok">Active</span>']
function byGrade(rows, to, full) {
  const order = GRADE_COUNTS.map(([g]) => g)
  return order.filter((g) => rows.some((s) => s.grade === g)).map((g) => {
    const rs = rows.filter((s) => s.grade === g)
    const total = GRADE_COUNTS.find(([x]) => x === g)[1]
    const note = full ? (rs.length < total ? `${total} students · continues on page 2` : `${total} students`) : `${rs.length} ${rs.length === 1 ? 'student' : 'students'}`
    return { label: g, note, rows: rs.map((s, i) => ({ to: to('student-look'), cells: studentCells(s, i) })) }
  })
}

function studentsWide(dev, to, { filtered, empty, statusOpen, persona, look, selected }) {
  const head = listHead({
    title: 'Students', desc: `· ${F.enrolled} enrolled · Sunday 21 Mangsir`,
    actions: `${secAct(dev, act(EXT, 'Import', 'download') + act(EXT, 'Reports', 'file'))}${act(to('admit'), 'Add student', 'plus', 'pri')}`,
    tabs: [['Students', F.enrolled, true], ['Families', 412], ['Guardians'], ['Enrollments', 3]],
  })
  const statusMenu = statusOpen ? pmenu([['Active', F.enrolled, true, true, to('students')], ['Pending', 3, false, false, EXT], ['Left or graduated', 41, false, false, EXT], ['All', 642, false, false, EXT]]) : ''
  const tb = pillbar(
    `${spill('Search by name, roll or guardian', empty ? 'Sujata' : '')}${psel({ label: 'Status', value: 'Active', open: statusOpen, to: to(statusOpen ? 'students' : 'students-filter'), menu: statusMenu })}`,
    `${vseg([['By grade', true], ['By family', false]])}${obtn('Export')}`,
  )
  const chips = presets([['All', F.enrolled, !(filtered || empty)], ...GRADE_COUNTS.map(([g, n]) => [g, n, false])], {
    showing: empty ? 'No students match' : filtered ? `Showing 9 of ${F.enrolled}` : `Showing 1–25 of ${F.enrolled}`, note: filtered || empty ? 'Below 80%' : 'active students', all: filtered || empty ? to('students') : null,
  })
  const key = lkey(['<b>ATTENDANCE</b>', '<i class="sw2" style="background:var(--teal)"></i>90% and up', '<i class="sw2" style="background:var(--gold)"></i>80–89%', '<i class="sw2" style="background:var(--red)"></i>below 80%', '<b style="margin-left:8px">STATUS</b>', '<span class="pill ok">Active</span>', '<span class="pill warn">Pending</span>', '<span class="pill">Left</span>'])
  let listHtml
  if (empty) listHtml = `<div class="empty" style="box-shadow:inset 0 0 0 1px var(--hair)" data-row="1"><b style="font-size:17px">No students match “Sujata” among those below 80%</b><span class="t-2">Check the spelling, or search all students.</span><span style="display:flex;gap:10px">${A(to('students-filtered'), 'btn sec sm', 'Clear search')}${A(to('students'), 'btn soft sm', 'Show all')}</span></div>`
  // Fewer than 25 rows: no group rows (each row already says its grade).
  else if (filtered) listHtml = dtable(dev, studentsCols, [{ label: null, rows: LOW.map((x, i) => ({ to: to('student-look'), cells: studentCells(x, i) })) }]) + fpager({ from: 1, to: 9, total: 9, size: 25 })
  else {
    const groups = byGrade(ROSTER.slice(0, 25), to, true)
    groups[0].rows = groups[0].rows.map((r, i) => ({ ...r, look: look && i === 0, sel: selected && i < 3 }))
    listHtml = dtable(dev, studentsCols, groups, { quick: look }) + fpager({ from: 1, to: 25, total: F.enrolled, page: 1, pages: 24, size: 25, next: EXT })
  }
  // Quick look sits in the page, not over it (StudentsTab): beside the table at 1280 and up (384 px, sticky),
  // above the table (order-first) below 1280. The frame is drawn scrolled down to the list.
  if (look) listHtml = dev === 'dt' ? `<div class="qlrow"><div class="qlmain">${listHtml}</div>${quickLook(to, 384)}</div>` : `<div class="qlstack">${quickLook(to)}${listHtml}</div>`
  const body = `${head}${studentsBand(to, { flagOn: filtered || empty })}${tb}${chips}${key}${listHtml}`
  const overlay = look ? '' : selected ? `<div class="selbar" role="toolbar" aria-label="3 students selected"><b>3 selected</b><span class="sb">${icon('userCheck', 16, 2.2)}Add to a classroom</span><span class="sb">${icon('bell', 16, 2.2)}Message guardians</span><span class="sb">${icon('download', 16, 2.2)}Export</span>${A(to('students'), 'sb x', 'Clear')}</div>` : ''
  return frame(dev, navFor(persona, to, { module: persona === 'teacher' ? undefined : 'academics', place: 'students' }), body, overlay, { scroll: look ? (dev === 'dt' ? 420 : 600) : 0 })
}

export function studentsList(dev, to, { filtered = false, stuck = false, empty = false, overlay = '', persona = 'principal', statusOpen = false, look = false, selected = false } = {}) {
  if (dev !== 'ph') return studentsWide(dev, to, { filtered, empty, statusOpen, persona, look, selected })
  const rows = filtered ? LOW : ROSTER.slice(0, 25)
  const add = A(to('admit'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="Add student" style="background:var(--tint);color:#fff;border-radius:22px"')
  const sum = empty
    ? `<div class="sum"><span>No students match</span></div>`
    : filtered
      ? `<div class="sum"><b>9 of ${F.active} active students</b><span>· below 80% this term</span></div>`
      : `<div class="sum"><b>${F.active} active students</b><span>· ${F.absentToday} absent so far · ${F.marked} of ${F.enrolled} marked</span>${A(to('students-summary'), 'disc', `Summary ${icon('down', 16, 2.2)}`)}</div>`
  const tb = toolbar({ placeholder: 'Search students', value: empty ? 'Sujata' : '', count: filtered ? 1 : 0, chips: filtered ? ['Below 80% this term'] : [], stuck, filterTo: to('students-filter') })
  let listHtml
  if (empty) {
    listHtml = `<div class="empty" data-row="1"><b style="font-size:17px">No students match “Sujata” with these filters</b><span class="t-2">Check the spelling, or search all students.</span>${A(to('students'), 'btn soft', 'Clear filters')}</div>`
  } else {
    const r = rows.map((s, i) => ({ to: to('student'), lead: av(s.name), title: s.name, sub: filtered ? `${s.cls} · ${s.rate}% this term` : `${s.cls} · Roll ${s.roll}`, pill: [tone(s.today), s.today], first: i === 0 }))
    listHtml = `${filtered ? '' : `<div class="lh" style="margin-top:6px">Nursery · 28 students</div>`}${list(r)}<div class="more-btn">${filtered ? `All ${rows.length} shown` : `25 of ${F.active} · Show 25 more`}</div>`
  }
  const body = `${header({ title: 'Students', action: add })}${sum}${tb}${listHtml}`
  return frame(dev, navFor(persona, to, { module: persona === 'teacher' ? undefined : 'academics', place: 'students' }), body, overlay)
}

// Phone: the filter sheet. Tablet and desktop: a filter pill opens its own
// menu (Status shown); the To check flags filter in one click.
export function studentsFilter(dev, to) {
  if (dev !== 'ph') return studentsList(dev, to, { statusOpen: true })
  const groups = [
    ['Class', ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'], []],
    ['To check', ['Below 80% this term', 'Not in a class', 'No guardian phone', 'Possible duplicates'], ['Below 80% this term']],
    ['Show', ['Active', 'Pending', 'Left or graduated'], ['Active']],
  ]
  const g = groups.map(([label, opts, on]) => `<div class="fg"><label style="font-size:15px;color:var(--tx);margin-bottom:4px">${label}</label><div class="chips" style="margin:0">${opts.map((o) => `<span class="fchip${on.includes(o) ? ' on' : ''}">${on.includes(o) ? icon('check', 16, 2.6) : ''}${o}</span>`).join('')}</div></div>`).join('')
  const foot = A(to('students-filtered'), 'btn pri', 'Show 9 results', 'style="width:100%;height:52px;border-radius:26px"')
  const sheet = `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Filters"><div class="grab"></div><div class="shd"><span class="l">Reset</span><span class="t">Filters</span>${A(to('students-filtered'), 'r', 'Done')}</div><div class="body">${g}</div><div style="padding-top:10px">${foot}</div></div>`
  return studentsList(dev, to, { overlay: sheet })
}

// Phone only: the band's figures one tap away under the summary line (§7.3).
export function studentsSummary(dev, to) {
  const grades = [['Pre-primary', 94], ['Grades 1 to 5', 244], ['Grades 6 to 8', 148], ['Grades 9 and 10', 112]]
  const panel = `<div class="gl" style="margin:-4px 0 12px;padding:14px"><div class="grid4" style="grid-template-columns:repeat(2,minmax(0,1fr))">${grades.map(([g, n]) => `<div class="stat" style="background:var(--tert)"><span class="k">${g}</span><span class="v">${n}</span></div>`).join('')}</div><div class="sum" style="margin:10px 0 0;font-size:14px"><span>${F.marked} of ${F.enrolled} marked today · 9 below 80% this term · 3 not in a class</span></div></div>`
  return studentsList(dev, to).replace(/(<div class="sum">.*?<\/div>)/, `$1${panel}`).replace('Summary <svg class="ic" width="16" height="16" viewBox="0 0 24 24" style="stroke-width:2.2"', 'Summary <svg class="ic" width="16" height="16" viewBox="0 0 24 24" style="stroke-width:2.2;transform:rotate(180deg)"')
}

// ---- Payments ---------------------------------------------------------------
// Today: 23 payments, NPR 1,84,500 = cash 1,12,000 + bank 72,500 (Today's card).
const TODAY_PAY = [
  ['Asha Karki', '6 A', 'Cash', '11:05', 12500], ['Bibek Thapa', '9 B', 'Bank', '10:31', 24000], ['Chandra Magar', '4 A', 'Cash', '10:12', 8200], ['Deepa Rai', '2 B', 'Bank', '9:58', 15600],
  ['Isha Pandey', '5 B', 'Cash', '9:40', 9800], ['Kabita Tamang', '3 A', 'Cash', '9:31', 7600], ['Jeevan Lama', '10 A', 'Bank', '9:22', 4000], ['Nabin Khadka', '1 A', 'Cash', '9:15', 6900],
  ['Pramila Sharma', '8 B', 'Cash', '9:08', 11200], ['Ojaswi Poudel', '7 A', 'Bank', '9:01', 4500], ['Rohit Shakya', '4 B', 'Cash', '8:55', 6400], ['Sushma KC', '2 A', 'Cash', '8:49', 7400],
  ['Tenzing Sherpa', '9 B', 'Bank', '8:44', 3800], ['Usha Joshi', '3 B', 'Cash', '8:40', 9100], ['Gita Adhikari', '6 A', 'Cash', '8:36', 8000], ['Laxmi Bhandari', '6 B', 'Bank', '8:31', 5200],
  ['Ritika Bajracharya', '5 A', 'Cash', '8:27', 6500], ['Kiran Chaudhary', '8 A', 'Bank', '8:24', 4100], ['Binod Acharya', '1 B', 'Cash', '8:20', 7200], ['Sagar Dahal', '10 B', 'Bank', '8:17', 6000],
  ['Aarav Shrestha', '7 B', 'Cash', '8:14', 5900], ['Dipesh Karki', '10 A', 'Bank', '8:12', 5300], ['Chiran Thapa', '7 B', 'Cash', '8:10', 5300],
]
// Friday 19 Mangsir (Saturday is the weekly holiday): the rest of page 1.
const FRI_PAY = Array.from({ length: 27 }, (_, i) => {
  const p = person(i * 3 + 101)
  const m = i % 9 === 4 ? 'Cheque' : i % 3 === 1 ? 'Bank' : 'Cash'
  const h = 15 - Math.floor(i / 4)
  return [p.name, `${(i % 10) + 1} ${'ABC'[i % 3]}`, m, `${h > 12 ? h - 12 : h}:${String(55 - ((i * 7) % 50)).padStart(2, '0')}`, 4000 + ((i * 2700) % 26000)]
})
// Receipt numbers belong to the payment (index in today + Friday), so a filter never renumbers them.
const rcptOf = (p) => `R-2083-${4412 - (TODAY_PAY.includes(p) ? TODAY_PAY.indexOf(p) : 23 + FRI_PAY.indexOf(p))}`
// Collected by month, lakh (sums to 55.4 lakh, the overview's "Paid so far").
export const MONTHS = ['Baishakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']
export const MONTH_LAKH = [9.2, 4.1, 3.0, 6.5, 3.8, 5.6, 4.8, 18.4]

function paymentsBand(to) {
  const strip = `<div class="ms" role="group" aria-label="Collected each month">${MONTHS.map((m, i) => (i < 8 ? A(i === 7 ? to('payments') : EXT, i === 7 ? 'on' : '', `<i style="height:${Math.round((MONTH_LAKH[i] / 18.4) * 40)}px" title="${m}: NPR ${MONTH_LAKH[i]} lakh"></i>${m.slice(0, 3)}`) : `<span class="fut"><i style="height:4px"></i>${m.slice(0, 3)}</span>`)).join('')}</div>`
  return pulse({
    head: `<span class="psel" style="height:30px;padding:0 10px 0 12px;font-size:13px"><span>Year</span><b>2083/84</b>${icon('down', 14, 2.2, 'opacity:.7')}</span><span><b>Mangsir 2083</b> · open</span>`,
    strip,
    sections: [
      { tone: 'teal', label: 'Collected · Mangsir', value: money(F.monthCollected), unit: `${F.monthPayments} payments`, bar: [[1124500, 'orange'], [612000, 'blue'], [106000, 'violet']], barLabel: 'By method', caption: 'Cash 11,24,500 · Bank 6,12,000 · Cheque 1,06,000', go: ['Month report', EXT] },
      { tone: 'orange', label: 'In the cash drawer', value: money(F.cashToday), unit: 'cash in today · no refunds', caption: `${F.paymentsToday} payments today · bank ${money(F.bankToday).slice(4)}`, go: ['Close the day', EXT] },
      { tone: 'red', w: 1.25, label: 'To check · Mangsir', flags: [{ tone: 'gold', count: 2, label: 'Paid twice?' }, { tone: 'blue', count: 1, label: 'Part refunded' }, { tone: 'violet', count: 3, label: 'Voided' }], caption: 'Pick one to see those payments' },
    ],
  })
}
const payCols = [{ label: 'Receipt', w: 'minmax(0,1fr)' }, { label: 'Paid for', w: 'minmax(0,1.4fr)' }, { label: 'Applied to', w: 'minmax(0,1.3fr)', ql: false }, { label: 'Amount', w: 'minmax(0,1fr)', r: true }, { label: 'Status', w: '96px' }]
const appliedTo = (p) => (p[4] >= 10000 ? 'Mangsir tuition + transport' : 'Mangsir tuition')
const methodPill = (m) => { const h = m === 'Cash' ? 'orange' : m.startsWith('Bank') ? 'blue' : 'violet'; return `<span class="pill" style="background:var(--${h}-s);color:var(--${h}-i)">${m}</span>` }

// The live PaymentQuickLook: receipt number and status, the amount large with words, method and time, who;
// Where the money went; Receipt PDF and Send to guardian; Open the receipt, Refund, Void payment.
function paymentLook(to, width) {
  const p = TODAY_PAY[1]
  return `<aside class="qlc" aria-label="Payment quick look"${width ? ` style="width:${width}px"` : ''}><div class="qh paper"><span class="qt"><span class="rc">${rcptOf(p)}</span><span class="tag">Received</span>${qx(to, 'payments')}</span>
<b class="big">${money(p[4])}</b><small>Twenty-four thousand rupees only</small><span class="chips">${methodPill('Bank transfer')}<small>Today · 10:31</small></span><b style="font-size:14px">${p[0]}</b></div><div class="qb">
<section class="qk"><h3>Where the money went</h3>${l1(p[0], money(18000), 'INV-2083-0871 · Mangsir tuition')}${l1(p[0], money(6000), 'INV-2083-0872 · Transport, Mangsir')}${l1('Received', money(24000), '', 'st')}</section>
<div class="qa"><span class="btn sec" style="color:var(--red-i)">${icon('file', 16, 2.2)}Receipt PDF</span><span class="btn sec" style="flex:none">Send to guardian</span></div>
<div class="qf">${A(to('receipt'), 't-tint', 'Open the receipt →')}<span class="ml"><span class="t-2">Refund</span><span class="t-bad">Void payment</span></span></div>
</div></aside>`
}

function paymentsWide(dev, to, { filtered, monthOpen, persona, look }) {
  const cashOnly = (xs) => (filtered ? xs.filter((p) => p[2] === 'Cash') : xs)
  const t = cashOnly(TODAY_PAY), f = cashOnly(FRI_PAY)
  const sumOf = (xs) => xs.reduce((a, p) => a + p[4], 0)
  const head = listHead({ title: 'Payments', desc: '· Mangsir 2083', actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu') + act(EXT, 'Bill students', 'file'))}${act(to('take'), 'Take a payment', 'plus', 'pri')}` })
  const months = ['All year', ...MONTHS.slice(0, 8).map((m) => `${m} 2083`)]
  const menu = monthOpen ? pmenu(months.map((m, i) => [m, null, i === 8, i === 8, i === 8 ? to('payments') : EXT])) : ''
  const tb = pillbar(`${spill('Search by student, receipt or guardian')}${psel({ label: 'Month', value: 'Mangsir 2083', on: true, open: monthOpen, to: to(monthOpen ? 'payments' : 'payments-filter'), menu })}`, psel({ label: 'Sort', value: 'Newest' }))
  const chips = presets([['All', 412, !filtered, to('payments')], ['Cash', 301, filtered, to(filtered ? 'payments' : 'payments-filtered')], ['Bank', 98, false], ['Cheque', 13, false]], { showing: filtered ? 'Showing cash in Mangsir 2083 · 301 payments' : 'Showing Mangsir 2083', all: filtered ? to('payments') : null })
  const key = lkey(['<b>METHOD</b>', methodPill('Cash'), methodPill('Bank transfer'), methodPill('Cheque')])
  const rows = (xs) => xs.map((p) => ({ to: to('payment-look'), look: look && p === TODAY_PAY[1], cells: [`<span class="cst l"><span class="rc">${rcptOf(p)}</span><span class="c2" style="font-size:12px">${p[3]}</span></span>`, `<b>${p[0]}</b>`, `<span class="c2">${appliedTo(p)}</span>`, `<span class="cst"><b>${money(p[4])}</b>${methodPill(p[2] === 'Bank' ? 'Bank transfer' : p[2])}</span>`, '<span class="tag">Received</span>'] }))
  const table = dtable(dev, payCols, [
    { label: 'Today · Sunday 21 Mangsir', note: `${t.length} payments · ${money(sumOf(t))}`, rows: rows(t) },
    { label: 'Friday 19 Mangsir', note: `${filtered ? 'cash · ' : ''}continues on page 2`, rows: rows(f.slice(0, Math.max(0, 25 - t.length))) },
  ], { quick: look, chev: false })
  const pg = filtered ? fpager({ from: 1, to: 25, total: 301, pages: 13, size: 25, next: EXT }) : fpager({ from: 1, to: 25, total: F.monthPayments, pages: 17, size: 25, next: EXT })
  // Quick look sits in the page (payments route): a 400 px column beside the list at 1280 and up;
  // below 1280 it follows the list, so a tablet scrolls down to it. Drawn scrolled.
  const list = `${table}${pg}`
  const lists = !look ? list : dev === 'dt' ? `<div class="qlrow"><div class="qlmain">${list}</div>${paymentLook(to, 400)}</div>` : `<div class="qlstack">${list}${paymentLook(to)}</div>`
  const body = `${head}${paymentsBand(to)}${tb}${chips}${key}${lists}`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments' }), body, '', { scroll: look ? (dev === 'dt' ? 440 : 1650) : 0 })
}

export function paymentsList(dev, to, { summaryOpen = false, overlay = '', persona = 'accountant', filtered = false, monthOpen = false, look = false } = {}) {
  if (dev !== 'ph') return paymentsWide(dev, to, { filtered, monthOpen, persona, look })
  const cash = (xs) => (filtered ? xs.filter((p) => p[2] === 'Cash') : xs)
  const t = cash(TODAY_PAY), f = cash(FRI_PAY)
  const take = A(to('take'), 'btn pri sm', `${icon('plus', 16, 2.4)}Take a payment`, 'style="margin-bottom:2px"')
  const sum = filtered
    ? `<div class="sum"><b>Cash in Mangsir: ${money(1124500)}</b><span>· 301 payments</span></div>`
    : `<div class="sum"><b>Mangsir: ${money(F.monthCollected)}</b><span>· ${F.monthPayments} payments</span>${A(to(summaryOpen ? 'payments' : 'payments-summary'), 'disc', `Summary ${icon(summaryOpen ? 'up' : 'down', 16, 2.2)}`)}</div>`
  const panel = summaryOpen
    ? `<div class="gl" style="margin:-4px 0 12px;padding:14px"><div>${[['Cash', 1124500, 301], ['Bank', 612000, 98], ['Cheque', 106000, 13]].map(([k, v, n], i) => `<div style="display:flex;align-items:baseline;gap:8px;padding:8px 2px;${i ? 'border-top:1px solid var(--hair)' : ''}"><b style="font-size:15px">${k}</b><span style="font-size:13px;color:var(--tx2)">${n} payments</span><b style="margin-left:auto;font-size:15px">${money(v)}</b></div>`).join('')}</div>
<div style="display:flex;align-items:flex-end;gap:4px;height:64px;margin-top:14px" role="img" aria-label="Collected each school day in Mangsir">${[3, 5, 4, 8, 6, 7, 2, 9, 6, 5, 7, 4, 6, 8, 5, 3, 7, 6].map((h, i, xs) => `<span style="flex:1;height:${h * 7}px;border-radius:3px;background:${i === xs.length - 1 ? 'var(--tint)' : 'var(--gold-s)'}"></span>`).join('')}</div><div class="sum" style="margin:6px 0 0;font-size:13px"><span>1 Mangsir</span><span style="margin-left:auto">Today, 21 Mangsir</span></div><div class="sum" style="margin:4px 0 0;font-size:13px"><span>In the cash drawer today: <b>${money(F.cashToday)}</b></span></div></div>`
    : ''
  const tb = toolbar({ placeholder: 'Search payments', count: filtered ? 1 : 0, chips: filtered ? ['Cash'] : [], filterTo: to('payments-filter') })
  const groups = [[`Today · Sun 21 Mangsir`, t], ['Fri 19 Mangsir', f]]
  let n = 0
  let listHtml = groups.map(([h, g], gi) => {
    const rs = g.slice(0, Math.max(0, 25 - n)); n += rs.length
    return rs.length ? `<div class="lh">${h}</div>${list(rs.map((p, i) => ({ to: to('receipt'), lead: av(p[0]), title: p[0], sub: `Grade ${p[1]} · ${p[2]}${gi === 0 ? ' · ' + p[3] : ''}`, amt: money(p[4]), first: gi === 0 && i === 0 })))}` : ''
  }).join('')
  listHtml += `<div class="more-btn">25 of ${filtered ? 301 : F.monthPayments} · Show 25 more</div>`
  const body = `${header({ title: 'Payments', action: take })}${sum}${panel}${tb}${listHtml}`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments' }), body, overlay)
}

export function paymentsFilter(dev, to, persona) {
  if (dev !== 'ph') return paymentsList(dev, to, { persona, monthOpen: true })
  const groups = [['Method', ['Cash', 'Bank', 'Cheque'], ['Cash']], ['Month', ['Mangsir 2083', 'Kartik 2083', 'Ashwin 2083', 'All year', 'Pick dates…'], ['Mangsir 2083']], ['Class', ['Nursery to 2', '3 to 5', '6 to 8', '9 and 10'], []]]
  const g = groups.map(([label, opts, on]) => `<div class="fg"><label style="font-size:15px;color:var(--tx);margin-bottom:4px">${label}</label><div class="chips" style="margin:0">${opts.map((o) => `<span class="fchip${on.includes(o) ? ' on' : ''}">${on.includes(o) ? icon('check', 16, 2.6) : ''}${o}</span>`).join('')}</div></div>`).join('')
  const foot = A(to('payments-filtered'), 'btn pri', 'Show 301 results', 'style="width:100%;height:52px;border-radius:26px"')
  return paymentsList(dev, to, { persona, overlay: `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Filters"><div class="grab"></div><div class="shd"><span class="l">Reset</span><span class="t">Filters</span>${A(to('payments-filtered'), 'r', 'Done')}</div><div class="body">${g}</div><div style="padding-top:10px">${foot}</div></div>` })
}

// ---- Staff (People) -----------------------------------------------------------
// 52 staff: 49 in today, 3 away (2 sick, 1 casual), 6 can't sign in.
const NAMED_STAFF = [
  ['Sarita Pokharel', 'Principal', 'Leadership'], ['Nirmala Subedi', 'Science teacher', 'Teaching'], ['Sita Karki', 'Maths teacher', 'Teaching'], ['Dilip Rana', 'English teacher', 'Teaching'],
  ['Gopal Bista', 'Social studies teacher', 'Teaching'], ['Hem Raj Bhatt', 'Nepali teacher', 'Teaching'], ['Prem Ojha', 'Maths teacher', 'Teaching'], ['Kamala Shrestha', 'Science teacher', 'Teaching'],
  ['Suman Karki', 'Computer teacher', 'Teaching'], ['Rita Maharjan', 'Pre-primary teacher', 'Teaching'], ['Bimala Khadka', 'Primary teacher', 'Teaching'], ['Sarita Dhakal', 'Primary teacher', 'Teaching'],
  ['Puja Lama', 'Primary teacher', 'Teaching'], ['Ramesh Adhikari', 'Health teacher', 'Teaching'], ['Bishnu Thapa', 'English teacher', 'Teaching'], ['Prakash Rana', 'Accountant', 'Support'],
  ['Ram Bahadur Tamang', 'Driver', 'Support'], ['Sunita Magar', 'Office assistant', 'Support'], ['Durga Kunwar', 'Librarian', 'Support'], ['Hari Gurung', 'Guard', 'Support'],
  ['Maya Pariyar', 'Caretaker', 'Support'], ['Tek Bahadur Rai', 'Driver', 'Support'],
]
const SUBJ = ['Maths', 'English', 'Nepali', 'Science', 'Social studies', 'Primary', 'Pre-primary', 'Computer', 'Health', 'Art']
export const STAFF = [...NAMED_STAFF, ...Array.from({ length: 30 }, (_, i) => {
  const p = person(i * 7 + 301)
  return [p.name, `${pick(SUBJ, i * 3)} teacher`, 'Teaching']
})].sort((a, b) => a[0].localeCompare(b[0]))
const SIGNIN = { 'Hem Raj Bhatt': 'Invited, not joined', 'Prem Ojha': 'Invited, not joined', 'Kamala Shrestha': 'Invited, not joined', 'Suman Karki': 'Invited, not joined', 'Ram Bahadur Tamang': 'No account', 'Hari Gurung': 'No account' }
const AWAY = { 'Prem Ojha': 'Sick leave', 'Gopal Bista': 'Sick leave', 'Durga Kunwar': 'Casual leave' }
const JOINED = (i) => `${(i * 7) % 28 + 1} ${pick(['Baishakh', 'Shrawan', 'Kartik', 'Magh'], i)} ${2071 + (i % 12)}`

export function staffList(dev, to, { persona = 'principal' } = {}) {
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>${F.staff} on staff</b><span>· ${F.staffIn} working today · ${F.cantSignIn} can’t sign in</span></div>`
    const tb = toolbar({ placeholder: 'Search staff', filterTo: EXT })
    const r = STAFF.slice(0, 25).map((s, i) => ({ to: EXT, lead: av(s[0]), title: s[0], sub: s[1], pill: SIGNIN[s[0]] ? ['bad', 'Can’t sign in'] : AWAY[s[0]] ? ['neu', 'On leave'] : null, first: i === 0 }))
    const add = A(EXT, 'fbtn', icon('plus', 22, 2.2), 'aria-label="Add staff" style="background:var(--tint);color:#fff;border-radius:22px"')
    return frame(dev, navFor(persona, to, { module: 'people', place: 'staff' }), `${header({ title: 'Staff', action: add })}${sum}${tb}${list(r)}<div class="more-btn">25 of ${F.staff} · Show 25 more</div>`)
  }
  // The live Staff page (people/routes/staff.tsx): band Working today / Logins /
  // To do; pills Role and Login; Sort and List / Cards; Show chips; columns
  // Person, Today, Classrooms, Set up, Login.
  const head = listHead({ title: 'Staff', desc: `· everyone who works here · Sunday 21 Mangsir`, actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu') + act(EXT, 'Import', 'file'))}${act(EXT, 'Add staff', 'plus', 'pri')}` })
  const band = pulse({
    head: '<span>Staff at a glance</span><span>· 2 left this year</span>',
    sections: [
      { tone: 'teal', label: 'Working today', value: F.staffIn, unit: `of ${F.staff} on staff`, bar: [[F.staffIn, 'done'], [F.away, 'blue']], barLabel: `${F.staffIn} working, ${F.away} away, 0 suspended`, caption: 'Prem Ojha and Gopal Bista sick · Durga Kunwar casual', go: ['See who is away', to('leave')] },
      { tone: 'violet', label: 'Logins', value: F.staff - F.cantSignIn, unit: `of ${F.staff} can sign in`, bar: [[F.staff - F.cantSignIn, 'done'], [4, 'part'], [2, 'rest']], barLabel: '46 sign in, 4 invited, 2 no login', caption: 'Signs in 46 · Invited 4 · No login 2' },
      { tone: 'orange', w: 1.25, label: 'To do', flags: [{ tone: 'orange', count: F.cantSignIn, label: 'Can’t sign in' }, { tone: 'gold', count: 1, label: 'Leave to decide' }, { tone: 'violet', count: 3, label: 'Missing a step' }], caption: 'Pick one to see who' },
    ],
  })
  const tb = pillbar(`${spill('Name, staff ID, phone or email')}${psel({ label: 'Role', value: 'Any role' })}${psel({ label: 'Login', value: 'Any' })}`, `${psel({ label: 'Sort', value: 'Needs a look first' })}${vseg([['List', true], ['Cards', false]])}`)
  const chips = presets([['On staff', F.staff, true], ['Working', F.staffIn, false], ['On leave', F.away, false], ['Suspended', 0, false], ['New this year', 4, false], ['Left', 2, false]], { showing: 'Showing everyone on staff' })
  const dots = (miss) => `<span style="display:inline-flex;gap:4px">${[0, 1, 2, 3].map((k) => `<i style="display:block;width:10px;height:10px;border-radius:50%;${k === miss ? 'box-shadow:inset 0 0 0 1.5px var(--gold)' : 'background:var(--teal)'}"></i>`).join('')}</span>`
  const key = lkey([`<b>SET UP</b>`, dots(2), 'record · role · login · classrooms (teachers only)', '<b style="margin-left:8px">TODAY</b>', '<span class="pill neu">On leave</span>', '<span class="pill bad">Suspended</span>'])
  const cols = [{ label: 'Person', w: 'minmax(0,1.8fr)' }, { label: 'Today', w: 'minmax(0,1fr)' }, { label: 'Classrooms', w: 'minmax(0,1fr)', tb: false }, { label: 'Set up', w: '84px', tb: false }, { label: 'Login', w: 'minmax(0,.9fr)' }]
  const LOGIN = (n) => (SIGNIN[n] === 'No account' ? '<span class="pill bad">No login</span>' : SIGNIN[n] ? '<span class="pill warn">Invited</span>' : '<span class="pill ok">Signs in</span>')
  // Sorted "Needs a look first": can't sign in, then away, then by name.
  const rank = (x) => (SIGNIN[x[0]] ? 0 : AWAY[x[0]] ? 1 : 2)
  const sorted = [...STAFF].sort((x, y) => rank(x) - rank(y) || x[0].localeCompare(y[0]))
  const rows = sorted.slice(0, 25).map((x, i) => {
    const teach = x[2] === 'Teaching'
    return { to: EXT, cells: [nm(x[0], x[1]), AWAY[x[0]] ? `<span class="pill neu">On leave · ${AWAY[x[0]].split(' ')[0].toLowerCase()}</span>` : '<span class="c2">Working</span>', `<span class="c2">${teach ? `${1 + (i % 3)} classroom${i % 3 ? 's' : ''}` : '—'}</span>`, dots(SIGNIN[x[0]] ? 2 : teach && i % 9 === 4 ? 3 : -1), LOGIN(x[0])] }
  })
  const body = `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: null, rows }])}${fpager({ from: 1, to: 25, total: F.staff, pages: 3, size: 25, next: EXT })}`
  return frame(dev, navFor(persona, to, { module: 'people', place: 'staff' }), body)
}

// Tablet and desktop: a row opens Quick look in the page (?sel=), as StudentsTab does today:
// header (name, number, age, grade, status, login), Family, This year, then Edit and Open profile.
const FIRST = ROSTER[0]
const qx = (to, back) => A(to(back), 'qx', icon('x', 18, 2.2), 'aria-label="Close quick look"')
const l1 = (label, value, sub, cls = '') => `<div class="l1 ${cls}"><span>${label}${sub ? `<small>${sub}</small>` : ''}</span>${value === undefined ? '' : `<span class="v">${value}</span>`}</div>`
function quickLook(to, width) {
  const s = FIRST
  return `<aside class="qlc" aria-label="Quick look: ${s.name}"${width ? ` style="width:${width}px"` : ''}><div class="qh">${av(s.name).replace('class="av"', 'class="av" style="width:48px;height:48px;font-size:16px"')}<span class="rt"><h2>${s.name}</h2><small>SS-0412 · Girl · 4 years</small><span class="chips" style="margin-top:2px"><span class="tag tint">Nursery</span><span class="pill ok">Active</span><span class="tag">No login</span></span></span>${qx(to, 'students')}</div><div class="qb">
<section class="qk"><h3>Family <em>1 guardian</em></h3>${l1(s.guardian[0], `<span style="display:inline-flex;gap:6px">${A(EXT, 'btn sec sm', icon('phone', 15, 2.2), 'aria-label="Call"')}${A(EXT, 'btn sec sm', icon('bell', 15, 2.2), 'aria-label="Message"')}</span>`, `${s.guardian[1]} · primary · emergency · 98XXXXXX12`)}${l1('With Pemba Sherpa', undefined, 'Grade 3 A')}${A(EXT, 't-tint', 'Open family →', 'style="font-size:14px;font-weight:600"')}</section>
<section class="qk"><h3>This year</h3>${l1('Classrooms', 'Nursery A')}${l1('Attendance', `${s.rate}% <small class="t-3" style="display:inline">80–89%</small>`)}${l1('Enrolled', '2 Baishakh 2083')}${l1('Reporting ID', '<span class="t-3">Not issued yet</span>')}</section>
<div class="qa"><span class="btn sec">${icon('pencil', 16, 2.2)}Edit</span><span class="btn sec" aria-label="More for ${s.name}" style="flex:none;width:44px">⋯</span></div>
<div class="qf">${A(to('student'), 't-tint', 'Open profile →')}</div>
</div></aside>`
}

// The full record (the phone pushes it; wide screens open it from Quick look).
// Drawn for the principal: no Fees section, because Finance is not theirs.
export function studentRecord(dev, to, persona = 'principal') {
  const s = FIRST
  const body = `${header({ back: 'Students', backTo: to('students'), sub: `${s.cls} · Roll ${s.roll}`, title: s.name, action: wide(dev) ? `${A(EXT, 'btn sec', `${icon('pencil', 18, 2)}Edit`)}` : '' })}
<div class="${dev === 'ph' ? '' : 'cols'}"><div><div class="lh">Today</div>${list([{ title: 'Attendance', val: '<span class="t-ok" style="font-weight:600">Present</span>', first: true }, { title: 'Class teacher', val: 'Nirmala Subedi' }])}
<div class="lh">This term</div>${list([{ title: 'Attendance', val: `${s.rate}%` }, { title: 'Second-term report', val: 'Published', to: null }, { title: 'Absent 3+ days in a row', val: 'No' }])}</div>
<div><div class="lh"${dev === 'ph' ? '' : ' style="margin-top:0"'}>Classroom</div>${list([{ title: s.cls, sub: 'Class teacher Nirmala Subedi · Room 3', to: to('classroom') }])}
<div class="lh">Family</div>${list([{ lead: av(s.guardian[0]), title: s.guardian[0], sub: `${s.guardian[1]} · 98XXXXXX12` }, { lead: av(`Kamala ${s.name.split(' ')[1]}`), title: `Kamala ${s.name.split(' ')[1]}`, sub: 'Mother' }])}</div></div>`
  return frame(dev, navFor(persona, to, { module: 'academics', place: 'students', crumbs: [['Today', to('today')], ['Academics', to('academics')], ['Students', to('students')], [s.name]], ...(wide(dev) ? {} : { pushed: { backTo: to('students'), action: ['pencil', 'Edit', EXT], second: ['more', null] } }) }), body)
}

// The receipt: a real URL sent to guardians, so it carries absolute dates (BS and AD),
// the school's name and PAN, and who paid. Void and Refund sit behind the header.
export function receipt(dev, to, persona = 'accountant') {
  const acts = wide(dev) ? `<span style="display:flex;gap:10px">${A(EXT, 'btn sec', `${icon('more', 18, 2)}Void or refund`, 'aria-haspopup="menu"')}${A(null, 'btn pri', `${icon('download', 18, 2)}Print or share`)}</span>` : ''
  const body = `${header({ back: 'Payments', backTo: to('payments'), sub: 'Receipt R-2083-4411 · Sunday 21 Mangsir 2083 (6 Dec 2026), 10:31', title: money(24000), action: acts })}
<div class="${dev === 'ph' ? '' : 'cols'}"><div>${list([{ lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Roll 5', to: to('student'), first: true }, { title: 'Paid by', val: 'Ganga Thapa · mother' }, { title: 'Method', val: 'Bank transfer · Nabil Bank' }, { title: 'Received by', val: 'Prakash Rana' }])}
<div class="lh">School</div>${list([{ title: 'Suryodaya Secondary School', sub: 'PAN 60XXXXXX4 · Lalitpur' }])}</div>
<div><div class="lh" style="${dev === 'ph' ? '' : 'margin-top:0'}">Paid against</div>${list([{ title: 'Mangsir tuition', sub: 'Invoice INV-2083-0931 · due 30 Kartik', amt: money(18000) }, { title: 'Transport · Mangsir', sub: 'Invoice INV-2083-0931 · due 30 Kartik', amt: money(6000) }])}<div class="sum" style="margin-top:10px"><span>Still owed after this · not yet due</span><b style="margin-left:auto">${money(26500)}</b></div></div></div>`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments', crumbs: [['Today', to('today')], ['Payments', to('payments')], ['Receipt R-2083-4411']], ...(wide(dev) ? {} : { pushed: { backTo: to('payments'), action: ['download', 'Print or share', null], second: ['more', EXT] } }) }), body)
}
