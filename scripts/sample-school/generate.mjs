#!/usr/bin/env node
/**
 * The US sample school (G-4): the school the approved design draws, as the app's test data.
 *
 *   node scripts/sample-school/generate.mjs [--from <school.json>] [--app <dir>] [--check]
 *
 * Reads the design's sample-school/school.json: --from, else $DESIGN_LOCKED_DIR or
 * $DESIGN_SOURCE_DIR (the private design checkout CI reads beside the tooling). Writes
 * test-utils/fixtures/sample-school/sample-school.json under --app (default: this repository).
 *
 * The fixture is the same school with what an API record needs and the data file leaves out:
 * UUIDs, first and last names, gender, birth date by grade, hire dates, the API role each job holds,
 * the session role each persona signs in as, and guardians' example.com addresses. Staff and school
 * mail moves to the reserved .example name of the design's domain (alderridge.org becomes
 * alderridge.example, RFC 2606), and the school's website to that same name, so this public
 * repository names no address or host anyone can own. Everything is
 * derived here, deterministically, so nobody edits the fixture by hand. A first name this script
 * can't place, a full class, or a count that doesn't add up stops it.
 *
 * The data file's sha256 is recorded in the fixture; when design.lock.json locks the file, the two
 * must match. --check regenerates and exits 1 when the committed fixture differs, 2 when no data
 * file can be read. Output names files and counts only (CI logs are public).
 */

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
export const DATA_FILE = 'sample-school/school.json'
export const FIXTURE = 'test-utils/fixtures/sample-school/sample-school.json'

const MALE = 'Aiden Liam Noah Lucas Mason Logan Elijah James Jackson Henry Owen Samuel Wyatt Jack Leo Gabriel Julian Isaac Caleb Adrian Nathan Aaron Miles Marcus Theo Jonah Felix Andre Diego Simon Omar Peter Rafael Colin Damian Victor Ethan Ryan Brady Kyle Dylan Philip Andrew Seth Blake Harold'
const FEMALE = 'Olivia Emma Ava Sophia Isabella Mia Amelia Harper Evelyn Abigail Emily Ella Scarlett Aria Lily Zoe Nora Hazel Violet Aurora Lucy Naomi Ruby Alice Clara Elena Iris Maya Jade Tessa Leah Ivy Priya Quinn Rosa June Anna Penelope Chloe Nina Grace Susanna Alexandra Summer Allison Ashley Katherine Bethany'
const GENDER = new Map([...MALE.split(' ').map((n) => [n, 'male']), ...FEMALE.split(' ').map((n) => [n, 'female'])])

