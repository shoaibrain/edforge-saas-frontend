// Screens shared by P-1…P-4: Today per role, the module overviews and the two
// list boards. Each takes `to(key)` → a screen id in the calling prototype, or
// null (then the control renders without a link).
import { A, av, cc, frame, go, header, icon, list, money, row, table, toolbar } from './kit.mjs'

export const PEOPLE = {
  admin: { who: 'Rajan Bista', role: 'Organization admin', initials: 'RB', persona: 'admin' },
  principal: { who: 'Sarita Pokharel', role: 'Principal', initials: 'SP', persona: 'admin' },
  teacher: { who: 'Nirmala Subedi', role: 'Teacher', initials: 'NS', persona: 'teacher' },
  accountant: { who: 'Prakash Rana', role: 'Accountant', initials: 'PR', persona: 'accountant' },
}
// One figure per fact: every screen reads these, so Today, the overviews and
// the lists can never disagree (L-1…L-4).
export const F = {
  enrolled: 610, active: 598, marked: 212, classesMarked: 14, classes: 40, absentToday: 14,
  collectedToday: 184500, paymentsToday: 23, cashToday: 112000, bankToday: 72500,
  owed: '1.85 crore', notDue: '1.52 crore', notDueInv: 412, overdue: '32.6 lakh', overdueAcc: 46, over30: 46,
  billed: '2.40 crore', collectedYear: '55.4 lakh', paidPct: 23, monthCollected: 1842500, monthPayments: 412,
  dueWeek: '4.8 lakh', dueWeekInv: 38, staff: 24, staffIn: 21, away: 3, cantSignIn: 6, results: 2,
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
    ? { hue: 'brand', icon: 'clip', label: 'Attendance', fig: '94% <small>present</small>', cap: `573 of ${F.enrolled} students · all ${F.classes} classes marked`, btn: 'See the 37 absent', to: to('classes') }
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
      { hue: 'violet', icon: 'pencil', label: 'Marks to enter', fig: '22 <small>of 36</small>', cap: 'Second term Science · Class 8 B', btn: 'Enter marks', to: to('marks') },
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
      { lead: cc('violet', 'pencil'), title: '14 Science marks left in 8 B', to: to('marks') },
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

export function today(dev, personaKey, to, variant = '', overlay = '') {
  const persona = personaKey
  let cards = todayCards(persona, to, variant)
  // Desktop shows the cards side by side; a "Coming up" card repeats the list beside Needs you, so it is left out there.
  if (dev === 'dt') cards = cards.filter((c) => c.label !== 'Coming up').slice(0, 4)
  const cardsHtml = `<div class="cards">${cards.map((c, i) => card({ ...c, first: i === 0 })).join('')}</div>${dev !== 'dt' ? `<div class="dots">${cards.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}`
  const [lowTitle, lowRows] = lower(persona, to)
  const ny = `<section><h2 class="sh">Needs you</h2>${list(needsYou(persona, to))}</section>`
  const lo = `<section><h2 class="sh">${lowTitle}</h2>${list(lowRows)}</section>`
  const body = `${header({ title: 'Today' })}${cardsHtml}${dev === 'ph' ? ny + lo : `<div class="cols${dev === 'dt' ? ' w' : ''}">${ny}${lo}</div>`}`
  return frame(dev, navFor(personaKey, to, { module: 'today', place: 'today' }), body, overlay)
}

// ---- Lists ----------------------------------------------------------------

export const STUDENTS = [
  ['Aarav Shrestha', '7 B', 14, 96, null, 'Present'], ['Anisha Gurung', '7 B', 2, 91, 18200, 'Present'], ['Bibek Thapa', '9 B', 5, 88, null, 'Present'],
  ['Chandra Magar', '4 A', 7, 97, null, 'Present'], ['Deepa Rai', '2 B', 9, 72, 9600, 'Absent'], ['Dipesh Karki', '10 A', 11, 94, null, 'Present'],
  ['Gita Adhikari', '6 A', 8, 93, null, 'Not taken'], ['Hari Neupane', '8 A', 13, 81, 22400, 'Present'], ['Isha Pandey', '5 B', 10, 99, null, 'Present'],
  ['Jeevan Lama', '10 A', 12, 86, 12000, 'Present'], ['Kabita Tamang', '3 A', 6, 95, null, 'Present'], ['Laxmi Bhandari', '6 B', 15, 90, null, 'Not taken'],
  ['Manish Basnet', '9 A', 16, 77, 31500, 'Not taken'], ['Nabin Khadka', '1 A', 4, 98, null, 'Present'], ['Ojaswi Poudel', '7 A', 20, 92, null, 'Present'],
  ['Pramila Sharma', '8 B', 21, 89, null, 'Present'], ['Rohit Shakya', '4 B', 18, 94, 6400, 'Present'], ['Ritika Bajracharya', '5 A', 19, 96, null, 'Present'],
  ['Sagar Dahal', '10 B', 22, 83, null, 'Absent'], ['Sushma KC', '2 A', 17, 97, null, 'Present'], ['Tenzing Sherpa', '9 B', 23, 91, null, 'Present'],
  ['Usha Joshi', '3 B', 24, 95, null, 'Present'], ['Yubraj Ghimire', '6 A', 25, 88, 14800, 'Not taken'], ['Kiran Chaudhary', '8 A', 3, 93, null, 'Present'],
  ['Binod Acharya', '1 B', 1, 99, null, 'Present'],
]
const tone = (st) => (st === 'Present' ? 'ok' : st === 'Absent' ? 'bad' : 'warn')

export function studentsList(dev, to, { filtered = false, stuck = false, empty = false, overlay = '', persona = 'principal' } = {}) {
  const rows = filtered ? STUDENTS.filter((s) => s[4]) : STUDENTS
  const chips = filtered ? ['Fee overdue'] : []
  const add = dev === 'dt' ? A(to('admit'), 'btn pri', `${icon('plus', 18, 2.4)}Admit student`) : A(to('admit'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="Admit student" style="background:var(--tint);color:#fff;border-radius:22px"')
  const sum = empty
    ? `<div class="sum"><span>No students match</span></div>`
    : filtered
      ? `<div class="sum"><b>${rows.length} of ${F.active} active students</b><span>· fee overdue · ${money(rows.reduce((a, s) => a + s[4], 0))} between them</span></div>`
      : `<div class="sum"><b>${F.active} active students</b><span>· ${F.absentToday} absent today</span>${A(to('students-summary'), 'disc', `Summary ${icon('down', 16, 2.2)}`)}</div>`
  const tb = toolbar({ placeholder: 'Search students', value: empty ? 'Sujata' : '', count: filtered ? 1 : 0, chips, stuck, filterTo: to('students-filter') })
  let listHtml
  if (empty) {
    listHtml = `<div class="empty" data-row="1"><b style="font-size:17px">No students match “Sujata” with these filters</b><span class="t-2">Check the spelling, or search all students.</span>${A(to('students'), 'btn soft', 'Clear filters')}</div>`
  } else if (dev === 'dt') {
    listHtml = table(
      [{ label: 'Student', w: '2.2fr' }, { label: 'Class', w: '0.8fr' }, { label: 'Roll', w: '0.6fr' }, { label: 'Attendance this term', w: '1.2fr', r: true }, { label: 'Fees', w: '1.2fr', r: true }, { label: 'Today', w: '1fr', r: true }],
      rows.map((s) => ({ to: to('student'), cells: [`<span class="nm">${av(s[0])}<span>${s[0]}</span></span>`, `<span class="c2">${s[1]}</span>`, `<span class="c2">${s[2]}</span>`, `<span class="${s[3] < 80 ? 't-warn' : ''}">${s[3]}%</span>`, s[4] ? `<span class="t-bad" style="font-weight:600">${money(s[4])} overdue</span>` : '<span class="t-2">Paid up</span>', `<span class="pill ${tone(s[5])}">${s[5]}</span>`] })),
    )
    listHtml += `<div class="pager"><span>${filtered ? `1–${rows.length} of ${rows.length}` : `1–25 of ${F.active}`}</span><div class="pb"><span class="pbtn dis">${icon('left', 18, 2.2)}</span>${filtered ? '<span class="pbtn dis">' : A(to('students-page2'), 'pbtn', '')}${filtered ? icon('right', 18, 2.2) + '</span>' : ''}</div></div>`
    if (!filtered) listHtml = listHtml.replace(/<a class="pbtn" href="([^"]*)"><\/a>/, `<a class="pbtn" href="$1" aria-label="Next 25">${icon('right', 18, 2.2)}</a>`)
  } else {
    const r = rows.map((s, i) => ({ to: to('student'), lead: av(s[0]), title: s[0], sub: `Grade ${s[1]} · Roll ${s[2]}${dev === 'tb' ? ` · ${s[3]}% this term` : ''}`, amt: s[4] ? money(s[4]) : dev === 'tb' ? '' : '', amtCls: 't-bad', pill: s[4] && dev === 'ph' ? null : [tone(s[5]), s[5]], first: i === 0, chev: dev === 'tb' }))
    listHtml = `${list(r)}<div class="more-btn">${filtered ? `All ${rows.length} shown` : `25 of ${F.active} · Show 25 more`}</div>`
  }
  const head = header({ title: 'Students', action: add })
  const body = `${head}${sum}${tb}${listHtml}`
  return frame(dev, navFor(persona, to, { module: persona === 'teacher' ? undefined : 'academics', place: 'students' }), body, overlay)
}

export function studentsFilter(dev, to) {
  const groups = [
    ['Class', ['Nursery', '1 A', '1 B', '2 A', '2 B', '3 A', '4 A', '5 A', '6 A', '6 B', '7 A', '7 B', '8 A', '8 B', '9 A', '9 B', '10 A', '10 B'], []],
    ['Status', ['Absent today', 'Fee overdue', 'Below 80% this term', 'Joined this term'], ['Fee overdue']],
    ['Show', ['Active', 'Left or graduated'], ['Active']],
  ]
  const g = groups.map(([label, opts, on]) => `<div class="fg"><label style="font-size:15px;color:var(--tx);margin-bottom:4px">${label}</label><div class="chips" style="margin:0">${opts.map((o) => `<span class="fchip${on.includes(o) ? ' on' : ''}">${on.includes(o) ? icon('check', 16, 2.6) : ''}${o}</span>`).join('')}</div></div>`).join('')
  const foot = A(to('students-filtered'), 'btn pri', 'Show 9 results', 'style="width:100%;height:52px;border-radius:26px"')
  if (dev === 'dt') {
    const pop = `<div class="pop" style="left:auto;right:auto;top:196px;bottom:auto;margin-left:0;position:absolute;left:${232 + 40 + 420 + 10}px;width:460px" role="dialog" aria-label="Filters"><div style="display:flex;align-items:center;margin-bottom:10px"><b style="flex:1;font-size:17px">Filters</b><span class="t-tint" style="font-weight:500">Reset</span></div>${g}${foot}</div>`
    return studentsList(dev, to, { overlay: pop })
  }
  const sheet = `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Filters"><div class="grab"></div><div class="shd"><span class="l">Reset</span><span class="t">Filters</span>${A(to('students-filtered'), 'r', 'Done')}</div><div class="body">${g}</div><div style="padding-top:10px">${foot}</div></div>`
  return studentsList(dev, to, { overlay: sheet })
}

export function studentsSummary(dev, to) {
  // The band's breakdown lives one tap away, under the summary line (§7.3).
  const grades = [['Nursery to Grade 2', 182], ['Grades 3 to 5', 156], ['Grades 6 to 8', 148], ['Grades 9 and 10', 112]]
  const panel = `<div class="gl" style="margin:-4px 0 12px;padding:14px"><div class="grid4" style="${dev === 'ph' ? 'grid-template-columns:repeat(2,minmax(0,1fr))' : ''}">${grades.map(([g, n]) => `<div class="stat" style="background:var(--tert)"><span class="k">${g}</span><span class="v">${n}</span></div>`).join('')}</div><div class="sum" style="margin:10px 0 0;font-size:14px"><span>12 joined this term · 3 left · 31 with fees overdue</span></div></div>`
  return studentsList(dev, to).replace(/(<div class="sum">.*?<\/div>)/, `$1${panel}`).replace('Summary <svg', 'Summary <svg style="transform:rotate(180deg)"').replace('Summary <svg class="ic" width="16" height="16" viewBox="0 0 24 24" style="stroke-width:2.2"', 'Summary <svg class="ic" width="16" height="16" viewBox="0 0 24 24" style="stroke-width:2.2;transform:rotate(180deg)"')
}

export const PAYMENTS = [
  ['Asha Karki', '6 A', 'Cash', '11:05', 12500, 'R-2083-4412'], ['Bibek Thapa', '9 B', 'Bank', '10:31', 24000, 'R-2083-4411'], ['Chandra Magar', '4 A', 'Cash', '10:12', 8200, 'R-2083-4410'],
  ['Deepa Rai', '2 B', 'Cheque', '9:58', 15600, 'R-2083-4409'], ['Isha Pandey', '5 B', 'Cash', '9:40', 9800, 'R-2083-4408'], ['Jeevan Lama', '10 A', 'Bank', '9:22', 31000, 'R-2083-4407'],
  ['Kabita Tamang', '3 A', 'Cash', '9:05', 7600, 'R-2083-4406'], ['Nabin Khadka', '1 A', 'Cash', '8:51', 6900, 'R-2083-4405'], ['Ojaswi Poudel', '7 A', 'Bank', '8:40', 18400, 'R-2083-4404'],
  ['Pramila Sharma', '8 B', 'Cash', '8:32', 11200, 'R-2083-4403'], ['Rohit Shakya', '4 B', 'Cash', 'Yesterday', 8200, 'R-2083-4402'], ['Ritika Bajracharya', '5 A', 'Bank', 'Yesterday', 19500, 'R-2083-4401'],
  ['Sagar Dahal', '10 B', 'Cheque', 'Yesterday', 27000, 'R-2083-4400'], ['Sushma KC', '2 A', 'Cash', 'Yesterday', 7400, 'R-2083-4399'], ['Tenzing Sherpa', '9 B', 'Cash', 'Yesterday', 16800, 'R-2083-4398'],
]

export function paymentsList(dev, to, { summaryOpen = false, overlay = '', persona = 'accountant', filtered = false } = {}) {
  const rows = filtered ? PAYMENTS.filter((p) => p[2] === 'Cash') : PAYMENTS
  const take = dev === 'dt' ? A(to('take'), 'btn pri', `${icon('plus', 18, 2.4)}Take a payment`) : A(to('take'), 'btn pri sm', `${icon('plus', 16, 2.4)}Take payment`, 'style="margin-bottom:2px"')
  const sum = filtered
    ? `<div class="sum"><b>${money(rows.slice(0, 7).reduce((a, p) => a + p[4], 0) + 0)} in cash today</b><span>· 7 payments</span></div>`
    : `<div class="sum"><b>Mangsir: ${money(F.monthCollected)}</b><span>· ${F.monthPayments} payments</span>${A(to(summaryOpen ? 'payments' : 'payments-summary'), 'disc', `Summary ${icon(summaryOpen ? 'up' : 'down', 16, 2.2)}`)}</div>`
  const panel = summaryOpen
    ? `<div class="gl" style="margin:-4px 0 12px;padding:14px">${dev === 'ph'
      ? `<div>${[['Cash', 1124500, 301], ['Bank', 612000, 98], ['Cheque', 106000, 13]].map(([k, v, n], i) => `<div style="display:flex;align-items:baseline;gap:8px;padding:8px 2px;${i ? 'border-top:1px solid var(--hair)' : ''}"><b style="font-size:15px">${k}</b><span style="font-size:13px;color:var(--tx2)">${n} payments</span><b style="margin-left:auto;font-size:15px">${money(v)}</b></div>`).join('')}</div>`
      : `<div class="grid3">${[['Cash', 1124500, 301], ['Bank', 612000, 98], ['Cheque', 106000, 13]].map(([k, v, n]) => `<div class="stat" style="background:var(--tert)"><span class="k">${k}</span><span class="v" style="font-size:22px">${money(v)}</span><span class="d">${n} payments</span></div>`).join('')}</div>`}
<div style="display:flex;align-items:flex-end;gap:4px;height:64px;margin-top:14px" role="img" aria-label="Collected each school day in Mangsir">${[3, 5, 4, 8, 6, 7, 2, 9, 6, 5, 7, 4, 6, 8, 5, 3, 7, 6, 9, 4, 5].map((h, i) => `<span style="flex:1;height:${h * 7}px;border-radius:3px;background:${i === 20 ? 'var(--tint)' : 'var(--gold-s)'}"></span>`).join('')}</div><div class="sum" style="margin:6px 0 0;font-size:13px"><span>1 Mangsir</span><span style="margin-left:auto">Today, 21 Mangsir</span></div></div>`
    : ''
  const tb = toolbar({ placeholder: 'Search payments', count: filtered ? 1 : 0, chips: filtered ? ['Cash'] : [], filterTo: to('payments-filter') })
  let listHtml
  if (dev === 'dt') {
    listHtml = table(
      [{ label: 'Paid by', w: '2fr' }, { label: 'Class', w: '0.7fr' }, { label: 'Receipt', w: '1.2fr' }, { label: 'Method', w: '0.8fr' }, { label: 'When', w: '1fr' }, { label: 'Amount', w: '1.1fr', r: true }],
      rows.map((p) => ({ to: to('receipt'), cells: [`<span class="nm">${av(p[0])}<span>${p[0]}</span></span>`, `<span class="c2">${p[1]}</span>`, `<span class="c2">${p[5]}</span>`, p[2], `<span class="c2">${p[3] === 'Yesterday' ? '20 Mangsir' : 'Today ' + p[3]}</span>`, `<b>${money(p[4])}</b>`] })),
    )
    listHtml += `<div class="pager"><span>1–${rows.length > 15 ? 25 : rows.length} of ${filtered ? rows.length : F.monthPayments}</span><div class="pb"><span class="pbtn dis">${icon('left', 18, 2.2)}</span><span class="pbtn">${icon('right', 18, 2.2)}</span></div></div>`
  } else {
    const groups = [['Today · Sun 21 Mangsir', rows.filter((p) => p[3] !== 'Yesterday')], ['Fri 20 Mangsir', rows.filter((p) => p[3] === 'Yesterday')]]
    listHtml = groups
      .filter(([, g]) => g.length)
      .map(([h, g], gi) => `<div class="lh">${h}</div>${list(g.map((p, i) => ({ to: to('receipt'), lead: av(p[0]), title: p[0], sub: `Grade ${p[1]} · ${p[2]}${p[3] !== 'Yesterday' ? ' · ' + p[3] : ''}${dev === 'tb' ? ' · ' + p[5] : ''}`, amt: money(p[4]), first: gi === 0 && i === 0, chev: dev === 'tb' })))}`)
      .join('')
    listHtml += `<div class="more-btn">25 of ${F.monthPayments} · Show 25 more</div>`
  }
  const body = `${header({ title: 'Payments', action: take })}${sum}${panel}${tb}${listHtml}`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments' }), body, overlay)
}

export function paymentsFilter(dev, to, persona) {
  const groups = [['Method', ['Cash', 'Bank', 'Cheque'], ['Cash']], ['Day', ['Today', 'Yesterday', 'This week', 'Mangsir', 'Pick dates…'], ['Today']], ['Class', ['Nursery to 2', '3 to 5', '6 to 8', '9 and 10'], []]]
  const g = groups.map(([label, opts, on]) => `<div class="fg"><label style="font-size:15px;color:var(--tx);margin-bottom:4px">${label}</label><div class="chips" style="margin:0">${opts.map((o) => `<span class="fchip${on.includes(o) ? ' on' : ''}">${on.includes(o) ? icon('check', 16, 2.6) : ''}${o}</span>`).join('')}</div></div>`).join('')
  const foot = A(to('payments-filtered'), 'btn pri', 'Show 7 results', 'style="width:100%;height:52px;border-radius:26px"')
  if (dev === 'dt') return paymentsList(dev, to, { persona, overlay: `<div class="pop" style="top:196px;bottom:auto;left:${232 + 40 + 420 + 10}px;width:440px" role="dialog" aria-label="Filters"><div style="display:flex;align-items:center;margin-bottom:10px"><b style="flex:1;font-size:17px">Filters</b><span class="t-tint" style="font-weight:500">Reset</span></div>${g}${foot}</div>` })
  return paymentsList(dev, to, { persona, overlay: `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Filters"><div class="grab"></div><div class="shd"><span class="l">Reset</span><span class="t">Filters</span>${A(to('payments-filtered'), 'r', 'Done')}</div><div class="body">${g}</div><div style="padding-top:10px">${foot}</div></div>` })
}

// Pushed records reached from the lists (rows are links, L-5).
export function studentRecord(dev, to, persona = 'principal') {
  const body = `${header({ back: 'Students', backTo: to('students'), sub: 'Grade 7 B · Roll 2', title: 'Anisha Gurung', action: dev === 'dt' ? `${A(to('take'), 'btn sec', `${icon('receipt', 18, 2)}Take a payment`)}` : '' })}
<div class="${dev === 'ph' ? '' : 'cols'}"><div><div class="lh">Today</div>${list([{ title: 'Attendance', val: '<span class="t-ok" style="font-weight:600">Present</span>', first: true }, { title: 'Class teacher', val: 'Nirmala Subedi' }])}
<div class="lh">This term</div>${list([{ title: 'Attendance', val: '91%' }, { title: 'Second-term result', val: 'GPA 3.6 · published', to: null }, { title: 'Absent 3+ days in a row', val: 'No' }])}</div>
<div><div class="lh">Fees</div>${list([{ title: 'Owed', val: `<span class="t-bad" style="font-weight:600">${money(18200)}</span>`, to: to('accounts') }, { title: 'Overdue since', val: '15 Kartik · 36 days' }, { title: 'Last payment', val: `${money(9100)} · 2 Kartik` }])}
<div class="lh">Family</div>${list([{ lead: av('Ramesh Gurung'), title: 'Ramesh Gurung', sub: 'Father · 98XXXXXX12' }, { lead: av('Sita Gurung'), title: 'Sita Gurung', sub: 'Mother' }])}</div></div>`
  return frame(dev, navFor(persona, to, { module: 'academics', place: 'students', ...(dev === 'dt' ? {} : { pushed: { backTo: to('students'), action: ['receipt', 'Take a payment', to('take')], second: ['more', null] } }) }), body)
}

export function receipt(dev, to, persona = 'accountant') {
  const body = `${header({ back: 'Payments', backTo: to('payments'), sub: 'Receipt R-2083-4411 · today 10:31', title: money(24000), action: dev === 'dt' ? `${A(null, 'btn sec', `${icon('download', 18, 2)}Print or share`)}` : '' })}
<div class="${dev === 'ph' ? '' : 'cols'}"><div>${list([{ lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 B · Roll 5', to: to('student'), first: true }, { title: 'Paid by', val: 'Bank transfer · Nabil Bank' }, { title: 'Received by', val: 'Prakash Rana' }])}</div>
<div><div class="lh" style="${dev === 'ph' ? '' : 'margin-top:0'}">Paid against</div>${list([{ title: 'Mangsir tuition', sub: 'Invoice INV-2083-0931', amt: money(18000) }, { title: 'Transport · Mangsir', sub: 'Invoice INV-2083-0931', amt: money(6000) }])}<div class="sum" style="margin-top:10px"><span>Still owed after this</span><b style="margin-left:auto">NPR 0</b></div></div></div>`
  return frame(dev, navFor(persona, to, { module: persona === 'accountant' ? undefined : 'finance', place: 'payments', ...(dev === 'dt' ? {} : { pushed: { backTo: to('payments'), action: ['download', 'Print or share', null] } }) }), body)
}
