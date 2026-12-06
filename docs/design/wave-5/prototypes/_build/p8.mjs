// P-8 · New-year planner with writes (/academics/setup/year and /periods).
import { A, av, cc, frame, go, header, icon, list, row, wide } from './kit.mjs'

// BS 2084 (illustrative month lengths; production reads the BS table).
const M = [
  ['Baishakh', 'Bai', 31, 'Apr'], ['Jestha', 'Jes', 31, 'May'], ['Asar', 'Asa', 32, 'Jun'], ['Shrawan', 'Shr', 31, 'Jul'],
  ['Bhadra', 'Bha', 31, 'Aug'], ['Ashwin', 'Asw', 31, 'Sep'], ['Kartik', 'Kar', 30, 'Oct'], ['Mangsir', 'Man', 29, 'Nov'],
  ['Poush', 'Pou', 30, 'Dec'], ['Magh', 'Mag', 29, 'Jan'], ['Falgun', 'Fal', 30, 'Feb'], ['Chaitra', 'Cha', 30, 'Mar'],
]
const DAYS84 = [24, 25, 17, 26, 23, 13, 17, 25, 18, 15, 22, 23]
const DAYS83 = [25, 24, 18, 26, 22, 12, 18, 24, 19, 16, 23, 22]
const sum = (a) => a.reduce((x, y) => x + y, 0)
const TOTAL84 = sum(DAYS84)
const TERMS = [
  { id: 't1', name: 'First term', from: 0, to: 2, dates: '1 Baishakh to 32 Asar', exam: '13 to 19 Asar', examM: 2 },
  { id: 't2', name: 'Second term', from: 3, to: 5, dates: '1 Shrawan to 31 Ashwin', exam: '6 to 12 Ashwin', examM: 5 },
  { id: 't3', name: 'Third term', from: 6, to: 8, dates: '1 Kartik to 30 Poush', exam: '11 to 17 Poush', examM: 8 },
  { id: 't4', name: 'Fourth term', from: 9, to: 11, dates: '1 Magh to 30 Chaitra', exam: '10 to 19 Chaitra', examM: 11 },
]
const termDays = (t, days = DAYS84) => sum(days.slice(t.from, t.to + 1))
const CLOSURES = [
  { name: 'New Year 2084', when: '1 Baishakh', m: 0, days: 1, kind: 'Public holiday' },
  { name: 'Loktantra Diwas', when: '11 Baishakh', m: 0, days: 1, kind: 'Public holiday' },
  { name: 'Ganatantra Diwas', when: '15 Jestha', m: 1, days: 1, kind: 'Public holiday' },
  { name: 'Summer break', when: '20 to 32 Asar', m: 2, days: 11, kind: 'Break' },
  { name: 'Janai Purnima', when: '3 Bhadra', m: 4, days: 1, kind: 'Public holiday' },
  { name: 'Haritalika Teej', when: '12 Bhadra', m: 4, days: 1, kind: 'Public holiday' },
  { name: 'Dashain break', when: '15 Ashwin to 2 Kartik', m: 5, days: 15, kind: 'Break' },
  { name: 'Tihar break', when: '10 to 16 Kartik', m: 6, days: 6, kind: 'Break' },
  { name: 'Chhath', when: '19 Kartik', m: 6, days: 1, kind: 'Public holiday' },
  { name: 'Winter break', when: '24 Poush to 10 Magh', m: 8, days: 15, kind: 'Break' },
  { name: 'Prajatantra Diwas', when: '7 Falgun', m: 10, days: 1, kind: 'Public holiday' },
  { name: 'Maha Shivaratri', when: '22 Falgun', m: 10, days: 1, kind: 'Public holiday' },
  { name: 'Results day', when: '27 Chaitra', m: 11, days: 1, kind: 'School holiday' },
]
const CLOSED84 = sum(CLOSURES.map((c) => c.days))
const KIND_TONE = { 'Public holiday': 'info', Break: 'warn', 'School holiday': 'neu', 'Staff day': 'neu' }
const TERM_HUE = ['teal', 'violet', 'blue', 'orange']

const LINKS = { today: null, 'academics.overview': null, account: null, 'setup.School year': 'y84', 'setup.Periods and bells': 'periods' }
const nav = (extra = {}) => ({ persona: 'admin', module: 'academics', place: 'setup', setup: 'School year', links: LINKS, badges: { 'academics.classes': 6, 'academics.exams': 2 }, initials: 'SP', ...extra })
const pushed = (action) => ({ pushed: { back: 'Academics', backTo: null, action } })

// ---- pieces -------------------------------------------------------------

