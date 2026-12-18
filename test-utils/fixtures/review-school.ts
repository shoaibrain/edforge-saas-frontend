/**
 * The review school: Scoggins Middle School as the approved Academics design
 * draws it, held as ONE source table that every screen and test reads, so
 * Students, Classes, Overview, attendance and exams show the same figure for
 * the same fact. Nursery to Grade 10 is 13 grades, 18 sections and 438
 * students; a class is a grade plus a section, never a flat label.
 *
 * Mirrors the design's `rt.js` (PERSONA, F/LN/GN pools, makeStudents, GRADES,
 * TCH, SEC) and the "Grades and sections" rules in the Academics plan. Test
 * only, plain TypeScript with no imports, so Node, vitest and Playwright can
 * all load it. The API shapes live in review-school-api.ts.
 *
 * Where the approved files disagree with each other the fixture follows the
 * rule that keeps the figures adding up and says so next to the data.
 */

export const REVIEW_IDS = {
  tenantId: 'tenant-review',
  schoolId: '00000001-0000-4000-8000-000000000001',
  academicYearId: '00000002-0000-4000-8000-000000000001',
  termId: '00000003-0000-4000-8000-000000000002',
  academicYearName: '2083',
  schoolName: 'Scoggins Middle School',
} as const

/** Wednesday 1 Poush 2083: the day the overview counts "4 days to the second terminal exam" from. */
export const REVIEW_TODAY = '2026-12-16'
export const REVIEW_NOW = '2026-12-16T04:35:00.000Z'
export const REVIEW_TIME_NOTE = '10:20 AM'

/** The review's headline figures. Every other export is derived from the table below. */
export const REVIEW_FACTS = {
  grades: 13,
  sections: 18,
  students: 438,
  studentsBig: 2412,
  sectionsMarkedToday: 16,
  reviewStudents: 4,
  leftStudents: 3,
  absent5Plus: 6,
  absent5PlusBig: 31,
  teacherStudents: 99,
  papers: 31,
  paperClasses: 9,
  papersWithSetter: 27,
  courses: 42,
  coursesWithoutTeacher: 3,
  admitCards: 438,
} as const

export type Lang = 'en' | 'ne'

const NE_DIGITS = '०१२३४५६७८९'
export const neDigits = (value: string | number): string => String(value).replace(/\d/g, (d) => NE_DIGITS[Number(d)])
const NE_SECTION: Record<string, string> = { A: 'क', B: 'ख', C: 'ग' }

const pad = (n: number, w = 4) => String(n).padStart(w, '0')
const hex = (n: number, w: number) => n.toString(16).padStart(w, '0')

/** A deterministic UUID: `kind` names the entity, `n` its place in the table. */
export function reviewUuid(kind: number, n: number): string {
  return `${hex(kind, 8)}-0000-4000-8000-${hex(n, 12)}`
}
const KIND = { teacher: 10, section: 20, student: 30, course: 40, exam: 50, paper: 60, guardian: 70, enrollment: 80, location: 90, period: 100 } as const

export interface ReviewGrade {
  /** The school's local code and the API's `gradeLevel`: "Nursery", "LKG", "UKG", "1" to "10". */
  key: string
  en: string
  ne: string
  pre: boolean
  order: number
}

export const REVIEW_GRADES: readonly ReviewGrade[] = [
  { key: 'Nursery', en: 'Nursery', ne: 'नर्सरी', pre: true },
  { key: 'LKG', en: 'LKG', ne: 'एलकेजी', pre: true },
  { key: 'UKG', en: 'UKG', ne: 'युकेजी', pre: true },
  ...Array.from({ length: 10 }, (_, i) => ({ key: String(i + 1), en: `Grade ${i + 1}`, ne: `कक्षा ${neDigits(i + 1)}`, pre: false })),
].map((g, order) => ({ ...g, order }))

export const gradeOf = (key: string): ReviewGrade => {
  const g = REVIEW_GRADES.find((x) => x.key === key)
  if (!g) throw new Error(`Unknown grade ${key}`)
  return g
}

export interface ReviewTeacher {
  key: string
  id: string
  en: string
  ne: string
}

const TEACHER_ROWS: ReadonlyArray<readonly [string, string, string]> = [
  ['sushila', 'Sushila Maharjan', 'सुशीला महर्जन'],
  ['anita', 'Anita Tamang', 'अनिता तामाङ'],
  ['rita', 'Rita Shrestha', 'रीता श्रेष्ठ'],
  ['laxmi', 'Laxmi Joshi', 'लक्ष्मी जोशी'],
  ['krishna', 'Krishna Yadav', 'कृष्ण यादव'],
  ['dil', 'Dil Karki', 'दिल कार्की'],
  ['sarita', 'Sarita Magar', 'सरिता मगर'],
  ['sita', 'Sita Gurung', 'सीता गुरुङ'],
  ['gita', 'Gita Shah', 'गीता शाह'],
  ['pemba', 'Pemba Sherpa', 'पेम्बा शेर्पा'],
  ['kamal', 'Kamal Maharjan', 'कमल महर्जन'],
  ['bishnu', 'Bishnu Poudel', 'विष्णु पौडेल'],
  ['ram', 'Ram Bahadur Thapa', 'रामबहादुर थापा'],
  ['mina', 'Mina Adhikari', 'मीना अधिकारी'],
  ['hari', 'Hari Prasad Joshi', 'हरिप्रसाद जोशी'],
  ['nabin', 'Nabin Rai', 'नवीन राई'],
]

