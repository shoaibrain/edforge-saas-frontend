// P-4 screens: the places and pushed screens that show the navigation grammar,
// and the account sheet / popover (Settings = You + organization-wide admin, D1).
import { A, EXT, act, av, cc, dtable, fpager, frame, header, icon, list, listHead, lkey, money, nm, oband, opanel, pillbar, presets, psel, pulse, row, secAct, spill, toolbar, vseg, wide } from './kit.mjs'
import { F, STAFF, TEACHER_DAY, navFor, today } from './shared.mjs'

const lakhOf = (s) => parseFloat(s) * (s.includes('crore') ? 100 : 1)
const sec = (title, body, small = '') => `<section><h2 class="sh" style="flex-wrap:wrap;row-gap:0"><span style="white-space:nowrap">${title}</span>${small ? `<small style="white-space:nowrap">${small}</small>` : ''}</h2>${body}</section>`

// ---- Classrooms (admin, Level 2 place) -------------------------------------
// 10 classrooms, one per grade. 4 have marked today: 113 students, 108 present,
// 5 absent (the Today headline, "113 of 272 marked"). Teachers come from Staff (P-2).

// [classroom, students, present (null = not marked)]
const CLASSES = [
  ['Grade 1 A', 30, 29], ['Grade 2 A', 29, null], ['Grade 3 A', 28, 27], ['Grade 4 A', 28, 27], ['Grade 5 A', 27, 25],
  ['Grade 6 A', 27, null], ['Grade 7 A', 26, null], ['Grade 8 A', 26, null], ['Grade 9 A', 26, null], ['Grade 10 A', 25, null],
]
const KNOWN_CT = { 'Grade 1 A': 'Bimala Khadka', 'Grade 2 A': 'Sarita Dhakal', 'Grade 3 A': 'Puja Lama', 'Grade 4 A': 'Rita Maharjan', 'Grade 5 A': 'Ramesh Adhikari', 'Grade 6 A': 'Sita Karki', 'Grade 7 A': 'Nirmala Subedi', 'Grade 8 A': 'Bishnu Thapa', 'Grade 9 A': 'Prem Ojha', 'Grade 10 A': 'Suman Karki' }
const MARKS_IN = (i) => [7, 4, 6, 3, 5, 7, 2, 6][i % 8]
function classes() {
  const pool = STAFF.filter((s) => s[2] === 'Teaching' && !Object.values(KNOWN_CT).includes(s[0])).map((s) => s[0])
  let k = 0
  return CLASSES.map(([c, n, p], i) => ({ c, n, p, grade: c.replace(/ A$/, ''), ct: KNOWN_CT[c] || pool[k++ % pool.length], room: `Room ${i + 6}`, marks: MARKS_IN(i) }))
}
const todayPill = (x) => (x.p === null ? '<span class="pill warn">Not marked</span>' : `<span class="pill ok">${x.p} of ${x.n} present</span>`)