function yearSwitch(dev, cur) {
  // cur: 'y83' (2084 not started), 'y84'
  const style = 'flex:1;height:32px;border-radius:8px;display:grid;place-items:center;font-size:14px;font-weight:500;color:var(--tx2);padding:0 10px;white-space:nowrap'
  const opt = (label, on, to) => (on ? `<span class="on">${label}</span>` : to ? `<a href="${go(to)}" style="${style}">${label}</a>` : `<span style="color:var(--tx3)">${label}</span>`)
  const items = cur === 'y84' ? [opt('2083 · Open', false, 'y83'), opt('2084 · Setting up', true)] : [opt('2083 · Open', true), opt('2084 · Not started', false, null)]
  return `<div class="seg" role="group" aria-label="Show the year" style="${dev === 'ph' ? 'margin:0 0 12px' : dev === 'tb' ? 'margin:0 0 12px;width:360px' : 'width:300px;margin-bottom:2px'}">${items.join('')}</div>`
}

function timeline(dev, { days, terms = TERMS, closures = CLOSURES, today = null, select = null, editable = true, empty = false }) {
  const short = dev === 'tb'
  const cells = (fn) => M.map((m, i) => `<div>${fn(m, i)}</div>`).join('')
  const head = `<div class="mh" style="border-top:0"></div>${M.map((m, i) => `<div class="mh" style="${today === i ? 'color:var(--tint)' : ''}">${short ? m[1] : m[0]}<small>${m[3]}</small></div>`).join('')}`
  let termRow = '<div class="lb">Terms</div>'
  if (empty) termRow += `<div style="grid-column:span 12">${A(editable ? 'term' : null, 'dash', `${icon('plus', 14, 2.4)}&nbsp;Add a term, or start with the PABSON four terms`)}</div>`
  else
    for (const [k, t] of terms.entries()) {
      const sel = select === t.id
      termRow += `<div style="grid-column:span ${t.to - t.from + 1}">${A(editable ? 'term' : null, 'band', `${t.name} · ${termDays(t, days)} days`, `style="background:var(--${TERM_HUE[k]}-s);color:var(--${TERM_HUE[k]}-i);${sel ? 'box-shadow:inset 0 0 0 2px var(--tint)' : ''}"`)}</div>`
    }
  const exam = `<div class="lb">Exam weeks</div>${cells((m, i) => (terms.find((t) => t.examM === i) && !empty ? `<span class="mark" style="background:var(--blue-s);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;color:var(--blue-i)">${short ? 'Exam' : 'Exams'}</span>` : ''))}`
  const closed = `<div class="lb">Closed</div>${cells((m, i) => {
    const c = closures.filter((x) => x.m === i)
    const d = sum(c.map((x) => x.days))
    if (!d) return ''
    const big = c.find((x) => x.days >= 5)
    return `<span class="mark" style="background:var(--warn-bg);color:var(--warn-fg);font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:center;white-space:nowrap;overflow:hidden">${short ? d : big ? big.name.replace(' break', '') : d + (d === 1 ? ' day' : ' days')}</span>`
  })}`
  const sd = `<div class="lb">School days</div>${cells((m, i) => `<span style="font-weight:600;width:100%;text-align:center">${days[i]}</span>`)}`
  const todayLine = today !== null ? `<div style="position:absolute;top:0;bottom:0;left:calc(96px + (100% - 96px) * ${(today + 0.68) / 12});width:2px;background:var(--tint);border-radius:1px"></div><div style="position:absolute;bottom:-10px;left:calc(96px + (100% - 96px) * ${(today + 0.68) / 12} - 22px);background:var(--tint);color:#fff;font-size:11px;font-weight:700;padding:2px 6px;border-radius:6px">Today</div>` : ''
  return `<section class="tl" aria-label="The year by month" data-row="1"><div class="tlg" style="position:relative">${head}${termRow}${exam}${closed}${sd}${todayLine}</div></section>`
}

const readyRows = (dev) => [
  { lead: `<span class="tick y">${icon('check', 14, 3)}</span>`, title: 'Terms', sub: '4 terms · 4 exam weeks', to: 'term' },
  { lead: `<span class="tick y">${icon('check', 14, 3)}</span>`, title: 'Holidays and breaks', sub: `${CLOSURES.length} closures · ${CLOSED84} days closed`, to: 'holiday' },
  { lead: `<span class="tick y">${icon('check', 14, 3)}</span>`, title: 'School week', sub: 'Sun to Fri, Saturday off', to: 'week' },
  { lead: `<span class="tick y">${icon('check', 14, 3)}</span>`, title: 'Periods and bells', sub: '3 bell sets · Primary, Upper, Friday', to: 'periods' },
]

function termRows(dev, days = DAYS84) {
  return TERMS.map((t, k) => ({
    to: 'term',
    lead: `<span class="cc" style="background:var(--${TERM_HUE[k]})">${icon('cal', 16, 2.2)}</span>`,
    title: t.name,
    sub: `${t.dates} · exams ${t.exam}`,
    val: `${termDays(t, days)} days`,
  }))
}
function closureRows(n = 99) {
  return CLOSURES.slice(0, n).map((c) => ({ to: 'holiday', title: c.name, sub: `${c.when} · ${c.days} ${c.days === 1 ? 'day' : 'days'}`, pill: [KIND_TONE[c.kind], c.kind] }))
}

