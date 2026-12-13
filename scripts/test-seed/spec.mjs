/**
 * The seed's data set: pure and deterministic, so a re-run plans the same records.
 * Every person is synthetic. Phones sit in the unallocated 9700 block and emails
 * on example.com, so nothing can reach a real family.
 */

export const SEED_SCHOOL_CODE = 'QASARAS'
export const SEED_TAG = 'SEED83'

export const GIVEN_M = ['Aarav', 'Aayush', 'Abhinav', 'Akash', 'Amrit', 'Anmol', 'Arpan', 'Bibek', 'Bishal', 'Dipesh', 'Gaurav', 'Hari', 'Kabir', 'Kushal', 'Manish', 'Nabin', 'Ojas', 'Prabin', 'Prakash', 'Rajan', 'Rohit', 'Sagar', 'Samir', 'Saroj', 'Sujal', 'Suraj', 'Ujjwal', 'Yuvraj']
export const GIVEN_F = ['Aditi', 'Alisha', 'Anjali', 'Ansu', 'Asmita', 'Barsha', 'Bina', 'Chandani', 'Deepa', 'Elina', 'Garima', 'Isha', 'Jenisha', 'Kritika', 'Laxmi', 'Menuka', 'Niruta', 'Nisha', 'Pooja', 'Pragya', 'Rachana', 'Ranjana', 'Reshma', 'Sabina', 'Sandhya', 'Shreya', 'Sunita', 'Swastika', 'Tara', 'Usha', 'Yamuna', 'Zenisha']
export const FAMILY = ['Acharya', 'Adhikari', 'Basnet', 'Bhandari', 'Bhattarai', 'Bista', 'Chaudhary', 'Dahal', 'Dhakal', 'Ghimire', 'Gurung', 'Joshi', 'Kafle', 'Karki', 'Khadka', 'Koirala', 'Lama', 'Magar', 'Maharjan', 'Neupane', 'Pandey', 'Parajuli', 'Paudel', 'Pokharel', 'Rai', 'Regmi', 'Sapkota', 'Shahi', 'Shrestha', 'Subedi', 'Tamang', 'Thapa', 'Timilsina', 'Upreti']

/** FNV-1a: a stable small hash so every pick is reproducible. */
export function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
const pick = (list, key) => list[hash(key) % list.length]

export function fakePerson(key) {
  const female = hash(`${key}#sex`) % 2 === 0
  return {
    firstName: pick(female ? GIVEN_F : GIVEN_M, `${key}#given`),
    lastName: pick(FAMILY, `${key}#family`),
    gender: female ? 'female' : 'male',
  }
}
export const fakePhone = (key) => `9700${String(hash(`${key}#phone`) % 1_000_000).padStart(6, '0')}`
export const fakeEmail = (key) => `seed.${hash(`${key}#email`).toString(36)}@example.com`

/**
 * Homerooms by grade, and the course codes taught in each band. Codes that
 * already exist at the school are reused (their grade list is widened); the
 * middle-school codes are new.
 */
