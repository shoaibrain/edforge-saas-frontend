// P-6 · Schools overview under /schools (Q5, W3-I): the phone Schools hub
// (HIG system §11.7) widened, for an organization admin with 2+ schools.
import { A, EXT, cc, frame, header, icon, list, row, wide } from './kit.mjs'
import { navFor } from './shared.mjs'
import { academicsOverview } from './overviews.mjs'
import { account } from './nav.mjs'

const IDS = new Set(['schools', 'school-academics', 'account-admin', 'switcher'])
const to = (k) => (IDS.has(k) ? k : k === 'account' ? 'account-admin' : k === 'academics' ? 'school-academics' : EXT)

// Invented group. Suryodaya Secondary carries the shared figures of P-1…P-5
// (598 students, 212 marked, 14 of 40 classes, 23% of NPR 2.40 crore paid).
// Sorted: needs you first, then by name.
const SCHOOLS = [
  {
    ini: 'SM', name: 'Suryodaya Montessori', place: 'Lalitpur', students: 74, classes: 6, marked: 0, cmarked: 0,
    week: [97, 96, 98, 95, 97, 96], paid: 58, billed: '18.2 lakh', collected: '10.6 lakh',
    flag: ['warn', 'Not marked'], moment: 'Attendance was due by 10:30', tone: 'warn',
  },
  {
    ini: 'SS', name: 'Suryodaya Secondary School', place: 'Kathmandu', students: 598, classes: 40, marked: 212, cmarked: 14,
    week: [94, 95, 93, 96, 94, 92], paid: 23, billed: '2.40 crore', collected: '55.4 lakh',
    moment: '26 classes to mark by 11:00', tone: null,
  },
  {
    ini: 'SB', name: 'Suryodaya Basic School', place: 'Bhaktapur', students: 286, classes: 18, marked: 286, cmarked: 18, present: 266, pct: 93,
    week: [92, 94, 91, 95, 93, 94, 93], paid: 41, billed: '96.5 lakh', collected: '39.6 lakh',
    moment: '2 staff can’t sign in', tone: null,
  },
]
const TOTAL = { schools: 3, students: 958, marked: 478, classes: 64, cmarked: 32, paid: 30, billed: '3.55 crore', collected: '1.06 crore' }

const ring = (part, whole, size = 32) => {
  const r = size / 2 - 3
  const c = 2 * Math.PI * r
  const f = whole ? part / whole : 0
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${part} of ${whole} classes marked" style="flex:none"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--tert)" stroke-width="4"></circle>${part ? '' : '<!--'}<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--tint)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>${part ? '' : '-->'}</svg>`
}

// Present % on the last school days; today's point only once every class has marked (Q7).
const spark = (vals, w = 72, h = 24) => {
  const n = 7
  const x = (i) => 3 + (i * (w - 6)) / (n - 1)
  const y = (v) => h - 3 - ((v - 85) / 15) * (h - 6)
  const pts = vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const last = vals.length - 1
  const dot = vals.length === n ? `<circle cx="${x(last).toFixed(1)}" cy="${y(vals[last]).toFixed(1)}" r="3" fill="var(--tint)"></circle>` : `<circle cx="${x(n - 1).toFixed(1)}" cy="${h / 2}" r="2.5" fill="none" stroke="var(--tx3)" stroke-width="1.5"></circle>`
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Present on the last school days: ${vals.join(', ')}%" style="flex:none"><polyline points="${pts}" fill="none" stroke="var(--tint)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></polyline>${dot}</svg>`
}

const attLine = (s) => (s.cmarked === s.classes ? `<b style="color:var(--tx)">${s.pct}% present</b> · all ${s.classes} classes` : `${s.marked} of ${s.students} marked · ${s.cmarked} of ${s.classes} classes`)
// One urgent tone: only a needs-you item is coloured; the rest is plain secondary text.
const momentStyle = (s) => (s.tone ? `color:var(--${s.tone}-fg);font-weight:600` : 'color:var(--tx2)')
const school = (s) => `<span class="av" style="background:var(--gold-s);color:var(--gold-i)">${s.ini}</span>`

function cardRow(s, i, dev) {
  const extra = dev === 'tb' ? `<span style="display:flex;align-items:center;gap:14px;flex:none"><span style="display:flex;flex-direction:column;align-items:center;gap:2px">${spark(s.week)}<small style="font-size:11px;color:var(--tx3)">last 7 days</small></span><span style="display:flex;flex-direction:column;align-items:center;gap:2px">${ring(s.cmarked, s.classes)}<small style="font-size:11px;color:var(--tx3)">classes</small></span></span>` : ''
  const lines = `<span class="rt" style="gap:2px"><b style="font-weight:600">${s.name}</b><small>${attLine(s)}</small><small>Fees: ${s.paid}% paid of NPR ${s.billed}</small><small style="${momentStyle(s)}">${s.moment}</small></span>`
  const pill = s.flag && dev !== 'ph' ? `<span class="pill ${s.flag[0]}">${s.flag[1]}</span>` : ''
  return A(to(s.ini === 'SS' ? 'school-academics' : 'x'), 'row', `${school(s)}${lines}${extra}${pill}<span class="chev">${icon('right', 18, 2)}</span>`, `style="align-items:flex-start;padding:12px 14px"${i === 0 ? ' data-row="1"' : ''}`)
}