function monthsByTerm(dev, days = DAYS84) {
  return TERMS.map((t, k) => {
    const rows = []
    for (let i = t.from; i <= t.to; i++) {
      const c = CLOSURES.filter((x) => x.m === i)
      rows.push({ title: M[i][0], sub: `${days[i]} school days${c.length ? ' · ' + c.map((x) => x.name.replace(' break', '')).join(', ') : ' · no days closed'}`, to: 'holiday' })
      if (t.examM === i) rows.push({ lead: `<span class="cc" style="background:var(--blue)">${icon('clip', 16, 2.2)}</span>`, title: 'Exam week', sub: `${t.name} · ${t.exam}`, to: 'term' })
    }
    return `<div class="lh">${t.name} · ${M[t.from][0]} to ${M[t.to][0]} · ${termDays(t, days)} days</div>${list(rows)}`
  }).join('')
}

const summary = `${TOTAL84} school days planned · 4 terms · ${CLOSED84} days closed`

// ---- screens ------------------------------------------------------------

function y84(dev, overlay = '') {
  const head = header({
    back: 'Academics',
    title: 'School year 2084',
    actions: wide(dev) ? `${yearSwitch(dev, 'y84')}` : '',
    // Before 1 Baishakh the button is shown but disabled; the dialog (screen 9) is drawn as on 1 Baishakh.
    action: wide(dev) ? A('open', 'btn pri', `${icon('flag', 18, 2.2)}Open 2084…`, 'aria-disabled="true" title="Opens from 1 Baishakh 2084" style="opacity:.55"') + '<small class="t-2" style="display:block;text-align:right;font-size:12px;margin-top:4px">Opens from 1 Baishakh 2084</small>' : '',
  })
  const lead = `<div class="sum" style="margin-top:0"><span class="pill warn">Setting up</span><span>1 Baishakh to 30 Chaitra 2084</span><span>·</span><b>${summary}</b></div>`
  const ready = `<h2 class="sh">Before 2084 opens <small>4 of 4 ready</small></h2>${list(readyRows(dev))}`
  if (dev === 'ph') {
    const body = `${head}${yearSwitch(dev, 'y84')}<div class="sum" style="margin-top:0"><span class="pill warn">Setting up</span><span>${TOTAL84} school days · ${CLOSED84} closed</span></div>
${list(readyRows(dev), 'data-row="1"')}
<h2 class="sh">The year by term</h2>${monthsByTerm(dev)}
<h2 class="sh">Holidays and breaks <a class="more" href="${go('holiday')}">Add</a></h2>${list(closureRows(6))}<div class="more-btn">Show all ${CLOSURES.length}</div>
<div class="tert">${icon('lock', 18, 2)}<span class="rt">Open 2084 turns on from 1 Baishakh. Then its start and end dates and the school week lock; terms, holidays and bells can still change.</span></div>`
    return frame(dev, nav(pushed(['flag', 'Open 2084', 'open'])), body, overlay)
  }
  const body = `${head}${lead}
${timeline(dev, { days: DAYS84 })}
<div class="cols" style="margin-top:4px">
<div><h2 class="sh">Terms <a class="more" href="${go('term')}">Add term</a></h2>${list(termRows(dev))}
${ready}</div>
<div><h2 class="sh">Holidays and breaks <span style="display:flex;gap:14px"><a class="more" href="${go('holiday')}">Add Nepal’s public holidays</a><a class="more" href="${go('holiday')}">Add</a></span></h2>${list(closureRows(dev === 'dt' ? 13 : 9))}${dev === 'tb' ? '<div class="more-btn">Show all 13</div>' : ''}</div>
</div>
<div class="tert">${icon('lock', 18, 2)}<span class="rt">When 2084 opens, its start and end dates and the school week lock. Terms, holidays and bells can still change.</span></div>`
  return frame(dev, nav(), body, overlay)
}

