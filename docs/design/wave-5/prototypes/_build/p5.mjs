// P-5 · Roll call and marks entry (teacher), phone / tablet / desktop.
import { A, EXT, hint, av, frame, header, icon, list, wide } from './kit.mjs'
import { navFor } from './shared.mjs'
import { classroom } from './nav.mjs'

const IDS = new Set(['classroom', 'rollcall', 'rollcall-marked', 'rollcall-more', 'rollcall-saved', 'rollcall-large', 'marks', 'marks-saved'])
const to = (k) => (IDS.has(k) ? k : EXT)

const B7 = ['Bina Rai', 'Anisha Gurung', 'Chiran Thapa', 'Dikshya KC', 'Ishan Maharjan', 'Jyoti Basnet', 'Kushal Pandey', 'Lasata Shakya', 'Mohan Tamang', 'Nisha Karki', 'Pratik Bhattarai', 'Rojina Magar', 'Sabin Adhikari', 'Aarav Shrestha', 'Trishna Gurung', 'Unnati Ghimire', 'Yogesh Bhandari', 'Sneha Joshi', 'Rohan Dahal', 'Prakriti Acharya', 'Sudip Koirala', 'Elina Bista', 'Milan Chaudhary', 'Asmita Neupane', 'Gaurav Sherpa', 'Riya Maharjan']
// R = Remote (joined from home; counts as present), E = Excused (counted apart). Both sit behind “more”.
const MARKED = { 'Mohan Tamang': 'a', 'Rojina Magar': 'a', 'Kushal Pandey': 'l', 'Lasata Shakya': 'e', 'Sabin Adhikari': 'r' }
const LARGE = ['Abhishek Thapa', 'Anjali Shrestha', 'Bhawana Rijal', 'Bishal Gurung', 'Chandani Rai', 'Dinesh Khadka', 'Esha Maskey', 'Ganesh Poudel', 'Hari Bhusal', 'Indira Lama', 'Januka Bista', 'Kabita Dahal', 'Kapil Shahi', 'Manisha Tiwari', 'Nabin Oli', 'Ojaswi Karki', 'Prabin Rana', 'Puja Neupane', 'Rabin Ghale', 'Riya Chaudhary', 'Sabina Koirala', 'Santosh Bhandari', 'Shristi Malla', 'Sudip Dangol', 'Sunita Rawal', 'Suraj Mahat', 'Tara Bohara', 'Ujjwal Pokhrel', 'Yamuna Thakuri', 'Yogesh Sapkota', 'Om Prakash Joshi', 'Pabitra Sunuwar', 'Rabin Thakuri', 'Sushila Rana']

const pa = (st, live = true) => {
  const s = (k, t) => `<span class="${st === k ? k : ''}"${live ? ` role="radio" aria-checked="${st === k}"` : ''}>${t}</span>`
  // P, A and L are always visible; E and R sit behind one "more" control (round 4, one mark set everywhere).
  // When a student has E or R, the more control shows that letter.
  const more = st === 'e' || st === 'r' ? `<span class="${st} mo"${live ? ` role="radio" aria-checked="true" aria-haspopup="menu" aria-label="${st === 'e' ? 'Excused' : 'Remote'}, more marks"` : ''}>${st.toUpperCase()}</span>` : `<span class="mo"${live ? ' aria-haspopup="menu" aria-label="More marks: Excused, Remote"' : ''}>⋯</span>`
  return `<span class="pa" role="radiogroup">${s('p', 'P')}${s('a', 'A')}${s('l', 'L')}${more}</span>`
}
const tone = { p: ['ok', 'Present'], a: ['bad', 'Absent'], l: ['warn', 'Late'], e: ['neu', 'Excused'], r: ['ok', 'Remote'] }

function counts(marks, names) {
  const c = { p: 0, a: 0, l: 0, e: 0, r: 0 }
  names.forEach((n) => c[marks[n] || 'p']++)
  return c
}

