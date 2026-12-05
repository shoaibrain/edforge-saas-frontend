// P-4 screens: the places and pushed screens that show the navigation grammar,
// and the account sheet / popover (Settings = You + organization-wide admin, D1).
import { A, av, cc, frame, header, icon, list, money, row, table, toolbar } from './kit.mjs'
import { F, navFor, today } from './shared.mjs'

const sec = (title, body, small = '') => `<section><h2 class="sh" style="flex-wrap:wrap;row-gap:0"><span style="white-space:nowrap">${title}</span>${small ? `<small style="white-space:nowrap">${small}</small>` : ''}</h2>${body}</section>`

// ---- Classes (admin, Level 2 place) -----------------------------------------

const NOT_MARKED = [
  ['6 A', 'Sita Karki', 16], ['6 B', 'Dilip Rana', 15], ['6 C', 'Gopal Bista', 14], ['7 B', 'Nirmala Subedi', 15], ['7 D', 'Hem Raj Bhatt', 14],
  ['9 A', 'Prem Ojha', 16], ['9 B', 'Kamala Shrestha', 15], ['10 A', 'Suman Karki', 15],
]
const MARKED = [
  ['Nursery A', 'Rita Maharjan', 14, 13], ['1 A', 'Bimala Khadka', 16, 16], ['1 B', 'Sarita Dhakal', 15, 14], ['3 A', 'Puja Lama', 15, 15],
  ['7 A', 'Ramesh Adhikari', 15, 15], ['8 A', 'Bishnu Thapa', 16, 15],
]

export function classesList(dev, to) {
  const sum = `<div class="sum"><b>${F.classes} classes</b><span>· ${F.classesMarked} marked today · ${F.classes - F.classesMarked} not yet</span></div>`
  const tb = toolbar({ placeholder: 'Search classes', filterTo: null })
  let body
  if (dev === 'dt') {
    const cols = [{ label: 'Class', w: '1fr' }, { label: 'Class teacher', w: '1.6fr' }, { label: 'Students', w: '0.8fr', r: true }, { label: 'Today', w: '1.2fr', r: true }]
    body =
      sec('Not marked yet', table(cols, NOT_MARKED.map((c) => ({ to: to('classroom'), cells: [`<b>${c[0]}</b>`, `<span class="c2">${c[1]}</span>`, c[2], '<span class="pill warn">Not taken</span>'] }))), `${F.classes - F.classesMarked} classes`) +
      sec('Marked today', table(cols, MARKED.map((c) => ({ to: to('classroom'), cells: [`<b>${c[0]}</b>`, `<span class="c2">${c[1]}</span>`, c[2], `<span class="pill ok">${c[3]} present</span>`] }))).replace('data-row="1"', ''), `${F.classesMarked} classes`)
  } else {
    const r1 = NOT_MARKED.map((c, i) => ({ to: to('classroom'), title: c[0], sub: `Class teacher ${c[1]} · ${c[2]} students`, pill: ['warn', 'Not taken'], first: i === 0, chev: dev === 'tb' }))
    const r2 = MARKED.map((c) => ({ to: to('classroom'), title: c[0], sub: `Class teacher ${c[1]} · ${c[2]} students`, pill: ['ok', `${c[3]} present`], chev: dev === 'tb' }))
    body = sec('Not marked yet', list(r1), `${F.classes - F.classesMarked} classes`) + sec('Marked today', list(r2), `${F.classesMarked} classes`)
  }
  return frame(dev, navFor('principal', to, { module: 'academics', place: 'classes' }), `${header({ title: 'Classes' })}${sum}${tb}${body}`)
}

// ---- Class 7 B (pushed screen) ---------------------------------------------