function y83(dev, overlay = '') {
  const today = 7
  const head = header({ back: 'Academics', title: 'School year 2083', actions: wide(dev) ? yearSwitch(dev, 'y83') : '' })
  const start = `<div class="gl" style="margin-top:12px">${row({ to: 'new', lead: cc('violet', 'plus'), title: '2084 isn’t set up yet', sub: 'Schools set up the new year in Falgun and Chaitra · it starts 1 Baishakh 2084', right: `<span class="btn soft sm">Start 2084</span>`, chev: false })}</div>`
  const lead = `<div class="sum" style="margin-top:0"><span class="pill ok">Open</span><span>Today 21 Mangsir</span><span>·</span><b>${sum(DAYS83)} school days planned · ${sum(DAYS83.slice(8)) + 10} to go</b></div>`
  if (dev === 'ph') {
    const done = list([{ title: 'First and second terms', sub: `done · ${sum(DAYS83.slice(0, 6))} school days`, val: '' }])
    const body = `${head}<div class="sum" style="margin-top:0"><span class="pill ok">Open</span><span>${sum(DAYS83)} school days · ${sum(DAYS83.slice(8)) + 10} to go</span></div>${start.replace('class="gl"', 'class="gl" data-row="1"')}
<h2 class="sh">The year by term</h2>${done}
<div class="lh">Third term · Kartik to Poush · ${sum(DAYS83.slice(6, 9))} days</div>${list([
      { title: 'Kartik', sub: '18 school days · Tihar, Chhath' },
      { title: 'Mangsir', sub: '24 school days · no days closed', right: '<span class="pill ok">Today · 21</span>' },
      { title: 'Poush', sub: '19 school days · Winter' },
      { lead: `<span class="cc" style="background:var(--blue)">${icon('clip', 16, 2.2)}</span>`, title: 'Exam week', sub: 'Third term · 11 to 17 Poush' },
    ])}
<div class="lh">Fourth term · Magh to Chaitra · ${sum(DAYS83.slice(9))} days</div>${list([{ title: 'Magh', sub: '16 school days · Winter' }, { title: 'Falgun', sub: '23 school days · Prajatantra Diwas, Maha Shivaratri' }, { title: 'Chaitra', sub: '22 school days · Results day' }])}`
    return frame(dev, nav(pushed(null)), body, overlay)
  }
  const days = DAYS83
  const body = `${head}${lead}${start}<div style="height:12px"></div>
${timeline(dev, { days, today, editable: false })}
<div class="cols" style="margin-top:4px"><div><h2 class="sh">Terms</h2>${list(termRows(dev, days).map((r, i) => ({ ...r, to: null, pill: i < 2 ? ['neu', 'Done'] : i === 2 ? ['ok', 'Now'] : null, val: i < 2 ? '' : r.val })))}</div>
<div><h2 class="sh">School week</h2>${list([{ title: 'Sun to Fri, Saturday off', sub: 'Locked while 2083 is open', lead: `<span class="cc" style="background:var(--tx3)">${icon('lock', 16, 2.2)}</span>` }])}</div></div>`
  return frame(dev, nav(), body, overlay)
}

// Scrims stop at the sidebar (240) or rail (68) so the shell stays readable.
const scrimAt = (dev) => (dev === 'dt' ? ' style="left:240px"' : dev === 'tb' ? ' style="left:68px"' : '')
const modalAt = (dev) => (dev === 'dt' ? ' style="margin-left:120px"' : dev === 'tb' ? ' style="margin-left:34px"' : '')

function sheetOrPanel(dev, { title, left = 'Cancel', right = 'Save', body, foot }) {
  if (wide(dev))
    return `<div class="scrim" style="left:${dev === 'dt' ? 240 : 68}px;background:rgba(10,20,18,.18)"></div><aside class="panel" aria-label="${title}"><div class="phd"><span class="t">${title}</span><span class="btn sec sm">${icon('x', 16, 2.4)}</span></div><div class="pbody">${body}</div><div class="pft">${foot || `<span class="btn pri" style="flex:1">${right}</span><span class="btn sec">${left}</span>`}</div></aside>`
  return `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="${title}"><div class="grab"></div><div class="shd"><span class="l">${left}</span><span class="t">${title}</span><span class="r">${right}</span></div><div class="body">${body}${foot ? `<div style="display:flex;gap:10px;margin-top:8px">${foot}</div>` : ''}</div></div>`
}

const field = (label, value, hint = '') => `<div class="fg"><label>${label}</label><div class="inp">${value}${hint ? `<span class="hint">${hint}</span>` : ''}</div></div>`
const bsField = (label, value, ad) => field(label, `${icon('cal', 18, 2, 'color:var(--tx3)')}${value}`, ad)

function termSheet(dev) {
  const body = `${field('Name', 'Second term')}
<div class="fgrid">${bsField('Starts', '1 Shrawan 2084', 'Sat 17 Jul')}${bsField('Ends', '31 Ashwin 2084', 'Sun 17 Oct')}</div>
<p class="help">62 school days. Holidays and breaks are already left out.</p>
<div class="fg"><label>Exam week</label><div class="fgrid two">${bsField('', '6 Ashwin', 'from').replace('<label></label>', '')}${bsField('', '12 Ashwin', 'to').replace('<label></label>', '')}</div></div>
<p class="help">Exam days are still school days. Marks entry opens on the first exam day.</p>
<div class="note">Changing dates moves the term’s school days. Attendance already taken stays where it is.</div>`
  const foot = `<span class="btn pri" style="flex:1">Save term</span><span class="btn dan">${icon('trash', 16, 2.2)}Delete</span>`
  return sheetOrPanel(dev, { title: 'Edit second term', body: body + (wide(dev) ? '' : `<div style="margin-top:12px"><span class="btn dan" style="width:100%">${icon('trash', 16, 2.2)}Delete term</span></div>`), foot: wide(dev) ? foot : null, right: 'Save' })
}