export function classesList(dev, to) {
  const C = classes()
  const nav = navFor('principal', to, { module: 'academics', place: 'classes' })
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>${F.classes} classrooms</b><span>· ${F.classesMarked} marked today · ${F.classes - F.classesMarked} not yet</span></div>`
    const tb = toolbar({ placeholder: 'Search classrooms', filterTo: EXT })
    const nm1 = C.filter((x) => x.p === null), m1 = C.filter((x) => x.p !== null)
    const r1 = nm1.map((x, i) => ({ to: to('classroom'), title: x.c, sub: `${x.ct} · ${x.n} students`, pill: ['warn', 'Not marked'], first: i === 0 }))
    const r2 = m1.map((x) => ({ to: to('classroom'), title: x.c, sub: `${x.ct} · ${x.n} students`, pill: ['ok', `${x.p} present`] }))
    return frame(dev, nav, `${header({ title: 'Classrooms' })}${sum}${tb}${sec('Not marked yet', list(r1), `${nm1.length} classrooms`)}${sec('Marked today', list(r2), `${m1.length} classrooms`)}`)
  }
  const head = listHead({ title: 'Classrooms', desc: `· ${F.classes} classrooms · Sunday 21 Mangsir`, actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu') + act(EXT, 'Timetable', 'cal'))}${act(EXT, 'Add classroom', 'plus', 'pri')}` })
  const band = pulse({
    head: '<span>Year <b>2083/84</b></span><span>· Second term</span>',
    sections: [
      { tone: 'blue', label: 'Attendance today', value: F.classesMarked, unit: `of ${F.classes} classrooms taken · ${F.marked} of ${F.enrolled} marked`, bar: [[F.classesMarked, 'done'], [F.classes - F.classesMarked, 'rest']], barLabel: `${F.classesMarked} of ${F.classes} marked`, caption: `${F.classes - F.classesMarked} still to mark`, go: ['Attendance', EXT] },
      { tone: 'violet', label: 'Marks · Second term', value: 6, unit: `of ${F.classes} classrooms with every subject in`, bar: [[6, 'violet'], [4, 'rest']], barLabel: `6 of ${F.classes} with marks in`, caption: `${F.results} exams ready to publish`, go: ['Exams', to('exams')] },
      { tone: 'orange', label: 'Seats', flags: [{ tone: 'orange', count: 1, label: 'Full' }], caption: 'Room capacity is set per room' },
    ],
  })
  const tb = pillbar(`${spill('Search classrooms or teachers')}${psel({ label: 'Teacher', value: 'Any' })}${psel({ label: 'Status', value: 'Active' })}`, `${psel({ label: 'Sort', value: 'Grade' })}${vseg([['By classroom', true], ['List', false]])}`)
  const chips = presets([['All', F.classes, true], ['Not marked', F.classes - F.classesMarked, false], ['Marked today', F.classesMarked, false]], { showing: `Showing all ${F.classes} classrooms` })
  const key = lkey(['<b>TODAY</b>', '<span class="pill ok">Marked: present of enrolled</span>', '<span class="pill warn">Not marked</span>', '<b style="margin-left:8px">MARKS</b>', '<i class="sw2" style="background:var(--violet)"></i>subjects with marks in, of 7'])
  const cols = [{ label: 'Classroom', w: 'minmax(0,1fr)' }, { label: 'Class teacher', w: 'minmax(0,1.4fr)' }, { label: 'Students', w: '80px', r: true }, { label: 'Today', w: 'minmax(0,1.1fr)' }, { label: 'Marks', w: 'minmax(0,1fr)', tb: false }]
  // One classroom per grade, so no grade group rows (each row already says its grade).
  const groups = [{ label: null, rows: C.map((x) => ({ to: to('classroom'), cells: [nm(x.c, x.room, false), nm(x.ct, '', true), x.n, todayPill(x), `<span class="rate"><span class="bar"><i style="width:${(x.marks / 7) * 100}%;background:var(--violet)"></i></span><span class="c2">${x.marks} of 7</span></span>`] })) }]
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, groups)}`)
}

// ---- Grade 7 A (pushed screen) ---------------------------------------------

export function classroom(dev, to) {
  // One title rule (L-16): the classroom's name is the title everywhere (page, back links, breadcrumb, roll call);
  // the grade and the class teacher are the subtitle. Production's dark hero banner is dropped: the classroom opens
  // on the same band as every overview (owner's T shape), so no screen has a one-off hero.
  const faces = ['Aarav Shrestha', 'Anisha Gurung', 'Bina Rai', 'Chiran Thapa', 'Dikshya KC', 'Ishan Maharjan', 'Jyoti Basnet']
  const crowd = `<div style="display:flex;align-items:center;gap:10px"><span style="display:flex">${faces.map((x, i) => `<span class="av" style="width:32px;height:32px;font-size:12px;box-shadow:0 0 0 2px var(--card);margin-left:${i ? -4 : 0}px">${x.split(' ').map((q) => q[0]).join('')}</span>`).join('')}<span class="av" style="width:32px;height:32px;font-size:12px;box-shadow:0 0 0 2px var(--card);margin-left:-4px">+19</span></span><span class="t-2" style="font-size:13px">26 students · Room 12 · 8 periods a day</span></div>`
  const actions = wide(dev) ? `<span style="display:flex;gap:10px">${A(to('marks'), 'btn sec', `${icon('pencil', 18, 2.2)}Enter marks`)}${A(to('rollcall'), 'btn pri', `${icon('clip', 18, 2.2)}Take attendance`)}</span>` : ''
  const head = header({ title: 'Grade 7 A', sub: 'Grade 7 · class teacher Nirmala Subedi', back: 'Classrooms', backTo: to('classes'), actions })
  const summary = oband({
    head: '<span><b>Today</b></span><span>· Sunday 21 Mangsir</span><span>· Science 10:30 to 11:15 · Light: shadows and reflection</span>',
    strip: crowd,
    sections: [
      { tone: 'gold', label: 'Attendance today', value: 'Not marked', caption: 'due by 11:00 · taken by the class teacher', go: ['Take attendance', to('rollcall')] },
      { tone: 'teal', label: 'This month', value: '93%', unit: 'present', caption: '2 students below 90% this term', go: ['See them', to('students')] },
      { tone: 'violet', label: 'Second-term marks', value: 4, unit: 'of 7 subjects', caption: 'Science 20 of 26 entered', go: ['Enter marks', to('marks')] },
      { tone: 'red', label: 'Absent 3+ days', value: 1, unit: 'student', caption: 'in a row, this week', go: ['See who', to('students')] },
    ],
  })
  // L-18: one heading per section. The page title is the classroom; sections are "Students" and "Timetable", never a second "Progress".
  const studs = opanel('Students', list([
    { lead: av('Aarav Shrestha'), title: 'Aarav Shrestha', sub: 'Roll 1 · 96% this term', to: to('students'), first: true },
    { lead: av('Anisha Gurung'), title: 'Anisha Gurung', sub: 'Roll 2 · 88% this term', pill: ['warn', 'Below 90%'], to: to('students') },
    { lead: av('Bina Rai'), title: 'Bina Rai', sub: 'Roll 3 · 94% this term', to: to('students') },
  ]), '26 · first 3 by roll', A(to('students'), 'more', 'All 26 →'))
  const tt = opanel('Timetable', list([
    { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">9:45</span>', title: 'Nepali', sub: 'Period 1 · Sita Karki', first: true },
    { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">10:30</span>', title: 'Science', sub: 'Period 2 · Nirmala Subedi · Room 12' },
    { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">11:15</span>', title: 'Maths', sub: 'Period 3 · Bishnu Thapa' },
  ]), 'today · Upper bell set')
  const body = `${head}<div class="ov">${summary}<div class="duo">${studs}${tt}</div></div>`
  const pushed = wide(dev) ? {} : { pushed: { backTo: to('classes'), action: ['clip', 'Take attendance', to('rollcall')], second: ['pencil', to('marks')] } }
  return frame(dev, navFor('principal', to, { module: 'academics', place: 'classes', crumbs: [['Today', to('today-principal')], ['Academics', to('academics')], ['Classrooms', to('classes')], ['Grade 7 A']], ...pushed }), body)
}

// ---- Account: sheet on phone and tablet, popover on desktop -------------------

export function accountGroups(to, compact) {
  const r = (ic, hue, title, sub, key) => ({ lead: cc(hue, ic, compact ? 14 : 16), title, sub: compact ? '' : sub, to: to(key) })
  return [
    ['You', [r('user', 'teal', 'Your profile', 'Name, photo, phone', 'profile'), r('globe', 'blue', 'Preferences', 'English · Bikram Sambat dates', 'preferences'), r('lock', 'violet', 'Sign-in and security', 'Password, two-step sign-in', 'security')]],
    ['This school', [r('school', 'gold', 'School profile', 'Name, codes, place', 'school'), r('userCheck', 'teal', 'Attendance policy', 'Who takes it, when it locks', 'attendance-policy'), r('sun', 'orange', 'Branding', 'Logo and colours on receipts', 'branding')]],
    ['Organization', [r('globe', 'blue', 'Workspace', 'NPR · Nepal time', 'workspace'), r('grid', 'violet', 'Organization', '3 schools in 3 districts', 'organization'), r('shield', 'teal', 'Users & access', `${F.staff + 6} people with an account`, 'access'), r('key', 'gold', 'Roles & permissions', '6 roles', 'roles'), r('file', 'orange', 'Activity log', 'Who changed what', 'audit')]],
  ]
}

function groupsHtml(to, compact) {
  const gh = (t) => `<div style="font-size:13px;font-weight:600;color:var(--tx2);margin:${compact ? '12px 4px 4px' : '18px 4px 6px'}">${t}</div>`
  const rows = accountGroups(to, compact)
    .map(([t, rs]) => `${gh(t)}<div class="gl" style="background:var(--tert)">${rs.map((x) => row(x).replace('class="row"', `class="row" style="min-height:${compact ? 40 : 52}px;padding:${compact ? '4px 12px' : '8px 14px'}"`)).join('')}</div>`)
    .join('')
  const setup = `${gh('Set up in their module')}<div class="gl" style="background:var(--tert)">${[
    row({ lead: cc('teal', 'cal', compact ? 14 : 16), title: 'School year, periods, grades, rooms', val: 'Academics', to: to('academics') }),
    row({ lead: cc('gold', 'coins', compact ? 14 : 16), title: 'Fee structures, discount rules', val: 'Finance', to: to('finance') }),
  ].map((h) => h.replace('class="row"', `class="row" style="min-height:${compact ? 40 : 52}px;padding:${compact ? '4px 12px' : '8px 14px'}"`)).join('')}</div>`
  return rows + setup
}

export function account(dev, to, { schoolRow = '', navExtra = {} } = {}) {
  const me = `<div style="display:flex;align-items:center;gap:12px"><span class="me" style="width:44px;height:44px;border-radius:50%;background:var(--tsoft);color:var(--tink);display:grid;place-items:center;font-weight:700">RB</span><span style="display:flex;flex-direction:column;line-height:1.3"><b style="font-size:17px">Rajan Bista</b><small class="t-2" style="font-size:13px">Organization admin · Suryodaya Secondary School</small></span></div>`
  const signout = `<div class="gl" style="background:var(--tert);margin-top:14px">${A(to('signout'), 'row', `<span class="rt"><b style="color:var(--bad-fg)">Sign out</b></span>`, 'style="min-height:44px;justify-content:center"')}</div>`
  if (wide(dev)) {
    const pop = `<div class="pop" role="dialog" aria-label="Your account" style="left:auto;right:12px;top:60px;bottom:auto;width:360px;max-height:calc(100% - 76px);display:flex;flex-direction:column;overflow:hidden"><div style="flex:1;min-height:0;overflow:auto">${me}${schoolRow}${groupsHtml(to, true)}</div>${signout.replace('margin-top:14px', 'margin-top:10px;flex:none')}</div>`
    return today(dev, 'admin', to, '', pop, { ...navExtra, accountOpen: true })
  }
  const sheet = `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Your account" style="max-height:90%"><div class="grab"></div><div class="shd"><span class="l"></span><span class="t">Account</span>${A(to('today-admin'), 'r', 'Done')}</div><div class="body">${me}${schoolRow}${groupsHtml(to, false)}${signout}</div></div>`
  return today(dev, 'admin', to, '', sheet, navExtra)
}