export const HOMEROOMS = {
  NUR: ['NA', 'NA2'], LKG: ['LKG-A'], UKG: ['UKG-A'],
  1: ['1A'], 2: ['2A'], 3: ['3A', '3B'],
  4: ['4A'], 5: ['5A'], 6: ['6A'], 7: ['7A'], 8: ['8A'], 9: ['9A'], 10: ['10A'],
}
export const BANDS = [
  { id: 'early', grades: ['NUR', 'LKG', 'UKG'], shift: 'Day shift', courses: ['QAENGN', 'QANEPN', 'QAMTHN', 'QARHYN'] },
  { id: 'lower', grades: ['1', '2', '3'], shift: 'Day shift', courses: ['QAENG3', 'QANEP3', 'QAMTH3', 'QASCI3', 'QAMGK3', 'QACMP3', 'QASHR3'] },
  { id: 'middle', grades: ['4', '5', '6', '7', '8'], shift: 'Morning shift', courses: ['ENG48', 'NEP48', 'MTH48', 'SCI48', 'SOC48', 'CMP48', 'HPE48'] },
  { id: 'upper', grades: ['9', '10'], shift: 'Morning shift', courses: ['QAENG10', 'QANEP10', 'QACMT10', 'QAOMT10', 'QASCI10', 'QASST10', 'QACMP10'] },
]
const C = (courseName, subjectArea, academicSubject, requirement = 'compulsory') => ({ courseName, subjectArea, academicSubject, requirement })
/** Every course the seed needs, so a fresh school gets them too; existing ones are only widened. */
export const NEW_COURSES = {
  QAENGN: C('English', 'english_language_arts', 'english'),
  QANEPN: C('Nepali', 'world_languages', 'nepali'),
  QAMTHN: C('Math', 'mathematics', 'mathematics'),
  QARHYN: C('Rhymes & Reading', 'english_language_arts', 'early_literacy'),
  QAENG3: C('English & Grammar', 'english_language_arts', 'english'),
  QANEP3: C('Nepali & Byakaran', 'world_languages', 'nepali'),
  QAMTH3: C('Math & Table', 'mathematics', 'mathematics'),
  QASCI3: C('Science', 'science', 'science'),
  QAMGK3: C('Moral Science & GK', 'other', 'moral_education', 'school_added'),
  QACMP3: C('Computer & Translation', 'technology', 'computer_science', 'school_added'),
  QASHR3: C('Sherophero', 'other', 'local_subject'),
  QAENG10: C('English', 'english_language_arts', 'english'),
  QANEP10: C('Nepali', 'world_languages', 'nepali'),
  QACMT10: C('Compulsory Mathematics', 'mathematics', 'mathematics'),
  QAOMT10: C('Optional Mathematics', 'mathematics', 'optional_mathematics', 'optional'),
  QASCI10: C('Science', 'science', 'science'),
  QASST10: C('Social Studies', 'social_studies', 'social_studies'),
  QACMP10: C('Computer Science', 'technology', 'computer_science', 'school_added'),
  ENG48: { courseName: 'English', subjectArea: 'english_language_arts', academicSubject: 'english', requirement: 'compulsory' },
  NEP48: { courseName: 'Nepali', subjectArea: 'world_languages', academicSubject: 'nepali', requirement: 'compulsory' },
  MTH48: { courseName: 'Mathematics', subjectArea: 'mathematics', academicSubject: 'mathematics', requirement: 'compulsory' },
  SCI48: { courseName: 'Science and Technology', subjectArea: 'science', academicSubject: 'science', requirement: 'compulsory' },
  SOC48: { courseName: 'Social Studies', subjectArea: 'social_studies', academicSubject: 'social_studies', requirement: 'compulsory' },
  CMP48: { courseName: 'Computer Science', subjectArea: 'technology', academicSubject: 'computer_science', requirement: 'school_added' },
  HPE48: { courseName: 'Health, Physical and Creative Arts', subjectArea: 'other', academicSubject: 'health_physical_creative_arts', requirement: 'compulsory' },
}
/** The teacher persona owns middle-school mathematics. */
export const PERSONA_TEACHER_COURSE = 'MTH48'
export const STUDENTS_PER_HOMEROOM = 18
/** Rooms that already hold hand-made QA students get fewer seeded ones. */
const EXISTING_QA = { NA: 8, NA2: 8, '3A': 12, '3B': 12, '10A': 10 }
export const seedCount = (room) => Math.max(0, STUDENTS_PER_HOMEROOM - (EXISTING_QA[room] ?? 0))
export const SECTION_CAPACITY = 30

export const bandOf = (grade) => BANDS.find((b) => b.grades.includes(String(grade)))