function holidaySheet(dev) {
  const kinds = ['Public holiday', 'Break', 'School holiday', 'Staff day']
  const body = `${field('Name', 'Dashain break')}
<div class="fg"><label>Kind</label><div class="chips" style="margin:0">${kinds.map((k) => `<span class="fchip${k === 'Break' ? ' on' : ''}">${k === 'Break' ? icon('check', 16, 2.6) : ''}${k}</span>`).join('')}</div></div>
<div class="fgrid">${bsField('From', '15 Ashwin 2084', 'Fri 1 Oct')}${bsField('To', '2 Kartik 2084', 'Tue 19 Oct')}</div>
<p class="help">Closes the school for 15 school days: 13 in the second term, 2 in the third. The terms’ day counts already leave them out.</p>
<div class="fg"><label>Who it closes for</label><div class="seg"><span class="on">Whole school</span><span>Some grades</span></div></div>${wide(dev) ? '' : `<div style="margin-top:12px"><span class="btn dan" style="width:100%">${icon('trash', 16, 2.2)}Delete break</span></div>`}`
  return sheetOrPanel(dev, { title: 'Edit Dashain break', body, foot: wide(dev) ? `<span class="btn pri" style="flex:1">Save</span><span class="btn dan">${icon('trash', 16, 2.2)}Delete</span>` : null })
}

function weekSheet(dev) {
  const days = [['Sunday', 1], ['Monday', 1], ['Tuesday', 1], ['Wednesday', 1], ['Thursday', 1], ['Friday', 1], ['Saturday', 0]]
  const body = `<p class="help" style="margin:4px 0 12px">The days the school is open. School days and attendance follow it.</p>${list(days.map(([d, on]) => ({ title: d, right: on ? `<span class="tick y">${icon('check', 14, 3)}</span>` : `<span class="tick n"></span>`, chev: false })))}<p class="help" style="margin:10px 0 0">Locked once 2084 opens. Friday’s short day is its own bell set in Periods and bells.</p>`
  return sheetOrPanel(dev, { title: 'School week', body })
}

function newYearModal(dev) {
  const body = `<h2 style="font-size:20px;font-weight:700;margin:0 0 4px">Start school year 2084</h2>
<p class="t-2" style="font-size:14px;margin:0 0 16px">It stays “Setting up” until you open it. Nothing changes for 2083.</p>
<div class="fgrid">${bsField('Starts', '1 Baishakh 2084', 'Wed 14 Apr 2027')}${bsField('Ends', '30 Chaitra 2084', 'Wed 12 Apr 2028')}</div>
<div class="lh" style="margin:2px 0 6px">Start with</div>
${list([
    { title: 'PABSON four terms', sub: 'Baishakh–Asar, Shrawan–Ashwin, Kartik–Poush, Magh–Chaitra', right: `<span class="tick y">${icon('check', 14, 3)}</span>`, chev: false },
    { title: 'Nepal’s public holidays for 2084', sub: '14 days · add breaks after', right: `<span class="tick y">${icon('check', 14, 3)}</span>`, chev: false },
  ])}
<p class="help" style="margin:10px 0 16px">The school week and periods and bells stay as they are. Change them in the planner.</p>
<div style="display:flex;gap:10px">${A('y84', 'btn pri', 'Start 2084', 'style="flex:1"')}${A('y83', 'btn sec', 'Cancel')}</div>`
  return `<div class="scrim"${scrimAt(dev)}></div><div class="modal" role="dialog" aria-label="Start school year 2084"${modalAt(dev)}>${dev === 'ph' ? '<div class="sheet-grab" style="width:36px;height:5px;border-radius:3px;background:var(--hair);margin:0 auto 12px"></div>' : ''}${body}</div>`
}

function openModal(dev) {
  const body = `<h2 style="font-size:20px;font-weight:700;margin:0 0 4px">Open 2084?</h2>
<p class="t-2" style="font-size:14px;margin:0 0 14px">Today is 1 Baishakh 2084 (Wed 14 Apr 2027), the first day of the year. Before today this button is turned off.</p>
${list([
    { lead: `<span class="cc" style="background:var(--teal)">${icon('flag', 16, 2.2)}</span>`, title: '2084 becomes the open year', sub: 'Attendance, marks and fees use it from now' },
    { lead: `<span class="cc" style="background:var(--tx3)">${icon('lock', 16, 2.2)}</span>`, title: '2083 closes', sub: 'Its records stay; it can’t be opened again' },
    { lead: `<span class="cc" style="background:var(--gold)">${icon('cal', 16, 2.2)}</span>`, title: 'The year’s start and end lock', sub: '1 Baishakh to 30 Chaitra 2084 · terms, holidays and bells can still change' },
  ].map((r) => ({ ...r, chev: false })))}
<div class="fg" style="margin:12px 0 4px"><label>Type OPEN 2084 to confirm</label><div class="inp">OPEN 2084</div></div>
<p class="help" style="margin:4px 0 16px">This can’t be undone.</p>
<div style="display:flex;gap:10px">${A('y84', 'btn pri', 'Open 2084', 'style="flex:1"')}${A('y84', 'btn sec', 'Not yet')}</div>`
  return `<div class="scrim"${scrimAt(dev)}></div><div class="modal" role="dialog" aria-label="Open 2084"${modalAt(dev)}>${body}</div>`
}

