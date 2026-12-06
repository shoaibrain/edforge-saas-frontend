// Screens shared by P-1…P-4: Today per role, the module overviews and the two
// list boards. Each takes `to(key)` → a screen id in the calling prototype, or
// null (then the control renders without a link).
import { A, EXT, act, av, cc, dtable, fpager, frame, go, header, icon, list, listHead, lkey, money, nm, pillbar, pmenu, presets, psel, pulse, row, spill, table, toolbar, vseg, obtn } from './kit.mjs'

export const PEOPLE = {
  admin: { who: 'Rajan Bista', role: 'Organization admin', initials: 'RB', persona: 'admin' },
  principal: { who: 'Sarita Pokharel', role: 'Principal', initials: 'SP', persona: 'admin' },
  teacher: { who: 'Nirmala Subedi', role: 'Teacher', initials: 'NS', persona: 'teacher' },
  accountant: { who: 'Prakash Rana', role: 'Accountant', initials: 'PR', persona: 'accountant' },
}
// One figure per fact: every screen reads these, so Today, the overviews and
// the lists can never disagree (L-1…L-4).
export const F = {
  enrolled: 598, active: 598, marked: 212, classesMarked: 14, classes: 40, absentToday: 14,
  collectedToday: 184500, paymentsToday: 23, cashToday: 112000, bankToday: 72500,
  owed: '1.85 crore', notDue: '1.52 crore', notDueInv: 412, overdue: '32.6 lakh', overdueAcc: 46, over30: 46,
  billed: '2.40 crore', collectedYear: '55.4 lakh', paidPct: 23, monthCollected: 1842500, monthPayments: 412,
  dueWeek: '4.8 lakh', dueWeekInv: 38, staff: 52, staffIn: 49, away: 3, cantSignIn: 6, results: 2,
}
export const BADGES = { academics: 26, people: 6, finance: 46, 'academics.classes': 26, 'academics.exams': 2, 'people.staff': 6, 'finance.accounts': 46, classes: 2, accounts: 46 }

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
  }
  return { persona: p.persona, who: p.who, role: p.role, initials: p.initials, links, badges: BADGES, ...extra }
}

// ---- Today ----------------------------------------------------------------

function card(c) {
  const brand = c.hue === 'brand'
  const style = brand ? '' : `style="background:var(--${c.hue}-s);color:var(--${c.hue}-i)"`
  const chip = brand ? `<span class="cc">${icon(c.icon, 18, 2.2)}</span>` : `<span class="cc" style="background:var(--${c.hue})">${icon(c.icon, 18, 2.2)}</span>`
  const btn = A(c.to, 'btn', c.btn, brand ? '' : 'style="background:var(--card);color:var(--' + c.hue + '-i)"')
  return `<div class="tc${brand ? ' brand' : ''}" ${style}${c.first ? ' data-row="1"' : ''}><div class="top">${chip}${c.label}</div><div><div class="fig">${c.fig}</div><div class="cap">${c.cap}</div></div>${btn}</div>`
}