function deskTable() {
  const tpl = '272px minmax(0,1.5fr) 84px 160px minmax(0,1.4fr) 20px'
  const th = `<div class="th" style="grid-template-columns:${tpl}"><span>School</span><span>Attendance today</span><span>Last 7 days</span><span>Fees paid this year</span><span>Needs you</span><span></span></div>`
  const trs = SCHOOLS.map((s, i) =>
    A(
      to(s.ini === 'SS' ? 'school-academics' : 'x'),
      'tr',
      `<span class="nm">${school(s)}<span style="display:flex;flex-direction:column;min-width:0"><b style="font-weight:600">${s.name}</b><small class="t-2" style="font-size:13px">${s.place}</small></span></span><span style="display:flex;align-items:center;gap:10px">${ring(s.cmarked, s.classes, 28)}<span style="font-size:14px">${s.cmarked === s.classes ? `<b>${s.pct}% present</b>` : `${s.marked} of ${s.students} marked`}<br><span class="t-2" style="font-size:13px">${s.cmarked} of ${s.classes} classes</span></span></span><span>${spark(s.week)}</span><span style="font-size:14px;white-space:nowrap"><b>${s.paid}%</b> <span class="t-2">of NPR ${s.billed}</span></span><span style="font-size:14px;${momentStyle(s)}">${s.flag ? `<span class="pill ${s.flag[0]}">${s.flag[1]}</span><br><span class="t-2" style="font-weight:400;font-size:13px">was due by 10:30</span>` : s.moment}</span><span class="chev">${icon('right', 18, 2)}</span>`,
      `style="grid-template-columns:${tpl};min-height:68px"${i === 0 ? ' data-row="1"' : ''}`,
    ),
  ).join('')
  return `<div class="tbl">${th}${trs}</div>`
}

const SCH_NAV = { name: 'All schools', sub: '3 schools', on: true, to: 'switcher', mono: '3' }
const SS_NAV = { name: 'Suryodaya Secondary', sub: 'Organization admin', to: 'switcher', mono: 'SS' }

function switcherMenu(dev) {
  const item = (mono, name, sub, on, link) => A(link, 'row', `<span class="av" style="background:var(--gold-s);color:var(--gold-i);width:32px;height:32px;font-size:12px">${mono}</span><span class="rt"><b style="font-weight:600">${name}</b><small>${sub}</small></span>${on ? `<span style="color:var(--tint)">${icon('check', 18, 2.6)}</span>` : ''}`, 'style="min-height:52px"')
  const left = dev === 'dt' ? 12 : 72
  return `<div class="pop" role="menu" aria-label="Switch school" style="left:${left}px;top:60px;bottom:auto;width:320px"><div class="search" style="margin:0 0 10px">${icon('search', 18, 2)}<span>Find a school</span></div><div class="gl">${item('3', 'All schools', 'The group: 958 students', true, 'schools')}</div><div class="lh" style="margin:12px 4px 6px">Schools</div><div class="gl">${SCHOOLS.map((s) => item(s.ini, s.name, s.place, false, s.ini === 'SS' ? 'school-academics' : null)).join('')}</div><p class="t-2" style="font-size:12.5px;margin:10px 4px 0">Past 10 schools the list scrolls and the search filters it.</p></div>`
}

function schoolsScreen(dev, overlay = '') {
  const head = header({ title: 'Schools', sub: 'Suryodaya Education Group · Sunday 21 Mangsir', action: wide(dev) ? A(EXT, 'btn', `${icon('plus', 18, 2.4)}Add a school`) : '' })
  const sum = `<div class="sum"><b>${TOTAL.schools} schools · ${TOTAL.students} students</b><span>${dev === 'ph' ? '' : '· '}${TOTAL.marked} of ${TOTAL.students} marked · ${TOTAL.paid}% of fees paid</span></div>`
  const rows = dev === 'dt' ? deskTable() : `<div class="gl">${SCHOOLS.map((s, i) => cardRow(s, i, dev)).join('')}</div>`
  const note = `<p class="t-2" style="font-size:13px;margin:8px 4px 0">Needs you first, then by name. Fees paid is by value, this school year.</p>`
  const group = `<section><h2 class="sh">The group</h2>${list([
    { lead: cc('blue', 'people'), title: 'Organization', sub: 'Schools and admins · in Settings', to: EXT },
    ...(wide(dev) ? [] : [{ lead: cc('teal', 'plus'), title: 'Add a school', sub: 'A new branch or campus', to: EXT }]),
  ])}</section>`
  // Module badges are hidden on /schools: they count one school's work, and this page is the group's.
  const nav = navFor('admin', to, { module: 'schools', place: 'schools', none: true, accountOn: true, school: SCH_NAV, crumbs: [['Schools']], badges: {} })
  return frame(dev, nav, `${head}${sum}${rows}${note}${group}`, overlay)
}