/** The data file names no ZIP code; 80000 is not a delivery ZIP, so it points at no real place. */
const ZIP = '80000'
const GRADES = ['K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
const SESSION_ROLE = { admin: 'TenantAdmin', principal: 'Principal', 'vice-principal': 'VicePrincipal', teacher: 'Teacher', accountant: 'Accountant', nurse: 'Nurse', counselor: 'Counselor', parent: 'Parent', student: 'Student' }
const API_ROLE = [
  [/^Principal$/, 'principal'], [/^Vice principal$/, 'vice_principal'], [/^Teacher/, 'teacher'], [/^School nurse$/, 'nurse'], [/^Counselor$/, 'counselor'],
  [/^Librarian$/, 'librarian'], [/^(Organization admin|Accountant|Office assistant)$/, 'admin_staff'], [/^(Residence head|Driver|Bus aide|After-school care)/, 'support_staff'],
]

/** The design's mail domain under the reserved .example top-level name. */
export const reservedDomain = (domain) => domain.replace(/\.[^.]+$/, '.example')
const reservedMail = (address) => address.replace(/@([^@]+)$/, (_, d) => `@${reservedDomain(d)}`)

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')
const hash = (s) => createHash('sha1').update(s).digest()
/** A name-based UUID (version 5 layout) for one record: the same school always gets the same ids. */
export function uuid(kind, key) {
  const b = hash(`edforge-sample-school/${kind}/${key}`)
  b[6] = (b[6] & 0x0f) | 0x50
  b[8] = (b[8] & 0x3f) | 0x80
  const h = b.subarray(0, 16).toString('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
/** "10:15 AM" plus minutes, as the API's 24-hour "10:15". */
export function clock24(time, plus = 0) {
  const [, h, m, ap] = time.match(/^(\d+):(\d\d) (AM|PM)$/)
  const at = ((Number(h) % 12) + (ap === 'PM' ? 12 : 0)) * 60 + Number(m) + plus
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}
const n32 = (s) => hash(s).readUInt32BE(0)
const isoDay = (d) => d.toISOString().slice(0, 10)
const addDays = (iso, n) => isoDay(new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000))
/** "Today 6:55 AM", "Yesterday" or "2 days ago" as a date. */
function askedOn(words, today) {
  const ago = /^Today/.test(words) ? 0 : /^Yesterday/.test(words) ? 1 : Number(words.match(/^(\d+) days ago$/)?.[1])
  if (Number.isNaN(ago)) throw new Error(`sample school: "${words}" is not a day a leave was asked for`)
  return addDays(today, -ago)
}

function split(name) {
  const parts = name.split(' ')
  if (parts.length !== 2) throw new Error(`sample school: "${name}" is not a first and a last name`)
  return { firstName: parts[0], lastName: parts[1] }
}

/** Born in the school year that puts the child in this grade on September 1 of the first year. */
export function birthDate(grade, key, firstYear) {
  const g = GRADES.indexOf(grade)
  if (g < 0) throw new Error(`sample school: no grade ${grade}`)
  return addDays(`${firstYear - 6 - g}-09-02`, n32(`dob/${key}`) % 365)
}

/** 10:48 AM on the data file's date in the school's time zone, as an instant. */
function instant(date, time, timeZone) {
  const [, h, m, ap] = time.match(/^(\d+):(\d\d) (AM|PM)$/)
  const hour = (Number(h) % 12) + (ap === 'PM' ? 12 : 0)
  const guess = Date.parse(`${date}T${String(hour).padStart(2, '0')}:${m}:00Z`)
  const shown = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(guess))
  const at = Number(shown.find((p) => p.type === 'hour').value) * 60 + Number(shown.find((p) => p.type === 'minute').value)
  return new Date(guess - (at - (hour * 60 + Number(m))) * 60_000).toISOString()
}

export function build(src, sourceHash) {
  const S = src.school
  const tenantId = uuid('tenant', S.name)
  const schoolId = uuid('school', S.name)
  const yearId = uuid('year', src.year.name)
  const firstYear = Number(src.year.firstDay.slice(0, 4))
  const [street, city, state] = S.address.split(', ')
  const staffKey = new Map(src.staff.map((p) => [p.name, p.id]))
  const classOf = new Map(src.classes.map((c) => [c.id, c]))

  const classes = src.classes.map((c) => {
    if (!staffKey.has(c.homeroom)) throw new Error(`sample school: class ${c.id} has no staff record for its homeroom teacher`)
    return { id: uuid('class', c.id), key: c.id, name: c.name, short: c.short, gradeLevel: c.grade, section: c.section, size: c.students, homeroomStaffId: uuid('staff', staffKey.get(c.homeroom)), room: c.room }
  })
  const classId = new Map(classes.map((c) => [c.key, c.id]))

  const staff = src.staff.map((p, i) => {
    const role = API_ROLE.find(([re]) => re.test(p.role))?.[1]
    if (!role) throw new Error(`sample school: no API role for the job "${p.role}"`)
    const h = n32(`hire/${p.id}`)
    return {
      id: uuid('staff', p.id), key: p.id, staffUniqueId: `AR-${String(i + 1).padStart(4, '0')}`, ...split(p.name), email: reservedMail(p.email), job: p.role, role, persona: p.persona,
      ...(p.subjects ? { subjects: p.subjects } : {}), ...(p.homeroom ? { homeroomClassId: classId.get(src.classes.find((c) => c.short === p.homeroom).id) } : {}),
      hireDate: `${firstYear - 20 + (h % 19)}-08-${String(3 + (h % 20)).padStart(2, '0')}`,
    }
  })

  const familyOf = new Map()
  const students = src.students.map((s) => {
    const { firstName, lastName } = split(s.name)
    const gender = GENDER.get(firstName)
    if (!gender) throw new Error(`sample school: no gender for the first name ${firstName}; add it to this script`)
    const c = classOf.get(s.class)
    if (!c) throw new Error(`sample school: ${s.id} is in class ${s.class}, which the data file doesn't list`)
    // A child's number carries the year they came. One too young to have been in Kindergarten then came to the school's early care, so the first day on record is the August before this year.
    const numbered = Number(s.id.slice(3, 7))
    const joined = numbered === firstYear ? firstYear : Math.min(firstYear - 1, Math.max(numbered, firstYear - GRADES.indexOf(c.grade)))
    return { id: uuid('student', s.id), studentNumber: s.id, firstName, lastName, gender, dateOfBirth: birthDate(c.grade, s.id, firstYear), gradeLevel: c.grade, classId: classId.get(c.id), familyId: uuid('family', s.family), enrollmentDate: joined === firstYear ? src.year.firstDay : `${joined}-08-${String(20 + (n32(`joined/${s.id}`) % 8)).padStart(2, '0')}` }
  })
  for (const s of students) familyOf.set(s.familyId, [...(familyOf.get(s.familyId) ?? []), s.id])

  const families = src.families.map((f) => ({
    id: uuid('family', f.id), key: f.id, name: f.name,
    guardians: f.parents.map((p, i) => ({ id: uuid('guardian', `${f.id}/${i}`), ...split(p.name), relation: p.relation, phone: p.phone, email: `${p.name.toLowerCase().replace(/[^a-z]+/g, '.')}.${f.id}@example.com` })),
    studentIds: familyOf.get(uuid('family', f.id)) ?? [],
  }))

  const byName = (list, name) => list.find((x) => `${x.firstName} ${x.lastName}` === name)
  const personas = src.personas.map((p) => {
    const st = byName(staff, p.name)
    const guardian = families.flatMap((f) => f.guardians).find((g) => `${g.firstName} ${g.lastName}` === p.name)
    const student = byName(students, p.name)
    const link = p.id === 'parent' ? guardian && { guardianId: guardian.id } : p.id === 'student' ? student && { studentId: student.id } : st && { staffId: st.id }
    if (!link) throw new Error(`sample school: persona ${p.id} (${p.name}) has no record`)
    return { id: p.id, job: p.role, ...split(p.name), sessionRole: SESSION_ROLE[p.id] ?? 'Staff', userId: uuid('user', p.id), ...link }
  })

  const staffId = (person) => {
    if (!staffKey.has(person)) throw new Error('sample school: a leave names someone with no staff record')
    return uuid('staff', staffKey.get(person))
  }
  const named = (list, person) => {
    const found = byName(list, person)
    if (!found) throw new Error('sample school: a leave names someone who is not a student')
    return found.id
  }

  // `week` is the days school is open; the design's calendar draws every week from Sunday.
  const fixture = {
    $comment: 'Generated by scripts/sample-school/generate.mjs from the approved design\u2019s sample-school/school.json. Do not edit: change the data file or the script, then regenerate. Every name, number and address is invented.',
    source: { file: DATA_FILE, sha256: sourceHash },
    tenant: { id: tenantId, name: S.name, archetype: S.archetype },
    school: {
      id: schoolId, tenantId, name: S.name, shortName: S.short, mark: S.mark, code: S.mark, kind: S.kind, schoolType: 'k12', founded: S.founded,
      address: { street, city, state, zipCode: S.zip ?? ZIP }, phone: S.phone, emailDomain: reservedDomain(S.email), website: reservedDomain(S.email), principal: S.principal,
      timeZone: S.timeZone, locale: 'en-US', currency: S.currency, calendarSystem: S.calendar.toLowerCase(), weekStartsOn: 'sunday', schoolDays: S.week.map((d) => d.toLowerCase()),
      gradeLevels: [...new Set(src.classes.map((c) => c.grade))],
    },
    otherSchools: src.otherSchools.map((o) => ({ id: uuid('school', o.name), name: o.name, mark: o.mark, town: o.town })),
    now: { date: src.now.date, time: src.now.time, iso: instant(src.now.date, src.now.time, S.timeZone), term: src.now.term },
    year: { id: yearId, name: src.year.name, startDate: src.year.firstDay, endDate: src.year.lastDay, terms: src.year.terms.map((t) => ({ id: uuid('term', `${src.year.name}/${t.name}`), name: t.name, startDate: t.from, endDate: t.to })) },
    counts: Object.fromEntries(Object.entries(src.counts).map(([k, v]) => [k, v.value])),
    attendanceToday: src.attendanceToday,
    bell: [
      ...src.day.periods.map((p) => ({ id: uuid('period', `${p.period}`), name: `Period ${p.period}`, startTime: clock24(p.start), endTime: clock24(p.start, p.minutes), kind: 'instructional' })),
      { id: uuid('period', 'lunch'), name: 'Lunch', startTime: clock24(src.day.lunch[0]), endTime: clock24(src.day.lunch[1]), kind: 'lunch' },
    ].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    closedDays: [...src.year.holidays.map((h) => ({ name: h.name, from: h.from, to: h.to, staffWork: false })), ...src.year.staffDays.map((d) => ({ name: d.name, from: d.date, to: d.date, staffWork: true }))].sort((a, b) => a.from.localeCompare(b.from)),
    staffAway: src.staffToday.away.map((a) => ({ staffId: staffId(a.name), reason: a.reason, from: a.from, to: a.to })),
    staffNotIn: src.staffToday.notSignedIn.map((a) => staffId(a.name)),
    staffLeaveWaiting: src.leaveWaiting.staff.map((l) => ({ id: uuid('leave', `${l.name}/${l.from}`), staffId: staffId(l.name), type: l.type, from: l.from, to: l.to, schoolDays: l.schoolDays, askedOn: askedOn(l.asked, src.now.date) })),
    studentLeaveWaiting: src.leaveWaiting.students.map((l) => ({ id: uuid('student-leave', `${l.name}/${l.from}`), studentId: named(students, l.name), type: l.type, from: l.from, to: l.to, schoolDays: l.schoolDays, askedOn: askedOn(l.asked, src.now.date) })),
    personas, classes, staff, families, students,
  }
  check(fixture)
  return fixture
}

function check(f) {
  const want = (what, got, n) => { if (got !== n) throw new Error(`sample school: ${what} is ${got}, the data file says ${n}`) }
  want('students', f.students.length, f.counts.students)
  want('classes', f.classes.length, f.counts.classes)
  want('families', f.families.length, f.counts.families)
  want('staff', f.staff.length, f.counts.staff)
  for (const c of f.classes) want(`class ${c.key}`, f.students.filter((s) => s.classId === c.id).length, c.size)
  const a = f.attendanceToday
  want('students who came this year', f.students.filter((s) => s.enrollmentDate >= f.year.startDate).length, f.students.filter((s) => s.studentNumber.startsWith(`ID ${f.year.startDate.slice(0, 4)}-`)).length)
  want('staff in, away and not in yet', f.counts.staffIn + f.staffAway.length + f.staffNotIn.length, f.counts.staff)
  want('in, late, absent and not marked today', a.in + a.late + a.absent + a.notMarked, f.counts.students)
  const ids = [f.tenant.id, f.school.id, f.year.id, ...f.otherSchools, ...f.classes, ...f.staff, ...f.families, ...f.families.flatMap((x) => x.guardians), ...f.students, ...f.personas.map((p) => ({ id: p.userId }))].map((x) => x.id ?? x)
  if (new Set(ids).size !== ids.length) throw new Error('sample school: two records share an id')
}

/** One record per line, so a change to the data file reads as a change to its records. */
export function serialize(fixture) {
  const lines = ['{']
  const keys = Object.keys(fixture)
  keys.forEach((k, i) => {
    const v = fixture[k]
    const end = i < keys.length - 1 ? ',' : ''
    if (Array.isArray(v) && v.length && typeof v[0] === 'object') lines.push(`  ${JSON.stringify(k)}: [`, ...v.map((x, j) => `    ${JSON.stringify(x)}${j < v.length - 1 ? ',' : ''}`), `  ]${end}`)
    else lines.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)}${end}`)
  })
  return `${lines.join('\n')}\n}\n`
}

export function findSource(from) {
  const dirs = [process.env.DESIGN_LOCKED_DIR, process.env.DESIGN_SOURCE_DIR].filter(Boolean)
  return [from, ...dirs.map((d) => join(d, DATA_FILE))].filter(Boolean).find((p) => existsSync(p))
}

function lockedHash() {
  const lock = JSON.parse(readFileSync(join(ROOT, 'design.lock.json'), 'utf8'))
  for (const m of Object.values(lock.modules ?? {})) if (m.files?.[DATA_FILE]) return m.files[DATA_FILE]
  return null
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2)
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)
  const source = findSource(opt('--from'))
  if (!source) {
    console.error(`sample school: no ${DATA_FILE} to read (pass --from, or set DESIGN_SOURCE_DIR to the design checkout)`)
    process.exit(2)
  }
  const buf = readFileSync(source)
  const h = sha256(buf)
  const locked = lockedHash()
  if (locked && locked !== h) {
    console.error(`sample school: ${DATA_FILE} differs from the file design.lock.json locks; an approved change needs a new lock`)
    process.exit(1)
  }
  const text = serialize(build(JSON.parse(buf.toString('utf8')), h))
  const out = join(resolve(opt('--app') ?? ROOT), FIXTURE)
  if (argv.includes('--check')) {
    const now = existsSync(out) ? readFileSync(out, 'utf8') : ''
    if (now !== text) {
      console.error(`sample school: ${FIXTURE} is not what ${DATA_FILE} generates; run node scripts/sample-school/generate.mjs and commit the result`)
      process.exit(1)
    }
    console.log(`sample school: ${FIXTURE} matches ${DATA_FILE}${locked ? ' (locked)' : ''}`)
  } else {
    writeFileSync(out, text)
    console.log(`sample school: wrote ${FIXTURE} from ${DATA_FILE}${locked ? ' (locked)' : ''}`)
  }
}
