// Module overviews (P-3) and the pages that become links from them (Q3).
// Every figure comes from F in shared.mjs, so an overview, Today and the
// lists show the same number for the same fact (L-1…L-4).
import { A, EXT, hint, act, av, cc, dtable, frame, header, icon, list, listHead, lkey, money, nm, oband as band, opanel as panel, pillbar, presets, psel, pulse, secAct, spill, toolbar, vseg, wide } from './kit.mjs'
import { BIG, F, GRADES, METHODS, MONTHS, MONTH_LAKH, STAFF, navFor, roomStrip } from './shared.mjs'

// ---- Academics -------------------------------------------------------------

const lrow = (label, items) => `<div class="lrow"><span class="lh2">${label}</span>${items.map((x) => (x === '|' ? '<span class="sep"></span>' : A(x.to, '', `${cc(x.hue, x.icon, 13).replace('style="', 'style="width:22px;height:22px;border-radius:7px;')}${x.t}${x.n !== undefined ? ` <em>${x.n}</em>` : ''}`))).join('')}</div>`

export function academicsOverview(dev, to, { persona = 'principal', navExtra = {}, back, backTo, sub, scale = false } = {}) {
  // Curriculum is a link in the header, not a sidebar place or a tile (S1).
  const links = A(to('curriculum'), 'btn sec sm', `${icon('book', 16, 2.2)}Curriculum`)
  const summary = band({
    head: '<span><b>Today</b></span><span>· Sunday 21 Mangsir</span><span>· 10 classrooms, Grade 1 A to 10 A</span>',
    strip: roomStrip(GRADES, to),
    sections: [
      { tone: 'teal', label: 'Attendance', value: F.marked, unit: `of ${F.enrolled} marked`, bar: [[F.marked, 'done'], [F.enrolled - F.marked, 'rest']], barLabel: `${F.marked} of ${F.enrolled} marked`, caption: `${F.classesMarked} of ${F.classes} classrooms taken · ${F.absentToday} absent` },
      { tone: 'red', label: 'At risk', value: F.low, unit: 'students', caption: 'below 90% this term', go: ['See them', to('students-filtered') ?? to('students')] },
      { tone: 'violet', label: 'Exams', value: F.results, unit: 'ready to publish', caption: `Grades 9 and 10 · ${F.cards} report cards`, go: ['Review', to('exams')] },
      { tone: 'blue', label: 'Students', value: F.active, unit: 'active', caption: '12 joined this term · 3 pending', go: ['Open', to('students')] },
    ],
  })
  if (scale) {
    const t = BIG.filter((r) => r[2] !== null), N = BIG.reduce((a, r) => a + r[1], 0), M = t.reduce((a, r) => a + r[1], 0), P = t.reduce((a, r) => a + r[2], 0)
    const grp = new Set(BIG.map((r) => r[3])).size
    const big = band({
      head: `<span><b>Today</b></span><span>· Sunday 21 Mangsir</span><span>· ${BIG.length} classrooms in ${grp} grade groups</span>`,
      strip: roomStrip(BIG, to),
      sections: [
        { tone: 'teal', label: 'Attendance', value: M.toLocaleString('en-IN'), unit: `of ${N.toLocaleString('en-IN')} marked`, bar: [[M, 'done'], [N - M, 'rest']], barLabel: `${M} of ${N} marked`, caption: `${t.length} of ${BIG.length} classrooms taken · ${M - P} absent` },
        { tone: 'gold', label: 'Not marked', value: BIG.length - t.length, unit: 'classrooms', caption: 'the outlined squares, grade by grade', go: ['List them', to('classes')] },
        { tone: 'red', label: '3 or more absent', value: t.filter((r) => r[1] - r[2] >= 3).length, unit: 'classrooms', caption: 'the squares with a red foot', go: ['See them', to('classes')] },
        { tone: 'blue', label: 'Students', value: N.toLocaleString('en-IN'), unit: 'active', go: ['Open', to('students')] },
      ],
    })
    const body = `${header({ title: 'Academics', action: links, quiet: wide(dev) })}<div class="ov">${big}</div>`
    return frame(dev, navFor(persona, to, { module: 'academics', place: 'overview', ...navExtra }), body)
  }
  const coming = panel('Coming up', `<div class="tline" style="--n:4">${[
    ['22 Mangsir', 'Parent–teacher meeting', 'All grades · 1:00 to 4:00'],
    ['30 Mangsir', 'Poush fees due', `${F.poushInv} invoices`],
    ['11 Poush', 'Third-term exams', 'Grades 1 to 10 · to 17 Poush'],
    ['24 Poush', 'Winter break', 'Until 10 Magh'],
  ].map(([d, t, x]) => A(to('calendar'), '', `<span class="d">${d}</span><b>${t}</b>${x}`)).join('')}</div>`, 'from the calendar', A(to('calendar'), 'more', 'Calendar →'))
  const setup = lrow('Set up', [
    { hue: 'teal', icon: 'cal', t: 'School year', n: '2083 open', to: to('year') },
    { hue: 'blue', icon: 'clock', t: 'Periods and bells', n: '3 bell sets', to: to('periods') },
    { hue: 'violet', icon: 'board', t: 'Grades and classes', n: `10 · ${F.classes}`, to: to('grades') },
    { hue: 'gold', icon: 'school', t: 'Rooms', n: '16', to: to('rooms') },
  ])
  const body = `${header({ title: 'Academics', back, backTo, sub, action: links, quiet: wide(dev) && !back })}<div class="ov">${summary}${coming}${setup}</div>`
  return frame(dev, navFor(persona, to, { module: 'academics', place: 'overview', ...navExtra }), body)
}