// ---- Teacher: Classes (Level 1 place) ---------------------------------------

export function teacherClasses(dev, to) {
  const t = (time) => `<span class="val" style="width:52px;font-weight:600;color:var(--tx)">${time}</span>`
  // Same day as Today's list (Upper bells, P-8); 8 A shows its marks still to enter.
  const todayRows = TEACHER_DAY.map((r, i) => ({ ...r, sub: i === 0 ? `${r.sub} · 6 marks left` : r.sub, to: r.title === 'Free period' ? null : to('classroom'), first: i === 0 }))
  const week = [
    { lead: t('Mon'), title: '5 periods', sub: 'Grades 8, 7, 9, 10 and 6', to: to('timetable') },
    { lead: t('Tue'), title: '4 periods', sub: 'Grades 7, 9, 10 and 6 · unit test in 9 A', to: to('timetable') },
    { lead: t('Wed'), title: '5 periods', sub: 'Grades 8, 7, 9, 10 and 6', to: to('timetable') },
    { lead: t('Thu'), title: '5 periods', sub: 'Grades 8, 7, 9, 10 and 6', to: to('timetable') },
    { lead: t('Fri'), title: '3 periods', sub: 'Short day, 10:00 to 1:15 · Grades 7, 9 and 6', to: to('timetable') },
  ]
  const a = sec('Today', list(todayRows.map((r) => ({ ...r, chev: dev !== 'ph' }))), 'Sunday 21 Mangsir')
  const b = sec('Rest of the week', list(week.map((r) => ({ ...r, chev: dev !== 'ph' }))))
  return frame(dev, navFor('teacher', to, { place: 'classes' }), `${header({ title: 'Classrooms' })}${dev === 'ph' ? a + b : `<div class="cols w"><div>${a}</div><div>${b}</div></div>`}`)
}

