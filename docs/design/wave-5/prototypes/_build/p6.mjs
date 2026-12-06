// P-6 · Schools overview under /schools (Q5, W3-I): the phone Schools hub
// (HIG system §11.7) widened, for an organization admin with 2+ schools.
import { A, EXT, hint, cc, frame, header, icon, list, oband, row, wide } from './kit.mjs'
import { navFor } from './shared.mjs'
import { academicsOverview } from './overviews.mjs'
import { account } from './nav.mjs'

const IDS = new Set(['schools', 'school-academics', 'account-admin', 'switcher'])
const to = (k) => (IDS.has(k) ? k : k === 'account' ? 'account-admin' : k === 'academics' ? 'school-academics' : EXT)

// Invented group. Suryodaya Secondary carries the shared figures of P-1…P-5 (272 students,
// 113 marked, 4 of 10 classrooms; fees as Finance shows them: 61.0 lakh of NPR 2.61 crore, 23%, L-21).
// Three schools in three districts, each named (L-25). Sorted: needs you first, then by name.
const SCHOOLS = [
  {
    ini: 'SM', name: 'Suryodaya Montessori', place: 'Kathmandu', students: 74, classes: 6, marked: 0, cmarked: 0,
    week: [97, 96, 98, 95, 97, 96], paid: 58, billed: '18.2 lakh', collected: '10.6 lakh',
    flag: ['warn', 'Not marked'], moment: 'Attendance was due by 10:30', tone: 'warn',
  },
  {
    ini: 'SS', name: 'Suryodaya Secondary School', place: 'Lalitpur', students: 272, classes: 10, marked: 113, cmarked: 4,
    week: [94, 95, 93, 96, 94, 92], paid: 23, billed: '2.61 crore', collected: '61.0 lakh',
    moment: '6 classrooms to mark by 11:00', tone: null,
  },
  {
    ini: 'SB', name: 'Suryodaya Basic School', place: 'Bhaktapur', students: 186, classes: 8, marked: 186, cmarked: 8, present: 173, pct: 93,
    week: [92, 94, 91, 95, 93, 94, 93], paid: 41, billed: '96.5 lakh', collected: '39.6 lakh',
    moment: '2 staff can’t sign in', tone: null,
  },
]
const TOTAL = { schools: 3, districts: 3, students: 532, marked: 299, classes: 24, cmarked: 12, paid: 30, billed: '3.76 crore', collected: '1.11 crore' }