export const REVIEW_TEACHERS: Readonly<Record<string, ReviewTeacher>> = Object.fromEntries(
  TEACHER_ROWS.map(([key, en, ne], i) => [key, { key, id: reviewUuid(KIND.teacher, i + 1), en, ne }]),
)

export type PersonaKey = 'admin' | 'principal' | 'vice-principal' | 'teacher' | 'accountant' | 'nurse' | 'counselor' | 'parent' | 'student' | 'librarian'

export interface ReviewPersona {
  key: PersonaKey
  en: string
  ne: string
  roleEn: string
  roleNe: string
  /** The role fixture the Playwright layer signs in as (e2e/fixtures/roles.ts). */
  appRole: 'TenantAdmin' | 'Principal' | 'VicePrincipal' | 'Teacher' | 'Accountant' | 'Staff' | 'Counselor' | 'Nurse' | 'Student' | 'Parent'
}

const PERSONA_ROWS: ReadonlyArray<readonly [PersonaKey, string, string, string, string, ReviewPersona['appRole']]> = [
  ['admin', 'Asha Thapa', 'आशा थापा', 'Organization admin', 'संस्था प्रशासक', 'TenantAdmin'],
  ['principal', 'Ramesh Koirala', 'रमेश कोइराला', 'Principal', 'प्रधानाध्यापक', 'Principal'],
  ['vice-principal', 'Sunita Bhandari', 'सुनिता भण्डारी', 'Vice principal', 'उप-प्रधानाध्यापक', 'VicePrincipal'],
  ['teacher', 'Sita Gurung', 'सीता गुरुङ', 'Teacher', 'शिक्षक', 'Teacher'],
  ['accountant', 'Hari Prasad Bhattarai', 'हरिप्रसाद भट्टराई', 'Accountant', 'लेखापाल', 'Accountant'],
  ['nurse', 'Kamala Rai', 'कमला राई', 'School nurse', 'विद्यालय नर्स', 'Nurse'],
  ['counselor', 'Pooja Shrestha', 'पूजा श्रेष्ठ', 'Counselor', 'परामर्शदाता', 'Counselor'],
  ['parent', 'Mina Thapa', 'मीना थापा', 'Parent', 'अभिभावक', 'Parent'],
  ['student', 'Aarav Thapa', 'आरव थापा', 'Student', 'विद्यार्थी', 'Student'],
  ['librarian', 'Bikash Maharjan', 'बिकास महर्जन', 'Librarian', 'पुस्तकालय अधिकृत', 'Staff'],
]

export const REVIEW_PERSONAS: Readonly<Record<PersonaKey, ReviewPersona>> = Object.fromEntries(
  PERSONA_ROWS.map(([key, en, ne, roleEn, roleNe, appRole]) => [key, { key, en, ne, roleEn, roleNe, appRole }]),
) as Record<PersonaKey, ReviewPersona>

/**
 * The one sections table: [grade, section, students, capacity, room (en, ne),
 * class teacher or null, present at 10:20 or null when attendance is not marked].
 * Grades 1 to 4 and 7 have A and B; every other grade has one section.
 */
const SECTION_ROWS: ReadonlyArray<readonly [string, string, number, number, string, string, string | null, number | null]> = [
  ['Nursery', 'A', 12, 20, 'Sunflower room', 'सूर्यमुखी कोठा', 'sushila', 11],
  ['LKG', 'A', 19, 20, 'Rainbow room', 'इन्द्रेणी कोठा', 'anita', 18],
  ['UKG', 'A', 22, 25, 'Butterfly room', 'पुतली कोठा', 'rita', 21],
  ['1', 'A', 24, 30, 'Room 101', 'कोठा १०१', 'laxmi', 23],
  ['1', 'B', 23, 30, 'Room 102', 'कोठा १०२', 'mina', 23],
  ['2', 'A', 25, 30, 'Room 103', 'कोठा १०३', 'dil', 24],
  ['2', 'B', 24, 30, 'Room 104', 'कोठा १०४', 'sarita', 24],
  ['3', 'A', 26, 35, 'Room 105', 'कोठा १०५', 'gita', 25],
  ['3', 'B', 25, 35, 'Room 106', 'कोठा १०६', 'pemba', 23],
  ['4', 'A', 27, 35, 'Room 201', 'कोठा २०१', 'kamal', 27],
  ['4', 'B', 26, 35, 'Room 202', 'कोठा २०२', 'nabin', null],
  ['5', 'A', 28, 40, 'Room 203', 'कोठा २०३', 'bishnu', 27],
  ['6', 'A', 26, 40, 'Room 205', 'कोठा २०५', 'ram', 24],
  ['7', 'A', 27, 40, 'Room 206', 'कोठा २०६', 'hari', 26],
  ['7', 'B', 36, 40, 'Room 207', 'कोठा २०७', 'sita', null],
  ['8', 'A', 36, 40, 'Room 301', 'कोठा ३०१', 'krishna', 34],
  ['9', 'A', 18, 40, 'Room 302', 'कोठा ३०२', null, 17],
  ['10', 'A', 14, 40, 'Science lab', 'विज्ञान प्रयोगशाला', 'dil', 14],
]