// ---- Accountant: Student accounts (Level 1 place; "New: accounts") ------------
// Accounts of enrolled students: 272 (L-15). Owed NPR 2.00 crore = not due 1.69
// crore + late 31.4 lakh on 64 accounts (L-1); previous dues 1.9 lakh kept apart.

const ACCOUNTS = [
  ['Manish Basnet', '9 A', 'Rajendra Basnet', 31500, 31500, 92], ['Hari Neupane', '8 A', 'Kalpana Neupane', 22400, 22400, 61], ['Anisha Gurung', '7 A', 'Dil Bahadur Gurung', 26200, 18200, 36],
  ['Suraj Gurung', '5 A', 'Kiran Gurung', 15200, 15200, 41], ['Yubraj Ghimire', '6 A', 'Sabitra Ghimire', 14800, 14800, 38], ['Jeevan Lama', '10 A', 'Pasang Lama', 20000, 12000, 33],
  ['Nischal KC', '10 A', 'Sanjay KC', 12000, 12000, 33], ['Deepa Rai', '2 A', 'Man Kumari Rai', 9600, 9600, 31], ['Rohit Shakya', '4 A', 'Bijaya Shakya', 14400, 6400, 31],
  ['Aarav Shrestha', '7 A', 'Sunil Shrestha', 24000, 0, 0], ['Bibek Thapa', '9 A', 'Ganga Thapa', 26500, 0, 0], ['Chandra Magar', '4 A', 'Tek Bahadur Magar', 16200, 0, 0],
]

