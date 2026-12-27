import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  academicYearResponseSchema,
  attendanceResponseSchema,
  currentUserProfileSchema,
  enrollmentResponseSchema,
  familyListResponseSchema,
  schoolResponseSchema,
  sectionResponseSchema,
  staffListResponseSchema,
  staffResponseSchema,
  studentListResponseSchema,
  studentProfileResponseSchema,
  studentResponseSchema,
  userPermissionsResponseSchema,
  workspaceSettingsResponseSchema,
  residenceOccupancyResponseSchema,
  residenceResponseSchema,
  residencyResponseSchema,
  residentialLeaveResponseSchema,
  rollCallSheetResponseSchema,
} from '@aibrains/shared-types'
// @ts-expect-error the generator is plain JavaScript
import { build, findSource, serialize } from '../../../scripts/sample-school/generate.mjs'
import { GIRLS_RESIDENCE_ID, SAMPLE_OCCUPANCY, SAMPLE_PASSES, SAMPLE_RESIDENCES, SAMPLE_RESIDENCIES, passesAt, sheetFor } from './residence'
import { SAMPLE, academicYearDto, enrollmentDto, familyListItem, schoolDto, sectionDto, sessionPermissions, sessionPersona, sessionProfile, staffDto, studentDto, studentNamed, studentsOf, workspaceSettingsDto } from '.'
import { studentAttendance, studentProfileDto } from './student-record'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const TEXT = readFileSync(join(__dirname, 'sample-school.json'), 'utf8')

describe('the sample school as API responses (published @aibrains/shared-types)', () => {
  it('every student, as one record and as the list', () => {
    for (const s of SAMPLE.students) studentResponseSchema.parse(studentDto(s))
    studentListResponseSchema.parse({ items: SAMPLE.students.map(studentDto), hasMore: false, total: SAMPLE.students.length })
  })
  it("every student's record read, in their grade", () => {
    for (const s of SAMPLE.students) expect(studentProfileResponseSchema.parse(studentProfileDto(s)).currentEnrollment?.gradeLevel).toBe(s.gradeLevel)
  })

  it('every staff record, as one record and as the list', () => {
    for (const p of SAMPLE.staff) staffResponseSchema.parse(staffDto(p))
    staffListResponseSchema.parse({ items: SAMPLE.staff.map(staffDto), hasMore: false })
  })
  it('every class as a section, every enrollment, every family', () => {
    for (const c of SAMPLE.classes) sectionResponseSchema.parse(sectionDto(c))
    for (const s of SAMPLE.students) enrollmentResponseSchema.parse(enrollmentDto(s))
    familyListResponseSchema.parse({ items: SAMPLE.families.map(familyListItem), hasMore: false })
  })
  it('the school, its year and the workspace settings', () => {
    schoolResponseSchema.parse(schoolDto())
    academicYearResponseSchema.parse(academicYearDto())
    workspaceSettingsResponseSchema.parse(workspaceSettingsDto())
  })
})

describe('the residences as the design draws them', () => {
  it('parse as published', () => {
    for (const r of SAMPLE_RESIDENCES) residenceResponseSchema.strict().parse(r)
    for (const h of SAMPLE_OCCUPANCY) residenceOccupancyResponseSchema.strict().parse(h)
    for (const r of SAMPLE_RESIDENCIES) residencyResponseSchema.strict().parse(r)
    for (const p of SAMPLE_PASSES) residentialLeaveResponseSchema.strict().parse(p)
    rollCallSheetResponseSchema.strict().parse(sheetFor(GIRLS_RESIDENCE_ID, SAMPLE.now.date, 'night'))
  })
  it("girls: 40 beds, 36 taken, 3 free, 1 out of use; 3 away tonight; boys: 32 and 28", () => {
    expect(SAMPLE_RESIDENCES.map((r) => [r.beds, r.occupied])).toEqual([[40, 36], [32, 28]])
    const beds = SAMPLE_OCCUPANCY[0].rooms.flatMap((r) => r.beds.map((b) => !b.studentId && !(r.outOfUse && b.bed === '4')))
    expect(beds.filter(Boolean)).toHaveLength(3)
    expect(sheetFor(GIRLS_RESIDENCE_ID, SAMPLE.now.date, 'night')!.counts).toMatchObject({ residents: 36, onLeave: 3, unmarked: 33 })
    expect(passesAt(`${SAMPLE.now.date}T23:59:00.000Z`).some((p) => p.overdue)).toBe(false)
    expect(passesAt('2027-02-11T03:00:00.000Z').filter((p) => p.overdue)).toHaveLength(1)
  })
})

