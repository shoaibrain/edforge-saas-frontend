// The student record: the figures the approved page draws for Ethan Carter, in the published shapes, and who may read each.
import {
  enrollmentResponseSchema,
  invoiceResponseSchema,
  resultCardListResponseSchema,
  sectionAttendanceResponseSchema,
  studentAttendanceSummarySchema,
  studentDocumentListSchema,
  studentFamilyViewSchema,
  studentGradesResponseSchema,
  studentProfileResponseSchema,
  studentResponseSchema,
  studentSectionResponseSchema,
} from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import roleDefaults from '../../packages/abac/src/__fixtures__/roles-defaults.json' with { type: 'json' }
import { SAMPLE, classByKey, enrollmentDto, sampleStaff, studentNamed, userIdOf } from '../fixtures/sample-school'
import { RECORD_READERS } from '../fixtures/sample-school/record'
import { sampleSchoolHandlers } from './sample-school'

const S = SAMPLE.school.id
const A = '/api/academics'
const ethan = studentNamed('Ethan Carter')
const anna = studentNamed('Anna Carter')
const maya = studentNamed('Maya Thomas')
const claire = sampleStaff(classByKey('8B').homeroomStaffId)
const ask = (persona: string | undefined, path: string) => getResponse(sampleSchoolHandlers({ persona }), new Request(`http://localhost${path}`), { baseUrl: 'http://localhost' })
const read = async (persona: string, path: string) => (await ask(persona, path))?.json()
const part = (rest: string, id = ethan.id) => `${A}/students/${id}${rest}?schoolId=${S}`
const days = (id = ethan.id, extra = '') => `${A}/section-attendance/student/${id}?schoolId=${S}${extra}`
const cards = `${A}/result-cards?schoolId=${S}&enrollmentId=${enrollmentDto(ethan).enrollmentId}`

describe('Ethan Carter’s record', () => {
  it('says who they are', async () => {
    const s = studentResponseSchema.parse(await read('admin', part('')))
    expect(s).toMatchObject({ fullName: 'Ethan Carter', dateOfBirth: '2013-03-14', currentGradeLevel: '8', stateStudentId: '7302 4418 19', enrollmentDate: '2024-08-26', residency: 'day_scholar' })
    expect(s.contactInfo?.address).toMatchObject({ street1: 'Briar Hill 3', city: 'Ridgeton' })
    expect(s.medicalInfo).toMatchObject({ conditions: ['Asthma, mild'], allergies: [] })
    expect(s.guardians?.map((g) => [g.firstName, g.relationship, g.phone])).toEqual([['Sarah', 'mother', '(970) 555-0112'], ['Robert', 'father', '(970) 555-0113']])
  })

  it('was absent twice and late once since November', async () => {
    const homeroom = `&sectionId=${classByKey('8B').id}&startDate=2026-11-01&endDate=2027-02-10`
    const marks = sectionAttendanceResponseSchema.array().parse(await read('teacher', days(ethan.id, homeroom)))
    expect(marks.filter((d) => d.status !== 'present').map((d) => [d.date, d.status, d.checkInTime ?? d.excuseReason])).toEqual([
      ['2027-01-12', 'late', '09:42'],
      ['2027-01-20', 'absent', undefined],
      ['2027-01-28', 'absent', 'Sick, his mother told Claire Greene'],
    ])
    expect(marks.find((d) => d.date === '2027-01-28')?.updatedBy).toBe(userIdOf(claire))
    expect(new Set(marks.map((d) => d.sectionAttendanceId)).size).toBe(marks.length)
    expect(marks.at(-1)).toMatchObject({ date: '2027-02-10', status: 'present' })
    const summary = studentAttendanceSummarySchema.parse(await read('parent', `${part('/attendance/summary')}&academicYearId=${SAMPLE.year.id}`))
    expect(summary).toMatchObject({ totalDays: marks.length, absent: 2, late: 1, present: marks.length - 3, absentDates: ['2027-01-20', '2027-01-28'] })
  })

  it('has the fall results, with the class average for the leaders alone', async () => {
    const { items } = resultCardListResponseSchema.parse(await read('principal', `${cards}&status=published`))
    expect(items).toHaveLength(1)
    expect(items[0].publishedAt?.slice(0, 10)).toBe('2026-12-04')
    expect(items[0].courseScores.map((c) => [c.courseName, c.rawScore, c.grade, c.classAverage])).toEqual([
      ['English', 78, 'B+', 71], ['Spanish', 84, 'A', 76], ['Math', 91, 'A+', 64], ['Science', 88, 'A', 70], ['History', 72, 'B+', 74], ['Health and PE', 95, 'A+', 86], ['Computer', 81, 'A', 79],
    ])
    const { grades } = studentGradesResponseSchema.parse(await read('parent', part('/grades')))
    expect(grades.map((g) => [g.courseId, g.numericGrade, g.letterGrade, g.isFinal])).toEqual(items[0].courseScores.map((c) => [c.courseId, c.rawScore, c.grade, true]))
  })

  it('came in Grade 6 and moved up from 7 B', async () => {
    const years = enrollmentResponseSchema.array().parse(await read('admin', part('/enrollment')))
    expect(years.map((e) => [e.academicYearName, e.gradeLevel, e.status, e.sectionId])).toEqual([['2026–27', '8', 'enrolled', classByKey('8B').id], ['2025–26', '7', 'completed', classByKey('7B').id], ['2024–25', '6', 'completed', undefined]])
    expect([years[0].enrollmentDate, years[2].enrollmentDate]).toEqual(['2026-08-24', '2024-08-26'])
    const profile = studentProfileResponseSchema.parse(await read('admin', part('/profile')))
    expect([profile.currentEnrollment?.gradeLevel, profile.enrollmentHistory?.length, profile.attendanceSummary?.absent]).toEqual(['8', 3, 2])
  })

  it('is in 8 B with a sister in 5 A', async () => {
    const view = studentFamilyViewSchema.parse(await read('teacher', part('/family')))
    expect([view.family?.name, view.siblings.map((x) => [x.studentName, x.gradeLevel])]).toEqual(['Carter', [['Anna Carter', '5']]])
    const classes = studentSectionResponseSchema.array().parse(await read('student', part('/sections')))
    expect(classes.map((c) => [c.sectionName, c.courseName, c.teacherName])).toEqual([['Grade 8 B', undefined, 'Claire Greene'], ['Grade 8 B', 'Math', 'Claire Greene'], ['Grade 8 B', 'History', 'Paul Rivera']])
  })

  it('owes January and has paid August to December', async () => {
    const { items } = (await read('accountant', `/api/finance/schools/${S}/invoices?studentId=${ethan.id}`)) as { items: unknown[] }
    const bills = invoiceResponseSchema.array().parse(items)
    expect(bills.map((b) => [b.lineItems[0].description, b.status, b.amountDue])).toEqual([['January tuition', 'overdue', 4500], ...['December', 'November', 'October', 'September', 'August'].map((m) => [`${m} tuition`, 'paid', 0])])
    expect(bills.reduce((n, b) => n + b.amountPaid, 0)).toBe(22_500)
    expect(bills[0].invoiceNumber).toBe('INV-2026-0412')
    expect(await read('admin', `/api/finance/schools/${S}/invoices/${bills[3].id}`)).toMatchObject({ billingPeriod: 'October 2026' })
  })
})