/** Deterministic student set for one homeroom: numbers SEED83-<room>-<nn>. */
export function homeroomStudents(grade, room, count, birthYear) {
  return Array.from({ length: count }, (_, i) => {
    const studentNumber = `${SEED_TAG}-${room}-${String(i + 1).padStart(2, '0')}`
    const p = fakePerson(studentNumber)
    const parent = fakePerson(`${studentNumber}#parent`)
    const month = 1 + (hash(`${studentNumber}#m`) % 12)
    const day = 1 + (hash(`${studentNumber}#d`) % 28)
    return {
      studentNumber,
      firstName: p.firstName,
      lastName: p.lastName,
      gender: p.gender,
      currentGradeLevel: String(grade),
      dateOfBirth: `${birthYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      guardians: [{
        relationship: parent.gender === 'female' ? 'mother' : 'father',
        firstName: parent.firstName,
        lastName: p.lastName,
        phone: fakePhone(studentNumber),
        email: fakeEmail(studentNumber),
        isPrimary: true,
      }],
    }
  })
}

const GRADE_AGE = { NUR: 3, LKG: 4, UKG: 5 }
/** Birth year (AD) for a grade, given the year the school year starts. */
export const birthYearFor = (grade, startYear) => startYear - (GRADE_AGE[grade] ?? Number(grade) + 5)

/**
 * Greedy clash-free timetable. For each new (homeroom, course) pick a period the
 * homeroom has free, preferring a teacher who already teaches the course and is
 * free in that period; else the next pool teacher; else a new teacher slot.
 * `busy` maps staffId -> Set(periodId). Every meeting runs Sun–Fri in one period.
 */
export function planSlot({ periods, roomBusy, candidates, busy }) {
  for (const t of candidates) {
    const tb = busy.get(t) ?? new Set()
    const p = periods.find((x) => !roomBusy.has(x) && !tb.has(x))
    if (p) return { teacher: t, period: p }
  }
  const p = periods.find((x) => !roomBusy.has(x))
  return p ? { teacher: null, period: p } : null
}

/** Fee plan (NPR) per band; amounts are typical for a PABSON day school. */
export const FEES = [
  { key: 'tuition', name: 'Monthly Tuition', feeType: 'tuition', frequency: 'monthly', byBand: { early: 3200, lower: 3800, middle: 4500, upper: 5200 } },
  { key: 'exam', name: 'Terminal Exam Fee', feeType: 'exam', frequency: 'quarterly', byBand: { early: 600, lower: 800, middle: 1000, upper: 1200 } },
  { key: 'computer', name: 'Computer Lab Fee', feeType: 'lab', frequency: 'monthly', byBand: { lower: 300, middle: 400, upper: 500 } },
]

/** Deterministic UUID-shaped id (v4 layout) from a key, for idempotency keys. */
export function stableUuid(key) {
  const h = [0, 1, 2, 3].map((i) => hash(`${key}#${i}`).toString(16).padStart(8, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[hash(key) % 4]}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

/** Roll-call status: mostly present; a few students are chronically absent. */
export function attendanceStatus(studentId, date) {
  const chronic = hash(`${studentId}#chronic`) % 20 === 0
  const b = hash(`${studentId}#${date}`) % 100
  if (chronic) return b < 62 ? 'present' : b < 92 ? 'absent' : 'late'
  return b < 90 ? 'present' : b < 95 ? 'absent' : b < 98 ? 'late' : 'excused'
}

/** Marks out of max: a stable per-student ability plus per-subject spread. */
export function examScore(studentId, courseCode, examKey, max = 100) {
  const ability = 38 + (hash(`${studentId}#ability`) % 55)
  const spread = (hash(`${studentId}#${courseCode}#${examKey}`) % 25) - 12
  return Math.max(0, Math.min(max, Math.round(((ability + spread) * max) / 100)))
}

export const EXAMS = [
  { key: 't1', examName: 'First Terminal Examination', termSequence: 1 },
  { key: 't2', examName: 'Second Terminal Examination', termSequence: 2 },
]
/** Months billed, oldest first; the newest is left with more unpaid invoices. */
export const BILL_MONTHS = [
  { billingPeriod: 'Bhadra 2083', dueDate: '2026-08-27', paidPct: 95 },
  { billingPeriod: 'Asoj 2083', dueDate: '2026-09-26', paidPct: 92 },
  { billingPeriod: 'Kartik 2083', dueDate: '2026-10-27', paidPct: 85 },
  { billingPeriod: 'Mangsir 2083', dueDate: '2026-11-26', paidPct: 60 },
]
export const ATTENDANCE_DAYS = 20

/** Throwaway QA schools that the seed supersedes: switched to inactive, never deleted. */
export const RETIRE_SCHOOL_NAME_PREFIXES = ['QA1203 ']