export interface ReviewSection {
  index: number
  /** The register Section's id: the class's roster lives on it. */
  sectionId: string
  grade: ReviewGrade
  /** The section letter, "A" or "B". */
  section: string
  students: number
  capacity: number
  room: { en: string; ne: string }
  building: string
  teacher: ReviewTeacher | null
  /** Present at 10:20, or null when the class teacher has not marked attendance. */
  present: number | null
  marked: boolean
  /** True when the grade has one section and so is called by the grade alone. */
  single: boolean
}

const BUILDING = (room: string) => (room.endsWith('room') ? 'Pre-primary block' : room === 'Science lab' ? 'Science block' : /^Room 1/.test(room) ? 'Block 1' : /^Room 2/.test(room) ? 'Block 2' : 'Block 3')

/** Scale the table's student counts to a total, by the largest remainder, keeping every section non-empty. */
function scaleCounts(base: readonly number[], total: number): number[] {
  const sum = base.reduce((a, b) => a + b, 0)
  if (total === sum) return [...base]
  const exact = base.map((n) => (n * total) / sum)
  const out = exact.map((x) => Math.max(1, Math.floor(x)))
  let left = total - out.reduce((a, b) => a + b, 0)
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k][1]]++
  return out
}

function buildSections(students: number): ReviewSection[] {
  const counts = scaleCounts(SECTION_ROWS.map((r) => r[2]), students)
  const factor = students / SECTION_ROWS.reduce((a, r) => a + r[2], 0)
  const capScale = students === 438 ? 1 : Math.ceil(factor)
  return SECTION_ROWS.map(([gradeKey, section, , cap, roomEn, roomNe, teacher, present], index) => {
    const n = counts[index]
    return {
      index,
      sectionId: reviewUuid(KIND.section, index + 1),
      grade: gradeOf(gradeKey),
      section,
      students: n,
      capacity: cap * capScale,
      room: { en: roomEn, ne: roomNe },
      building: BUILDING(roomEn),
      teacher: teacher ? REVIEW_TEACHERS[teacher] : null,
      present: present === null ? null : students === 438 ? present : Math.min(n, Math.round((present / SECTION_ROWS[index][2]) * n)),
      marked: present !== null,
      single: SECTION_ROWS.filter((r) => r[0] === gradeKey).length === 1,
    }
  })
}

/**
 * The name staff say: one-section grade = the grade alone ("Grade 9", "LKG");
 * several sections = grade and section ("7 B"). Nepali uses क, ख, ग.
 */
export function className(s: Pick<ReviewSection, 'grade' | 'section' | 'single'>, lang: Lang = 'en'): string {
  const letter = lang === 'ne' ? (NE_SECTION[s.section] ?? s.section) : s.section
  if (s.single) return lang === 'ne' ? s.grade.ne : s.grade.en
  if (s.grade.pre) return `${lang === 'ne' ? s.grade.ne : s.grade.en} ${letter}`
  return `${lang === 'ne' ? neDigits(s.grade.key) : s.grade.key} ${letter}`
}

/** The long form the design's prose uses: "Grade 7 B", "Grade 9", "LKG". */
export function classTitle(s: Pick<ReviewSection, 'grade' | 'section' | 'single'>, lang: Lang = 'en'): string {
  const letter = lang === 'ne' ? (NE_SECTION[s.section] ?? s.section) : s.section
  if (s.single) return lang === 'ne' ? s.grade.ne : s.grade.en
  return `${lang === 'ne' ? s.grade.ne : s.grade.en} ${letter}`
}

export interface ReviewClassGroup {
  /** "pre" for Nursery, LKG and UKG together; the grade key otherwise. */
  key: string
  label: { en: string; ne: string }
  sections: ReviewSection[]
  students: number
  notMarked: number
}

/** Lists group by grade; Nursery, LKG and UKG sit together as Pre-primary (a grouping in the UI only). */
export function groupClasses(sections: readonly ReviewSection[]): ReviewClassGroup[] {
  const groups: ReviewClassGroup[] = []
  for (const s of sections) {
    const key = s.grade.pre ? 'pre' : s.grade.key
    let g = groups.find((x) => x.key === key)
    if (!g) {
      g = { key, label: s.grade.pre ? { en: 'Pre-primary', ne: 'पूर्व-प्राथमिक' } : { en: s.grade.en, ne: s.grade.ne }, sections: [], students: 0, notMarked: 0 }
      groups.push(g)
    }
    g.sections.push(s)
    g.students += s.students
    g.notMarked += s.marked ? 0 : 1
  }
  return groups
}