// Periods and bells: one concept (bell sets of periods and breaks).
const SETS = [
  { id: 'primary', name: 'Primary', grades: 'Grade 1 to Grade 5', days: 'Sun to Thu', range: '10:00 to 3:30', periods: 7 },
  { id: 'upper', name: 'Upper', grades: 'Grade 6 to Grade 10', days: 'Sun to Thu', range: '9:45 to 3:45', periods: 8 },
  { id: 'friday', name: 'Friday', grades: 'Whole school', days: 'Fri', range: '10:00 to 1:15', periods: 5 },
]
const UPPER = [
  ['P1', '9:45', '10:30', 45, 'class'], ['P2', '10:30', '11:15', 45, 'class'], ['P3', '11:15', '12:00', 45, 'class'], ['Recess', '12:00', '12:15', 15, 'break'],
  ['P4', '12:15', '1:00', 45, 'class'], ['Lunch', '1:00', '1:30', 30, 'break'], ['P5', '1:30', '2:10', 40, 'class'], ['P6', '2:10', '2:50', 40, 'class'], ['P7', '2:50', '3:20', 30, 'class'], ['P8', '3:20', '3:45', 25, 'class'],
]
const toMin = (t) => { const [h, m] = t.split(':').map(Number); const hh = h < 7 ? h + 12 : h; return hh * 60 + m }
function daybar(rows, from = toMin('9:30'), to = toMin('4:00')) {
  const span = to - from
  return `<div class="daybar" role="img" aria-label="Upper: 9:45 to 3:45. Periods solid, breaks hatched.">${rows.map(([, s, e, , k]) => `<i class="${k === 'break' ? 'b' : ''}" style="left:${((toMin(s) - from) / span) * 100}%;width:calc(${((toMin(e) - toMin(s)) / span) * 100}% - 2px)"></i>`).join('')}</div>`
}

function periods(dev, overlay = '') {
  const head = header({ back: 'School year 2084', backTo: 'y84', title: 'Periods and bells', action: wide(dev) ? A('period', 'btn pri', `${icon('plus', 18, 2.4)}Add period`) : '' })
  const lead = `<div class="sum" style="margin-top:0"><span>School hours 9:45 to 3:45</span><span>·</span><b>3 bell sets</b></div>`
  const setRows = SETS.map((s, i) => ({ to: 'periods', lead: `<span class="cc" style="background:var(--${['teal', 'violet', 'gold'][i]})">${icon('bell', 16, 2.2)}</span>`, title: s.name, sub: `${s.grades} · ${s.days} · ${s.range}`, pill: s.id === 'upper' && dev !== 'ph' ? ['info', 'Showing'] : null }))
  const pRows = UPPER.map(([n, s, e, len, k]) => ({ to: 'period', title: k === 'break' ? n : `Period ${n.slice(1)}`, sub: `${s} to ${e} · ${len} min`, pill: k === 'break' ? ['warn', 'Break'] : null }))
  const tbl = `<div class="tbl">${`<div class="th" style="grid-template-columns:1.4fr 1fr 1fr 1fr 1fr 40px"><span>Period</span><span>Starts</span><span>Ends</span><span>Length</span><span>Kind</span><span></span></div>`}${UPPER.map(([n, s, e, len, k], i) => A('period', 'tr', `<span class="nm">${k === 'break' ? n : 'Period ' + n.slice(1)}</span><span>${s}</span><span>${e}</span><span class="c2">${len} min</span><span>${k === 'break' ? '<span class="pill warn">Break</span>' : '<span class="pill neu">Class</span>'}</span><span class="chev">${icon('pencil', 16, 2)}</span>`, `style="grid-template-columns:1.4fr 1fr 1fr 1fr 1fr 40px"${i === 0 ? ' data-row="1"' : ''}`)).join('')}</div>`
  if (dev === 'ph') {
    const body = `${head}${lead}<div class="lh">Bell sets</div>${list(setRows.map((r, i) => ({ ...r, first: i === 0 })))}
<h2 class="sh">Upper · Sun to Thu <a class="more" href="${go('period')}">Add</a></h2>${daybar(UPPER)}<div style="height:10px"></div>${list(pRows)}
<div class="tert">${icon('alert', 18, 2)}<span class="rt">Grades for each set are kept here once the server stores them (BE-CAL-1).</span></div>`
    return frame(dev, nav({ setup: 'Periods and bells', pushed: { back: 'School year 2084', backTo: 'y84', action: ['plus', 'Add period', 'period'] } }), body, overlay)
  }
  const body = `${head}${lead}
<div style="display:grid;grid-template-columns:${dev === 'dt' ? '320px minmax(0,1fr)' : 'minmax(0,1fr)'};gap:20px;align-items:start">
<div><div class="lh" style="margin-left:2px">Bell sets</div>${list(setRows)}<div class="more-btn">${icon('plus', 18, 2.4)}&nbsp;Add bell set</div></div>
<section><h2 class="sh" style="margin-top:${dev === 'dt' ? 18 : 6}px">Upper · Grade 6 to Grade 10 <small>Sun to Thu · 8 periods</small></h2>${daybar(UPPER)}<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--tx3);margin:4px 0 12px"><span>9:30</span><span>11:00</span><span>12:30</span><span>2:00</span><span>4:00</span></div>${wide(dev) ? tbl : `<div class="cols">${list(pRows.slice(0, 5).map((r, i) => ({ ...r, first: i === 0 })))}${list(pRows.slice(5))}</div>`}</section>
</div>`
  return frame(dev, nav({ setup: 'Periods and bells' }), body, overlay)
}