// The live page (finance accounts-list): band Owed now (ages) / Most late / To do;
// chips Owes · Late · Previous dues · On an agreement · Nothing owed · All;
// columns Child, Owed, How late, Previous dues, Paid this year, Last payment.
const LAST = (i) => `${(i * 3) % 20 + 1} ${i % 2 ? 'Kartik' : 'Ashwin'}`
const PREV = { 'Hari Neupane': 8400, 'Suraj Gurung': 3200 }
export function accountsList(dev, to) {
  const nav = navFor('accountant', to, { place: 'accounts' })
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>NPR ${F.owed} owed by ${F.owes} students</b><span>· ${F.overdueAcc} late</span></div>`
    const tb = toolbar({ placeholder: 'Search a child', filterTo: to('accounts-filter') })
    const body = list(ACCOUNTS.map((a, i) => ({ to: to('account-detail'), lead: av(a[0]), title: a[0], sub: `Grade ${a[1]} · ${a[4] ? `${a[5]} days late` : 'not due yet'}`, amt: `<span style="display:flex;flex-direction:column;align-items:flex-end;line-height:1.25"><b>Owes ${money(a[3]).slice(4)}</b>${a[4] ? `<small class="t-bad" style="font-weight:600">${money(a[4]).slice(4)} late</small>` : ''}</span>`, first: i === 0 }))) + `<div class="more-btn">25 of ${F.owes} · Show 25 more</div>`
    return frame(dev, nav, `${header({ title: 'Student accounts' })}${sum}${tb}${body}`)
  }
  const head = listHead({ title: 'Student accounts', desc: `· every child’s account · today, 21 Mangsir`, actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu') + act(EXT, 'Send reminders', 'bell'))}${act(to('take'), 'Take a payment', 'plus', 'pri')}` })
  const grades = [['Grade 9', '6.8 lakh', 68], ['Grade 10', '6.1 lakh', 61], ['Grade 8', '4.4 lakh', 44], ['Grade 6', '3.3 lakh', 33]]
  const band = pulse({
    head: '<span>Student accounts at a glance</span><span>· Year <b>2083/84</b></span>',
    sections: [
      { tone: 'red', label: 'Owed now', value: `NPR ${F.owed}`, unit: `by ${F.owes} of ${F.enrolled} children`, bar: [[lakhOf(F.notDue), 'blue'], [lakhOf(F.late1), 'gold'], [lakhOf(F.late31), 'orange'], [lakhOf(F.late60), 'red']], barLabel: `Not due ${F.notDue}, late ${F.overdue}`, caption: `Not due ${F.notDue} · 1–30 days ${F.late1} · 31–60 ${F.late31} · 60+ ${F.late60}. Previous dues ${F.prevDues} kept apart.`, go: ['Ageing report', EXT] },
      { tone: 'blue', label: 'Most late', value: undefined, caption: undefined, flags: undefined, extra: true, grades },
      { tone: 'orange', label: 'To fix', flags: [{ tone: 'red', count: F.over60Acc, label: '60+ days late' }, { tone: 'violet', count: F.billedTwice, label: 'children billed twice' }, { tone: 'gold', count: F.neverPaid, label: 'owe and never paid' }], caption: 'Pick one to show those children' },
    ],
  }).replace('<span class="lb"><i style="background:var(--blue)"></i>Most late</span>', `<span class="lb"><i style="background:var(--blue)"></i>Most late</span>${grades.map(([g, v, pct]) => `<span style="display:grid;grid-template-columns:72px minmax(0,1fr) 64px;align-items:center;gap:8px;font-size:12.5px;color:var(--tx2)"><span>${g}</span><span class="bar" style="height:6px"><i style="width:${pct}%;background:var(--red)"></i></span><b style="text-align:right;color:var(--tx);font-weight:600">${v}</b></span>`).join('')}<span style="font-size:12px;color:var(--tx3)">Most late first. 6 more grades in the Grade filter.</span>`)
  const tb = pillbar(`${spill('Search a child')}${psel({ label: 'Grade', value: 'Any grade' })}`, `${psel({ label: 'Sort', value: 'Most days late' })}${vseg([['Children', true], ['Families', false]])}`)
  const chips = presets([['Owes', F.owes, true], ['Late', F.overdueAcc, false], ['Previous dues', F.prevAcc, false], ['On an agreement', F.agreementAcc, false], ['Nothing owed', F.nothingOwed, false], ['All', F.enrolled, false]], { showing: `Showing children who owe · ${F.owes}` })
  const key = lkey(['<b>OWED</b>', '<i class="sw2" style="background:var(--blue)"></i>not due', '<i class="sw2" style="background:var(--gold)"></i>1–30 days late', '<i class="sw2" style="background:var(--orange)"></i>31–60', '<i class="sw2" style="background:var(--red)"></i>60+'])
  const extra = Array.from({ length: 13 }, (_, i) => [`${['Grishma', 'Milan', 'Sneha', 'Ishan', 'Kripa', 'Sudip', 'Elina', 'Rohan', 'Barsha', 'Niraj', 'Asmita', 'Pratik', 'Riya'][i]} ${['Koirala', 'Dahal', 'Joshi', 'Pandey', 'Acharya', 'Sharma', 'Lama', 'Karki', 'Bista', 'Thapa', 'Rai', 'Shakya', 'Ojha'][i]}`, `${(i % 10) + 1} A`, '', 12000 + i * 1300, 0, 0])
  const owes = [...ACCOUNTS, ...extra]
  const age = (a) => { const nd = a[3] - a[4]; const c = a[5] > 60 ? 'red' : a[5] > 30 ? 'orange' : 'gold'; return `<span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><b>${money(a[3]).slice(4)}</b><span class="bar" style="width:72px;height:5px;display:flex"><i style="width:${(nd / a[3]) * 100}%;background:var(--blue);border-radius:0"></i><i style="width:${(a[4] / a[3]) * 100}%;background:var(--${c});border-radius:0"></i></span></span>` }
  const cols = [{ label: 'Child', w: 'minmax(0,1.6fr)' }, { label: 'Owed', w: 'minmax(0,.9fr)', r: true }, { label: 'How late', w: 'minmax(0,1fr)', sort: 'desc' }, { label: 'Previous dues', w: 'minmax(0,.8fr)', r: true, tb: false }, { label: 'Paid this year', w: 'minmax(0,.9fr)', r: true, tb: false }, { label: 'Last payment', w: 'minmax(0,.9fr)' }]
  const rows = owes.map((a, i) => ({ to: to('account-detail'), cells: [nm(a[0], `Grade ${a[1]}${a[0] === 'Manish Basnet' || a[0] === 'Hari Neupane' ? ' · On an agreement, behind' : ''}`), age(a), a[4] ? `<span class="t-bad" style="font-weight:600">${a[5]} days late</span>` : '<span class="t-2">Not due yet</span>', PREV[a[0]] ? money(PREV[a[0]]).slice(4) : '<span class="t-2">—</span>', `<span class="c2">${money(18000 + ((i * 4700) % 30000)).slice(4)}</span>`, `<span class="c2">${a[0] === 'Anisha Gurung' ? '2 Kartik' : a[0] === 'Manish Basnet' ? 'Never' : LAST(i)}</span>`] }))
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: null, rows }])}${fpager({ from: 1, to: 25, total: F.owes, pages: 10, size: 25, next: to('accounts-2') })}`)
}

// ---- Settings pages (P-4, round 4, D1) -------------------------------------
const setNav = (to, place, crumb) => navFor('admin', to, { module: 'settings', place, links: { ...navFor('admin', to).links, 'settings.School profile': to('settings-school'), 'settings.Users & access': to('settings-access') }, crumbs: [['Today', to('today-admin')], ['Settings', to('account-admin')], [crumb]], pushed: { backTo: to('account-admin') } })
const kv = (k, v, sub = '', go = null) => row({ title: k, sub, val: v, to: go })

// /settings/school without its dashboard (L-24): no Students / Staff / Classes tiles (they showed "—"),
// no school-year strip. School year is a link to its one home, the planner under Academics (P-8).
export function settingsSchool(dev, to) {
  const id = `<section class="pband ovb" data-row="1"><div class="bh"><b>Suryodaya Secondary School</b><span>· Open</span></div><div class="bx" style="grid-template-columns:auto 1fr;align-items:center;gap:16px"><span style="width:56px;height:56px;border-radius:16px;background:var(--gold-s);color:var(--gold-i);display:grid;place-items:center;font-weight:700;font-size:20px">SS</span><span style="display:flex;flex-direction:column;gap:2px"><b style="font-size:17px">Private school · Lalitpur Metropolitan City, Lalitpur</b><span class="t-2" style="font-size:13px">School code SSS-031 · PAN 301245678 · PABSON member</span></span></div></section>`
  const g = (title, rows) => `<div class="lh">${title}</div>${list(rows)}`
  const body = `${header({ title: 'School profile', sub: 'Applies to Suryodaya Secondary, the school picked at the top', back: dev === 'ph' ? 'Settings' : null, backTo: to('account-admin') })}<div class="ov">${id}