function rollRows(dev, names, marks, saved) {
  const rows = names.map((n, i) => {
    const st = marks[n] || 'p'
    return {
      lead: av(n),
      title: n,
      // An absence asks for a reason (kept from today's roll call: Sick, Leave, Unknown).
      sub: st === 'a' && !saved ? `Roll ${i + 1} · <span class="rsn" style="display:inline-flex;align-items:center;gap:2px;font-weight:600;color:var(--tint)">${n === 'Mohan Tamang' ? 'Reason: Sick' : 'Add a reason'}${icon('down', 14, 2.4)}</span>` : st === 'a' && saved ? `Roll ${i + 1} · ${n === 'Mohan Tamang' ? 'Sick' : 'Reason not given'}` : `Roll ${i + 1}`,
      right: saved ? `<span class="pill ${tone[st][0]}">${tone[st][1]}</span>` : pa(st),
      first: i === 0,
      chev: false,
    }
  })
  if (dev === 'ph') return list(rows)
  const half = Math.ceil(rows.length / 2)
  return `<div class="grid2" style="gap:12px">${list(rows.slice(0, half))}${list(rows.slice(half).map((r) => ({ ...r, first: false })))}</div>`
}

function rollcallScreen(dev, { marks = {}, saved = false, large = false, more = false } = {}) {
  const names = large ? LARGE : B7
  const c = counts(marks, names)
  // Present counts remote too (R counts as present); excused is counted apart.
  const pres = c.p + c.r, extra = `${c.r ? ` (${c.r} remote)` : ''}`, exc = c.e ? ` · ${c.e} excused` : ''
  // One title rule (L-16): the classroom's name, Grade 7 A, on the page, the back link and the breadcrumb.
  const title = large ? 'SEE coaching group' : 'Grade 7 A'
  const head = header({ title: `${title} attendance`, sub: `Sunday 21 Mangsir · ${names.length} students`, back: title, backTo: EXT })
  const sum = saved
    ? `<div class="sum"><b>Saved at 10:47</b><span>· ${pres} present${extra} · ${c.a} absent · ${c.l} late${exc} · you can change it until 4:00 today</span>${A(to('rollcall-marked'), 'disc', `${icon('pencil', 16, 2.2)} Change`)}</div>${list([{ lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">12:15</span>', title: 'Next: Grade 9 A · Science', sub: 'Period 4 · Lab 2 · no roll call: not your class', to: null, first: true }])}<div style="height:12px"></div>`
    : `<div class="sum"><b>Everyone starts present.</b><span>Tap A or L for anyone who isn’t; ⋯ has Excused and Remote.</span></div>`
  const search = names.length > 30 ? `<div class="tbar"><div class="tr1"><div class="search">${icon('search', 18, 2)}${hint(`Search ${names.length} students`)}</div></div></div>` : ''
  const dirty = Object.keys(marks).length > 0
  const bar = saved
    ? ''
    : `<div class="save"><span class="rt">${dev === 'ph' ? `<b>${pres} present</b>${c.a} absent · ${c.l} late${exc} · ${dirty ? 'not saved yet' : 'not saved'}` : `<b>${pres} present${extra} · ${c.a} absent · ${c.l} late${exc}</b>${dirty ? 'Not saved yet. Saving marks the class as taken; until then it is kept on this device.' : 'Not saved yet. Saving marks the class as taken.'}`}</span>${A(to(large ? 'rollcall-large' : 'rollcall-saved'), 'btn pri', `${icon('check', 18, 2.4)}Save attendance`)}</div>`
  const nav = navFor('teacher', to, { place: 'classes', crumbs: [['Today', EXT], ['Classrooms', EXT], [title, to('classroom')], ['Attendance']], ...(saved ? { pushed: { backTo: EXT, action: null } } : { task: true }) })
  // The more menu, open for Lasata Shakya: a sheet on the phone, a menu on wide screens.
  const opts = `<div class="gl" style="background:var(--tert)">${[['e', 'Excused', 'Absent with permission; counted apart, not as absent'], ['r', 'Remote', 'Joined from home; counts as present'], ['n', 'Add a note', 'Seen by the class teacher and the office']].map(([k, t, s], i) => A(null, 'row', `<span class="pa" style="pointer-events:none"><span class="${k === 'e' ? 'e' : ''}" style="${k === 'n' ? 'font-size:18px' : ''}">${k === 'n' ? '✎' : k.toUpperCase()}</span></span><span class="rt"><b>${t}</b><small>${s}</small></span>${k === 'e' ? icon('check', 18, 2.6, 'color:var(--tint)') : ''}`, `style="min-height:56px;padding:6px 14px;gap:12px"${i === 0 ? ' role="menuitemradio" aria-checked="true"' : ''}`)).join('')}</div>`
  const overlay = !more ? '' : dev === 'ph'
    ? `<div class="scrim"></div><div class="sheet" role="dialog" aria-label="More marks for Lasata Shakya"><div class="grab"></div><div class="shd"><span class="l"></span><span class="t">Lasata Shakya · Roll 8</span>${A(to('rollcall-marked'), 'r', 'Done')}</div><div class="body">${opts}</div></div>`
    : `<div class="pop" role="menu" aria-label="More marks for Lasata Shakya" style="left:${dev === 'dt' ? 400 : 90}px;right:auto;top:380px;bottom:auto;width:340px"><div style="font-size:13px;font-weight:600;color:var(--tx2);margin:2px 4px 8px">Lasata Shakya · Roll 8</div>${opts}</div>`
  return frame(dev, nav, `${head}${sum}${search}${rollRows(dev, names, marks, saved)}`, bar + overlay)
}

