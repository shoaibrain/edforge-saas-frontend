import { describe, expect, it } from 'vitest'
import {
  admissionBody,
  admissionChecks,
  ageFits,
  canAdmit,
  canSavePending,
  emptyDraft,
  enrollmentPayload,
  findFamilies,
  familyContactGuardian, guardiansFromSibling,
  openDuplicates,
  parentsFromGuardians,
  studentPayload,
  usualAges,
  type AdmissionDraft,
} from './admission'
import type { StudentLike } from './students'

const TODAY = '2026-11-18'

function draft(extra: Partial<AdmissionDraft> = {}): AdmissionDraft {
  return {
    ...emptyDraft(TODAY),
    firstName: 'Sujal',
    lastName: 'Shrestha',
    gender: 'male',
    dateOfBirth: '2014-12-19',
    gradeLevel: '6',
    guardians: [{ firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', phone: '9801112223', isPrimary: true, canPickup: true, include: true }],
    fatherName: 'Ram Shrestha',
    motherName: 'Sabina Shrestha',
    ...extra,
  }
}

const ctx = { today: TODAY, yearStart: '2026-04-14', yearEnd: '2027-04-13', duplicates: [] }

describe('ages', () => {
  it('gives the usual ages for grades and pre-primary', () => {
    expect(usualAges('6')).toEqual([10, 12])
    expect(usualAges('LKG')).toEqual([4, 5])
    expect(usualAges('X')).toBeNull()
    expect(ageFits(11, '6')).toBe(true)
    expect(ageFits(15, '6')).toBe(false)
    expect(ageFits(null, '6')).toBeNull()
  })
})

describe('checks', () => {
  it('waits to say there is no matching record until the name and birthday are in', () => {
    expect(admissionChecks(draft({ firstName: '' }), ctx).find((c) => c.key === 'duplicate')).toMatchObject({ state: 'todo', blocking: false })
  })
  it('passes a complete draft, with the reporting ID as information only', () => {
    const checks = admissionChecks(draft(), ctx)
    expect(checks.map((c) => [c.key, c.state])).toEqual([
      ['name', 'ok'], ['duplicate', 'ok'], ['age', 'ok'], ['guardian', 'ok'], ['parents', 'ok'], ['start', 'ok'], ['reporting', 'info'],
    ])
    expect(canAdmit(checks)).toBe(true)
  })
  it('names the missing parent, and says both when both are missing', () => {
    const label = (over: Parameters<typeof draft>[0]) => admissionChecks(draft(over), ctx).find((c) => c.key === 'parents')
    expect(label({ motherName: '' })).toMatchObject({ state: 'todo', label: 'todoMother', blocking: false })
    expect(label({ fatherName: '' })).toMatchObject({ state: 'todo', label: 'todoFather' })
    expect(label({ fatherName: '', motherName: '' })).toMatchObject({ state: 'todo', label: undefined })
  })
  it('blocks without a guardian phone or a single primary, and only notes an unusual age (a late start is fine)', () => {
    const noPhone = admissionChecks(draft({ guardians: [{ ...draft().guardians[0], phone: '' }] }), ctx)
    expect(canAdmit(noPhone)).toBe(false)
    const older = admissionChecks(draft({ dateOfBirth: '2010-01-01' }), ctx)
    expect(older.find((c) => c.key === 'age')).toMatchObject({ state: 'ok', label: 'older', blocking: false })
    expect(canAdmit(older)).toBe(true)
  })
  it('blocks on an open duplicate until a reason is given; finishing skips it', () => {
    const dup = [{ studentId: 'x', firstName: 'Sujal', lastName: 'Shrestha', dateOfBirth: '2014-12-19', status: 'withdrawn' }]
    expect(openDuplicates(dup, draft()).left).toHaveLength(1)
    expect(canAdmit(admissionChecks(draft(), { ...ctx, duplicates: dup }))).toBe(false)
    expect(canAdmit(admissionChecks(draft({ duplicateReason: 'twin' }), { ...ctx, duplicates: dup }))).toBe(true)
    expect(canAdmit(admissionChecks(draft(), { ...ctx, duplicates: dup, finishing: true }))).toBe(true)
  })
  it('blocks a start date outside the year; pending needs only the child and grade', () => {
    expect(canAdmit(admissionChecks(draft({ startDate: '2027-06-01' }), ctx))).toBe(false)
    expect(canSavePending(draft({ guardians: [] }))).toBe(true)
    expect(canSavePending(draft({ gradeLevel: '' }))).toBe(false)
  })
})

function st(id: string, first: string, last: string, grade: string, extra: Partial<StudentLike> = {}): StudentLike {
  return { studentId: id, firstName: first, lastName: last, currentGradeLevel: grade, status: 'active', studentNumber: `ARS-${id}`, guardians: [{ firstName: 'Ram', lastName: last, relationship: 'father', isPrimary: true }], ...extra }
}

describe('family search', () => {
  const students = [st('1', 'Rojina', 'Shrestha', '3'), st('2', 'Aastha', 'Gupta', '7', { guardians: [{ firstName: 'Anil', lastName: 'Gupta', relationship: 'father' }] }), st('3', 'Aayush', 'Gupta', '8', { guardians: [{ firstName: 'Anil', lastName: 'Gupta', relationship: 'father' }] }), st('4', 'Old', 'Shrestha', '9', { status: 'withdrawn' })]
  const fam = new Map([['2', { familyId: 'f1', name: 'Gupta family' }], ['3', { familyId: 'f1', name: 'Gupta family' }]])
  it('finds a sibling by name, never students who left', () => {
    const hits = findFamilies(students, fam, 'shrestha')
    expect(hits.map((h) => [h.key, h.why, h.children.map((c) => c.studentId)])).toEqual([['s:1', 'sibling', ['1']]])
  })
  it('returns one result per linked family, by guardian name, with guardians deduplicated', () => {
    const hits = findFamilies(students, fam, 'anil')
    expect(hits).toHaveLength(1)
    expect(hits[0]).toMatchObject({ key: 'f:f1', name: 'Gupta family', why: 'guardian' })
    expect(hits[0].children.map((c) => c.studentId)).toEqual(['2', '3'])
    expect(hits[0].guardians).toHaveLength(1)
  })
  it('carries guardians over, primary first', () => {
    const g = guardiansFromSibling([{ firstName: 'Sabina', lastName: 'Shrestha', relationship: 'mother', canPickup: true }, { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', canPickup: true, isPrimary: true, phone: '980' }])
    expect(g.map((x) => [x.firstName, x.isPrimary, x.fromFamily])).toEqual([['Sabina', false, true], ['Ram', true, true]])
  })
})

describe('payloads', () => {
  it('builds the student body: parents as guardians when missing, reporting ID only when 16 digits', () => {
    const body = studentPayload({ draft: draft({ reportingId: '1234 5678 9012 3456', disability: 'uri://ed-fi.org/DisabilityDescriptor#NoDisability', motherTongue: 'uri://ed-fi.org/LanguageDescriptor#Nepali', stay: 'boarder' }), schoolId: 'sch', address: { street1: 'Ward 4' } })
    expect(body).toMatchObject({ firstName: 'Sujal', currentGradeLevel: '6', emisStudentId: '1234567890123456', motherTongueDescriptor: 'uri://ed-fi.org/LanguageDescriptor#Nepali', contactInfo: { address: { street1: 'Ward 4' } }, notes: 'Boarder.' })
    expect(body.disabilities).toBeUndefined()
    expect((body.guardians as { relationship: string; isPrimary: boolean }[]).map((g) => [g.relationship, g.isPrimary])).toEqual([['father', true], ['mother', false]])
    expect(studentPayload({ draft: draft({ reportingId: '123' }), schoolId: 'sch' }).emisStudentId).toBeUndefined()
  })
  it('builds the enrollment body with how they joined', () => {
    expect(enrollmentPayload(draft({ joinedAs: 'transfer_in', previousSchool: 'Cedar Hill', lastGradePassed: '5' }), 'stu', 'sch', 'y83', 'Sixth grade')).toMatchObject({
      studentId: 'stu', academicYearId: 'y83', gradeLevel: '6', enrollmentType: 'transfer', enrollmentDate: TODAY, previousSchoolName: 'Cedar Hill', notes: 'Last grade passed: 5', entryGradeLevelDescriptor: 'Sixth grade',
    })
  })
})

describe('admission body', () => {
  it('is the new student, the enrollment without ids and the family, in one body', () => {
    const body = admissionBody({ draft: draft(), schoolId: 'sch', gradeDescriptor: 'Sixth grade', family: { familyId: 'fam-1' } })
    expect(body.student).toMatchObject({ firstName: 'Sujal', schoolId: 'sch', currentGradeLevel: '6' })
    expect(body.enrollment).toMatchObject({ gradeLevel: '6', enrollmentType: 'new', enrollmentDate: TODAY, entryGradeLevelDescriptor: 'Sixth grade' })
    expect(body.enrollment).not.toHaveProperty('studentId')
    expect(body.enrollment).not.toHaveProperty('schoolId')
    expect(body.enrollment).not.toHaveProperty('academicYearId')
    expect(body.family).toEqual({ familyId: 'fam-1' })
    expect(body.confirmNewStudent).toBeUndefined()
    expect(body).not.toHaveProperty('requestId')
  })
  it('confirms a new child when the person said why it is not the matched record, or asked to', () => {
    expect(admissionBody({ draft: draft({ duplicateReason: 'twin' }), schoolId: 'sch' }).confirmNewStudent).toBe(true)
    expect(admissionBody({ draft: draft(), schoolId: 'sch', confirmNewStudent: true }).confirmNewStudent).toBe(true)
    expect(admissionBody({ draft: draft(), schoolId: 'sch' })).not.toHaveProperty('family')
  })
})

describe('carried family', () => {
  it('asks for a phone for guardians carried over without one, and reads the parents from them', () => {
    const carried = guardiansFromSibling([
      { firstName: 'Aliman', lastName: 'Ansel', relationship: 'father', canPickup: true, isPrimary: true },
      { firstName: 'Aasna', lastName: 'Kent', relationship: 'mother', canPickup: true, phone: '9841000000' },
    ])
    expect(carried.map((g) => [g.firstName, g.askPhone, g.isPrimary])).toEqual([['Aliman', true, true], ['Aasna', false, false]])
    expect(parentsFromGuardians(carried)).toEqual({ fatherName: 'Aliman Ansel', motherName: 'Aasna Kent' })
  })
})

describe('sibling guardian fields', () => {
  const mother = { firstName: 'Sabina', lastName: 'Shrestha', relationship: 'mother', isPrimary: true, canPickup: true, phone: '9801112223' }
  const sent = (guardians: Parameters<typeof guardiansFromSibling>[0], extra: Partial<AdmissionDraft> = {}) =>
    studentPayload({ draft: draft({ ...extra, guardians: guardiansFromSibling(guardians) }), schoolId: 'sch' }).guardians as Record<string, unknown>[]

  it('sends every restriction, pickup and custody field as the sibling has it', () => {
    const fields = { canPickup: false, contactRestricted: true, isLegalGuardian: false, isLocalGuardian: true, isEmergencyContact: false }
    const [, father] = sent([mother, { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', phone: '980', ...fields }])
    expect(father).toMatchObject(fields)
  })

  it('adds no field the sibling does not have', () => {
    const [only] = sent([mother])
    expect(Object.keys(only!).filter((k) => /Restricted|^is[A-Z].*(Guardian|Contact)/.test(k))).toEqual([])
    expect(only!.canPickup).toBe(true)
  })

  it('treats a guardian whose fields cannot be read as restricted', () => {
    const unreadable = [
      { ...mother, canPickup: undefined },
      { ...mother, contactRestricted: null as unknown as boolean },
      { ...mother, contactMasked: true },
    ]
    for (const g of unreadable) expect(sent([g])[0]).toMatchObject({ contactRestricted: true, canPickup: false })
  })

  it('keeps the restriction on a parent added back from the name fields', () => {
    const carried = guardiansFromSibling([mother, { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', canPickup: false, contactRestricted: true }]).map((g) => (g.relationship === 'father' ? { ...g, include: false } : g))
    const guardians = studentPayload({ draft: draft({ guardians: carried, fatherName: 'Ram Shrestha' }), schoolId: 'sch' }).guardians as Record<string, unknown>[]
    expect(guardians.find((g) => g.relationship === 'father')).toMatchObject({ contactRestricted: true, canPickup: false })
  })
})

describe('a sibling’s guardian marked no contact', () => {
  const father = { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', isPrimary: true, canPickup: true, phone: '9801112223', contactRestricted: true }
  const mother = { firstName: 'Sabina', lastName: 'Shrestha', relationship: 'mother', canPickup: true, phone: '9801112224' }

  it('is not made primary, and no new family is reached through them', () => {
    const carried = guardiansFromSibling([father, mother])
    expect(carried.map((g) => g.isPrimary)).toEqual([false, true])
    expect(familyContactGuardian(carried)?.firstName).toBe('Sabina')
    const only = guardiansFromSibling([father])
    expect(only[0]!.isPrimary).toBe(false)
    expect(familyContactGuardian(only)).toBeUndefined()
  })
})

describe('the first contact carried from a sibling', () => {
  const g = (firstName: string, extra: object = {}) => ({ firstName, lastName: 'Carter', relationship: 'father', phone: '5550100200', isPrimary: false, canPickup: true, ...extra })
  it('is never the no-contact guardian while there is another', () => {
    const out = guardiansFromSibling([g('Lee', { isPrimary: true, contactRestricted: true }), g('Dana')])
    expect(out.map((x) => x.isPrimary)).toEqual([false, true])
  })
  it('leaves no first contact when the only guardian is no-contact', () => {
    expect(guardiansFromSibling([g('Lee', { contactRestricted: true })])[0]?.isPrimary).toBe(false)
  })
})

describe('sibling guardian fields', () => {
  const mother = { firstName: 'Sabina', lastName: 'Shrestha', relationship: 'mother', isPrimary: true, canPickup: true, phone: '9801112223' }
  const sent = (guardians: Parameters<typeof guardiansFromSibling>[0], extra: Partial<AdmissionDraft> = {}) =>
    studentPayload({ draft: draft({ ...extra, guardians: guardiansFromSibling(guardians) }), schoolId: 'sch' }).guardians as Record<string, unknown>[]

  it('sends every restriction, pickup and custody field as the sibling has it', () => {
    const fields = { canPickup: false, contactRestricted: true, isLegalGuardian: false, isLocalGuardian: true, isEmergencyContact: false }
    const [, father] = sent([mother, { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', phone: '980', ...fields }])
    expect(father).toMatchObject(fields)
  })

  it('adds no field the sibling does not have', () => {
    const [only] = sent([mother])
    expect(Object.keys(only!).filter((k) => /Restricted|^is[A-Z].*(Guardian|Contact)/.test(k))).toEqual([])
    expect(only!.canPickup).toBe(true)
  })

  it('treats a guardian whose fields cannot be read as restricted', () => {
    const unreadable = [
      { ...mother, canPickup: undefined },
      { ...mother, contactRestricted: null as unknown as boolean },
      { ...mother, contactMasked: true },
    ]
    for (const g of unreadable) expect(sent([g])[0]).toMatchObject({ contactRestricted: true, canPickup: false })
  })

  it('keeps the restriction on a parent added back from the name fields', () => {
    const carried = guardiansFromSibling([mother, { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', canPickup: false, contactRestricted: true }]).map((g) => (g.relationship === 'father' ? { ...g, include: false } : g))
    const guardians = studentPayload({ draft: draft({ guardians: carried, fatherName: 'Ram Shrestha' }), schoolId: 'sch' }).guardians as Record<string, unknown>[]
    expect(guardians.find((g) => g.relationship === 'father')).toMatchObject({ contactRestricted: true, canPickup: false })
  })
})

describe('a sibling’s guardian marked no contact', () => {
  const father = { firstName: 'Ram', lastName: 'Shrestha', relationship: 'father', isPrimary: true, canPickup: true, phone: '9801112223', contactRestricted: true }
  const mother = { firstName: 'Sabina', lastName: 'Shrestha', relationship: 'mother', canPickup: true, phone: '9801112224' }

  it('is not made primary, and no new family is reached through them', () => {
    const carried = guardiansFromSibling([father, mother])
    expect(carried.map((g) => g.isPrimary)).toEqual([false, true])
    expect(familyContactGuardian(carried)?.firstName).toBe('Sabina')
    const only = guardiansFromSibling([father])
    expect(only[0]!.isPrimary).toBe(false)
    expect(familyContactGuardian(only)).toBeUndefined()
  })
})