// ---- Finance ---------------------------------------------------------------

export function financeOverview(dev, to) {
  const L = (s) => parseFloat(s) * (s.includes('crore') ? 100 : 1)
  const col = L(F.collectedYear), nd = L(F.notDue), l1 = L(F.late1), l2 = L(F.late31), l3 = L(F.late60), late = L(F.overdue)
  // One strip for the year's billing (L-1): collected | not due | late 1–30 · 31–60 · 60+. Owed is the bracket
  // over not due + late; previous dues sit outside the strip, named apart.
  const strip = `<div class="mb" role="img" aria-label="Billed this year NPR ${F.billed}: collected ${F.collectedYear}, not due ${F.notDue}, late ${F.overdue}">
<div class="brk"><span style="flex:${col}"></span><span class="on" style="flex:${nd + late}">Owed NPR ${F.owed}</span></div>
<div class="bar3"><i style="flex:${col};background:var(--teal)"></i><i style="flex:${nd};background:var(--blue-s);box-shadow:inset 0 0 0 1.5px var(--blue)"></i><i style="flex:${l1};background:var(--gold)"></i><i style="flex:${l2};background:var(--orange)"></i><i style="flex:${l3};background:var(--red)"></i></div>
<div class="brk"><span style="flex:${col}">Collected ${F.collectedYear} · ${F.paidPct}%</span><span style="flex:${nd}">Not due yet ${F.notDue}</span><span class="bad" style="flex:${late}">Late ${F.overdue}</span></div></div>`
  const legend = `<div class="lg">${dev !== 'dt' ? `<span><i style="background:var(--teal)"></i>Collected <b>${F.collectedYear}</b></span><span><i style="background:var(--blue-s);box-shadow:inset 0 0 0 1.5px var(--blue)"></i>Not due <b>${F.notDue}</b></span>` : ''}<span><i style="background:var(--gold)"></i>Late 1–30 days <b>${F.late1}</b></span><span><i style="background:var(--orange)"></i>31–60 <b>${F.late31}</b></span><span><i style="background:var(--red)"></i>60+ <b>${F.late60}</b></span><span class="pd">Previous dues, kept apart: <b>NPR ${F.prevDues}</b> on ${F.prevAcc} accounts</span></div>`
  const search = A(to('take'), 'search', `${icon('search', 18, 2)}${hint('Find a student to take a payment')}`, 'style="max-width:none"')
  const summary = band({
    head: `<span>Billed this year <b>NPR ${F.billed}</b></span><span>· 2083/84 · owed = this year’s open invoices = not due + late</span>`,
    strip: strip + legend,
    sections: [
      { tone: 'red', label: 'Late', value: F.overdueAcc, unit: 'accounts', caption: `NPR ${F.overdue} · ${F.over60Acc} over 60 days`, go: ['See them', to('accounts')] },
      { tone: 'gold', label: 'Paid twice?', value: 2, unit: 'payments', caption: 'same child, amount and day', go: ['Check', to('payments')] },
      { tone: 'orange', label: 'Never paid', value: F.neverPaid, unit: 'children', caption: 'owe this year, paid nothing', go: ['See who', to('accounts')] },
      { tone: 'violet', label: 'Billed twice', value: F.billedTwice, unit: 'children', caption: 'a fee appears twice', go: ['Review', to('repeats')] },
    ],
  })
  const max = Math.max(...MONTH_LAKH)
  const months = panel(`Collected NPR ${F.collectedYear}`, `<div class="mcol" role="img" aria-label="Collected each month, lakh">${MONTHS.map((m, i) => (i < 8 ? A(i === 7 ? to('payments') : EXT, i === 7 ? 'on' : '', `<i style="height:${Math.round((MONTH_LAKH[i] / max) * 72)}px" title="${m}: NPR ${MONTH_LAKH[i]} lakh"></i>${m.slice(0, 3)}`) : `<span class="fut"><i></i>${m.slice(0, 3)}</span>`)).join('')}</div>`, `this year · Mangsir ${money(F.monthCollected)} from ${F.monthPayments} payments`, A(to('payments'), 'more', 'Payments →'))
  const today = panel(`Today ${money(F.collectedToday)}`, list([
    { lead: av('Asha Karki'), title: 'Asha Karki', sub: 'Grade 6 A · Cash · 11:05', amt: money(12500), to: to('receipt') },
    { lead: av('Bibek Thapa'), title: 'Bibek Thapa', sub: 'Grade 9 A · Bank · 10:31', amt: money(24000), to: to('receipt') },
    { lead: av('Chandra Magar'), title: 'Chandra Magar', sub: 'Grade 4 A · Cash · 10:12', amt: money(8200), to: to('receipt') },
  ]), `${F.paymentsToday} payments · cash ${money(F.cashToday).slice(4)} · bank ${money(F.bankToday).slice(4)}`, A(to('payments'), 'more', 'See all →'))
  // Agreements, Credit notes and Fees billed twice are links here, not sidebar places (S1).
  const more = `<div style="display:grid;gap:10px">${lrow('Also in Finance', [
    { hue: 'teal', icon: 'cal', t: 'Agreements', n: F.agreementAcc, to: to('agreements') },
    { hue: 'orange', icon: 'receipt', t: 'Credit notes', n: 2, to: to('credit-notes') },
    { hue: 'violet', icon: 'copy', t: 'Fees billed twice', n: F.billedTwice, to: to('repeats') },
  ])}${lrow('Set up', [
    { hue: 'gold', icon: 'coins', t: 'Fee structures', n: 'Grades 1 to 10', to: to('fees') },
    { hue: 'blue', icon: 'sliders', t: 'Discount rules', n: 6, to: to('discounts') },
  ])}</div>`
  const body = `${header({ title: 'Finance', quiet: wide(dev) })}<div class="ov">${search}${summary}<div class="duo">${months}${today}</div>${more}</div>`
  return frame(dev, navFor('admin', to, { module: 'finance', place: 'overview' }), body)
}