export function todayCards(persona, to, variant = '') {
  const done = variant === 'done'
  const att = done
    ? { hue: 'brand', icon: 'clip', label: 'Attendance', fig: '94% <small>present</small>', cap: `562 of ${F.enrolled} students · all ${F.classes} classes marked`, btn: 'See the 36 absent', to: to('classes') }
    : { hue: 'brand', icon: 'clip', label: 'Attendance', fig: `${F.marked} <small>of ${F.enrolled} marked</small>`, cap: `${F.classesMarked} of ${F.classes} classes · ${F.classes - F.classesMarked} still to mark`, btn: `See the ${F.classes - F.classesMarked} classes`, to: to('classes') }
  const fees = { hue: 'gold', icon: 'coins', label: 'Fees today', fig: money(F.collectedToday), cap: `${F.paymentsToday} payments · ${F.overdueAcc} accounts overdue`, btn: 'Open Finance', to: to('finance') }
  const staff = { hue: 'orange', icon: 'key', label: 'Staff sign-ins', fig: `${F.cantSignIn} staff`, cap: 'can’t sign in yet, so they can’t take attendance or enter marks', btn: 'Invite them', to: to('staff') }
  const exams = { hue: 'violet', icon: 'clip', label: 'Exams', fig: `${F.results} results`, cap: 'ready to publish · Second term, Grades 9 and 10', btn: 'Review', to: to('exams') }
  const coming = { hue: 'blue', icon: 'cal', label: 'Coming up', fig: '22 Mangsir', cap: 'Parent–teacher meeting · all grades · 1:00 to 4:00', btn: 'Open calendar', to: null }
  const notMarked = { hue: 'red', icon: 'board', label: 'Not marked yet', fig: `${F.classes - F.classesMarked} classes`, cap: 'Grade 6 A, 6 B, 9 A and 23 more', btn: 'See who', to: to('classes') }
  const away = { hue: 'orange', icon: 'away', label: 'Staff away', fig: `${F.away} staff`, cap: '2 on sick leave · 1 casual leave', btn: 'See who', to: to('leave') }
  const sets = {
    admin: [att, fees, staff, exams, coming],
    principal: [done ? att : att, done ? exams : notMarked, done ? away : exams, done ? coming : away, coming].slice(0, done ? 4 : 5),
    teacher: [
      { hue: 'brand', icon: 'board', label: 'Up next', fig: 'Class 7 B', cap: 'Science · 10:45 · Room 12 · attendance not taken', btn: 'Take attendance', to: to('rollcall') },
      { hue: 'violet', icon: 'pencil', label: 'Marks to enter', fig: '9 <small>of 15</small>', cap: 'Second term Science · Class 8 B', btn: 'Enter marks', to: to('marks') },
      { hue: 'blue', icon: 'clock', label: 'Your day', fig: '5 classes', cap: 'Next free period 1:30 to 2:10', btn: 'See timetable', to: null },
      { hue: 'orange', icon: 'userCheck', label: 'Your students', fig: '3 back', cap: 'after 3 or more days away · 7 B and 8 B', btn: 'See who', to: to('students') },
    ],
    accountant: [
      { hue: 'brand', icon: 'receipt', label: 'Take a payment', fig: `${F.paymentsToday} <small>payments today</small>`, cap: 'Search by student, guardian or class', btn: 'Find a student', to: to('take') },
      { hue: 'gold', icon: 'coins', label: 'Collected today', fig: money(F.collectedToday), cap: `Cash ${money(F.cashToday).slice(4)} · Bank ${money(F.bankToday).slice(4)}`, btn: 'See payments', to: to('payments') },
      { hue: 'red', icon: 'alert', label: 'Overdue', fig: `NPR ${F.overdue}`, cap: `${F.overdueAcc} accounts · oldest 92 days`, btn: 'See accounts', to: to('accounts') },
      { hue: 'blue', icon: 'file', label: 'Due this week', fig: `NPR ${F.dueWeek}`, cap: `${F.dueWeekInv} invoices · Mangsir fees`, btn: 'See invoices', to: to('invoices') },
    ],
  }
  return sets[persona]
}

export function needsYou(persona, to) {
  const r = {
    admin: [
      { lead: cc('violet', 'board'), title: `${F.classes - F.classesMarked} classes haven’t taken attendance`, to: to('classes') },
      { lead: cc('orange', 'key'), title: `${F.cantSignIn} staff can’t sign in`, to: to('staff') },
      { lead: cc('gold', 'coins'), title: `${F.over30} accounts overdue more than 30 days`, to: to('accounts') },
      { lead: cc('violet', 'clip'), title: `${F.results} exam results ready to publish`, to: to('exams') },
    ],
    principal: [
      { lead: cc('violet', 'board'), title: `${F.classes - F.classesMarked} classes haven’t taken attendance`, to: to('classes') },
      { lead: cc('violet', 'clip'), title: `${F.results} exam results ready to publish`, to: to('exams') },
      { lead: cc('orange', 'away'), title: '1 leave request to decide', to: to('leave') },
    ],
    teacher: [
      { lead: cc('teal', 'board'), title: 'Class 7 B attendance not taken', to: to('rollcall') },
      { lead: cc('violet', 'pencil'), title: '6 Science marks left in 8 B', to: to('marks') },
    ],
    accountant: [
      { lead: cc('red', 'coins'), title: `${F.over30} accounts overdue more than 30 days`, to: to('accounts') },
      { lead: cc('blue', 'file'), title: 'Grade 9 Poush invoices not issued', to: to('invoices') },
      { lead: cc('gold', 'receipt'), title: '2 cheques to deposit', to: to('payments') },
    ],
  }[persona]
  return r
}