function schoolAcademics(dev) {
  return academicsOverview(dev, to, { persona: 'admin', navExtra: { school: SS_NAV }, back: 'Schools', backTo: 'schools', sub: 'Suryodaya Secondary School' })
}

function accountWithSchool(dev) {
  const schoolRow = `<div class="gl" style="background:var(--tert);margin-top:14px">${row({ lead: cc('gold', 'school', dev === 'dt' ? 14 : 16), title: 'Suryodaya Secondary School', sub: 'Switch school · 3 in the group', to: 'schools' })}</div>`
  return account(dev, to, { schoolRow, navExtra: { school: SS_NAV } })
}

const intro = `<h2>P-6 · Schools overview</h2>
For an organization admin with two or more schools: one page under <b>/schools</b> with a status line per school, the phone Schools hub of HIG §11.7 widened (Q5). <b>Until it ships, the live /schools → Settings › Organization redirect stays.</b> An admin with one school never sees it.<br><br>
<b>One row per school</b>, needs you first: attendance by the Today rule (“212 of 598 marked · 14 of 40 classes” until every class has marked, then “93% present”), the classes-marked ring, the last 7 school days as a labelled sparkline (today’s point only when complete), fees paid by value, and the school’s one most urgent thing. Only a needs-you item is coloured. Every row opens that school. The summary line adds up: 74 + 598 + 286 = 958 students; 0 + 212 + 266 = 478 marked; NPR 10.6 + 55.4 + 39.6 lakh = 1.06 crore of 3.55 crore billed (30%).<br>
<b>The way in:</b> the top bar’s school switcher is a menu on desktop and tablet (round 3): search, “All schools” (opens /schools), then each school. On the phone it is the account sheet’s school row (W4-6). Not a dock tab: five places plus the account circle need about 400 px, and a phone has 375. Module badges are hidden on /schools, because they count one school’s work.<br>
<b>Known gap:</b> past 10 schools the rows need paging or grouping; the switcher menu scrolls and its search filters. Not drawn.<br>
Suryodaya Secondary School carries the same figures as P-1 to P-5. The other two schools and the group are invented.`

export default {
  dir: 'P-6-schools-overview',
  title: 'P-6 · Schools overview (wave 5)',
  intro,
  introText: 'P-6 · Schools overview, /schools, for admins with 2+ schools (Q5). One row per school, needs you first: attendance by the Today rule, labelled sparkline, fees paid by value, the top item; rows open the school. The group line adds up (958 students, 478 marked, 30% paid). Opened from the top bar’s school switcher menu (desktop and tablet) and the account sheet’s school row (phone).',
  questions: [
    '**Opening a school.** Following §11.7, a row makes that school active and opens its Academics overview with “‹ Schools” (screen 3). Should it open that school’s Today instead?',
    '**Group figures.** The boards add up students, students marked and fees paid across schools. Should the group page also show one Owed figure, or keep it per school?',
    '**More than 10 schools.** Page the rows, or group them (by region)? The boards stop at 3.',
  ],
  screens: [
    { id: 'schools', group: 'Schools overview', title: '1 · Schools: one row per school', why: 'Phone and tablet: card rows with four short lines (name, attendance, fees, the most urgent thing); tablet adds the labelled sparkline and the classes ring. Desktop: the same rows as a table. Montessori comes first: attendance was due by 10:30 and no class has marked, so it is the only coloured item. The switcher reads “All schools”; no module badges here. Click Suryodaya Secondary School.', render: (d) => schoolsScreen(d) },
    { id: 'switcher', group: 'Schools overview', title: '2 · The school switcher is a menu', devices: ['tb', 'dt'], why: 'Desktop and tablet: the switcher in the top bar always has a chevron and opens a menu: Find a school, All schools (this page), then each school by its full name. Picking a school makes it active and opens its Academics overview. The phone reaches the same through the account sheet (screen 4).', render: (d) => schoolsScreen(d, switcherMenu(d)) },
    { id: 'school-academics', group: 'Schools overview', title: '3 · A school opened: its Academics overview', why: 'The row makes Suryodaya Secondary the active school and opens its Academics overview with “‹ Schools” (§11.7). The figures are the school’s own and match its row: 212 of 598 marked, 14 of 40 classes. The switcher names the school by its short name, never truncated, and opens the menu again.', render: (d) => schoolAcademics(d) },
    { id: 'account-admin', group: 'Getting there', title: '4 · Phone: the account sheet’s school row', why: 'A multi-school admin’s account sheet starts with the active school; “Switch school” opens /schools (W4-6). Desktop and tablet show the same account menu as a popover from the avatar.', render: (d) => accountWithSchool(d) },
  ],
}