const ring = (part, whole, size = 32) => {
  const r = size / 2 - 3
  const c = 2 * Math.PI * r
  const f = whole ? part / whole : 0
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${part} of ${whole} classrooms taken" style="flex:none"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--tert)" stroke-width="4"></circle>${part ? '' : '<!--'}<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--tint)" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"></circle>${part ? '' : '-->'}</svg>`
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

const attLine = (s) => (s.cmarked === s.classes ? `<b style="color:var(--tx)">${s.pct}% present</b> · all ${s.classes} classrooms` : `${s.marked} of ${s.students} marked · ${s.cmarked} of ${s.classes} classrooms`)
// One urgent tone: only a needs-you item is coloured; the rest is plain secondary text.
const momentStyle = (s) => (s.tone ? `color:var(--${s.tone}-fg);font-weight:600` : 'color:var(--tx2)')
const school = (s) => `<span class="av" style="background:var(--gold-s);color:var(--gold-i)">${s.ini}</span>`

function cardRow(s, i, dev) {
  const extra = dev === 'tb' ? `<span style="display:flex;align-items:center;gap:14px;flex:none"><span style="display:flex;flex-direction:column;align-items:center;gap:2px">${spark(s.week)}<small style="font-size:11px;color:var(--tx3)">last 7 days</small></span><span style="display:flex;flex-direction:column;align-items:center;gap:2px">${ring(s.cmarked, s.classes)}<small style="font-size:11px;color:var(--tx3)">classrooms</small></span></span>` : ''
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
      `<span class="nm">${school(s)}<span style="display:flex;flex-direction:column;min-width:0"><b style="font-weight:600">${s.name}</b><small class="t-2" style="font-size:13px">${s.place}</small></span></span><span style="display:flex;align-items:center;gap:10px">${ring(s.cmarked, s.classes, 28)}<span style="font-size:14px">${s.cmarked === s.classes ? `<b>${s.pct}% present</b>` : `${s.marked} of ${s.students} marked`}<br><span class="t-2" style="font-size:13px">${s.cmarked} of ${s.classes} classrooms</span></span></span><span>${spark(s.week)}</span><span style="font-size:14px;white-space:nowrap"><b>${s.paid}%</b> <span class="t-2">of NPR ${s.billed}</span></span><span style="font-size:14px;${momentStyle(s)}">${s.flag ? `<span class="pill ${s.flag[0]}">${s.flag[1]}</span><br><span class="t-2" style="font-weight:400;font-size:13px">was due by 10:30</span>` : s.moment}</span><span class="chev">${icon('right', 18, 2)}</span>`,
      `style="grid-template-columns:${tpl};min-height:68px"${i === 0 ? ' data-row="1"' : ''}`,
    ),
  ).join('')
  return `<div class="tbl">${th}${trs}</div>`
}

const SCH_NAV = { name: 'All schools', sub: '3 schools', on: true, to: 'switcher', mono: '3' }
// The group band (owner's T shape): one strip of schools, then the group's figures, each adding up from the rows.
const schoolTile = (s) => A(to(s.ini === 'SS' ? 'school-academics' : 'x'), s.cmarked === 0 ? 'nm' : '', `<b>${s.name.replace('Suryodaya ', '').replace(' School', '')}</b>${s.place} · ${s.cmarked === s.classes ? `${s.pct}% present` : s.cmarked ? `${s.cmarked} of ${s.classes} taken` : 'Not marked'}<span class="mini"><i style="width:${Math.round((s.marked / s.students) * 100)}%"></i></span>`, `aria-label="${s.name}, ${s.place}" title="${s.name}"`)
const SS_NAV = { name: 'Suryodaya Secondary', sub: 'Organization admin', to: 'switcher', mono: 'SS' }

function switcherMenu(dev) {
  const item = (mono, name, sub, on, link) => A(link, 'row', `<span class="av" style="background:var(--gold-s);color:var(--gold-i);width:32px;height:32px;font-size:12px">${mono}</span><span class="rt"><b style="font-weight:600">${name}</b><small>${sub}</small></span>${on ? `<span style="color:var(--tint)">${icon('check', 18, 2.6)}</span>` : ''}`, 'style="min-height:52px"')
  const left = dev === 'dt' ? 12 : 72
  return `<div class="pop" role="menu" aria-label="Switch school" style="left:${left}px;top:60px;bottom:auto;width:320px"><div class="search" style="margin:0 0 10px">${icon('search', 18, 2)}${hint('Find a school')}</div><div class="gl">${item('3', 'All schools', 'The group: 532 students', true, 'schools')}</div><div class="lh" style="margin:12px 4px 6px">Schools</div><div class="gl">${SCHOOLS.map((s) => item(s.ini, s.name, s.place, false, s.ini === 'SS' ? 'school-academics' : null)).join('')}</div><p class="t-2" style="font-size:12.5px;margin:10px 4px 0">Past 10 schools the list scrolls and the search filters it.</p></div>`
}

function schoolsScreen(dev, overlay = '') {
  const head = header({ title: 'Schools', sub: 'Suryodaya Education Group · Sunday 21 Mangsir', action: wide(dev) ? A(EXT, 'btn', `${icon('plus', 18, 2.4)}Add a school`) : '' })
  const sum = oband({
    head: `<span><b>Suryodaya Education Group</b></span><span>· ${TOTAL.schools} schools in ${TOTAL.districts} districts: Kathmandu, Lalitpur, Bhaktapur</span>`,
    strip: `<div class="rooms" style="grid-template-columns:repeat(3,minmax(0,1fr))" aria-label="The schools today">${SCHOOLS.map(schoolTile).join('')}</div>`,
    sections: [
      { tone: 'blue', label: 'Students', value: TOTAL.students, unit: 'active', caption: SCHOOLS.map((s) => s.students).join(' + ') },
      { tone: 'teal', label: 'Attendance', value: TOTAL.marked, unit: `of ${TOTAL.students} marked`, bar: [[TOTAL.marked, 'done'], [TOTAL.students - TOTAL.marked, 'rest']], barLabel: `${TOTAL.marked} of ${TOTAL.students} marked`, caption: `${TOTAL.cmarked} of ${TOTAL.classes} classrooms taken` },
      { tone: 'gold', label: 'Fees paid', value: `${TOTAL.paid}%`, unit: `of NPR ${TOTAL.billed}`, caption: `NPR ${TOTAL.collected} collected this year · by value` },
      { tone: 'orange', label: 'Needs you', value: 2, unit: 'items', caption: 'Montessori not marked · 2 staff can’t sign in' },
    ],
  })
  const rows = dev === 'dt' ? deskTable() : `<div class="gl">${SCHOOLS.map((s, i) => cardRow(s, i, dev)).join('')}</div>`
  const note = `<p class="t-2" style="font-size:13px;margin:8px 4px 0">Needs you first, then by name. Fees paid is by value, this school year.</p>`
  const group = `<section><h2 class="sh">The group</h2>${list([
    { lead: cc('blue', 'grid'), title: 'Organization', sub: '3 schools in 3 districts · admins · in Settings', to: EXT },
    { lead: cc('violet', 'school'), title: 'Association', sub: 'PABSON · Bagmati Province', val: 'Member', to: EXT },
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
<b>One shape on every width (round 4):</b> production has a real Schools hub on the phone, while desktop redirects /schools to Settings › Organization. Proposed: the hub on every width, opened from the switcher; Organization stays in Settings for schools and admins.<br><b>The group band (owner’s T shape):</b> header row (the group, 3 schools in 3 districts, each named, L-25), a strip with one tile per school, and four columns: Students 532, Attendance 299 of 532 marked, Fees paid 30% of NPR 3.76 crore, Needs you 2.<br><b>One row per school</b>, needs you first: attendance by the Today rule (“113 of 272 marked · 4 of 10 classrooms” until every classroom is taken, then “93% present”), the classrooms-taken ring, the last 7 school days as a labelled sparkline (today’s point only when complete), fees paid by value, and the school’s one most urgent thing. Only a needs-you item is coloured. Every row opens that school. The band adds up: 74 + 272 + 186 = 532 students; 0 + 113 + 186 = 299 marked; NPR 10.6 + 61.0 + 39.6 lakh = 1.11 crore of 3.76 crore billed (30%). <b>Suryodaya Secondary’s fees are Finance’s own figures</b> (61.0 lakh of NPR 2.61 crore, 23%), not a separate computation (L-21). The group belongs to PABSON; no foreign education authority appears (L-26).<br>
<b>The way in:</b> the top bar’s school switcher is a menu on desktop and tablet (round 3): search, “All schools” (opens /schools), then each school. On the phone it is the account sheet’s school row (W4-6). Not a dock tab: five places plus the account circle need about 400 px, and a phone has 375. Module badges are hidden on /schools, because they count one school’s work.<br>
<b>Known gap:</b> past 10 schools the rows need paging or grouping; the switcher menu scrolls and its search filters. Not drawn.<br>
Suryodaya Secondary School carries the same figures as P-1 to P-5. The other two schools and the group are invented.`

export default {
  dir: 'P-6-schools-overview',
  title: 'P-6 · Schools overview (wave 5)',
  intro,
  introText: 'P-6 · Schools overview, /schools, for admins with 2+ schools (Q5). One row per school, needs you first: attendance by the Today rule, labelled sparkline, fees paid by value, the top item; rows open the school. The group line adds up (532 students, 299 marked, 30% paid). Opened from the top bar’s school switcher menu (desktop and tablet) and the account sheet’s school row (phone).',
  questions: [
    '**Opening a school.** Following §11.7, a row makes that school active and opens its Academics overview with “‹ Schools” (screen 3). Should it open that school’s Today instead?',
    '**Group figures.** The boards add up students, students marked and fees paid across schools. Should the group page also show one Owed figure, or keep it per school?',
    '**One shape.** The hub replaces the desktop redirect to Settings › Organization, so /schools is the same page on every width. Agreed?',
    '**More than 10 schools.** Page the rows, or group them (by region)? The boards stop at 3.',
  ],
  screens: [
    { id: 'schools', group: 'Schools overview', title: '1 · Schools: the group band, then one row per school', today: { ph: 'phone/19-schools.jpg', dt: 'desktop/18-schools-redirect-org.jpg' }, closes: ['L-21', 'L-25', 'L-26'], changed: 'Production: the phone hub shows fees “39.6 lakh of 3.0 crore” while desktop Finance says 2.62 crore billed for the same school and year (L-21); desktop redirects to Organization, which says “17 schools in 6 districts” above a table of “No district” (L-25) and lists a US education authority on a PABSON tenant (L-26). Proposed: one hub on every width; each school’s fees are Finance’s figures; every school has its district and the header counts them; the group’s association is PABSON.', why: 'The band first: the group, its districts, a tile per school, and four figures that add up from the rows. Then phone and tablet: card rows with four short lines (name, attendance, fees, the most urgent thing); tablet adds the labelled sparkline and the classrooms ring. Desktop: the same rows as a table. Montessori comes first: attendance was due by 10:30 and no classroom is taken, so it is the only coloured item. The switcher reads “All schools”; no module badges here. Click Suryodaya Secondary School.', render: (d) => schoolsScreen(d) },
    { id: 'switcher', group: 'Schools overview', title: '2 · The school switcher is a menu', devices: ['tb', 'dt'], today: { dt: 'desktop/18-schools-redirect-org.jpg' }, closes: [], changed: 'Production desktop sends /schools to Settings › Organization. Proposed: the switcher menu’s “All schools” opens the hub.', why: 'Desktop and tablet: the switcher in the top bar always has a chevron and opens a menu: Find a school, All schools (this page), then each school by its full name. Picking a school makes it active and opens its Academics overview. The phone reaches the same through the account sheet (screen 4).', render: (d) => schoolsScreen(d, switcherMenu(d)) },
    { id: 'school-academics', group: 'Schools overview', title: '3 · A school opened: its Academics overview', today: { ph: 'phone/02-academics.jpg', dt: 'desktop/02-academics.jpg' }, closes: ['L-22'], changed: 'Production’s Academics overview has no way back to the group. Proposed: “‹ Schools”, and the same figures as the school’s row.', why: 'The row makes Suryodaya Secondary the active school and opens its Academics overview with “‹ Schools” (§11.7). The figures are the school’s own and match its row: 113 of 272 marked, 4 of 10 classrooms taken. The switcher names the school by its short name, never truncated, and opens the menu again.', render: (d) => schoolAcademics(d) },
    { id: 'account-admin', group: 'Getting there', title: '4 · Phone: the account sheet’s school row', today: { ph: 'phone/16-settings.jpg' }, closes: [], changed: 'Production’s phone Settings has no school switch. Proposed: the active school heads the account sheet, and “Switch school” opens /schools.', why: 'A multi-school admin’s account sheet starts with the active school; “Switch school” opens /schools (W4-6). Desktop and tablet show the same account menu as a popover from the avatar.', render: (d) => accountWithSchool(d) },
  ],
}