function lower(persona, to) {
  if (persona === 'teacher')
    return [
      'Your day',
      [
        { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">9:45</span>', title: 'Class 8 B · Science', sub: 'Room 12', pill: ['ok', 'Taken'] },
        { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">10:45</span>', title: 'Class 7 B · Science', sub: 'Room 12 · you are class teacher', pill: ['warn', 'Not taken'], to: to('rollcall') },
        { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">12:15</span>', title: 'Class 9 A · Science', sub: 'Lab 2' },
        { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">1:30</span>', title: 'Free period', sub: '1:30 to 2:10' },
        { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">2:10</span>', title: 'Class 10 A · Science', sub: 'Lab 2' },
      ],
    ]
  if (persona === 'accountant')
    return [
      'Just now',
      [
        { lead: av('Asha Karki'), title: 'Asha Karki', sub: 'Grade 6 A · Cash · 11:05', amt: money(12500), to: to('receipt') },
        { lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Bank · 10:31', amt: money(24000), to: to('receipt') },
        { lead: av('Chandra Magar'), title: 'Chandra Magar', sub: 'Grade 4 A · Cash · 10:12', amt: money(8200), to: to('receipt') },
        { lead: av('Deepa Rai'), title: 'Deepa Rai', sub: 'Grade 2 B · Cheque · 9:58', amt: money(15600), to: to('receipt') },
      ],
    ]
  return [
    'Coming up',
    [
      { lead: '<span class="val" style="width:64px;font-weight:600;color:var(--tx)">22 Mang</span>', title: 'Parent–teacher meeting', sub: 'All grades · 1:00 to 4:00' },
      { lead: '<span class="val" style="width:64px;font-weight:600;color:var(--tx)">30 Mang</span>', title: 'Poush fees due', sub: `${F.notDueInv} invoices` },
      { lead: '<span class="val" style="width:64px;font-weight:600;color:var(--tx)">11 Pou</span>', title: 'Third-term exams begin', sub: 'Grades 1 to 10 · 7 days' },
      { lead: '<span class="val" style="width:64px;font-weight:600;color:var(--tx)">24 Pou</span>', title: 'Winter break', sub: 'Until 10 Magh' },
    ],
  ]
}

export function today(dev, personaKey, to, variant = '', overlay = '', navExtra = {}) {
  const persona = personaKey
  let cards = todayCards(persona, to, variant)
  // Desktop shows the cards side by side; a "Coming up" card repeats the list beside Needs you, so it is left out there.
  if (dev === 'dt') cards = cards.filter((c) => c.label !== 'Coming up').slice(0, 4)
  const cardsHtml = `<div class="cards">${cards.map((c, i) => card({ ...c, first: i === 0 })).join('')}</div>${dev !== 'dt' ? `<div class="dots">${cards.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}`
  const [lowTitle, lowRows] = lower(persona, to)
  const ny = `<section><h2 class="sh">Needs you</h2>${list(needsYou(persona, to))}</section>`
  const lo = `<section><h2 class="sh">${lowTitle}</h2>${list(lowRows)}</section>`
  const body = `${header({ title: 'Today' })}${cardsHtml}${dev === 'ph' ? ny + lo : `<div class="cols${dev === 'dt' ? ' w' : ''}">${ny}${lo}</div>`}`
  return frame(dev, navFor(personaKey, to, { module: 'today', place: 'today', ...navExtra }), body, overlay)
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
const feeCell = (f) => (f ? `<span class="t-bad" style="font-weight:600">${money(f)}</span>` : '<span class="t-2">Paid up</span>')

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
const studentsCols = [
  { label: 'Student', w: 'minmax(0,1.7fr)' }, { label: 'Class', w: 'minmax(0,.8fr)' }, { label: 'Guardian', w: 'minmax(0,1.3fr)', tb: false },
  { label: 'Attendance', w: 'minmax(0,1fr)' }, { label: 'Fees owed', w: 'minmax(0,1fr)', r: true }, { label: 'Today', w: '104px', r: true },
]
const studentCells = (s) => [nm(s.name, `Roll ${s.roll}`), `<span class="c2">${s.cls}</span>`, nm(s.guardian[0], s.guardian[1], false), rateCell(s.rate), feeCell(s.fee), `<span class="pill ${tone(s.today)}">${s.today}</span>`]
function byGrade(rows, to, full) {
  const order = GRADE_COUNTS.map(([g]) => g)
  return order.filter((g) => rows.some((s) => s.grade === g)).map((g) => {
    const rs = rows.filter((s) => s.grade === g)
    const total = GRADE_COUNTS.find(([x]) => x === g)[1]
    const note = full ? (rs.length < total ? `${total} students · continues on page 2` : `${total} students`) : `${rs.length} ${rs.length === 1 ? 'student' : 'students'}`
    return { label: g, note, rows: rs.map((s) => ({ to: to('student'), cells: studentCells(s) })) }
  })
}

function studentsWide(dev, to, { filtered, empty, statusOpen, persona }) {
  const head = listHead({
    title: 'Students', desc: `· ${F.enrolled} enrolled · Sunday 21 Mangsir`,
    actions: `${dev === 'dt' ? act(EXT, 'Import', 'download') + act(EXT, 'Reports', 'file') : ''}${act(to('admit'), 'Add student', 'plus', 'pri')}`,
    tabs: [['Students', F.enrolled, true], ['Families', 412], ['Guardians'], ['Enrollments', 3]],
  })
  const statusMenu = statusOpen ? pmenu([['Active', F.enrolled, true, true, to('students')], ['Pending', 3, false, false, EXT], ['Left or graduated', 41, false, false, EXT], ['All', 642, false, false, EXT]]) : ''
  const tb = pillbar(
    `${spill('Search by name, roll or guardian', empty ? 'Sujata' : '')}${psel({ label: 'Status', value: 'Active', open: statusOpen, to: to(statusOpen ? 'students' : 'students-filter'), menu: statusMenu })}`,
    `${vseg([['By grade', true], ['By family', false]])}${obtn('Export')}`,
  )
  const chips = presets([['All', F.enrolled, true], ...GRADE_COUNTS.map(([g, n]) => [g, n, false])], {
    showing: empty ? 'No students match' : filtered ? `Showing 9 of ${F.enrolled}` : `Showing 1–50 of ${F.enrolled}`, note: filtered || empty ? 'Below 80%' : 'active students', all: filtered || empty ? to('students') : null,
  })
  const key = lkey(['<b>ATTENDANCE</b>', '<i class="sw2" style="background:var(--teal)"></i>90% and up', '<i class="sw2" style="background:var(--gold)"></i>80–89%', '<i class="sw2" style="background:var(--red)"></i>below 80%', '<b style="margin-left:8px">TODAY</b>', '<span class="pill ok">Present</span>', '<span class="pill bad">Absent</span>', '<span class="pill warn">Not marked</span>'])
  let listHtml
  if (empty) listHtml = `<div class="empty" style="box-shadow:inset 0 0 0 1px var(--hair)" data-row="1"><b style="font-size:17px">No students match “Sujata” among those below 80%</b><span class="t-2">Check the spelling, or search all students.</span><span style="display:flex;gap:10px">${A(to('students-filtered'), 'btn sec sm', 'Clear search')}${A(to('students'), 'btn soft sm', 'Show all')}</span></div>`
  else if (filtered) listHtml = dtable(dev, studentsCols, byGrade(LOW, to, false)) + fpager({ from: 1, to: 9, total: 9, size: 50 })
  else listHtml = dtable(dev, studentsCols, byGrade(ROSTER, to, true)) + fpager({ from: 1, to: 50, total: F.enrolled, page: 1, pages: 12, size: 50, next: EXT })
  const body = `${head}${studentsBand(to, { flagOn: filtered || empty })}${tb}${chips}${key}${listHtml}`
  return frame(dev, navFor(persona, to, { module: persona === 'teacher' ? undefined : 'academics', place: 'students' }), body)
}

export function studentsList(dev, to, { filtered = false, stuck = false, empty = false, overlay = '', persona = 'principal', statusOpen = false } = {}) {
  if (dev !== 'ph') return studentsWide(dev, to, { filtered, empty, statusOpen, persona })
  const rows = filtered ? LOW : ROSTER.slice(0, 25)
  const add = A(to('admit'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="Add student" style="background:var(--tint);color:#fff;border-radius:22px"')
  const sum = empty
    ? `<div class="sum"><span>No students match</span></div>`
    : filtered
      ? `<div class="sum"><b>9 of ${F.active} active students</b><span>· below 80% this term</span></div>`
      : `<div class="sum"><b>${F.active} active students</b><span>· ${F.absentToday} absent today</span>${A(to('students-summary'), 'disc', `Summary ${icon('down', 16, 2.2)}`)}</div>`
  const tb = toolbar({ placeholder: 'Search students', value: empty ? 'Sujata' : '', count: filtered ? 1 : 0, chips: filtered ? ['Below 80% this term'] : [], stuck, filterTo: to('students-filter') })
  let listHtml
  if (empty) {
    listHtml = `<div class="empty" data-row="1"><b style="font-size:17px">No students match “Sujata” with these filters</b><span class="t-2">Check the spelling, or search all students.</span>${A(to('students'), 'btn soft', 'Clear filters')}</div>`
  } else {
    const r = rows.map((s, i) => ({ to: to('student'), lead: av(s.name), title: s.name, sub: filtered ? `${s.cls} · ${s.rate}% this term` : `${s.cls} · Roll ${s.roll}`, amt: s.fee ? money(s.fee) : '', amtCls: 't-bad', pill: s.fee ? null : [tone(s.today), s.today], first: i === 0 }))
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
    ['Status', ['Absent today', 'Fees overdue', 'Below 80% this term', 'Not in a class'], ['Below 80% this term']],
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
const rcpt = (i) => `R-2083-${4412 - i}`

function paymentsBand(to) {
  const months = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']
  const h = [34, 22, 18, 30, 24, 20, 36, 28]
  const strip = `<div class="ms" role="group" aria-label="Collected each month">${months.map((m, i) => (i < 8 ? A(i === 7 ? to('payments') : EXT, i === 7 ? 'on' : '', `<i style="height:${h[i]}px"></i>${m.slice(0, 3)}`) : `<span class="fut"><i style="height:14px"></i>${m.slice(0, 3)}</span>`)).join('')}</div>`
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
const payCols = [{ label: 'Paid by', w: 'minmax(0,1.6fr)' }, { label: 'Receipt', w: 'minmax(0,1fr)', tb: false }, { label: 'Method', w: 'minmax(0,.7fr)' }, { label: 'Time', w: 'minmax(0,.6fr)' }, { label: 'Amount', w: 'minmax(0,.9fr)', r: true }]
const methodPill = (m) => `<span class="pill" style="background:var(--${m === 'Cash' ? 'orange' : m === 'Bank' ? 'blue' : 'violet'}-s);color:var(--${m === 'Cash' ? 'orange' : m === 'Bank' ? 'blue' : 'violet'}-i)">${m}</span>`

function paymentsWide(dev, to, { filtered, monthOpen, persona }) {
  const cashOnly = (xs) => (filtered ? xs.filter((p) => p[2] === 'Cash') : xs)
  const t = cashOnly(TODAY_PAY), f = cashOnly(FRI_PAY)
  const sumOf = (xs) => xs.reduce((a, p) => a + p[4], 0)
  const head = listHead({ title: 'Payments', desc: '· Mangsir 2083', actions: `${dev === 'dt' ? act(EXT, 'Export', 'download', 'neu') + act(EXT, 'Bill students', 'file') : ''}${act(to('take'), 'Take a payment', 'plus', 'pri')}` })
  const months = ['All year', 'Baisakh 2082', 'Jestha 2082', 'Asar 2082', 'Shrawan 2083', 'Bhadra 2083', 'Asoj 2083', 'Kartik 2083', 'Mangsir 2083']
  const menu = monthOpen ? pmenu(months.map((m, i) => [m, null, i === 8, i === 8, i === 8 ? to('payments') : EXT])) : ''
  const tb = pillbar(`${spill('Search by student, receipt or guardian')}${psel({ label: 'Month', value: 'Mangsir 2083', on: true, open: monthOpen, to: to(monthOpen ? 'payments' : 'payments-filter'), menu })}`, psel({ label: 'Sort', value: 'Newest' }))
  const chips = presets([['All', 412, !filtered, to('payments')], ['Cash', 301, filtered, to(filtered ? 'payments' : 'payments-filtered')], ['Bank', 98, false], ['Cheque', 13, false]], { showing: filtered ? 'Showing cash in Mangsir 2083 · 301 payments' : 'Showing Mangsir 2083', all: filtered ? to('payments') : null })
  const key = lkey(['<b>METHOD</b>', methodPill('Cash'), methodPill('Bank'), methodPill('Cheque'), '<span style="margin-left:8px">A row opens the payment beside the list; the receipt has its own page</span>'])
  const rows = (xs, off) => xs.map((p, i) => ({ to: to('receipt'), cells: [nm(p[0], `Grade ${p[1]}`), `<span class="c2">${rcpt(off + i)}</span>`, methodPill(p[2]), `<span class="c2">${p[3]}</span>`, `<b>${money(p[4])}</b>`] }))
  const table = dtable(dev, payCols, [
    { label: 'Today · Sunday 21 Mangsir', note: `${t.length} payments · ${money(sumOf(t))}`, rows: rows(t, 0) },
    { label: 'Friday 19 Mangsir', note: filtered ? `${f.length} on this page` : `31 payments · 27 on this page`, rows: rows(f, 23) },
  ])
  const pg = filtered ? fpager({ from: 1, to: 50, total: 301, pages: 7, size: 50, next: EXT }) : fpager({ from: 1, to: 50, total: F.monthPayments, pages: 9, size: 50, next: EXT })
  const body = `${head}${paymentsBand(to)}${tb}${chips}${key}${table}${pg}`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments' }), body)
}

export function paymentsList(dev, to, { summaryOpen = false, overlay = '', persona = 'accountant', filtered = false, monthOpen = false } = {}) {
  if (dev !== 'ph') return paymentsWide(dev, to, { filtered, monthOpen, persona })
  const cash = (xs) => (filtered ? xs.filter((p) => p[2] === 'Cash') : xs)
  const t = cash(TODAY_PAY), f = cash(FRI_PAY)
  const take = A(to('take'), 'btn pri sm', `${icon('plus', 16, 2.4)}Take payment`, 'style="margin-bottom:2px"')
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
  const groups = [['Method', ['Cash', 'Bank', 'Cheque'], ['Cash']], ['Month', ['Mangsir 2083', 'Kartik 2083', 'Asoj 2083', 'All year', 'Pick dates…'], ['Mangsir 2083']], ['Class', ['Nursery to 2', '3 to 5', '6 to 8', '9 and 10'], []]]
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
const JOINED = (i) => `${(i * 7) % 28 + 1} ${pick(['Baisakh', 'Shrawan', 'Kartik', 'Magh'], i)} ${2071 + (i % 12)}`

export function staffList(dev, to, { persona = 'principal' } = {}) {
  const counts = { Teaching: STAFF.filter((s) => s[2] === 'Teaching').length, Support: STAFF.filter((s) => s[2] === 'Support').length }
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>${F.staff} staff</b><span>· ${F.staffIn} in today · ${F.away} away</span></div>`
    const tb = toolbar({ placeholder: 'Search staff', filterTo: EXT })
    const r = STAFF.slice(0, 25).map((s, i) => ({ to: EXT, lead: av(s[0]), title: s[0], sub: s[1], pill: SIGNIN[s[0]] ? ['bad', 'Can’t sign in'] : AWAY[s[0]] ? ['info', 'Away'] : null, first: i === 0 }))
    const add = A(EXT, 'fbtn', icon('plus', 22, 2.2), 'aria-label="Add staff" style="background:var(--tint);color:#fff;border-radius:22px"')
    return frame(dev, navFor(persona, to, { module: 'people', place: 'staff' }), `${header({ title: 'Staff', action: add })}${sum}${tb}${list(r)}<div class="more-btn">25 of ${F.staff} · Show 25 more</div>`)
  }
  const head = listHead({ title: 'Staff', desc: `· ${F.staff} people · Sunday 21 Mangsir`, actions: `${dev === 'dt' ? act(EXT, 'Export', 'download', 'neu') + act(EXT, 'Import', 'file') : ''}${act(EXT, 'Add staff', 'plus', 'pri')}` })
  const band = pulse({
    head: '<span>Year <b>2083/84</b></span><span>· 3 departments</span>',
    sections: [
      { tone: 'violet', label: 'On staff', value: F.staff, unit: 'people', bar: [[counts.Teaching, 'done'], [counts.Support, 'part'], [1, 'rest']], barLabel: 'By department', caption: `Teaching ${counts.Teaching} · Support ${counts.Support} · Leadership 1` },
      { tone: 'teal', label: 'Today', value: F.staffIn, unit: `of ${F.staff} in · ${F.away} away`, bar: [[F.staffIn, 'done'], [F.away, 'blue']], barLabel: `${F.staffIn} in, ${F.away} away`, caption: '2 on sick leave · 1 casual leave', go: ['Attendance', to('staff-attendance')] },
      { tone: 'orange', w: 1.25, label: 'To do', flags: [{ tone: 'orange', count: F.cantSignIn, label: 'Can’t sign in' }, { tone: 'gold', count: 1, label: 'Leave to decide' }, { tone: 'violet', count: 2, label: 'Documents missing' }] },
    ],
  })
  const tb = pillbar(`${spill('Search by name, role or phone')}${psel({ label: 'Department', value: 'All' })}${psel({ label: 'Sign-in', value: 'Any' })}`, `${psel({ label: 'Sort', value: 'Name' })}${vseg([['List', true], ['Cards', false]])}`)
  const chips = presets([['All', F.staff, true], ['Teaching', counts.Teaching, false], ['Support', counts.Support, false], ['Leadership', 1, false], '|', ['Can’t sign in', F.cantSignIn, false, null, true]], { showing: `Showing 1–25 of ${F.staff}` })
  const key = lkey(['<b>SIGN-IN</b>', '<span class="pill ok">Active</span>', '<span class="pill warn">Invited, not joined</span>', '<span class="pill bad">No account</span>', '<b style="margin-left:8px">TODAY</b>', '<span class="pill neu">In</span>', '<span class="pill info">Away</span>'])
  const cols = [{ label: 'Name', w: 'minmax(0,1.8fr)' }, { label: 'Department', w: 'minmax(0,.9fr)', tb: false }, { label: 'Sign-in', w: 'minmax(0,1.2fr)' }, { label: 'Today', w: 'minmax(0,1fr)' }, { label: 'Joined', w: 'minmax(0,1fr)', tb: false }]
  const rows = STAFF.slice(0, 25).map((s, i) => ({ to: EXT, cells: [nm(s[0], s[1]), `<span class="c2">${s[2]}</span>`, SIGNIN[s[0]] ? `<span class="pill ${SIGNIN[s[0]] === 'No account' ? 'bad' : 'warn'}">${SIGNIN[s[0]]}</span>` : '<span class="pill ok">Active</span>', AWAY[s[0]] ? `<span class="pill info">Away · ${AWAY[s[0]].split(' ')[0].toLowerCase()}</span>` : '<span class="pill neu">In</span>', `<span class="c2">${JOINED(i)}</span>`] }))
  const body = `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: null, rows }])}${fpager({ from: 1, to: 25, total: F.staff, pages: 3, size: 25, next: EXT })}`
  return frame(dev, navFor(persona, to, { module: 'people', place: 'staff' }), body)
}

// Pushed records reached from the lists (rows are links, L-5).
export function studentRecord(dev, to, persona = 'principal') {
  const body = `${header({ back: 'Students', backTo: to('students'), sub: 'Grade 7 B · Roll 2', title: 'Anisha Gurung', action: dev === 'dt' ? `${A(to('take'), 'btn sec', `${icon('receipt', 18, 2)}Take a payment`)}` : '' })}
<div class="${dev === 'ph' ? '' : 'cols'}"><div><div class="lh">Today</div>${list([{ title: 'Attendance', val: '<span class="t-ok" style="font-weight:600">Present</span>', first: true }, { title: 'Class teacher', val: 'Nirmala Subedi' }])}
<div class="lh">This term</div>${list([{ title: 'Attendance', val: '91%' }, { title: 'Second-term result', val: 'GPA 3.6 · published', to: null }, { title: 'Absent 3+ days in a row', val: 'No' }])}</div>
<div><div class="lh">Fees</div>${list([{ title: 'Owed', val: `<span class="t-bad" style="font-weight:600">${money(18200)}</span>`, to: to('accounts') }, { title: 'Overdue since', val: '15 Kartik · 36 days' }, { title: 'Last payment', val: `${money(9100)} · 2 Kartik` }])}
<div class="lh">Family</div>${list([{ lead: av('Ramesh Gurung'), title: 'Ramesh Gurung', sub: 'Father · 98XXXXXX12' }, { lead: av('Sita Gurung'), title: 'Sita Gurung', sub: 'Mother' }])}</div></div>`
  return frame(dev, navFor(persona, to, { module: 'academics', place: 'students', crumbs: [['Today', to('today')], ['Academics', to('academics')], ['Students', to('students')], ['Anisha Gurung']], ...(dev === 'dt' ? {} : { pushed: { backTo: to('students'), action: ['receipt', 'Take a payment', to('take')], second: ['more', null] } }) }), body)
}

export function receipt(dev, to, persona = 'accountant') {
  const body = `${header({ back: 'Payments', backTo: to('payments'), sub: 'Receipt R-2083-4411 · today 10:31', title: money(24000), action: dev === 'dt' ? `${A(null, 'btn sec', `${icon('download', 18, 2)}Print or share`)}` : '' })}
<div class="${dev === 'ph' ? '' : 'cols'}"><div>${list([{ lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Roll 5', to: to('student'), first: true }, { title: 'Paid by', val: 'Bank transfer · Nabil Bank' }, { title: 'Received by', val: 'Prakash Rana' }])}</div>
<div><div class="lh" style="${dev === 'ph' ? '' : 'margin-top:0'}">Paid against</div>${list([{ title: 'Mangsir tuition', sub: 'Invoice INV-2083-0931', amt: money(18000) }, { title: 'Transport · Mangsir', sub: 'Invoice INV-2083-0931', amt: money(6000) }])}<div class="sum" style="margin-top:10px"><span>Still owed after this</span><b style="margin-left:auto">NPR 0</b></div></div></div>`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments', crumbs: [['Today', to('today')], ['Payments', to('payments')], ['Receipt R-2083-4411']], ...(dev === 'dt' ? {} : { pushed: { backTo: to('payments'), action: ['download', 'Print or share', null] } }) }), body)
}