/** "Grade 4 · 2 sections · 53 students · 1 not marked". */
export function groupLine(g: ReviewClassGroup): string {
  const unit = g.key === 'pre' ? `${g.sections.length} classes` : g.sections.length > 1 ? `${g.sections.length} sections` : 'one section'
  return `${g.label.en} · ${unit} · ${g.students} students${g.notMarked ? ` · ${g.notMarked} not marked` : ''}`
}

// ---------------------------------------------------------------------------
// Students: the design's makeStudents, applied to every section.

const F: ReadonlyArray<readonly [string, string]> = [['Aarav', 'आरव'], ['Aayusha', 'आयुषा'], ['Bibek', 'बिबेक'], ['Binita', 'बिनिता'], ['Dipesh', 'दिपेश'], ['Kritika', 'कृतिका'], ['Manish', 'मनिष'], ['Nisha', 'निशा'], ['Prabin', 'प्रबिन'], ['Pragya', 'प्रज्ञा'], ['Rojina', 'रोजिना'], ['Sandesh', 'सन्देश'], ['Sushmita', 'सुस्मिता'], ['Ujjwal', 'उज्ज्वल'], ['Yubraj', 'युवराज'], ['Anjali', 'अञ्जली'], ['Saugat', 'सौगात'], ['Rekha', 'रेखा'], ['Kiran', 'किरण'], ['Sabina', 'सबिना'], ['Aatif', 'आतिफ'], ['Pemba', 'पेम्बा'], ['Laxmi', 'लक्ष्मी'], ['Sujan', 'सुजन']]
const LN: ReadonlyArray<readonly [string, string]> = [['Thapa', 'थापा'], ['Shrestha', 'श्रेष्ठ'], ['Gurung', 'गुरुङ'], ['Tamang', 'तामाङ'], ['Rai', 'राई'], ['Magar', 'मगर'], ['Adhikari', 'अधिकारी'], ['Karki', 'कार्की'], ['Bhattarai', 'भट्टराई'], ['Maharjan', 'महर्जन'], ['Shah', 'शाह'], ['Ansari', 'अन्सारी'], ['Yadav', 'यादव'], ['Sherpa', 'शेर्पा'], ['Poudel', 'पौडेल'], ['Khadka', 'खड्का'], ['Joshi', 'जोशी'], ['Bajracharya', 'बज्राचार्य']]
const GN: ReadonlyArray<readonly [string, string, 'mother' | 'father']> = [['Mina', 'मीना', 'mother'], ['Ram', 'राम', 'father'], ['Gita', 'गीता', 'mother'], ['Krishna', 'कृष्ण', 'father'], ['Sarita', 'सरिता', 'mother'], ['Dil', 'दिल', 'father'], ['Kamala', 'कमला', 'mother'], ['Bishnu', 'विष्णु', 'father']]
const ATT = [96, 92, 88, 99, 74, 95, 91, 83, 100, 97]

/** The design seeds makeStudents with a numeric grade; its pre-primary call would index with "N", so those take fixed seeds. */
const SEED: Record<string, number> = { Nursery: 0, LKG: 11, UKG: 12 }
const seedOf = (gradeKey: string) => SEED[gradeKey] ?? Number(gradeKey)

export type StudentState = 'active' | 'review' | 'left'

export interface ReviewStudent {
  index: number
  id: string
  /** Position within the class, as the design's makeStudents numbers it (not shown in the UI). */
  roll: number
  studentNumber: string
  firstName: string
  lastName: string
  fullName: string
  fullNameNe: string
  gradeKey: string
  section: string
  sectionId: string
  /** Present this term, in percent. Below 80 is "low". */
  attendancePct: number
  state: StudentState
  gender: 'male' | 'female'
  dateOfBirth: string
  guardian: { name: string; nameNe: string; relationship: 'mother' | 'father'; phone: string }
  /** The parents' names on the record, where the review names them. */
  parents?: { father: string; mother: string }
}

const FEMALE = new Set(['Aayusha', 'Binita', 'Kritika', 'Nisha', 'Pragya', 'Rojina', 'Sushmita', 'Anjali', 'Rekha', 'Sabina', 'Laxmi', 'Shreya'])

/** Birth year from the grade: Nursery is 3 at the start of 2083, Grade 1 is 6, and so on. */
function birthDate(g: ReviewGrade, i: number): string {
  const age = g.pre ? 3 + g.order : 5 + g.order - 2
  return `${2026 - age}-${pad(1 + ((i * 5) % 12), 2)}-${pad(1 + ((i * 11) % 28), 2)}`
}

/**
 * The design's makeStudents(n, grade, section) for every section, then the
 * review's counts: only the first 4 "needs review" and first 3 "left" rows
 * keep that state, and only the first `absentCap` low-attendance rows stay low,
 * because the approved presets say 4, 3 and 6 (31 in the big list).
 */