// ---- Marks entry ------------------------------------------------------------

const B8 = [
  ['Aashish Karki', 61, 22], ['Barsha Thapa', 55, 20], ['Bibek Sunar', 42, 18], ['Chhiring Sherpa', 68, 24], ['Dilasha Pant', 47, 21],
  ['Dipendra Yadav', 39, 16], ['Elina Shrestha', 71, 25], ['Hemanta KC', 50, 19], ['Isha Lamichhane', 58, 23], ['Janak Bohara', 64, 21],
  ['Kalpana Rawal', 52, 20], ['Kamal Oli', 45, 17], ['Karuna Shah', 66, 24], ['Kebin Lama', 59, 22], ['Kripa Thapa', 70, 23],
  ['Kushal Adhikari', 48, 18], ['Kusum Khatri', 62, 21], ['Lalit Bista', 54, 20], ['Laxman Dangi', 43, 19], ['Kabita Joshi', 57, 21], ['Kiran Bogati', '82'],
  ['Laxmi Chaudhary'], ['Manoj Rai'], ['Niruta Gurung'], ['Pooja Mahato'], ['Roshan Thapa Magar'],
]
const grade = (t) => (t >= 90 ? 'A+' : t >= 80 ? 'A' : t >= 70 ? 'B+' : t >= 60 ? 'B' : t >= 50 ? 'C+' : t >= 40 ? 'C' : t >= 35 ? 'D' : 'NG')

function markCell(v, max, state) {
  if (state === 'bad') return `<span class="mk bad f" aria-invalid="true">${v}</span>`
  if (state === 'f') return `<span class="mk f">${v ?? ''}</span>`
  if (v === undefined) return `<span class="mk e">–</span>`
  return `<span class="mk">${v}</span>`
}

