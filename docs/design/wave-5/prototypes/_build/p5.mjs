// P-5 · Roll call and marks entry (teacher), phone / tablet / desktop.
import { A, EXT, av, frame, header, icon, list, wide } from './kit.mjs'
import { navFor } from './shared.mjs'

const IDS = new Set(['rollcall', 'rollcall-marked', 'rollcall-saved', 'rollcall-large', 'marks', 'marks-saved'])
const to = (k) => (IDS.has(k) ? k : EXT)

const B7 = ['Bina Rai', 'Anisha Gurung', 'Chiran Thapa', 'Dikshya KC', 'Ishan Maharjan', 'Jyoti Basnet', 'Kushal Pandey', 'Lasata Shakya', 'Mohan Tamang', 'Nisha Karki', 'Pratik Bhattarai', 'Rojina Magar', 'Sabin Adhikari', 'Aarav Shrestha', 'Trishna Gurung']
const MARKED = { 'Mohan Tamang': 'a', 'Rojina Magar': 'a', 'Kushal Pandey': 'l' }
const LARGE = ['Abhishek Thapa', 'Anjali Shrestha', 'Bhawana Rijal', 'Bishal Gurung', 'Chandani Rai', 'Dinesh Khadka', 'Esha Maskey', 'Ganesh Poudel', 'Hari Bhusal', 'Indira Lama', 'Januka Bista', 'Kabita Dahal', 'Kapil Shahi', 'Manisha Tiwari', 'Nabin Oli', 'Ojaswi Karki', 'Prabin Rana', 'Puja Neupane', 'Rabin Ghale', 'Riya Chaudhary', 'Sabina Koirala', 'Santosh Bhandari', 'Shristi Malla', 'Sudip Dangol', 'Sunita Rawal', 'Suraj Mahat', 'Tara Bohara', 'Ujjwal Pokhrel', 'Yamuna Thakuri', 'Yogesh Sapkota']

const pa = (st, live = true) => {
  const s = (k, t) => `<span class="${st === k ? k : ''}"${live ? ` role="radio" aria-checked="${st === k}"` : ''}>${t}</span>`
  return `<span class="pa" role="radiogroup">${s('p', 'P')}${s('a', 'A')}${s('l', 'L')}</span>`
}
const tone = { p: ['ok', 'Present'], a: ['bad', 'Absent'], l: ['warn', 'Late'] }