function buildStudents(sections: readonly ReviewSection[], absentCap: number): ReviewStudent[] {
  const rows: ReviewStudent[] = []
  let review = 0
  let left = 0
  let low = 0
  for (const s of sections) {
    const seed = seedOf(s.grade.key)
    for (let i = 0; i < s.students; i++) {
      const f = F[(i * 7 + (seed || 3)) % F.length]
      const l = LN[(i * 5 + (s.section === 'B' ? 3 : 0) + (seed || 1)) % LN.length]
      const g = GN[i % GN.length]
      let first = f[0]
      let last = l[0]
      let fullNe = `${f[1]} ${l[1]}`
      if (i === 3) {
        first = 'Purna Bahadur'
        last = 'Gurung Tamang'
        fullNe = 'पूर्णबहादुर गुरुङ तामाङ'
      }
      if (i === 8) {
        first = 'Shreya Laxmi'
        last = 'Shrestha Bajracharya'
        fullNe = 'श्रेया लक्ष्मी श्रेष्ठ बज्राचार्य'
      }
      let state: StudentState = 'active'
      if (i % 13 === 5) state = 'review'
      if (i % 17 === 11) state = 'left'
      if (state === 'review' && review++ >= REVIEW_FACTS.reviewStudents) state = 'active'
      if (state === 'left' && left++ >= REVIEW_FACTS.leftStudents) state = 'active'
      let att = ATT[i % 10]
      if (att < 80 && low++ >= absentCap) att = 95
      const index = rows.length
      rows.push({
        index,
        id: reviewUuid(KIND.student, index + 1),
        roll: i + 1,
        studentNumber: `SMS-${2079 + (index % 4)}-${pad(100 + index)}`,
        firstName: first,
        lastName: last,
        fullName: `${first} ${last}`,
        fullNameNe: fullNe,
        gradeKey: s.grade.key,
        section: s.section,
        sectionId: s.sectionId,
        attendancePct: att,
        state,
        gender: FEMALE.has(f[0]) || i === 8 ? 'female' : 'male',
        dateOfBirth: birthDate(s.grade, index),
        guardian: { name: `${g[0]} ${l[0]}`, nameNe: `${g[1]} ${l[1]}`, relationship: g[2], phone: `98${41 + (index % 9)}${pad((index * 7919) % 1_000_000, 6)}` },
      })
    }
  }
  const aarav = rows.find((r) => r.gradeKey === '7' && r.section === 'B' && r.roll === 1)
  if (aarav) {
    Object.assign(aarav, { firstName: 'Aarav', lastName: 'Thapa', fullName: 'Aarav Thapa', fullNameNe: 'आरव थापा', gender: 'male', state: 'active', attendancePct: 96 })
    aarav.guardian = { name: 'Mina Thapa', nameNe: 'मीना थापा', relationship: 'mother', phone: '9841220913' }
    aarav.parents = { father: 'Ram Bahadur Thapa', mother: 'Mina Thapa' }
  }
  return rows
}

// ---------------------------------------------------------------------------
// Courses: 42, as many as the curriculum screen says, 3 with no teacher yet.

export interface ReviewCourse {
  id: string
  code: string
  gradeKey: string
  en: string
  ne: string
  periodsPerWeek: number
  teacher: ReviewTeacher | null
  /** The exam subject the course is sat as, when it has a terminal paper. */
  subject: 'English' | 'Nepali' | 'Mathematics' | 'Science' | 'Social' | 'Computer'
}

const SUBJECTS = {
  English: { en: 'English', ne: 'अङ्ग्रेजी', code: 'ENG', periods: 5 },
  Nepali: { en: 'Nepali', ne: 'नेपाली', code: 'NEP', periods: 5 },
  Mathematics: { en: 'Mathematics', ne: 'गणित', code: 'MTH', periods: 6 },
  Science: { en: 'Science and technology', ne: 'विज्ञान तथा प्रविधि', code: 'SCI', periods: 5 },
  Social: { en: 'Social studies and human values', ne: 'सामाजिक अध्ययन तथा मानवीय मूल्य', code: 'SOC', periods: 4 },
  Computer: { en: 'Computer', ne: 'कम्प्युटर', code: 'CMP', periods: 2 },
} as const

type Subject = keyof typeof SUBJECTS

/** Grades 1 and 2 have three courses, Grades 3 to 5 add Computer, Grades 6 to 9 have all six (the design draws 7 and 8). */
const COURSE_SUBJECTS = (g: number): Subject[] => (g <= 2 ? ['English', 'Nepali', 'Mathematics'] : g <= 5 ? ['English', 'Nepali', 'Mathematics', 'Computer'] : ['English', 'Nepali', 'Mathematics', 'Science', 'Social', 'Computer'])

const SUBJECT_TEACHER: Record<string, string> = { English: 'gita', Nepali: 'gita', Mathematics: 'krishna', Science: 'sita', Social: 'dil' }
const ROTATION = ['laxmi', 'mina', 'sarita', 'pemba', 'kamal', 'bishnu', 'ram', 'hari', 'sushila', 'anita', 'rita']

function courseTeacher(grade: number, subject: Subject, n: number): string | null {
  if (subject === 'Computer') return grade >= 6 && grade <= 8 ? null : ROTATION[(grade + n) % ROTATION.length]
  if (grade === 7 || grade === 8) return SUBJECT_TEACHER[subject]
  return ROTATION[(grade * 3 + n) % ROTATION.length]
}