function marksScreen(dev, saved = false) {
  const N = B8.length, entered = saved ? N - 1 : B8.filter((r) => typeof r[1] === 'number').length
  const head = header({ title: 'Science marks', sub: 'Second term · Grade 8 A · theory 75 + practical 25', back: 'Grade 8 A', backTo: EXT })
  // Saved: Manoj Rai was absent for the exam (AB); a mark can also be EX (exempt).
  const K = B8.findIndex((r) => r[0] === 'Kiran Bogati')
  const data = saved ? B8.map((r, i) => (i < K ? r : r[0] === 'Manoj Rai' ? [r[0], 'AB', 'AB'] : [r[0], [62, 49, 57, 44, 66, 53][i - K], [22, 18, 20, 17, 23, 19][i - K]])) : B8
  const rows = data.map((r, i) => {
    const [n, th, pr] = r
    const bad = !saved && th === '82'
    const total = typeof th === 'number' && typeof pr === 'number' ? th + pr : null
    return { n, i, th, pr, bad, total, focus: !saved && i === K }
  })
  const tot = data.map((r) => (typeof r[1] === 'number' && typeof r[2] === 'number' ? r[1] + r[2] : null)).filter((x) => x !== null)
  const avg = Math.round(tot.reduce((a, b) => a + b, 0) / tot.length)
  const sum = saved
    ? `<div class="sum"><b>${N - 1} entered, 1 absent · saved at 11:20</b><span>· class average ${avg} (${grade(avg)}) from the ${N - 1} totals · editable until results are published</span></div>`
    : `<div class="sum"><b>${entered} of ${N} entered</b><span>· ${N - entered} left · type a mark, AB for absent or EX for exempt</span></div>`
  const err = `<div class="t-bad" style="font-size:13px;font-weight:600;margin-top:4px">Theory is out of 75</div>`
  let body
  if (wide(dev)) {
    const tpl = '56px 2.2fr 96px 96px 80px 72px'
    body = `<div class="tbl"><div class="th" style="grid-template-columns:${tpl}"><span>Roll</span><span>Student</span><span class="r">Theory /75</span><span class="r">Practical /25</span><span class="r">Total</span><span class="r">Grade</span></div>${rows
      .map((r) => `<div class="tr" style="grid-template-columns:${tpl}"${r.i === 0 ? ' data-row="1"' : ''}><span class="c2">${r.i + 1}</span><span class="nm">${av(r.n)}<span>${r.n}${r.bad ? err : ''}</span></span><span class="r">${markCell(r.th, 75, r.bad ? 'bad' : '')}</span><span class="r">${markCell(r.pr, 25)}</span><span class="r"><b>${r.total ?? '–'}</b></span><span class="r c2">${r.total !== null ? grade(r.total) : ''}</span></div>`)
      .join('')}</div>`
  } else {
    const rr = rows.map((r) => ({
      lead: av(r.n),
      title: r.n,
      sub: r.bad ? '<span class="t-bad" style="font-weight:600">Theory is out of 75</span>' : `Roll ${r.i + 1}${r.total !== null ? ` · total ${r.total}${dev === 'tb' ? ` · ${grade(r.total)}` : ''}` : ''}`,
      right: `<span style="display:flex;gap:8px">${markCell(r.th, 75, r.bad ? 'bad' : '')}${markCell(r.pr, 25)}</span>`,
      first: r.i === 0,
      chev: false,
    }))
    const colHead = `<div style="display:flex;justify-content:flex-end;gap:8px;padding:0 14px 6px;font-size:12px;font-weight:600;color:var(--tx2)"><span style="width:72px;text-align:right;white-space:nowrap">Theory /75</span><span style="width:72px;text-align:right;white-space:nowrap">Practical /25</span></div>`
    body = colHead + list(rr)
  }
  // Save is blocked while a mark is invalid; the bar links to it.
  const bar = saved ? '' : `<div class="save"><span class="rt"><b>${entered} of ${N} entered · 1 mark to fix</b>${A(null, '', `Go to the mark to fix ${icon('right', 14, 2.4)}`, 'style="color:var(--bad-fg);font-weight:600;display:inline-flex;align-items:center;gap:2px"')}</span>${A(to('marks-saved'), 'btn pri', `${icon('check', 18, 2.4)}Save marks`, 'aria-disabled="true" title="Fix the mark over 75 first" style="opacity:.55"')}</div>`
  const nav = navFor('teacher', to, { place: 'classes', crumbs: [['Today', EXT], ['Classrooms', EXT], ['Grade 8 A', EXT], ['Second-term marks']], ...(saved ? { pushed: { backTo: EXT, action: null } } : { task: true }) })
  return frame(dev, nav, `${head}${sum}${body}`, bar)
}

const intro = `<h2>P-5 · Roll call and marks</h2>
The two jobs a teacher does every day, as task screens: on the phone the dock hides; on every width a sticky save bar holds the count and the one action, and the page title says which class and day. Desktop and tablet keep the existing shell (top bar with sidebar or icon rail) and show the rows in two columns (roll call) or a table (marks). One mark sheet component serves every width.<br><br><b>Kept from today’s screens:</b> absence reasons, the day lock (Change works until the school’s lock time), holidays (no roll call on a closed day), and the offline queue (unsaved changes stay on the device).<br><br>
<b>One title rule (L-16):</b> a classroom is called by its name, Grade 7 A, on the classroom page, the roll call, the marks page, every back link and the breadcrumb; the grade, class teacher or subject is the subtitle. Production calls the same classroom “ECD UKG SECTION A” on the phone and “World Around US” (a course) on desktop and on the roll-call back link.<br><b>The classroom page (screen 0):</b> production’s dark hero banner, used by no other screen, is dropped. The page opens on the same band as every overview (owner’s T shape), and has one heading per section, so the H1 “Progress” + H2 “Progress” pair goes (L-18).<br><b>Roll call (Grade 7 A, Sunday 21 Mangsir, 26 students):</b> everyone starts present; <b>P, A and L are always visible; E (Excused) and R (Remote) sit behind one “⋯” control</b>, the same on phone and desktop (production desktop shows all five plus a note; the phone shows three). R means the student joined from home and counts as present; E is absence with permission, counted apart. The bar counts as you tap. Search appears only for a group of more than 30. An absent student gets a reason (Sick, Leave, or Add a reason). The bar says “Not saved yet. Saving marks the class as taken.” Saving writes once; unsaved changes stay on the device (Q6). The saved state gives the lock time and the next class. Taken is what moves Today’s “113 of 272 marked” (Q7).<br>
<b>Marks (Second term Science, Grade 8 A):</b> theory out of 75 and practical out of 25, total and grade as you type, “20 of 26 entered” in the header and the bar (the teacher’s Today card says the same), a mark can be AB (absent) or EX (exempt), and a mark over the full marks is caught in place: Save stays off and the bar links to the mark to fix. The class average comes from the entered totals.`