${g('About the school', [{ title: 'Name, codes, place and contact', val: 'Complete', to: EXT, first: true }, { title: 'Attendance rules', sub: 'How attendance is taken and counted', val: 'Once a day', to: EXT }, { title: 'Branding', sub: 'Logo and colours on receipts and report cards', to: EXT }, { title: 'Change history', sub: 'Who changed this school’s settings', to: EXT }])}
${g('Set up in Academics', [{ lead: cc('teal', 'cal', 16), title: 'School year', sub: '2083 · Term 3 of 4 · opens the year planner', val: 'Academics ›', to: to('year') }, { lead: cc('violet', 'grid', 16), title: 'Grades and classes', sub: `10 grades · ${F.classes} classrooms`, val: 'Academics ›', to: EXT }, { lead: cc('gold', 'school', 16), title: 'Rooms', sub: '16 rooms', val: 'Academics ›', to: EXT }])}
<p class="t-2" style="font-size:13px;margin:0">Students, staff and classroom counts live on their own pages, so this page no longer shows them.</p></div>`
  return frame(dev, setNav(to, 'School profile', 'School profile'), body)
}

// Users & access, moved from People to Settings › Organization (D1). Columns as production:
// Person, School roles, Account, Last sign-in. Names come from the staff list; no emails.
export function settingsAccess(dev, to) {
  const n = F.staff + 6
  const roles = (x) => (x[2] === 'Teaching' ? 'Teacher' : x[1].includes('Accountant') ? 'Accountant' : x[1].includes('Principal') ? 'Principal' : 'Staff')
  const SIGN = { 'Hem Raj Bhatt': ['warn', 'Invite expired', 'Never signed in'], 'Prem Ojha': ['warn', 'Invited', 'Never signed in'], 'Ram Bahadur Tamang': ['bad', 'No account', '—'] }
  const people = STAFF.slice(0, 25)
  if (dev === 'ph') {
    const r = people.map((x, i) => ({ to: EXT, lead: av(x[0]), title: x[0], sub: `Suryodaya · ${roles(x)}`, pill: SIGN[x[0]] ? [SIGN[x[0]][0], SIGN[x[0]][1]] : null, first: i === 0 }))
    return frame(dev, setNav(to, 'Users & access', 'Users & access'), `${header({ title: 'Users & access', back: 'Settings', backTo: to('account-admin') })}<div class="sum"><b>${n} people with an account</b><span>· ${F.cantSignIn} can’t sign in</span></div>${toolbar({ placeholder: 'Search staff', filterTo: EXT })}${list(r)}<div class="more-btn">25 of ${n} · Show 6 more</div>`)
  }
  const head = listHead({ title: 'Users & access', desc: `· everyone with an EdForge account in this organization`, actions: act(EXT, 'Invite a person', 'plus', 'pri') })
  const band = pulse({
    head: `<span>${n} people with an account</span><span>· 3 schools</span>`,
    sections: [
      { tone: 'teal', label: 'People', value: n, unit: 'with an account', bar: [[n - 3, 'done'], [2, 'part'], [1, 'rest']], barLabel: `${n - 3} active, 2 invited, 1 no account`, caption: `${n - 3} active · 2 invited · 1 no account` },
      { tone: 'blue', label: 'Signed in, last 30 days', value: n - 5, unit: `of ${n}`, caption: 'Latest: Rajan Bista, 21 Mangsir 2083, 9:57' },
      { tone: 'orange', w: 1.2, label: 'To fix', flags: [{ tone: 'orange', count: F.cantSignIn, label: 'Can’t sign in' }, { tone: 'gold', count: 1, label: 'Invite expired' }], caption: 'Pick one to see who' },
    ],
  })
  const tb = pillbar(`${spill('Search staff')}${psel({ label: 'Account', value: 'All' })}${psel({ label: 'Role', value: 'All' })}${psel({ label: 'School', value: 'All' })}`, vseg([['List', true], ['Cards', false]]))
  const cols = [{ label: 'Person', w: 'minmax(0,1.6fr)' }, { label: 'School roles', w: 'minmax(0,1.5fr)', tb: false }, { label: 'Account', w: 'minmax(0,1fr)' }, { label: 'Last sign-in', w: 'minmax(0,1fr)' }]
  const rank = (x) => (SIGN[x[0]] ? 0 : 1)
  const rows = [...people].sort((a, b) => rank(a) - rank(b)).map((x, i) => ({ to: EXT, cells: [nm(x[0], x[1]), `<span class="pill neu">Suryodaya · ${roles(x)}</span>`, SIGN[x[0]] ? `<span class="pill ${SIGN[x[0]][0]}">${SIGN[x[0]][1]}</span>` : '<span class="pill ok">Active</span>', `<span class="c2">${SIGN[x[0]] ? SIGN[x[0]][2] : `${20 - (i % 9)} Mangsir 2083`}</span>`] }))
  return frame(dev, setNav(to, 'Users & access', 'Users & access'), `${head}${band}${tb}${dtable(dev, cols, [{ label: null, rows }])}${fpager({ from: 1, to: 25, total: n, size: 25 })}`)
}

// The trim (S1), drawn as the brief asks: today's sidebars (10 / 8 / 5) beside the trimmed ones.
export function sidebarsCompare(dev, to) {
  const T = (label, fate = '', note = '') => `<li class="${fate}"><span>${label}</span>${note ? `<em>${note}</em>` : ''}</li>`
  const G = (g) => `<li class="g">${g}</li>`
  const col = (title, n, items) => `<div class="sbc"><div class="sbh"><b>${title}</b><span>${n}</span></div><ul>${items.join('')}</ul></div>`
  const today = [
    col('Academics today', '10 entries', [T('Overview'), T('Students'), T('Classrooms'), T('Curriculum', 'out', 'link in the header'), T('Exams'), T('Calendar'), G('Setup'), T('School year & terms', 'mv', 'the planner, P-8'), T('Periods and bells'), T('Grades and classes'), T('Rooms and department', 'mv', 'renamed Rooms')]),
    col('Finance today', '8 entries', [T('Overview'), G('Billing'), T('Invoices'), T('Student Accounts', 'mv', 'Student accounts'), T('Payments'), T('Agreements', 'out', 'link from Accounts'), T('Credit Notes', 'out', 'link from Invoices'), G('Configuration'), T('Fee Structures'), T('Discount Rules')]),
    col('People today', '5 entries', [T('Overview'), T('Staff'), T('Leave'), G('Access'), T('Users & access', 'out', 'Settings › Organization'), T('Roles & permissions', 'out', 'Settings › Organization')]),
  ]
  const after = [
    col('Academics after S1', '5 + 4 setup', [T('Overview'), T('Students'), T('Classrooms'), T('Exams'), T('Calendar'), G('Setup'), T('School year'), T('Periods and bells'), T('Grades and classes'), T('Rooms')]),
    col('Finance after S1', '4 + 2 setup', [T('Overview'), T('Invoices'), T('Student accounts'), T('Payments'), G('Setup'), T('Fee structures'), T('Discount rules')]),
    col('People after S1', '3', [T('Overview'), T('Staff'), T('Leave')]),
  ]
  const body = `${header({ title: 'Sidebars: today and after the trim', sub: 'S1 · links, not places: Curriculum, Agreements, Credit notes, Repeats' })}
<div class="sbx"><div class="sbr" data-row="1"><div class="lh" style="margin:0 0 8px">Today in production</div><div class="sbg">${today.join('')}</div></div>
<div class="sbr"><div class="lh" style="margin:0 0 8px">Proposed</div><div class="sbg on">${after.join('')}</div></div></div>
<div class="lkey" style="margin-top:12px"><span><i class="sw2" style="background:var(--red)"></i>leaves the sidebar, reached as a link</span><span><i class="sw2" style="background:var(--gold)"></i>stays, renamed or re-pointed</span><span class="end">Killed routes (Teachers, Analytics, Report card, People › Attendance) appear nowhere</span></div>`
  return frame(dev, { persona: 'admin', role: 'Organization admin', links: {}, badges: {}, module: 'academics', place: 'overview', crumbs: [['Today'], ['Academics'], ['Sidebars, before and after S1']] }, body)
}