// ---- People ----------------------------------------------------------------

export function peopleOverview(dev, to) {
  const KEY = ['Hem Raj Bhatt', 'Prem Ojha', 'Ram Bahadur Tamang'], AWAYN = ['Prem Ojha', 'Durga Kunwar']
  const ini = (n) => n.split(' ').map((p) => p[0]).slice(0, 2).join('')
  const crowd = `<div class="crowd" aria-label="Everyone on staff today">${STAFF.map(([n, r]) => `<span class="${AWAYN.includes(n) ? 'away' : ''}${KEY.includes(n) ? ' key' : ''}" title="${n} · ${r}${AWAYN.includes(n) ? ' · away' : ''}${KEY.includes(n) ? ' · can’t sign in' : ''}">${ini(n)}</span>`).join('')}</div>
<div class="lg"><span><i style="background:var(--teal-s);box-shadow:inset 0 0 0 1px var(--teal)"></i>Working</span><span><i style="background:var(--card);box-shadow:inset 0 0 0 1.5px var(--orange)"></i>Away</span><span><i style="background:var(--red);border-radius:50%"></i>Can’t sign in</span></div>`
  const summary = band({
    head: `<span><b>Staff room</b></span><span>· Sunday 21 Mangsir · ${F.staff} on staff</span>`,
    strip: crowd,
    sections: [
      { tone: 'teal', label: 'Working today', value: F.staffIn, unit: `of ${F.staff}`, bar: [[F.staffIn, 'done'], [F.away, 'blue']], barLabel: `${F.staffIn} working, ${F.away} away`, caption: 'Prem Ojha sick · Durga Kunwar casual' },
      { tone: 'red', label: 'Can’t sign in', value: F.cantSignIn, unit: 'staff', caption: '2 invited · 1 no login', go: ['Invite them', to('staff')] },
      { tone: 'blue', label: 'Leave to decide', value: 1, unit: 'request', caption: 'Kamala Shrestha · 24–25 Mangsir', go: ['Decide', to('leave')] },
      { tone: 'violet', label: 'Logins', value: F.staff - F.cantSignIn, unit: `of ${F.staff} sign in`, bar: [[F.staff - F.cantSignIn, 'done'], [2, 'part'], [1, 'rest']], barLabel: '21 sign in, 2 invited, 1 no login', caption: 'Signs in 21 · Invited 2 · No login 1' },
    ],
  })
  const team = (t) => STAFF.filter((x) => x[2] === t).length
  const teams = [['Teaching', team('Teaching'), 'teal'], ['Leadership', team('Leadership'), 'violet'], ['Support', team('Support'), 'gold']]
  const who = panel('Teams', `<div class="bar3" style="display:flex;height:14px;gap:3px">${teams.map(([, n, h]) => `<i style="flex:${n};display:block;border-radius:5px;background:var(--${h})"></i>`).join('')}</div><div class="lg">${teams.map(([k, n, h]) => `<span><i style="background:var(--${h})"></i>${k} <b>${n}</b></span>`).join('')}</div>`, '2 joined this year · 1 left', A(to('staff'), 'more', 'Staff →'))
  const week = panel('Leave this week', `<div class="tline" style="--n:4">${[
    ['Today', 'Prem Ojha, Durga Kunwar', 'sick · casual'],
    ['22 Mangsir', 'Prem Ojha', 'sick, day 3'],
    ['24 Mangsir', 'Prem Ojha back', 'Maths periods resume'],
    ['24–25 Mangsir', 'Kamala Shrestha', 'casual · to decide'],
  ].map(([d, t, x]) => A(to('leave'), '', `<span class="d">${d}</span><b>${t}</b>${x}`)).join('')}</div>`, '', A(to('leave'), 'more', 'Leave →'))
  const setup = lrow('Set up', [{ hue: 'teal', icon: 'shield', t: 'Users, access and roles are set up in Settings', n: `${F.staff - F.cantSignIn} of ${F.staff} sign in`, to: to('access') }])
  const body = `${header({ title: 'People', quiet: wide(dev) })}<div class="ov">${summary}<div class="duo">${week}${who}</div>${setup}</div>`
  return frame(dev, navFor('principal', to, { module: 'people', place: 'overview' }), body)
}