function counts(marks, names) {
  const c = { p: 0, a: 0, l: 0 }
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

function rollcallScreen(dev, { marks = {}, saved = false, large = false } = {}) {
  const names = large ? LARGE : B7
  const c = counts(marks, names)
  const title = large ? 'SEE coaching group' : 'Class 7 B'
  const head = header({ title: `${title} attendance`, sub: `Sunday 21 Mangsir · ${names.length} students`, back: title, backTo: EXT })
  const sum = saved
    ? `<div class="sum"><b>Saved at 10:47</b><span>· ${c.p} present · ${c.a} absent · ${c.l} late · you can change it until 4:00 today</span>${A(to('rollcall-marked'), 'disc', `${icon('pencil', 16, 2.2)} Change`)}</div>${list([{ lead: '<span class="val" style="width:52px;font-weight:600;color:var(--tx)">12:15</span>', title: 'Next: Class 9 A · Science', sub: 'Period 4 · Lab 2 · no roll call: not your class', to: null, first: true }])}<div style="height:12px"></div>`
    : `<div class="sum"><b>Everyone starts present.</b><span>Tap A or L for anyone who isn’t.</span></div>`
  const search = large ? `<div class="tbar"><div class="tr1"><div class="search">${icon('search', 18, 2)}<span>Search ${names.length} students</span></div></div></div>` : ''
  const dirty = Object.keys(marks).length > 0
  const bar = saved
    ? ''
    : `<div class="save"><span class="rt">${dev === 'ph' ? `<b>${c.p} present</b>${c.a} absent · ${c.l} late · ${dirty ? 'not saved yet' : 'not saved'}` : `<b>${c.p} present · ${c.a} absent · ${c.l} late</b>${dirty ? 'Not saved yet. Saving marks the class as taken; until then it is kept on this device.' : 'Not saved yet. Saving marks the class as taken.'}`}</span>${A(to(large ? 'rollcall-large' : 'rollcall-saved'), 'btn pri', `${icon('check', 18, 2.4)}Save attendance`)}</div>`
  const nav = navFor('teacher', to, { place: 'classes', crumbs: [['Today', EXT], ['Classrooms', EXT], ['Class 7 B', EXT], ['Attendance']], ...(saved ? { pushed: { backTo: EXT, action: null } } : { task: true }) })
  return frame(dev, nav, `${head}${sum}${search}${rollRows(dev, names, marks, saved)}`, bar)
}

// ---- Marks entry ------------------------------------------------------------

const B8 = [
  ['Aashish Karki', 61, 22], ['Barsha Thapa', 55, 20], ['Bibek Sunar', 42, 18], ['Chhiring Sherpa', 68, 24], ['Dilasha Pant', 47, 21],
  ['Dipendra Yadav', 39, 16], ['Elina Shrestha', 71, 25], ['Hemanta KC', 50, 19], ['Isha Lamichhane', 58, 23], ['Kiran Bogati', '82'],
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
  const entered = saved ? 15 : 9
  const head = header({ title: 'Science marks', sub: 'Second term · Class 8 B · theory 75 + practical 25', back: 'Class 8 B', backTo: EXT })
  // Saved: Manoj Rai was absent for the exam (AB); a mark can also be EX (exempt).
  const data = saved ? B8.map((r, i) => (i < 9 ? r : i === 11 ? [r[0], 'AB', 'AB'] : [r[0], [62, 49, 57, 44, 66, 53][i - 9], [22, 18, 20, 17, 23, 19][i - 9]])) : B8
  const rows = data.map((r, i) => {
    const [n, th, pr] = r
    const bad = !saved && th === '82'
    const total = typeof th === 'number' && typeof pr === 'number' ? th + pr : null
    return { n, i, th, pr, bad, total, focus: !saved && i === 9 }
  })
  const tot = data.map((r) => (typeof r[1] === 'number' && typeof r[2] === 'number' ? r[1] + r[2] : null)).filter((x) => x !== null)
  const avg = Math.round(tot.reduce((a, b) => a + b, 0) / tot.length)
  const sum = saved
    ? `<div class="sum"><b>14 entered, 1 absent · saved at 11:20</b><span>· class average ${avg} (${grade(avg)}) from the 14 totals · editable until results are published</span></div>`
    : `<div class="sum"><b>${entered} of 15 entered</b><span>· 6 left · type a mark, AB for absent or EX for exempt</span></div>`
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
  const bar = saved ? '' : `<div class="save"><span class="rt"><b>${entered} of 15 entered · 1 mark to fix</b>${A(null, '', `Go to the mark to fix ${icon('right', 14, 2.4)}`, 'style="color:var(--bad-fg);font-weight:600;display:inline-flex;align-items:center;gap:2px"')}</span>${A(to('marks-saved'), 'btn pri', `${icon('check', 18, 2.4)}Save marks`, 'aria-disabled="true" title="Fix the mark over 75 first" style="opacity:.55"')}</div>`
  const nav = navFor('teacher', to, { place: 'classes', crumbs: [['Today', EXT], ['Classrooms', EXT], ['Class 8 B', EXT], ['Second-term marks']], ...(saved ? { pushed: { backTo: EXT, action: null } } : { task: true }) })
  return frame(dev, nav, `${head}${sum}${body}`, bar)
}

const intro = `<h2>P-5 · Roll call and marks</h2>
The two jobs a teacher does every day, as task screens: on the phone the dock hides; on every width a sticky save bar holds the count and the one action, and the page title says which class and day. Desktop and tablet keep the existing shell (top bar with sidebar or icon rail) and show the rows in two columns (roll call) or a table (marks). One mark sheet component serves every width.<br><br><b>Kept from today’s screens:</b> absence reasons, the day lock (Change works until the school’s lock time), holidays (no roll call on a closed day), and the offline queue (unsaved changes stay on the device).<br><br>
<b>Roll call (Class 7 B, Sunday 21 Mangsir):</b> everyone starts present; P / A / L per student (44 px targets); the bar counts as you tap. Search appears only for a class of more than 25. An absent student gets a reason (Sick, Leave, or Add a reason). The bar says “Not saved yet. Saving marks the class as taken.” Saving writes once; unsaved changes stay on the device (Q6). The saved state gives the lock time and the next class. Taken is what moves Today’s “212 of 598 marked” (Q7).<br>
<b>Marks (Second term Science, Class 8 B):</b> theory out of 75 and practical out of 25, total and grade as you type, “9 of 15 entered” in the header and the bar, a mark can be AB (absent) or EX (exempt), and a mark over the full marks is caught in place: Save stays off and the bar links to the mark to fix. The class average comes from the entered totals.`

const B7MARKS = MARKED
export default {
  dir: 'P-5-roll-call-and-marks',
  title: 'P-5 · Roll call and marks (wave 5)',
  intro,
  introText: 'P-5 · Roll call and marks. Task screens: dock hidden, sticky save bar with the live count. Roll call: everyone starts present, P/A/L, search only above 25 students, one save (Q6, Q7). Marks: theory /75 + practical /25, total and grade as you type, “9 of 15 entered”, over-limit caught in place.',
  questions: [
    '**Late counts as present** for “marked” and for the attendance percentage (Q7 defines taken, not late). Keep, or count late separately in the percentage?',
    '**Editing a saved roll call.** The boards allow “Change” until the attendance policy locks the day. Is the lock time a school setting (Attendance policy, P-4), or fixed?',
    '**Marks split.** The boards use theory 75 + practical 25 for Science. Is the split set per subject in Exams setup, and do subjects without a practical show one column?',
  ],
  screens: [
    { id: 'rollcall', group: 'Roll call', title: '1 · Roll call: everyone starts present', why: 'Opened from Today’s “Take attendance” or the class page. The dock hides; the save bar shows “15 present · 0 absent · 0 late”. No search: the class has fewer than 26 students. Tablet and desktop put the 15 rows in two columns so the whole class fits. P / A / L is a radio group with 44 px targets.', render: (d) => rollcallScreen(d) },
    { id: 'rollcall-marked', group: 'Roll call', title: '2 · Roll call: three marked', why: 'Two absent, one late: each absence asks for a reason (Mohan Tamang: Sick; Rojina Magar: Add a reason). The bar counts live and says saving marks the class as taken; until then changes stay on this device (Q6). One save writes the whole class once.', render: (d) => rollcallScreen(d, { marks: B7MARKS }) },
    { id: 'rollcall-saved', group: 'Roll call', title: '3 · Roll call: saved', why: 'Saved at 10:47 with the counts and the lock time (“you can change it until 4:00 today”); rows become status pills; the next step is the teacher’s next class (9 A at 12:15). Class 7 B now counts as marked, so Today shows 227 of 598 and 15 of 40 classes.', render: (d) => rollcallScreen(d, { marks: B7MARKS, saved: true }) },
    { id: 'rollcall-large', group: 'Roll call', title: '4 · A group of more than 25: search appears', why: 'A combined group of 30 students gets a search field above the rows; under 26 it never shows. Everything else is the same screen.', render: (d) => rollcallScreen(d, { large: true }) },
    { id: 'marks', group: 'Marks', title: '5 · Marks entry: 9 of 15', why: 'Second term Science for Class 8 B: theory /75 and practical /25 per student, total and grade as you type (desktop shows the grade column; tablet in the row; phone the total). Kiran Bogati’s 82 is over 75 and is flagged in place; Save stays off and the bar offers “Go to the mark to fix”. “9 of 15 entered” is the same count as the teacher’s Today card (6 left).', render: (d) => marksScreen(d) },
    { id: 'marks-saved', group: 'Marks', title: '6 · Marks entry: saved', why: '14 entered and Manoj Rai marked AB (absent), saved at 11:20. The class average, 75 (B+), is computed from the 14 totals. Marks stay editable until results are published from Exams.', render: (d) => marksScreen(d, true) },
  ],
}