export function classroom(dev, to) {
  const faces = ['Aarav Shrestha', 'Anisha Gurung', 'Bina Rai', 'Chiran Thapa', 'Dikshya KC']
  const stack = `<div style="display:flex;align-items:center;gap:10px;margin:2px 0 4px"><span style="display:flex">${faces.map((n, i) => `<span class="av" style="width:32px;height:32px;font-size:12px;box-shadow:0 0 0 2px var(--bg);margin-left:${i ? -4 : 0}px">${n.split(' ').map((p) => p[0]).join('')}</span>`).join('')}<span class="av" style="width:32px;height:32px;font-size:12px;box-shadow:0 0 0 2px var(--bg);margin-left:-4px">+10</span></span><span class="t-2">15 students</span></div>`
  const actions = dev === 'dt' ? `<span style="display:flex;gap:10px">${A(to('marks'), 'btn sec', `${icon('pencil', 18, 2.2)}Enter marks`)}${A(to('rollcall'), 'btn pri', `${icon('clip', 18, 2.2)}Take attendance`)}</span>` : ''
  const head = header({ title: 'Class 7 B', sub: 'Grade 7 · class teacher Nirmala Subedi', back: 'Classes', backTo: to('classes'), actions })
  const g1 = sec('Today', list([
    { lead: cc('teal', 'clip'), title: 'Attendance', sub: 'Not taken yet', pill: ['warn', 'Not taken'], to: to('rollcall'), first: true },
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
  const pushed = dev === 'dt' ? {} : { pushed: { backTo: to('classes'), action: ['clip', 'Take attendance', to('rollcall')], second: ['pencil', to('marks')] } }
  return frame(dev, navFor('principal', to, { module: 'academics', place: 'classes', ...pushed }), body)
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
    row({ lead: cc('violet', 'shield', compact ? 14 : 16), title: 'Users and access', val: 'People', to: to('people') }),
  ].map((h) => h.replace('class="row"', `class="row" style="min-height:${compact ? 40 : 52}px;padding:${compact ? '4px 12px' : '8px 14px'}"`)).join('')}</div>`
  return rows + setup
}

export function account(dev, to, { schoolRow = '', navExtra = {} } = {}) {
  const me = `<div style="display:flex;align-items:center;gap:12px"><span class="me" style="width:44px;height:44px;border-radius:50%;background:var(--tsoft);color:var(--tink);display:grid;place-items:center;font-weight:700">RB</span><span style="display:flex;flex-direction:column;line-height:1.3"><b style="font-size:17px">Rajan Bista</b><small class="t-2" style="font-size:13px">Organization admin · Suryodaya Secondary School</small></span></div>`
  const signout = `<div class="gl" style="background:var(--tert);margin-top:14px">${A(to('signout'), 'row', `<span class="rt"><b style="color:var(--bad-fg)">Sign out</b></span>`, 'style="min-height:44px;justify-content:center"')}</div>`
  if (dev === 'dt') {
    const pop = `<div class="pop" role="dialog" aria-label="Your account" style="left:244px;bottom:14px;width:360px;max-height:772px;overflow:auto">${me}${schoolRow}${groupsHtml(to, true)}${signout}</div>`
    return today(dev, 'admin', to, '', pop, navExtra).replace('class="acc"', 'class="acc on"')
  }
  const sheet = `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="Your account" style="max-height:90%"><div class="grab"></div><div class="shd"><span class="l"></span><span class="t">Account</span>${A(to('today-admin'), 'r', 'Done')}</div><div class="body">${me}${schoolRow}${groupsHtml(to, false)}${signout}</div></div>`
  return today(dev, 'admin', to, '', sheet, navExtra)
}

// ---- Teacher: Classes (Level 1 place) ---------------------------------------

export function teacherClasses(dev, to) {
  const t = (time) => `<span class="val" style="width:52px;font-weight:600;color:var(--tx)">${time}</span>`
  const todayRows = [
    { lead: t('9:45'), title: 'Class 8 B · Science', sub: 'Room 12 · 6 marks left', pill: ['ok', 'Taken'], to: to('classroom'), first: true },
    { lead: t('10:45'), title: 'Class 7 B · Science', sub: 'Room 12 · you are class teacher', pill: ['warn', 'Not taken'], to: to('classroom') },
    { lead: t('12:15'), title: 'Class 9 A · Science', sub: 'Lab 2', to: to('classroom') },
    { lead: t('2:10'), title: 'Class 10 A · Science', sub: 'Lab 2', to: to('classroom') },
    { lead: t('3:00'), title: 'Class 8 A · Science', sub: 'Room 12', to: to('classroom') },
  ]
  const week = [
    { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">Mon</span>', title: '5 classes', sub: '8 B, 7 B, 9 A, 10 A, 8 A', to: to('timetable') },
    { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">Tue</span>', title: '4 classes', sub: '7 B, 9 A, 10 A, 8 A · unit test in 9 A', to: to('timetable') },
    { lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">Wed</span>', title: '5 classes', sub: '8 B, 7 B, 9 A, 10 A, 8 A', to: to('timetable') },
  ]
  const a = sec('Today', list(todayRows.map((r) => ({ ...r, chev: dev !== 'ph' }))), 'Sunday 21 Mangsir')
  const b = sec('Rest of the week', list(week.map((r) => ({ ...r, chev: dev !== 'ph' }))))
  return frame(dev, navFor('teacher', to, { place: 'classes' }), `${header({ title: 'Classes' })}${dev === 'ph' ? a + b : `<div class="cols w"><div>${a}</div><div>${b}</div></div>`}`)
}

// ---- Accountant: Accounts (Level 1 place; "New: accounts") -------------------

const ACCOUNTS = [
  ['Manish Basnet', '9 A', 'Rajendra Basnet', 31500, 31500, 92], ['Hari Neupane', '8 A', 'Kalpana Neupane', 22400, 22400, 61], ['Anisha Gurung', '7 B', 'Dil Bahadur Gurung', 26200, 18200, 47],
  ['Yubraj Ghimire', '6 A', 'Sabitra Ghimire', 14800, 14800, 38], ['Jeevan Lama', '10 A', 'Pasang Lama', 20000, 12000, 33], ['Deepa Rai', '2 B', 'Man Kumari Rai', 9600, 9600, 31],
  ['Rohit Shakya', '4 B', 'Bijaya Shakya', 14400, 6400, 12], ['Aarav Shrestha', '7 B', 'Sunil Shrestha', 24000, 0, 0], ['Bibek Thapa', '9 B', 'Ganga Thapa', 26500, 0, 0],
  ['Chandra Magar', '4 A', 'Tek Bahadur Magar', 16200, 0, 0],
]

export function accountsList(dev, to) {
  const sum = `<div class="sum"><b>${F.enrolled} accounts of enrolled students</b><span>· ${F.overdueAcc} overdue, NPR ${F.overdue}</span></div>`
  const tb = toolbar({ placeholder: 'Search accounts', filterTo: to('accounts-filter') })
  let body
  if (dev === 'dt') {
    body = table(
      [{ label: 'Student', w: '1.8fr' }, { label: 'Class', w: '0.6fr' }, { label: 'Guardian', w: '1.5fr' }, { label: 'Owed', w: '1fr', r: true }, { label: 'Overdue', w: '1.4fr', r: true }],
      ACCOUNTS.map((a) => ({ to: to('account-detail'), cells: [`<span class="nm">${av(a[0])}<span>${a[0]}</span></span>`, `<span class="c2">${a[1]}</span>`, `<span class="c2">${a[2]}</span>`, money(a[3]), a[4] ? `<span class="t-bad" style="font-weight:600">${money(a[4])} · ${a[5]} days</span>` : '<span class="t-2">Not due</span>'] })),
    ) + `<div class="pager"><span>1–25 of ${F.enrolled}</span><div class="pb"><span class="pbtn dis">${icon('left', 18, 2.2)}</span>${A(to('accounts-2'), 'pbtn', icon('right', 18, 2.2), 'aria-label="Next 25"')}</div></div>`
  } else {
    body = list(ACCOUNTS.map((a, i) => ({ to: to('account-detail'), lead: av(a[0]), title: a[0], sub: `Grade ${a[1]} · ${a[4] ? `${a[5]} days · owes ${money(a[3]).slice(4)}` : 'not due yet'}${dev === 'tb' ? ` · ${a[2]}` : ''}`, amt: a[4] ? `${money(a[4])}${dev === 'tb' ? ' overdue' : ''}` : money(a[3]), amtCls: a[4] ? 't-bad' : '', first: i === 0, chev: dev === 'tb' }))) + `<div class="more-btn">25 of ${F.enrolled} · Show 25 more</div>`
  }
  const head = header({ title: 'Accounts', action: dev === 'dt' ? A(to('take'), 'btn pri', `${icon('receipt', 18, 2.2)}Take a payment`) : '' })
  return frame(dev, navFor('accountant', to, { place: 'accounts' }), `${head}${sum}${tb}${body}`)
}