describe('each persona signs in as itself (published @aibrains/shared-types)', () => {
  it('GET /users/me parses for every persona, with no field the published schema lacks', () => {
    for (const p of SAMPLE.personas) currentUserProfileSchema.strict().parse(sessionProfile(p.id))
  })
  it('GET /users/me/permissions parses wherever the mock answers it', () => {
    for (const p of SAMPLE.personas) {
      const body = sessionPermissions(p.id)
      if (body) userPermissionsResponseSchema.strict().parse(body)
      else expect(sessionPersona(p.id).isAdmin, p.id).toBe(false)
    }
  })
  it('the admin is the organization admin, not the principal', () => {
    const admin = sessionProfile('admin')
    const principal = sessionProfile('principal')
    expect(`${admin.firstName} ${admin.lastName}`).toBe('Rachel Bennett')
    expect(`${principal.firstName} ${principal.lastName}`).toBe('Margaret Whitfield')
    expect(admin.userId).not.toBe(principal.userId)
    expect(admin.globalRole).toBe('TenantAdmin')
    expect(admin.assignments).toEqual([])
    expect(sessionPermissions('admin')?.isFullAccess).toBe(true)
    expect(principal.globalRole).toBe('TenantUser')
    // Three schools, the design's "few" size: Alder Ridge first, the same role at each.
    expect(principal.assignments.map((a) => [a.schoolName, a.role, a.roles])).toEqual(['Alder Ridge School', 'Quarry Hill School', 'Fenwick Prep'].map((n) => [n, 'Principal', ['Principal']]))
    expect(principal.assignments[0]!.schoolId).toBe(SAMPLE.school.id)
    // The drawings name the school for a family as for staff, so the parent is at the three too.
    expect(sessionProfile('parent').assignments.map((a) => [a.schoolName, a.role])).toEqual(['Alder Ridge School', 'Quarry Hill School', 'Fenwick Prep'].map((n) => [n, 'Parent']))
    expect(sessionProfile('student').assignments.map((a) => a.schoolId)).toEqual([SAMPLE.school.id])
    expect(sessionPersona('admin').globalRole).toBe('TenantAdmin')
    expect(sessionPersona('principal').globalRole).toBe('StandardUser')
  })
  it('every persona is its own user, and only the admin holds no school role', () => {
    const profiles = SAMPLE.personas.map((p) => sessionProfile(p.id))
    expect(new Set(profiles.map((u) => u.userId)).size).toBe(profiles.length)
    expect(profiles.filter((u) => u.assignments.length === 0).map((u) => u.userId)).toEqual([sessionProfile('admin').userId])
    for (const p of SAMPLE.personas) if (p.id !== 'admin') expect(sessionProfile(p.id).assignments[0].role, p.id).toBe(p.sessionRole)
  })
})

describe('the sample school says what the design says', () => {
  it('438 students in 26 classes, 300 families, 48 staff', () => {
    expect([SAMPLE.students.length, SAMPLE.classes.length, SAMPLE.families.length, SAMPLE.staff.length]).toEqual([438, 26, 300, 48])
    for (const c of SAMPLE.classes) expect(studentsOf(c).length, c.key).toBe(c.size)
    const a = SAMPLE.attendanceToday
    expect(a.in + a.late + a.absent + a.notMarked).toBe(SAMPLE.students.length)
    expect(a.in + a.late).toBe(SAMPLE.counts.inToday)
  })
  it('a US school: GENERIC, USD, en-US, Gregorian, a Monday week, Mountain time, frozen at 10:48 AM on Feb 10, 2027', () => {
    const s = SAMPLE.school
    expect([SAMPLE.tenant.archetype, s.currency, s.locale, s.calendarSystem, s.weekStartsOn, s.timeZone]).toEqual(['GENERIC', 'USD', 'en-US', 'gregorian', 'monday', 'America/Denver'])
    expect(SAMPLE.now.iso).toBe('2027-02-10T17:48:00.000Z')
  })
  it('every persona signs in as a record of the school', () => {
    expect(SAMPLE.personas.map((p) => p.id)).toEqual(expect.arrayContaining(['admin', 'principal', 'vice-principal', 'teacher', 'accountant', 'nurse', 'counselor', 'parent', 'student']))
    for (const p of SAMPLE.personas) expect(p.staffId ?? p.guardianId ?? p.studentId, p.id).toBeTruthy()
  })
  it('every family member, guardian and class is linked both ways', () => {
    const kids = new Set(SAMPLE.families.flatMap((f) => f.studentIds))
    expect(kids.size).toBe(SAMPLE.students.length)
    for (const s of SAMPLE.students) expect(SAMPLE.families.find((f) => f.id === s.familyId)?.studentIds).toContain(s.id)
  })
})