// ---- Pages that become links (Q3) ------------------------------------------
// Same list grammar as every list: phone keeps the round-1 list; tablet and
// desktop keep the existing page (band, pills, presets, table).

// Courses per grade: adds up to 48.
const COURSE_COUNTS = [['Grade 1', 4], ['Grade 2', 4], ['Grade 3', 4], ['Grade 4', 4], ['Grade 5', 4], ['Grade 6', 5], ['Grade 7', 7], ['Grade 8', 7], ['Grade 9', 5], ['Grade 10', 4]]
const COURSES = [
  ['Science', 'Grade 7', 5, 'Nirmala Subedi'], ['Mathematics', 'Grade 7', 6, 'Sita Karki'], ['English', 'Grade 7', 5, 'Dilip Rana'],
  ['Nepali', 'Grade 7', 5, 'Hem Raj Bhatt'], ['Social Studies', 'Grade 7', 4, 'Gopal Bista', 'Periods short'], ['Computer', 'Grade 7', 2, 'Suman Karki'],
  ['Health and Physical', 'Grade 7', 2, 'Ramesh Adhikari'],
]
const C_STAGES = 'Grades 1–5 20 · 6–8 19 · 9–10 9'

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
    head: '<span>Year <b>2083/84</b></span><span>· 10 grades</span>',
    sections: [
      { tone: 'violet', label: 'Courses', value: 48, unit: 'across 10 grades', bar: [[20, 'done'], [19, 'part'], [9, 'rest']], barLabel: 'By stage', caption: C_STAGES },
      { tone: 'teal', label: 'In the timetable', value: 45, unit: 'of 48 courses have all their periods', bar: [[45, 'done'], [3, 'rest']], barLabel: '45 of 48 placed', caption: '214 periods a week', go: ['Timetable', EXT] },
      { tone: 'orange', label: 'To fix', flags: [{ tone: 'orange', count: 3, label: 'Periods short' }, { tone: 'gold', count: 1, label: 'No syllabus' }] },
    ],
  })
  const tb = pillbar(`${spill('Search courses or teachers')}${psel({ label: 'Teacher', value: 'Any' })}`, vseg([['By grade', true], ['List', false]]))
  const chips = presets([['All', 48, false], ...COURSE_COUNTS.map(([g, n]) => [g, n, g === 'Grade 7'])], { showing: 'Showing 7 of 48', note: 'Grade 7', all: EXT })
  const key = lkey(['<b>PERIODS</b>', 'a week, as set in the timetable', '<span class="pill warn">Periods short</span>', 'fewer periods placed than the course needs'], '')
  const cols = [{ label: 'Course', w: 'minmax(0,1.6fr)' }, { label: 'Teacher', w: 'minmax(0,1.5fr)' }, { label: 'Periods a week', w: 'minmax(0,1fr)', r: true }, { label: 'Classrooms', w: 'minmax(0,1fr)', tb: false }, { label: '', w: '120px', r: true }]
  const rows = COURSES.map((c) => ({ to: to('course'), cells: [nm(c[0], 'Compulsory', false), nm(c[3], '', true), c[2], '<span class="c2">Grade 7 A</span>', c[4] ? `<span class="pill warn">${c[4]}</span>` : ''] }))
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: 'Grade 7', note: '7 courses · 1 classroom', rows }], { check: false })}`)
}

// 5 active agreements (F.agreementAcc), NPR 1,14,000 still to pay of 1,90,000 agreed.
const AGREEMENTS = [
  ['Manish Basnet', '9 A', 31500, 3, '30 Mangsir', 'Behind'], ['Sagar Dahal', '10 A', 27000, 3, '15 Poush'], ['Hari Neupane', '8 A', 22400, 2, '30 Mangsir', 'Behind'],
  ['Kabita Tamang', '3 A', 18200, 2, '15 Poush', 'Ends this month'], ['Gita Adhikari', '6 A', 14900, 2, '30 Mangsir'],
]

export function agreements(dev, to) {
  const total = AGREEMENTS.reduce((a, r) => a + r[2], 0)
  const nav = navFor('admin', to, { module: 'finance', place: 'overview', crumbs: [['Today', to('today')], ['Finance', to('finance')], ['Agreements']] })
  if (dev === 'ph') {
    const sum = `<div class="sum"><b>${AGREEMENTS.length} active agreements</b><span>· ${money(total)} still to pay</span></div>`
    const tb = toolbar({ placeholder: 'Search agreements', filterTo: EXT })
    const head = header({ title: 'Agreements', sub: 'Payment plans', back: 'Finance', backTo: to('finance'), action: A(to('agreement-new'), 'fbtn', icon('plus', 22, 2.2), 'aria-label="New agreement" style="background:var(--tint);color:#fff;border-radius:22px"') })
    const rows = list(AGREEMENTS.map((r, i) => ({ to: to('agreement'), lead: av(r[0]), title: r[0], sub: `Grade ${r[1]} · ${r[3]} left · next ${r[4]}`, amt: money(r[2]), amtCls: r[5] === 'Behind' ? 't-bad' : '', first: i === 0 })))
    return frame(dev, nav, `${head}${sum}${tb}${rows}<div class="more-btn">All ${AGREEMENTS.length} shown</div>`)
  }
  const head = listHead({ title: 'Agreements', back: ['Finance', to('finance')], desc: '· payment plans · Sunday 21 Mangsir', actions: `${secAct(dev, act(EXT, 'Export', 'download', 'neu'))}${act(to('agreement-new'), 'New agreement', 'plus', 'pri')}` })
  const band = pulse({
    head: '<span>Year <b>2083/84</b></span>',
    sections: [
      { tone: 'violet', label: 'Active', value: AGREEMENTS.length, unit: 'agreements', bar: [[3, 'done'], [2, 'red']], barLabel: '3 on track, 2 behind', caption: '3 on track · 2 behind' },
      { tone: 'teal', label: 'Still to pay', value: money(total), unit: `of ${money(190000)} agreed`, bar: [[190000 - total, 'done'], [total, 'rest']], barLabel: 'Paid and still to pay', caption: `${money(190000 - total)} paid so far` },
      { tone: 'orange', label: 'To fix', flags: [{ tone: 'red', count: 2, label: 'Behind' }, { tone: 'blue', count: 1, label: 'Ends this month' }] },
    ],
  })
  const tb = pillbar(`${spill('Search by student or guardian')}${psel({ label: 'Status', value: 'Active' })}`, psel({ label: 'Sort', value: 'Still to pay' }))
  const chips = presets([['Active', AGREEMENTS.length, true], ['Behind', 2, false], ['Ending this month', 1, false], ['Finished', 9, false]], { showing: `Showing all ${AGREEMENTS.length} active` })
  const key = lkey(['<span class="pill bad">Behind</span>', 'an instalment is late', '<span class="pill info">Ends this month</span>', 'the last instalment is due this month'])
  const cols = [{ label: 'Student', w: 'minmax(0,1.7fr)' }, { label: 'Instalments left', w: 'minmax(0,1fr)', r: true }, { label: 'Next due', w: 'minmax(0,1fr)' }, { label: 'Still to pay', w: 'minmax(0,1fr)', r: true }, { label: '', w: '130px', r: true, tb: false }]
  const rows = AGREEMENTS.map((r) => ({ to: to('agreement'), cells: [nm(r[0], `Grade ${r[1]}`), r[3], `<span class="c2">${r[4]}</span>`, `<b class="${r[5] === 'Behind' ? 't-bad' : ''}">${money(r[2])}</b>`, r[5] ? `<span class="pill ${r[5] === 'Behind' ? 'bad' : 'info'}">${r[5]}</span>` : ''] }))
  return frame(dev, nav, `${head}${band}${tb}${chips}${key}${dtable(dev, cols, [{ label: null, rows }])}`)
}
