import { describe, expect, it } from 'vitest'
import type { FamilySearchItem } from '../../types/wave1'
import {
  admissionBody,
  ageFits,
  canSaveForLater,
  emisProblem,
  emptyDraft,
  familyByPhone,
  firstOpenStep,
  nextGrade,
  openDuplicates,
  splitName,
  stepNeeds,
  usualAges,
  type AdmissionDraft,
  type FamilyMatch,
  type StepContext,
} from './admission'

const TODAY = '2026-12-18'

function draft(extra: Partial<AdmissionDraft> = {}): AdmissionDraft {
  return {
    ...emptyDraft(),
    guardianPhone: '9841-220913',
    guardianName: 'Mina Thapa',
    guardianRelationship: 'mother',
    firstName: 'Anish',
    lastName: 'Thapa',
    gender: 'male',
    dateOfBirth: '2017-10-26',
    joining: 'new',
    gradeLevel: '4',
    sectionId: 'sec-4b',
    residency: 'day_scholar',
    ...extra,
  }
}

const ctx = (extra: Partial<StepContext> = {}): StepContext => ({
  match: null,
  lookup: 'done',
  duplicates: [],
  sections: [
    { sectionId: 'sec-4a', full: false },
    { sectionId: 'sec-4b', full: false },
  ],
  sectionsFailed: false,
  ...extra,
})

function item(over: { phone?: string; masked?: boolean; matchedOn?: FamilySearchItem['matchedOn']; familyId?: string | null; status?: string } = {}): FamilySearchItem {
  return {
    family: over.familyId ? ({ id: over.familyId, name: 'Thapa family' } as FamilySearchItem['family']) : null,
    children: [{ studentId: 'aarav', firstName: 'Aarav', lastName: 'Thapa', gradeLevel: '7', status: over.status ?? 'active' }],
    guardians: [
      {
        key: 'g1',
        firstName: 'Mina',
        lastName: 'Thapa',
        phone: over.phone ?? '9841220913',
        contactMasked: over.masked ?? false,
        linkStatus: 'missing',
        students: [{ studentId: 'aarav', firstName: 'Aarav', lastName: 'Thapa', currentGradeLevel: '7', relationship: 'mother', linkStatus: 'missing' }],
      },
    ] as FamilySearchItem['guardians'],
    matchedOn: over.matchedOn ?? ['guardian_phone'],
  }
}

const MATCH: FamilyMatch = {
  familyId: null,
  guardian: { firstName: 'Mina', lastName: 'Thapa', relationship: 'mother', phone: '9841220913' },
  sibling: { studentId: 'aarav', firstName: 'Aarav', lastName: 'Thapa', gradeLevel: '7' },
  otherChildren: 0,
}

describe('familyByPhone', () => {
  it('finds the family whose guardian has the typed mobile', () => {
    const m = familyByPhone([item()], '9841-220913')
    expect(m?.guardian).toMatchObject({ firstName: 'Mina', relationship: 'mother' })
    expect(m?.sibling).toMatchObject({ studentId: 'aarav', gradeLevel: '7' })
  })

  it('never matches on a surname or a name alone', () => {
    expect(familyByPhone([item({ matchedOn: ['student_name', 'family_name'] as FamilySearchItem['matchedOn'] })], '9841220913')).toBeNull()
  })

  it('ignores a masked phone, a different phone, a short number and a family whose child has left', () => {
    expect(familyByPhone([item({ masked: true })], '9841220913')).toBeNull()
    expect(familyByPhone([item({ phone: '9800000000' })], '9841220913')).toBeNull()
    expect(familyByPhone([item()], '98412')).toBeNull()
    expect(familyByPhone([item({ status: 'withdrawn' })], '9841220913')).toBeNull()
  })
})

describe('steps', () => {
  it('waits for the mobile, then asks whether to link a family it found', () => {
    expect(stepNeeds('family', draft({ guardianPhone: '98' }), ctx())).toEqual(['phone'])
    expect(stepNeeds('family', draft(), ctx({ lookup: 'looking' }))).toEqual(['phone'])
    expect(stepNeeds('family', draft({ guardianName: '' }), ctx({ match: MATCH }))).toEqual(['familyAnswer'])
    expect(stepNeeds('family', draft({ guardianName: '', familyAnswer: 'link' }), ctx({ match: MATCH }))).toEqual([])
    expect(stepNeeds('family', draft({ guardianName: 'Mina', guardianRelationship: '' }), ctx())).toEqual(['guardianName', 'guardianRelationship'])
  })

  it('blocks the child on a missing family name, a bad EMIS number and an unanswered duplicate', () => {
    expect(stepNeeds('child', draft({ lastName: '' }), ctx())).toEqual(['lastName'])
    expect(stepNeeds('child', draft({ emis: '1234' }), ctx())).toEqual(['emis'])
    const dup = [{ studentId: 'x', firstName: 'Anish', lastName: 'Thapa', dateOfBirth: '2017-10-26' }]
    expect(stepNeeds('child', draft(), ctx({ duplicates: dup }))).toEqual(['duplicate'])
    expect(stepNeeds('child', draft({ duplicateReason: 'twin' }), ctx({ duplicates: dup }))).toEqual([])
    expect(openDuplicates(dup, { duplicateReason: 'same_name' })).toEqual([])
  })

  it('needs a section only while one has a free seat, and says when seats could not be read', () => {
    expect(stepNeeds('class', draft({ sectionId: null }), ctx())).toEqual(['section'])
    expect(stepNeeds('class', draft({ sectionId: null }), ctx({ sections: [{ sectionId: 'a', full: true }] }))).toEqual([])
    expect(stepNeeds('class', draft({ sectionId: null }), ctx({ sections: [] }))).toEqual([])
    expect(stepNeeds('class', draft(), ctx({ sectionsFailed: true, sections: null }))).toEqual(['seats'])
  })

  it('names the first open step for the commit row', () => {
    expect(firstOpenStep(draft(), ctx())).toBeNull()
    expect(firstOpenStep(draft({ sectionId: null, residency: '' }), ctx())).toEqual({ step: 'class', need: 'section' })
  })
})