function periodSheet(dev) {
  const body = `${field('Name', 'Period 5')}
<div class="fgrid two">${field('Starts', '1:30')}${field('Ends', '2:10', '40 min')}</div>
<div class="fg"><label>Kind</label><div class="seg"><span class="on">Class</span><span>Break</span><span>Other</span></div></div>
<div class="fg"><label>Bell set</label><div class="inp">Upper · Grade 6 to Grade 10<span class="hint">${icon('down', 16, 2)}</span></div></div>
<div class="note">Times can’t overlap another period in this set. Later periods move only when you move them.</div>`
  return sheetOrPanel(dev, { title: 'Edit period 5', body: body + (wide(dev) ? '' : `<div style="margin-top:12px"><span class="btn dan" style="width:100%">${icon('trash', 16, 2.2)}Delete period</span></div>`), foot: wide(dev) ? `<span class="btn pri" style="flex:1">Save period</span><span class="btn dan">${icon('trash', 16, 2.2)}Delete</span>` : null })
}

const intro = `<h2>P-8 · New-year planner with writes</h2>
One planner for the school year: terms, holidays and breaks, the school week, periods and bells, and the year’s status (Setting up → Open → Closing → Closed). It replaces the old planner (<code>/settings/school/year</code>, 5.1k LOC) and keeps the routes <code>/academics/setup/year</code> and <code>/academics/setup/periods</code>. Gates sprint S4 (live by 2027-03-15; 1 Baishakh 2084 = 14 Apr 2027).<br><br>
<b>Click through:</b> School year 2083 → Start 2084 → the 2084 planner → any term, holiday, the school week or Periods and bells → a period → Open 2084. Every write the old planner has is here: create the year (with the PABSON terms and Nepal’s public holidays), add/edit/delete a term and its exam week, add/edit/delete a holiday or break (or add the public holidays), change the school week, add/edit/delete periods and bell sets, open the year (which closes 2083).<br><br>
<b>Round 4, rebaselined:</b> production’s School year planner sits beside screens 1 to 3. <b>One home (S1):</b> the planner lives under Academics › Setup › School year; Settings › School profile only links to it (P-4), and “School year & terms” leaves the Settings sidebar. <b>Exam weeks are never labelled as the term (L-20):</b> production’s calendar shows Term 3’s exam week as “Term 3 · 21 to 30 Poush”. Here terms are bands and exam weeks sit on their own “Exam weeks” row; in lists an exam week reads “Exam week · Third term · 11 to 17 Poush”. The calendar takes its labels from the same rows.<br><b>Answers:</b> D2 (writes move, old planner deleted) · the page title is visible on every width · first data row above the fold at 1280×800 and 820×1180 · tablet and desktop = the existing shell (icon rail or sidebar) with side panels; phone = dock and sheets · one figure per fact (school days come from one ledger, shown once in the summary line) · BS dates first, AD as a hint. Sample school, names and dates are invented; BS month lengths are illustrative.`