const B7MARKS = MARKED
export default {
  dir: 'P-5-roll-call-and-marks',
  title: 'P-5 · Roll call and marks (wave 5)',
  intro,
  introText: 'P-5 · Roll call and marks. Task screens: dock hidden, sticky save bar with the live count. Roll call: everyone starts present, P/A/L with E and R behind “more”, search only above 30 students, one save (Q6, Q7). Marks: theory /75 + practical /25, “20 of 26 entered”, over-limit caught in place. One title rule: Grade 7 A everywhere (L-16); no dark hero (the band instead); no duplicate Progress heading (L-18).',
  questions: [
    '**E and R behind “more”.** P, A and L stay visible; Excused and Remote open from ⋯ on every width, and the ⋯ shows E or R once chosen. Remote counts as present; Excused is counted apart from absent. Confirm both meanings.',
    '**Late counts as present** for “marked” and for the attendance percentage (Q7 defines taken, not late). Keep, or count late separately in the percentage?',
    '**Editing a saved roll call.** The boards allow “Change” until the attendance policy locks the day. Is the lock time a school setting (Attendance policy, P-4), or fixed?',
    '**Marks split.** The boards use theory 75 + practical 25 for Science. Is the split set per subject in Exams setup, and do subjects without a practical show one column?',
  ],
  screens: [
    { id: 'classroom', group: 'The classroom', title: '0 · Grade 7 A: the band, not a dark hero', today: { ph: 'phone/05-classroom-detail.jpg', dt: 'desktop/05-classroom-detail.jpg' }, closes: ['L-16', 'L-18'],
      changed: 'Production: the phone titles this classroom by its section, desktop by its course, and desktop opens on a dark hero banner no other screen uses. Progress repeats its own name as H1 and H2 (L-18). Proposed: the title is the classroom’s name on every surface, with grade and class teacher as the subtitle (L-16); the hero becomes the system’s band; each section has one heading.',
      why: 'The band’s header row is today’s period (Science 10:30, the topic). Its strip is the class: faces, 26 students, Room 12. Its columns: Attendance today (Not marked, due by 11:00), This month 93% present, Second-term marks 4 of 7 subjects (Science 20 of 26 entered), Absent 3+ days 1. Below: Students (first three by roll, “All 26”) and today’s Timetable. Phone: the dock becomes back + Take attendance + Enter marks. Drawn for the principal; the teacher’s view is the same page with “your classroom”.', render: (d) => classroom(d, to) },
    { id: 'rollcall', group: 'Roll call', title: '1 · Roll call: everyone starts present', today: { ph: 'phone/06-roll-call.jpg', tb: 'tablet/04-roll-call.jpg', dt: 'desktop/06-roll-call.jpg' }, closes: ['L-16'], changed: 'Production: P/A/L on the phone, P/A/L/E/R plus a note on desktop, and a back link that names the course instead of the classroom. Proposed: P, A and L on every width with E and R behind ⋯, and “Grade 7 A attendance” with “‹ Grade 7 A”.', why: 'Opened from Today’s “Take attendance” or the classroom page. The dock hides; the save bar shows “26 present · 0 absent · 0 late”. No search: the class has 30 or fewer. Tablet and desktop put the 26 rows in two columns so the whole class fits. P / A / L is a radio group with 44 px targets; ⋯ holds Excused and Remote.', render: (d) => rollcallScreen(d) },
    { id: 'rollcall-marked', group: 'Roll call', title: '2 · Roll call: five marked', today: { ph: 'phone/06-roll-call.jpg', tb: 'tablet/04-roll-call.jpg', dt: 'desktop/06-roll-call.jpg' }, closes: [], changed: 'Production desktop shows five mark buttons on every row. Proposed: three, and ⋯ shows the letter once E or R is chosen (Lasata Shakya E, Sabin Adhikari R).', why: 'Two absent, one late, one excused, one remote: each absence asks for a reason (Mohan Tamang: Sick; Rojina Magar: Add a reason). Remote counts as present, so the bar reads “22 present (1 remote) · 2 absent · 1 late · 1 excused”. The bar counts live and says saving marks the class as taken; until then changes stay on this device (Q6). One save writes the whole class once.', render: (d) => rollcallScreen(d, { marks: B7MARKS }) },
    { id: 'rollcall-more', group: 'Roll call', title: '3 · The ⋯ control: Excused, Remote, a note', today: { ph: 'phone/06-roll-call.jpg', tb: 'tablet/04-roll-call.jpg', dt: 'desktop/06-roll-call.jpg' }, closes: [], changed: 'Production desktop puts E, R and a note field on every row. Proposed: one menu per student, opened from ⋯: a sheet on the phone, a menu beside the row on wide screens.', why: 'Excused: absent with permission, counted apart, never as absent. Remote: joined from home, counts as present (as in the code today). Add a note: seen by the class teacher and the office. Choosing one closes the menu and the ⋯ shows E or R.', render: (d) => rollcallScreen(d, { marks: B7MARKS, more: true }) },
    { id: 'rollcall-saved', group: 'Roll call', title: '4 · Roll call: saved', today: { ph: 'phone/06-roll-call.jpg', tb: 'tablet/04-roll-call.jpg', dt: 'desktop/06-roll-call.jpg' }, closes: ['L-2'], changed: 'Production shows a percentage on Home as soon as anyone is marked. Proposed: saving Grade 7 A moves Today to “139 of 272 marked · 5 of 10 classrooms taken”, still with no percentage.', why: 'Saved at 10:47 with the counts and the lock time (“you can change it until 4:00 today”); rows become status pills; the next step is the teacher’s next class (Grade 9 A at 12:15). Grade 7 A now counts as taken, so Today shows 139 of 272 marked and 5 of 10 classrooms taken.', render: (d) => rollcallScreen(d, { marks: B7MARKS, saved: true }) },
    { id: 'rollcall-large', group: 'Roll call', title: '5 · A group of more than 30: search appears', today: {}, closes: [], changed: 'Not captured: production has no combined group. The rule is new: search above 30 students.', why: 'A combined group of 34 students gets a search field above the rows; at 30 or fewer it never shows, so a full classroom (up to 30 here) never needs it. Everything else is the same screen.', render: (d) => rollcallScreen(d, { large: true }) },
    { id: 'marks', group: 'Marks', title: '6 · Marks entry: 20 of 26', today: { ph: 'phone/07-classroom-progress.jpg' }, closes: ['L-18'], changed: 'Production’s classroom Progress (where marks live on the phone) has H1 “Progress” and H2 “Progress”. Proposed: one title, “Science marks”, with the term and classroom as the subtitle.', why: 'Second term Science for Grade 8 A: theory /75 and practical /25 per student, total and grade as you type (desktop shows the grade column; tablet in the row; phone the total). Kiran Bogati’s 82 is over 75 and is flagged in place; Save stays off and the bar offers “Go to the mark to fix”. “20 of 26 entered” is the same count as the teacher’s Today card (6 left).', render: (d) => marksScreen(d) },
    { id: 'marks-saved', group: 'Marks', title: '7 · Marks entry: saved', today: { ph: 'phone/07-classroom-progress.jpg' }, closes: [], changed: 'As screen 6: one heading, and the saved state says what the average is computed from.', why: '25 entered and Manoj Rai marked AB (absent), saved at 11:20. The class average is computed from the 25 totals. Marks stay editable until results are published from Exams.', render: (d) => marksScreen(d, true) },
  ],
}