describe('EMIS, ages and grades', () => {
  it('takes 16 digits or nothing', () => {
    expect(emisProblem('')).toBeNull()
    expect(emisProblem('0123 4567 8901 2345')).toBeNull()
    expect(emisProblem('12345')).toBe('digits')
  })

  it('knows the usual ages and the grade after the last one passed', () => {
    expect(usualAges('4')).toEqual([8, 10])
    expect(ageFits(9, '4')).toBe(true)
    expect(ageFits(14, '4')).toBe(false)
    expect(nextGrade('3', ['LKG', 'UKG', '1', '2', '3', '4'])).toBe('4')
    expect(nextGrade('4', ['3', '4'])).toBe('')
  })

  it('splits a guardian name', () => {
    expect(splitName('Ram Bahadur Thapa')).toEqual({ firstName: 'Ram Bahadur', lastName: 'Thapa' })
  })
})

describe('admissionBody', () => {
  it('puts EMIS, residency and the parents on the student, and the section and last grade on the enrollment', () => {
    const body = admissionBody(
      { draft: draft({ emis: '0123 4567 8901 2345', fatherName: 'Ram Bahadur Thapa', motherName: 'Mina Thapa', joining: 'transfer_in', previousSchool: 'Shree Janajyoti School', lastGradePassed: '3' }), schoolId: 's1', today: TODAY, match: null },
      'Thapa family',
    ) as unknown as { student: Record<string, unknown>; enrollment: Record<string, unknown>; family?: unknown }
    expect(body.student).toMatchObject({ emisStudentId: '0123456789012345', residency: 'day_scholar', fatherName: 'Ram Bahadur Thapa', motherName: 'Mina Thapa', isTransferred: true, previousSchool: 'Shree Janajyoti School' })
    expect(body.student).not.toHaveProperty('notes')
    expect(body.student.guardians).toEqual([expect.objectContaining({ firstName: 'Mina', lastName: 'Thapa', relationship: 'mother', phone: '9841220913' })])
    expect(body.enrollment).toMatchObject({ sectionId: 'sec-4b', enrollmentType: 'transfer', enrollmentDate: TODAY, previousSchoolName: 'Shree Janajyoti School', lastGradePassed: '3' })
    expect(body).not.toHaveProperty('family')
  })

  it('links the sibling: the family it is in, or a new one for both', () => {
    const linked = draft({ familyAnswer: 'link', guardianName: '', guardianRelationship: '' })
    const joined = admissionBody({ draft: linked, schoolId: 's1', today: TODAY, match: { ...MATCH, familyId: 'fam-1' } }, 'Thapa family') as unknown as { family: unknown; student: { guardians: unknown[] } }
    expect(joined.family).toEqual({ familyId: 'fam-1' })
    expect(joined.student.guardians[0]).toMatchObject({ firstName: 'Mina', relationship: 'mother' })
    const started = admissionBody({ draft: linked, schoolId: 's1', today: TODAY, match: MATCH }, 'Thapa family') as unknown as { family: unknown }
    expect(started.family).toEqual({ create: { name: 'Thapa family', primaryContact: { name: 'Mina Thapa', phone: '9841220913' } } })
  })

  it('drops an invalid EMIS number instead of sending it', () => {
    const body = admissionBody({ draft: draft({ emis: '123' }), schoolId: 's1', today: TODAY, match: null }, 'x') as unknown as { student: Record<string, unknown> }
    expect(body.student).not.toHaveProperty('emisStudentId')
  })

  it('confirms a new student once the office says why the match is a different child', () => {
    const body = admissionBody({ draft: draft({ duplicateReason: 'twin' }), schoolId: 's1', today: TODAY, match: null }, 'x') as unknown as { confirmNewStudent?: boolean }
    expect(body.confirmNewStudent).toBe(true)
  })
})

describe('canSaveForLater', () => {
  it('needs the name, birthday, gender and grade', () => {
    expect(canSaveForLater(draft())).toBe(true)
    expect(canSaveForLater(draft({ gradeLevel: '' }))).toBe(false)
  })
})