export default {
  dir: 'P-8-year-planner',
  title: 'P-8 · New-year planner with writes (wave 5)',
  intro,
  introText: 'P-8 · New-year planner with writes. Terms, holidays, the school week, periods and bells, and year status in one planner. Replaces the old planner. Gates S4 (live by 2027-03-15). Press Play on “Start here” and click through: 2083 → Start 2084 → planner → edit a term / holiday / week / period → Open 2084.',
  questions: [
    '**Open on 1 Baishakh by itself?** The prototype keeps “Open 2084” a deliberate action (today’s activate rules: dates lock, 2083 closes, no going back) and recommends 1 Baishakh. Should the server open the year on its first day instead? That needs a scheduled status change on the backend.',
    '**Closures for some grades.** “Who it closes for: Some grades” needs grade-scoped closures on the server. Until it exists, show “Whole school” only (hide the toggle)?',
    '**Grades on bell sets.** The boards label sets “Grade 1 to Grade 5” and “Grade 6 to Grade 10”. Today neither source stores grades (BE-CAL-1), so the build would show set names only until it does. Confirm that fallback.',
    '**Where the planner opens from.** Back reads “‹ Academics” (module setup lives in the module, D1). The phone account sheet keeps a “School year and terms” row that opens the same page. Agreed?',
  ],
  screens: [
    { id: 'y83', group: 'Year', title: '1 · School year 2083 (open) · start the next year', today: { ph: 'phone/17-school-year.jpg', tb: 'tablet/09-school-year.jpg', dt: 'desktop/16-school-year.jpg' }, closes: [], changed: 'Production’s School year page lives under Academics › Setup and also under Settings (“School year & terms”), two homes. Proposed: one home here; Settings links to it.', why: '<b>Today: 21 Mangsir 2083.</b> The open year, read-only dates, the Today line. One row offers the next step: “2084 isn’t set up yet · Start 2084”. No “Open in the old planner” button any more (D2).', render: (d) => y83(d) },
    { id: 'new', group: 'Year', title: '2 · Start 2084', today: {}, closes: [], changed: 'Not in the baseline: production creates the next year in the old planner. Proposed: one dialog with the PABSON terms and Nepal’s public holidays prefilled.', why: 'One dialog creates the year: dates prefilled from the BS calendar (1 Baishakh to 30 Chaitra 2084), starting with the PABSON four terms and Nepal’s public holidays. The year stays “Setting up”; 2083 is untouched. <b>Write:</b> create year + terms + holidays.', render: (d) => y83(d, newYearModal(d)) },
    { id: 'y84', group: 'Year', title: '3 · School year 2084 (setting up)', today: { ph: 'phone/18-calendar.jpg', tb: 'tablet/09-school-year.jpg', dt: 'desktop/17-calendar.jpg' }, closes: ['L-20'], changed: 'Production’s calendar (phone and desktop shown) labels the Term 3 exam week “Term 3 · 21 to 30 Poush”, as if it were the term (L-20). Proposed: the term is a band (Third term, 1 Kartik to 30 Poush) and its exam week sits on the separate Exam weeks row (“Exam week · Third term · 11 to 17 Poush” in lists); the calendar reads its labels from these rows.', why: '<b>The planner.</b> Title, status and one summary line (school days, terms, days closed), then the 12-month timeline (terms as bands, exam weeks, closures, school days per month). Everything on it is a link to its editor. “Before 2084 opens” lists the four parts with ticks. Primary action: Open 2084 (header button on tablet and desktop, dock pill on phone), turned off until 1 Baishakh 2084.', render: (d) => y84(d) },
    { id: 'term', group: 'Edit', title: '4 · Edit a term and its exam week', why: 'Side panel on tablet and desktop (the planner stays visible); a sheet on the phone, with Delete at its foot. BS dates with the AD day as a hint; the school-day count updates live. <b>Writes:</b> add, edit, delete a term; set its exam week.', render: (d) => y84(d, termSheet(d)) },
    { id: 'holiday', group: 'Edit', title: '5 · Edit a holiday or break', why: 'Editing the Dashain break: kind, From and To in BS with the AD day as a hint (2 Kartik 2084 = Tue 19 Oct 2027), and who it closes for. The help line says where the 15 closed days fall. “Add Nepal’s public holidays” sits in the list header, not in this panel. <b>Writes:</b> add, edit, delete a closure; add the public holidays. Open question on #780: “Some grades” needs grade-scoped closures on the server.', render: (d) => y84(d, holidaySheet(d)) },
    { id: 'week', group: 'Edit', title: '6 · School week', why: 'Sun to Fri, Saturday off. Locked while a year is open, so it is set here before 2084 opens. <b>Write:</b> school week.', render: (d) => y84(d, weekSheet(d)) },
    { id: 'periods', group: 'Periods and bells', title: '7 · Periods and bells', why: 'One concept, not two (#752 ONB-2): bell sets, each a day of periods and breaks. The day bar shows the set at a glance; the table edits it. <b>Writes:</b> add, edit, delete a bell set and its periods.', render: (d) => periods(d) },
    { id: 'period', group: 'Periods and bells', title: '8 · Edit a period', why: 'Name, start and end (length shown), kind, and the set it belongs to. Overlaps inside a set are refused on save. The three bell sets are Primary, Upper and Friday (the short day), the same three the checklist and the Academics overview count.', render: (d) => periods(d, periodSheet(d)) },
    { id: 'open', group: 'Year', title: '9 · Open 2084', why: 'Drawn as on 1 Baishakh 2084: before that day Open 2084 is turned off (“Opens from 1 Baishakh 2084”). The dialog says what opening does (today’s activate rules): 2084 becomes the open year, 2083 closes and can’t reopen, the start and end dates and the school week lock. Typing OPEN 2084 confirms. <b>Write:</b> year status. Open question on #780: should the server open the year by itself on 1 Baishakh?', render: (d) => y84(d, openModal(d)) },
  ],
}
