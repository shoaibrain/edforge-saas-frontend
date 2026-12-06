// P-4 screens: the places and pushed screens that show the navigation grammar,
// and the account sheet / popover (Settings = You + organization-wide admin, D1).
import { A, EXT, act, av, cc, dtable, fpager, frame, header, icon, list, listHead, lkey, money, nm, pillbar, presets, psel, pulse, row, secAct, spill, toolbar, vseg, wide } from './kit.mjs'
import { F, STAFF, TEACHER_DAY, navFor, today } from './shared.mjs'

const sec = (title, body, small = '') => `<section><h2 class="sh" style="flex-wrap:wrap;row-gap:0"><span style="white-space:nowrap">${title}</span>${small ? `<small style="white-space:nowrap">${small}</small>` : ''}</h2>${body}</section>`

// ---- Classrooms (admin, Level 2 place) -------------------------------------
// 40 classes. 14 have marked today: 212 students, 198 present, 14 absent
// (the Today headline). Teachers come from the Staff list (P-2).

// [class, students, present (null = not marked), room]
const CLASSES = [
  ['Nursery A', 14, 13], ['Nursery B', 14, 14], ['LKG A', 16, null], ['LKG B', 16, null], ['UKG A', 17, null], ['UKG B', 17, null],
  ['1 A', 16, 15], ['1 B', 15, 14], ['1 C', 15, 15], ['2 A', 15, 14], ['2 B', 15, 13], ['2 C', 12, null],
  ['3 A', 18, 17], ['3 B', 17, 16], ['3 C', 17, 17], ['4 A', 18, null], ['4 B', 17, null], ['4 C', 17, null],
  ['5 A', 18, null], ['5 B', 17, null], ['5 C', 17, null], ['6 A', 16, null], ['6 B', 16, null], ['6 C', 16, null],
  ['7 A', 15, 14], ['7 B', 15, null], ['7 C', 12, 10], ['7 D', 10, null], ['8 A', 14, 13], ['8 B', 15, 13], ['8 C', 10, null], ['8 D', 9, null],
  ['9 A', 14, null], ['9 B', 14, null], ['9 C', 14, null], ['9 D', 14, null], ['10 A', 14, null], ['10 B', 14, null], ['10 C', 14, null], ['10 D', 14, null],
]
const KNOWN_CT = { 'Nursery A': 'Rita Maharjan', '1 A': 'Bimala Khadka', '1 B': 'Sarita Dhakal', '3 A': 'Puja Lama', '6 A': 'Sita Karki', '6 B': 'Dilip Rana', '6 C': 'Gopal Bista', '7 A': 'Ramesh Adhikari', '7 B': 'Nirmala Subedi', '7 D': 'Hem Raj Bhatt', '8 A': 'Bishnu Thapa', '9 A': 'Prem Ojha', '9 B': 'Kamala Shrestha', '10 A': 'Suman Karki' }
const MARKS_IN = (i) => [7, 4, 6, 3, 5, 7, 2, 6][i % 8]
function classes() {
  const pool = STAFF.filter((s) => s[2] === 'Teaching' && !Object.values(KNOWN_CT).includes(s[0])).map((s) => s[0])
  let k = 0
  return CLASSES.map(([c, n, p], i) => ({ c, n, p, grade: c.startsWith('Nursery') || c.startsWith('LKG') || c.startsWith('UKG') ? c.split(' ')[0] : `Grade ${c.split(' ')[0]}`, ct: KNOWN_CT[c] || pool[k++ % pool.length], room: i < 6 ? `Room ${i + 1}` : `Room ${i + 3}`, marks: MARKS_IN(i) }))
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
      { tone: 'blue', label: 'Attendance today', value: F.classesMarked, unit: `of ${F.classes} classrooms marked · ${F.marked} of ${F.enrolled} students`, bar: [[F.classesMarked, 'done'], [F.classes - F.classesMarked, 'rest']], barLabel: `${F.classesMarked} of ${F.classes} marked`, caption: `${F.classes - F.classesMarked} still to mark`, go: ['Attendance', EXT] },
      { tone: 'violet', label: 'Marks · Second term', value: 23, unit: `of ${F.classes} classrooms with every subject in`, bar: [[23, 'violet'], [17, 'rest']], barLabel: '23 of 40 with marks in', caption: `${F.results} results ready to publish`, go: ['Exams', to('exams')] },
      { tone: 'orange', label: 'Seats', flags: [{ tone: 'orange', count: 3, label: 'Full' }, { tone: 'gold', count: 4, label: 'Under 12 students' }], caption: 'Room capacity is set per room' },
    ],
  })
  const tb = pillbar(`${spill('Search classrooms or teachers')}${psel({ label: 'Teacher', value: 'Any' })}${psel({ label: 'Status', value: 'Active' })}`, `${psel({ label: 'Sort', value: 'Grade' })}${vseg([['By classroom', true], ['List', false]])}`)
  const gc = [...new Set(C.map((x) => x.grade))].map((g) => [g, C.filter((x) => x.grade === g).length, false])
  const chips = presets([['All', F.classes, true], ...gc], { showing: `Showing all ${F.classes} classrooms` })
  const key = lkey(['<b>TODAY</b>', '<span class="pill ok">Marked: present of enrolled</span>', '<span class="pill warn">Not marked</span>', '<b style="margin-left:8px">MARKS</b>', '<i class="sw2" style="background:var(--violet)"></i>subjects with marks in, of 7'])
  const cols = [{ label: 'Classroom', w: 'minmax(0,1fr)' }, { label: 'Class teacher', w: 'minmax(0,1.4fr)' }, { label: 'Students', w: '80px', r: true }, { label: 'Today', w: 'minmax(0,1.1fr)' }, { label: 'Marks', w: 'minmax(0,1fr)', tb: false }]
  const groups = [...new Set(C.map((x) => x.grade))].map((g) => {
    const rs = C.filter((x) => x.grade === g)
    const m = rs.filter((x) => x.p !== null).length
    return { label: g, note: `${rs.length} classrooms · ${m === rs.length ? 'all marked' : m === 0 ? 'none marked' : `${m} of ${rs.length} marked`}`, rows: rs.map((x) => ({ to: to('classroom'), cells: [nm(x.c, x.room, false), nm(x.ct, '', true), x.n, todayPill(x), `<span class="rate"><span class="bar"><i style="width:${(x.marks / 7) * 100}%;background:var(--violet)"></i></span><span class="c2">${x.marks} of 7</span></span>`] })) }
  })
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, groups)}`)
}

// ---- Class 7 B (pushed screen) ---------------------------------------------

export function classroom(dev, to) {
  const faces = ['Aarav Shrestha', 'Anisha Gurung', 'Bina Rai', 'Chiran Thapa', 'Dikshya KC']
  const stack = `<div style="display:flex;align-items:center;gap:10px;margin:2px 0 4px"><span style="display:flex">${faces.map((n, i) => `<span class="av" style="width:32px;height:32px;font-size:12px;box-shadow:0 0 0 2px var(--bg);margin-left:${i ? -4 : 0}px">${n.split(' ').map((p) => p[0]).join('')}</span>`).join('')}<span class="av" style="width:32px;height:32px;font-size:12px;box-shadow:0 0 0 2px var(--bg);margin-left:-4px">+10</span></span><span class="t-2">15 students</span></div>`
  const actions = wide(dev) ? `<span style="display:flex;gap:10px">${A(to('marks'), 'btn sec', `${icon('pencil', 18, 2.2)}Enter marks`)}${A(to('rollcall'), 'btn pri', `${icon('clip', 18, 2.2)}Take attendance`)}</span>` : ''
  const head = header({ title: 'Class 7 B', sub: 'Grade 7 · class teacher Nirmala Subedi', back: 'Classrooms', backTo: to('classes'), actions })
  const g1 = sec('Today', list([
    { lead: cc('teal', 'clip'), title: 'Attendance', sub: 'Roll call not taken yet · your class', pill: ['warn', 'Not marked'], to: to('rollcall'), first: true },
    { lead: cc('blue', 'clock'), title: 'Science period', sub: '10:45 to 11:30 · Room 12', to: to('timetable') },
    { lead: cc('violet', 'book'), title: 'Topic', sub: 'Light: shadows and reflection', to: to('topic') },
  ]))
  const g2 = sec('Class', list([
    { lead: cc('teal', 'cap'), title: 'Students', val: '15', to: to('students') },
    { lead: cc('orange', 'user'), title: 'Class teacher', val: 'Nirmala Subedi', to: to('staff-member') },
    { lead: cc('blue', 'cal'), title: 'Timetable', val: '8 periods a day', to: to('timetable') },
  ]))
  const g3 = sec('Progress', list([
    { lead: cc('violet', 'pencil'), title: 'Second-term marks', val: '4 of 7 subjects', to: to('marks') },
    { lead: cc('teal', 'userCheck'), title: 'Attendance this month', val: '93%', to: to('attendance') },
    { lead: cc('red', 'alert'), title: 'Absent 3 days or more', val: '1 student', to: to('students') },
  ]))
  const body = `${head}${stack}${dev === 'ph' ? g1 + g2 + g3 : `<div class="cols">${`<div>${g1}${g3}</div>`}<div>${g2}</div></div>`}`
  const pushed = wide(dev) ? {} : { pushed: { backTo: to('classes'), action: ['clip', 'Take attendance', to('rollcall')], second: ['pencil', to('marks')] } }
  return frame(dev, navFor('principal', to, { module: 'academics', place: 'classes', crumbs: [['Today', to('today-principal')], ['Academics', to('academics')], ['Classrooms', to('classes')], ['Class 7 B']], ...pushed }), body)
}

// ---- Account: sheet on phone and tablet, popover on desktop -------------------

export function accountGroups(to, compact) {
  const r = (ic, hue, title, sub, key) => ({ lead: cc(hue, ic, compact ? 14 : 16), title, sub: compact ? '' : sub, to: to(key) })
  return [
    ['You', [r('user', 'teal', 'Your profile', 'Name, photo, phone', 'profile'), r('globe', 'blue', 'Preferences', 'English · Bikram Sambat dates', 'preferences'), r('lock', 'violet', 'Sign-in and security', 'Password, two-step sign-in', 'security')]],
    ['This school', [r('school', 'gold', 'School profile', 'Name, address, PAN, contact', 'school'), r('userCheck', 'teal', 'Attendance policy', 'Who takes it, when it locks', 'attendance-policy'), r('sun', 'orange', 'Branding', 'Logo and colours on receipts', 'branding')]],
    ['Organization', [r('grid', 'blue', 'Workspace', 'Plan, web address', 'workspace'), r('people', 'violet', 'Organization', 'Schools in the group, admins', 'organization'), r('file', 'teal', 'Activity log', 'Who changed what', 'audit')]],
  ]
}

function groupsHtml(to, compact) {
  const gh = (t) => `<div style="font-size:13px;font-weight:600;color:var(--tx2);margin:${compact ? '12px 4px 4px' : '18px 4px 6px'}">${t}</div>`
  const rows = accountGroups(to, compact)
    .map(([t, rs]) => `${gh(t)}<div class="gl" style="background:var(--tert)">${rs.map((x) => row(x).replace('class="row"', `class="row" style="min-height:${compact ? 40 : 52}px;padding:${compact ? '4px 12px' : '8px 14px'}"`)).join('')}</div>`)
    .join('')
  const setup = `${gh('Set up in their module')}<div class="gl" style="background:var(--tert)">${[
    row({ lead: cc('teal', 'cal', compact ? 14 : 16), title: 'School year, periods, grades', val: 'Academics', to: to('academics') }),
    row({ lead: cc('gold', 'coins', compact ? 14 : 16), title: 'Fees and discounts', val: 'Finance', to: to('finance') }),
    row({ lead: cc('violet', 'shield', compact ? 14 : 16), title: 'Users & access', val: 'People', to: to('people') }),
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
  // Same day as Today's list (Upper bells, P-8); 8 B shows its marks still to enter.
  const todayRows = TEACHER_DAY.map((r, i) => ({ ...r, sub: i === 0 ? `${r.sub} · 6 marks left` : r.sub, to: r.title === 'Free period' ? null : to('classroom'), first: i === 0 }))
  const week = [
    { lead: t('Mon'), title: '5 classes', sub: '8 B, 7 B, 9 A, 10 A, 8 A', to: to('timetable') },
    { lead: t('Tue'), title: '4 classes', sub: '7 B, 9 A, 10 A, 8 A · unit test in 9 A', to: to('timetable') },
    { lead: t('Wed'), title: '5 classes', sub: '8 B, 7 B, 9 A, 10 A, 8 A', to: to('timetable') },
    { lead: t('Thu'), title: '5 classes', sub: '8 B, 7 B, 9 A, 10 A, 8 A', to: to('timetable') },
    { lead: t('Fri'), title: '3 classes', sub: 'Short day, 10:00 to 1:15 · 7 B, 9 A, 8 A', to: to('timetable') },
  ]
  const a = sec('Today', list(todayRows.map((r) => ({ ...r, chev: dev !== 'ph' }))), 'Sunday 21 Mangsir')
  const b = sec('Rest of the week', list(week.map((r) => ({ ...r, chev: dev !== 'ph' }))))
  return frame(dev, navFor('teacher', to, { place: 'classes' }), `${header({ title: 'Classrooms' })}${dev === 'ph' ? a + b : `<div class="cols w"><div>${a}</div><div>${b}</div></div>`}`)
}

// ---- Accountant: Student accounts (Level 1 place; "New: accounts") ------------
// Accounts of enrolled students: 598 (L-4). Owed NPR 1.85 crore = not due 1.52
// crore + late 32.6 lakh on 46 accounts (L-1).

const ACCOUNTS = [
  ['Manish Basnet', '9 A', 'Rajendra Basnet', 31500, 31500, 92], ['Hari Neupane', '8 A', 'Kalpana Neupane', 22400, 22400, 61], ['Anisha Gurung', '7 B', 'Dil Bahadur Gurung', 26200, 18200, 36],
  ['Suraj Gurung', '5 B', 'Kiran Gurung', 15200, 15200, 41], ['Yubraj Ghimire', '6 A', 'Sabitra Ghimire', 14800, 14800, 38], ['Jeevan Lama', '10 A', 'Pasang Lama', 20000, 12000, 33],
  ['Nischal KC', '10 A', 'Sanjay KC', 12000, 12000, 33], ['Deepa Rai', '2 B', 'Man Kumari Rai', 9600, 9600, 31], ['Rohit Shakya', '4 B', 'Bijaya Shakya', 14400, 6400, 31],
  ['Aarav Shrestha', '7 B', 'Sunil Shrestha', 24000, 0, 0], ['Bibek Thapa', '9 B', 'Ganga Thapa', 26500, 0, 0], ['Chandra Magar', '4 A', 'Tek Bahadur Magar', 16200, 0, 0],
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
  const grades = [['Grade 9', '8.2 lakh', 82], ['Grade 10', '7.4 lakh', 74], ['Grade 8', '5.1 lakh', 51], ['Grade 6', '3.9 lakh', 39]]
  const band = pulse({
    head: '<span>Student accounts at a glance</span><span>· Year <b>2083/84</b></span>',
    sections: [
      { tone: 'red', label: 'Owed now', value: `NPR ${F.owed}`, unit: `by ${F.owes} of ${F.enrolled} children`, bar: [[152, 'blue'], [12.0, 'gold'], [8.4, 'orange'], [12.2, 'red']], barLabel: `Not due ${F.notDue}, late ${F.overdue}`, caption: `Not due ${F.notDue} · 1–30 days ${F.late1} · 31–60 ${F.late31} · 60+ ${F.late60}. Previous dues ${F.prevDues} kept apart.`, go: ['Ageing report', EXT] },
      { tone: 'blue', label: 'Most late', value: undefined, caption: undefined, flags: undefined, extra: true, grades },
      { tone: 'orange', label: 'To do', flags: [{ tone: 'red', count: F.over60Acc, label: '60+ days late' }, { tone: 'violet', count: F.billedTwice, label: 'children billed twice' }, { tone: 'gold', count: F.neverPaid, label: 'owe and never paid' }], caption: 'Pick one to show those children' },
    ],
  }).replace('<span class="lb"><i style="background:var(--blue)"></i>Most late</span>', `<span class="lb"><i style="background:var(--blue)"></i>Most late</span>${grades.map(([g, v, pct]) => `<span style="display:grid;grid-template-columns:72px minmax(0,1fr) 64px;align-items:center;gap:8px;font-size:12.5px;color:var(--tx2)"><span>${g}</span><span class="bar" style="height:6px"><i style="width:${pct}%;background:var(--red)"></i></span><b style="text-align:right;color:var(--tx);font-weight:600">${v}</b></span>`).join('')}<span style="font-size:12px;color:var(--tx3)">Most late first. 9 more grades in the Grade filter.</span>`)
  const tb = pillbar(`${spill('Search a child')}${psel({ label: 'Grade', value: 'Any grade' })}`, `${psel({ label: 'Sort', value: 'Most days late' })}${vseg([['Children', true], ['Families', false]])}`)
  const chips = presets([['Owes', F.owes, true], ['Late', F.overdueAcc, false], ['Previous dues', F.prevAcc, false], ['On an agreement', F.agreementAcc, false], ['Nothing owed', F.nothingOwed, false], ['All', F.enrolled, false]], { showing: `Showing children who owe · ${F.owes}` })
  const key = lkey(['<b>OWED</b>', '<i class="sw2" style="background:var(--blue)"></i>not due', '<i class="sw2" style="background:var(--gold)"></i>1–30 days late', '<i class="sw2" style="background:var(--orange)"></i>31–60', '<i class="sw2" style="background:var(--red)"></i>60+'])
  const extra = Array.from({ length: 13 }, (_, i) => [`${['Grishma', 'Milan', 'Sneha', 'Ishan', 'Kripa', 'Sudip', 'Elina', 'Rohan', 'Barsha', 'Niraj', 'Asmita', 'Pratik', 'Riya'][i]} ${['Koirala', 'Dahal', 'Joshi', 'Pandey', 'Acharya', 'Sharma', 'Lama', 'Karki', 'Bista', 'Thapa', 'Rai', 'Shakya', 'Ojha'][i]}`, `${(i % 10) + 1} ${'ABC'[i % 3]}`, '', 12000 + i * 1300, 0, 0])
  const owes = [...ACCOUNTS, ...extra]
  const age = (a) => { const nd = a[3] - a[4]; const c = a[5] > 60 ? 'red' : a[5] > 30 ? 'orange' : 'gold'; return `<span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px"><b>${money(a[3]).slice(4)}</b><span class="bar" style="width:72px;height:5px;display:flex"><i style="width:${(nd / a[3]) * 100}%;background:var(--blue);border-radius:0"></i><i style="width:${(a[4] / a[3]) * 100}%;background:var(--${c});border-radius:0"></i></span></span>` }
  const cols = [{ label: 'Child', w: 'minmax(0,1.6fr)' }, { label: 'Owed', w: 'minmax(0,.9fr)', r: true }, { label: 'How late', w: 'minmax(0,1fr)', sort: 'desc' }, { label: 'Previous dues', w: 'minmax(0,.8fr)', r: true, tb: false }, { label: 'Paid this year', w: 'minmax(0,.9fr)', r: true, tb: false }, { label: 'Last payment', w: 'minmax(0,.9fr)' }]
  const rows = owes.map((a, i) => ({ to: to('account-detail'), cells: [nm(a[0], `Grade ${a[1]}${a[0] === 'Manish Basnet' || a[0] === 'Hari Neupane' ? ' · On an agreement, behind' : ''}`), age(a), a[4] ? `<span class="t-bad" style="font-weight:600">${a[5]} days late</span>` : '<span class="t-2">Not due yet</span>', PREV[a[0]] ? money(PREV[a[0]]).slice(4) : '<span class="t-2">—</span>', `<span class="c2">${money(18000 + ((i * 4700) % 30000)).slice(4)}</span>`, `<span class="c2">${a[0] === 'Anisha Gurung' ? '2 Kartik' : a[0] === 'Manish Basnet' ? 'Never' : LAST(i)}</span>`] }))
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: null, rows }])}${fpager({ from: 1, to: 25, total: F.owes, pages: 14, size: 25, next: to('accounts-2') })}`)
}