describe('nothing in it is real', () => {
  it('phone numbers are fictional (555-0100 to 555-0199) and every address ends in a reserved name', () => {
    const phones = [SAMPLE.school.phone, ...SAMPLE.families.flatMap((f) => f.guardians.map((g) => g.phone))]
    for (const p of phones) expect(p).toMatch(/^\(970\) 555-01\d\d$/)
    for (const e of [...SAMPLE.staff.map((p) => p.email), ...SAMPLE.families.flatMap((f) => f.guardians.map((g) => g.email))]) expect(e).toMatch(/@(alderridge\.example|example\.com)$/)
    for (const [, domain] of TEXT.matchAll(/@([a-z0-9.-]+)/gi)) expect(domain).toMatch(/(^|\.)example(\.com)?$/)
    for (const p of SAMPLE.personas) expect(sessionProfile(p.id).email, p.id).toMatch(/@(alderridge\.example|example\.com)$/)
    expect(schoolDto().email).toBe('office@alderridge.example')
  })
  it('every host it names is a reserved name', () => {
    expect(SAMPLE.school.website).toBe('alderridge.example')
    expect(TEXT).not.toMatch(/edforge\.app|alderridge\.org/i)
    for (const [host] of TEXT.matchAll(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi)) if (!/\.(ts|js|json|mjs|md)$/i.test(host) && /\.(app|org|com|net|io|edu)$/i.test(host)) expect(host, host).toMatch(/(^|\.)example\.com$/i)
  })
  it('no Nepal values and no live tenant names', () => {
    expect(TEXT).not.toMatch(/NPR|Kathmandu|bikram|ne-NP|PABSON|NPL|Scoggins|Janata|Poush|[\u0900-\u097F]/i)
  })
  it('every id is a name-based UUID, and none repeats', () => {
    const ids = [SAMPLE.tenant.id, SAMPLE.school.id, SAMPLE.year.id, ...SAMPLE.otherSchools.map((x) => x.id), ...SAMPLE.classes.map((x) => x.id), ...SAMPLE.staff.map((x) => x.id), ...SAMPLE.families.map((x) => x.id), ...SAMPLE.students.map((x) => x.id), ...SAMPLE.personas.map((x) => x.userId)]
    for (const id of ids) expect(id).toMatch(UUID)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

const source = findSource()
describe('generated, not hand-edited', () => {
  it.skipIf(!source)('the committed fixture is what the design\u2019s data file generates', async () => {
    const { createHash } = await import('node:crypto')
    const buf = readFileSync(source!)
    expect(serialize(build(JSON.parse(buf.toString('utf8')), createHash('sha256').update(buf).digest('hex')))).toBe(TEXT)
  })
})

describe('the student record the design draws', () => {
  const ethan = studentNamed('Ethan Carter')

  it('answers the profile in the server’s shape, with and without the health record', () => {
    studentProfileResponseSchema.parse(studentProfileDto(ethan))
    const closed = studentProfileDto(ethan, { health: false })
    expect(closed.medicalInfo).toBeUndefined()
  })

  it('marks the term’s school days, two of them absent and one late', () => {
    const days = studentAttendance(ethan.id, null, null)
    days.forEach((d) => attendanceResponseSchema.parse(d))
    expect(days.filter((d) => d.status === 'absent').map((d) => d.date)).toEqual(['2027-01-20', '2027-01-28'])
    expect(days.filter((d) => d.status === 'late')).toHaveLength(1)
    expect(days.at(-1)!.date).toBe(SAMPLE.now.date)
    expect(days.map((d) => d.date)).not.toContain('2027-01-18')
  })
})