export const REVIEW_COURSES: readonly ReviewCourse[] = (() => {
  const rows: ReviewCourse[] = []
  for (let g = 1; g <= 9; g++) {
    COURSE_SUBJECTS(g).forEach((subject, n) => {
      const s = SUBJECTS[subject]
      const teacher = courseTeacher(g, subject, n)
      rows.push({ id: reviewUuid(KIND.course, rows.length + 1), code: `${s.code}-${g}01`, gradeKey: String(g), en: s.en, ne: s.ne, periodsPerWeek: s.periods, teacher: teacher ? REVIEW_TEACHERS[teacher] : null, subject })
    })
  }
  return rows
})()

export interface ReviewTeaching {
  teacher: ReviewTeacher
  gradeKey: string
  /** Section letter, or null for the grade's only section. */
  section: string
  subject: Subject
  courseId: string
}

/** Who teaches which subject in which class: a course's teacher teaches it in every section of its grade. */
export function teachingOf(sections: readonly ReviewSection[]): ReviewTeaching[] {
  return sections.flatMap((s) =>
    REVIEW_COURSES.filter((c) => c.gradeKey === s.grade.key && c.teacher).map((c) => ({ teacher: c.teacher as ReviewTeacher, gradeKey: s.grade.key, section: s.section, subject: c.subject, courseId: c.id })),
  )
}

// ---------------------------------------------------------------------------
// Exams: the Second terminal exam and its papers, and the other five on the list.

export type ExamStage = 0 | 1 | 2 | 3 | 4

export interface ReviewExam {
  id: string
  en: string
  ne: string
  examType: 'unit_test' | 'terminal'
  /** The list's lifecycle: 0 Draft, 1 Scheduled, 2 Marking, 3 Results, 4 Published. */
  stage: ExamStage
  status: 'draft' | 'scheduled' | 'in_progress' | 'closed' | 'published'
  startDate: string | null
  endDate: string | null
  gradeKeys: string[]
  papers: number
  papersMarked: number
  note: string
}

const EXAM_ROWS: ReadonlyArray<Omit<ReviewExam, 'id' | 'status'>> = [
  { en: 'Second terminal exam', ne: 'दोस्रो त्रैमासिक परीक्षा', examType: 'terminal', stage: 1, startDate: '2026-12-20', endDate: '2026-12-27', gradeKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], papers: 31, papersMarked: 0, note: '5 to 12 Poush · 31 papers, 9 classes' },
  { en: 'Unit test 2', ne: 'एकाइ परीक्षा २', examType: 'unit_test', stage: 3, startDate: '2026-12-10', endDate: '2026-12-10', gradeKeys: ['6', '7', '8'], papers: 18, papersMarked: 18, note: 'Grades 6 to 8 · 18 papers' },
  { en: 'Unit test 2', ne: 'एकाइ परीक्षा २', examType: 'unit_test', stage: 2, startDate: '2026-12-10', endDate: '2026-12-10', gradeKeys: ['1', '2', '3', '4', '5'], papers: 22, papersMarked: 19, note: 'Grades 1 to 5 · 22 papers' },
  { en: 'First terminal exam', ne: 'पहिलो त्रैमासिक परीक्षा', examType: 'terminal', stage: 4, startDate: '2026-10-19', endDate: '2026-10-26', gradeKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], papers: 31, papersMarked: 31, note: 'Published 12 Kartik · 438 students' },
  { en: 'Unit test 1', ne: 'एकाइ परीक्षा १', examType: 'unit_test', stage: 4, startDate: '2026-08-21', endDate: '2026-08-21', gradeKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], papers: 31, papersMarked: 31, note: 'Published 20 Bhadra' },
  { en: 'Third terminal exam', ne: 'तेस्रो त्रैमासिक परीक्षा', examType: 'terminal', stage: 0, startDate: null, endDate: null, gradeKeys: ['1', '2', '3', '4', '5', '6', '7', '8', '9'], papers: 0, papersMarked: 0, note: 'Planned for Chaitra · not scheduled' },
]

/** The big list adds Unit tests 3 and 4 by grade band, a pre-board exam, practicals and a spelling bee: 17 in all. */
const BIG_EXAM_ROWS: ReadonlyArray<Omit<ReviewExam, 'id' | 'status'>> = [
  ...[3, 4].flatMap((u) =>
    (
      [
        [['1', '2', '3'], 14, 'Grades 1 to 3'],
        [['4', '5'], 12, 'Grades 4 to 5'],
        [['6', '7', '8'], 18, 'Grades 6 to 8'],
        [['9', '10'], 16, 'Grades 9 to 10'],
      ] as const
    ).map(([gradeKeys, papers, label], j): Omit<ReviewExam, 'id' | 'status'> => {
      const stage: ExamStage = u === 3 ? (j < 2 ? 4 : 3) : 0
      return { en: `Unit test ${u}`, ne: `एकाइ परीक्षा ${neDigits(u)}`, examType: 'unit_test', stage, startDate: stage === 0 ? null : '2026-11-10', endDate: stage === 0 ? null : '2026-11-10', gradeKeys: [...gradeKeys], papers, papersMarked: stage >= 3 ? papers : 0, note: `${label} · ${papers} papers` }
    }),
  ),
  { en: 'Pre-board exam', ne: 'प्रि-बोर्ड परीक्षा', examType: 'terminal', stage: 2, startDate: '2026-11-26', endDate: '2026-11-26', gradeKeys: ['9', '10'], papers: 16, papersMarked: 11, note: 'Grades 9 and 10 · 16 papers' },
  { en: 'Practical exams', ne: 'प्रयोगात्मक परीक्षा', examType: 'unit_test', stage: 1, startDate: '2026-11-10', endDate: '2026-11-10', gradeKeys: ['6', '7', '8', '9', '10'], papers: 25, papersMarked: 0, note: 'Grades 6 to 10 · 25 practicals' },
  { en: 'Spelling bee round 1', ne: 'हिज्जे प्रतियोगिता चरण १', examType: 'unit_test', stage: 4, startDate: '2026-11-17', endDate: '2026-11-17', gradeKeys: ['1', '2', '3', '4', '5'], papers: 5, papersMarked: 5, note: 'Grades 1 to 5 · published 2 Mangsir' },
]