describe('a student’s papers', () => {
  const titles = async (persona: string) => studentDocumentListSchema.parse(await read(persona, part('/documents'))).items.map((d) => d.documentTitle)
  it('are four, and each reader gets the kinds the server lets them read', async () => {
    expect(await titles('vice-principal')).toEqual(['School records', 'Photo', 'Birth certificate', 'Grade 5 report card'])
    expect(await titles('parent')).toEqual(['School records', 'Photo', 'Birth certificate'])
    expect(await titles('student')).toEqual(['Photo'])
    expect(await titles('teacher')).toEqual(['Photo'])
    expect(await titles('accountant')).toEqual([])
  })
})

describe('who reads the record', () => {
  const PATHS: Record<keyof typeof RECORD_READERS, string> = {
    'attendance:view': days(), 'grades:view': part('/grades'), 'result-cards:view': cards, 'enrollment:view': part('/enrollment'), 'classwork:view': part('/sections'),
  }
  const held = new Map(roleDefaults.roles.map((r) => [r.role, r.permissions]))
  const allowed = (role: string, permission: string) => {
    const [resource, action] = permission.split(':')
    return role === 'TenantAdmin' || (held.get(role) ?? []).some((p) => { const [r, actions] = p.split(':'); return r === resource && (actions === '*' || actions.split(',').includes(action)) })
  }

  it.each(Object.keys(PATHS) as (keyof typeof PATHS)[])('%s goes by the server’s own role defaults', async (permission) => {
    for (const p of SAMPLE.personas) expect([p.id, (await ask(p.id, PATHS[permission]))?.status]).toEqual([p.id, allowed(p.sessionRole, permission) ? 200 : 403])
  })

  it('a parent reads their own children only, a student only themself', async () => {
    for (const rest of ['', '/profile', '/family', '/documents', '/enrollment']) expect((await ask('parent', part(rest, maya.id)))?.status).toBe(404)
    expect((await ask('parent', part('/family', anna.id)))?.status).toBe(200)
    expect((await ask('student', part('/enrollment', anna.id)))?.status).toBe(404)
    expect((await ask('student', part('/family')))?.status).toBe(403)
    for (const persona of ['parent', 'student', 'teacher']) expect((await ask(persona, `/api/finance/schools/${S}/invoices?studentId=${ethan.id}`))?.status).toBe(403)
    for (const rest of ['', '/profile', '/family', '/documents']) expect((await ask('visitor', part(rest)))?.status).toBe(403)
  })

  it('days, results and papers nobody drew are not answered', async () => {
    for (const path of [days(maya.id), part('/grades', maya.id), part('/documents', maya.id), `${A}/result-cards?schoolId=${S}&enrollmentId=${enrollmentDto(maya).enrollmentId}`]) expect(await ask('admin', path)).toBeUndefined()
    expect(enrollmentResponseSchema.array().parse(await read('admin', part('/enrollment', maya.id)))).toHaveLength(1)
  })
})