const STAGE_STATUS: Record<ExamStage, ReviewExam['status']> = { 0: 'draft', 1: 'scheduled', 2: 'in_progress', 3: 'closed', 4: 'published' }

const toExam = (r: Omit<ReviewExam, 'id' | 'status'>, i: number): ReviewExam => ({ ...r, id: reviewUuid(KIND.exam, i + 1), status: STAGE_STATUS[r.stage] })

export const REVIEW_EXAMS: readonly ReviewExam[] = EXAM_ROWS.map(toExam)
export const REVIEW_EXAMS_BIG: readonly ReviewExam[] = [...EXAM_ROWS, ...BIG_EXAM_ROWS].map(toExam)

/** The Second terminal exam, the one every exam screen opens. */
export const SECOND_TERMINAL = REVIEW_EXAMS[0]

/** Exam days by subject. 8 Poush is a Wednesday kept for revision, 10 Poush is Christmas Day, 11 Poush a Saturday. */
export const EXAM_DAYS: Readonly<Record<string, { date: string; poush: number; weekday: string; weekdayNe: string }>> = {
  English: { date: '2026-12-20', poush: 5, weekday: 'Sunday', weekdayNe: 'आइतबार' },
  Nepali: { date: '2026-12-21', poush: 6, weekday: 'Monday', weekdayNe: 'सोमबार' },
  Mathematics: { date: '2026-12-22', poush: 7, weekday: 'Tuesday', weekdayNe: 'मङ्गलबार' },
  Science: { date: '2026-12-24', poush: 9, weekday: 'Thursday', weekdayNe: 'बिहीबार' },
  Social: { date: '2026-12-27', poush: 12, weekday: 'Sunday', weekdayNe: 'आइतबार' },
}

/** The school's named closures the overview's road draws: 15 Poush is Tamu Lhosar. Saturdays are the weekly holiday. */
/** The school's closed days: Dashain and Tihar (6 to 25 October), Christmas Day and Tamu Lhosar. One list for every screen. */
export const REVIEW_HOLIDAYS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`2026-10-${String(6 + i).padStart(2, '0')}`, 'Dashain and Tihar'])),
  '2026-12-25': 'Christmas Day',
  '2026-12-30': 'Tamu Lhosar',
}

/** Classes in shifts: Grades 1 to 5 sit in the morning, Grades 6 to 9 in the day. */
export const EXAM_SHIFTS = [
  { name: 'Morning', gradeKeys: ['1', '2', '3', '4', '5'], startTime: '07:00', endTime: '09:30' },
  { name: 'Day', gradeKeys: ['6', '7', '8', '9'], startTime: '10:00', endTime: '12:30' },
] as const

export interface ReviewPaper {
  id: string
  examId: string
  gradeKey: string
  subject: Subject
  courseId: string
  date: string
  startTime: string
  endTime: string
  /** Who sets the paper, or null while nobody does. The API has no setter yet (a PaperSetter extension). */
  setter: ReviewTeacher | null
  maxMarks: number
  passMarks: number
}

const PAPER_SUBJECTS = (g: number): Subject[] => (g <= 4 ? ['English', 'Mathematics'] : g === 5 ? ['English', 'Nepali', 'Mathematics'] : ['English', 'Nepali', 'Mathematics', 'Science', 'Social'])

/**
 * 31 papers: Grades 6 to 9 sit five each, Grades 1 to 4 two, Grade 5 three. The
 * design gives the papers by grade only for Grades 6 to 8; this split is the one
 * that makes 31. The setters of Grades 6 to 8 follow the exam screen's own
 * rotation, which leaves exactly the four overview names without one: Grade 7
 * Mathematics, Grade 8 Nepali, Grades 6 and 8 Science.
 */
export const SECOND_TERMINAL_PAPERS: readonly ReviewPaper[] = (() => {
  const setters = ['gita', 'krishna', 'sita', null, 'dil'] as const
  const rows: ReviewPaper[] = []
  let other = 0
  for (let g = 1; g <= 9; g++) {
    for (const subject of PAPER_SUBJECTS(g)) {
      const day = EXAM_DAYS[subject]
      const k = Object.keys(EXAM_DAYS).indexOf(subject)
      let setter: string | null
      if (g >= 6 && g <= 8) {
        const j = g - 6
        setter = setters[(k + j) % setters.length]
        if (k === 3 && j === 2) setter = null
      } else {
        setter = ['gita', 'krishna', 'dil', 'hari', 'laxmi'][other++ % 5]
      }
      const shift = EXAM_SHIFTS.find((s) => (s.gradeKeys as readonly string[]).includes(String(g))) ?? EXAM_SHIFTS[1]
      const course = REVIEW_COURSES.find((c) => c.gradeKey === String(g) && c.subject === subject)
      if (!course) throw new Error(`No course for Grade ${g} ${subject}`)
      rows.push({
        id: reviewUuid(KIND.paper, rows.length + 1),
        examId: SECOND_TERMINAL.id,
        gradeKey: String(g),
        subject,
        courseId: course.id,
        date: day.date,
        startTime: shift.startTime,
        endTime: shift.endTime,
        setter: setter ? REVIEW_TEACHERS[setter] : null,
        maxMarks: 100,
        passMarks: 40,
      })
    }
  }
  return rows
})()

/** Unit test 2 for Grades 6 to 8: every course of the three grades is a paper, 6 each, 18 in all; marks are out of 10. */
export const UNIT_TEST_2_PAPERS: readonly ReviewPaper[] = (() => {
  const exam = REVIEW_EXAMS[1]
  return REVIEW_COURSES.filter((c) => exam.gradeKeys.includes(c.gradeKey)).map((c, i) => ({
    id: reviewUuid(KIND.paper, 500 + i + 1),
    examId: exam.id,
    gradeKey: c.gradeKey,
    subject: c.subject,
    courseId: c.id,
    date: '2026-12-10',
    startTime: '10:00',
    endTime: '11:00',
    setter: c.teacher,
    maxMarks: 10,
    passMarks: 3.5,
  }))
})()

/** The result sheet's marks out of 10 for Grade 8 (the design's `mk`): null is a mark still missing, never a guess. */
export function unitTestMark(row: number, subject: number): number | null {
  if (row === 6 && subject === 2) return null
  if (row === 9 && subject === 2) return 3
  return 4 + ((row * 3 + subject * 5) % 7)
}
export const UNIT_TEST_SUBJECTS: readonly Subject[] = ['English', 'Nepali', 'Mathematics', 'Science', 'Social']

// ---------------------------------------------------------------------------
// The school.

export interface ReviewSchool {
  /** Total students on the rolls. */
  size: number
  grades: readonly ReviewGrade[]
  sections: readonly ReviewSection[]
  students: readonly ReviewStudent[]
  exams: readonly ReviewExam[]
  courses: readonly ReviewCourse[]
  papers: readonly ReviewPaper[]
}

export function buildReviewSchool(size: number = REVIEW_FACTS.students): ReviewSchool {
  const sections = buildSections(size)
  const big = size !== REVIEW_FACTS.students
  return {
    size,
    grades: REVIEW_GRADES,
    sections,
    students: buildStudents(sections, big ? REVIEW_FACTS.absent5PlusBig : REVIEW_FACTS.absent5Plus),
    exams: big ? REVIEW_EXAMS_BIG : REVIEW_EXAMS,
    courses: REVIEW_COURSES,
    papers: SECOND_TERMINAL_PAPERS,
  }
}

/** The 438-student school every screen's usual state reads. */
export const REVIEW_SCHOOL: ReviewSchool = buildReviewSchool()

/** The same school at 2,412 students, the figure the plan uses for the big state; sections scale with it. */
export const REVIEW_SCHOOL_BIG: ReviewSchool = buildReviewSchool(REVIEW_FACTS.studentsBig)

export const REVIEW_SECTIONS = REVIEW_SCHOOL.sections
export const REVIEW_STUDENTS = REVIEW_SCHOOL.students

export const sectionByClass = (school: ReviewSchool, gradeKey: string, section: string): ReviewSection => {
  const s = school.sections.find((x) => x.grade.key === gradeKey && x.section === section)
  if (!s) throw new Error(`No section ${gradeKey} ${section}`)
  return s
}

export const studentsOf = (school: ReviewSchool, s: ReviewSection): ReviewStudent[] => school.students.filter((x) => x.sectionId === s.sectionId)

/** What the teacher persona sees: the classes of Sita Gurung (7 B as class teacher, 7 A and Grade 8 as Science teacher). */
export const TEACHER_CLASSES: ReadonlyArray<readonly [string, string]> = [['7', 'B'], ['8', 'A'], ['7', 'A']]

/** Absent at 10:20 in a marked class: spread through the roll, so the same rows are absent every run. */
export function absentToday(s: ReviewSection, students: readonly ReviewStudent[]): Set<string> {
  const out = new Set<string>()
  if (s.present === null) return out
  const away = s.students - s.present
  students.forEach((st, i) => {
    if ((i * 7 + 3) % s.students < away) out.add(st.id)
  })
  return out
}
