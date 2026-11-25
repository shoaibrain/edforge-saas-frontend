import { describe, expect, it } from 'vitest'
import { familiesToCsv, familySearchViews, familyStats, familyViews, linkPlan, matchesSize, sharedGuardian } from './families'
import type { StudentLike } from './students'

function s(id: string, first: string, last: string, grade: string, extra: Partial<StudentLike> = {}): StudentLike {
  return { studentId: id, firstName: first, lastName: last, currentGradeLevel: grade, status: 'active', studentNumber: `S-${id}`, guardians: [{ firstName: 'Anil', lastName: last, relationship: 'father' }], ...extra }
}

const students = [
  s('a', 'Aastha', 'Gupta', '7'),
  s('b', 'Aman', 'Gupta', '5'),
  s('c', 'Aayush', 'Gupta', '10', { status: 'withdrawn' }),
  s('d', 'Abdul', 'Ansari', 'UKG'),
  s('e', 'Ram', 'Thapa', '2', { guardians: [] }),
]
const entries = [
  { familyId: 'f1', name: 'Gupta family', contact: { name: 'Anil Gupta', phone: '9841000001' }, studentIds: ['a', 'b', 'c'] },
  { familyId: 'f2', name: 'Ansari family', contact: { name: 'Ojir Ansari' }, studentIds: ['d'] },
  { familyId: 'f3', name: 'Gone family', contact: { name: 'X' }, studentIds: ['c'] },
]

describe('family views', () => {
  it('keeps children still at school in grade order, drops families with none left', () => {
    const v = familyViews(entries, students)
    expect(v.map((f) => f.name)).toEqual(['Ansari family', 'Gupta family'])
    expect(v[1].children.map((c) => c.firstName)).toEqual(['Aman', 'Aastha'])
  })
  it('filters by size', () => {
    const [ansari, gupta] = familyViews(entries, students)
    expect(matchesSize(gupta, 'multi')).toBe(true)
    expect(matchesSize(ansari, 'multi')).toBe(false)
    expect(matchesSize(ansari, 'single')).toBe(true)
  })
})

describe('family search views', () => {
  it('shows a family with its contact, and a child in no family through their guardian, hiding a masked phone', () => {
    const views = familySearchViews([
      {
        family: { id: 'f1', schoolId: 'sch', name: 'Gupta family', primaryContact: { name: 'Anil Gupta', phone: '9841000001' }, createdBy: 'u', createdAt: '', updatedAt: '' } as never,
        children: [{ studentId: 'a', firstName: 'Aastha', lastName: 'Gupta', gradeLevel: '7', status: 'active' }],
        guardians: [],
        matchedOn: ['guardian_phone'],
      },
      {
        family: null,
        children: [{ studentId: 'e', firstName: 'Ram', lastName: 'Thapa', status: 'active' }],
        guardians: [{ key: 'k', firstName: 'Hari', lastName: 'Thapa', phone: '*******567', contactMasked: true, linkStatus: 'missing', students: [] as never }],
        matchedOn: ['child_name'],
      },
    ])
    expect(views[0]).toMatchObject({ familyId: 'f1', name: 'Gupta family', contact: { name: 'Anil Gupta', phone: '9841000001' }, inFamily: true, matchedOn: ['guardian_phone'] })
    expect(views[0].children[0]).toMatchObject({ studentId: 'a', currentGradeLevel: '7' })
    expect(views[1]).toMatchObject({ familyId: 'student:e', name: 'Ram Thapa', contact: { name: 'Hari Thapa', masked: true }, inFamily: false })
    expect(views[1].children[0].currentGradeLevel).toBe('')
  })
})

describe('stats', () => {
  it('counts households and leaves reach unknown while phones are missing', () => {
    const st = familyStats(familyViews(entries, students), students)
    expect(st).toEqual({ households: 2, inFamilies: 3, multi: 1, reachable: null, noPhone: null, noGuardian: 1 })
  })
  it('works out reach when every student is known', () => {
    const withPhones = students.map((x) => (x.studentId === 'e' ? x : { ...x, guardians: [{ firstName: 'P', lastName: 'Q', relationship: 'mother', hasPhone: x.studentId !== 'd' }] }))
    const st = familyStats(familyViews(entries, withPhones), withPhones)
    expect(st.reachable).toBe(50)
    expect(st.noPhone).toBe(2)
  })
})

describe('suggestions', () => {
  it('names the guardian they share', () => {
    expect(sharedGuardian([students[0], students[1]])?.firstName).toBe('Anil')
    expect(sharedGuardian([students[0], students[3]])).toBeNull()
  })
  it('plans the link: create, join the existing family, or refuse two families', () => {
    const familyOf = new Map([['a', { familyId: 'f1', name: 'Gupta family' }], ['d', { familyId: 'f2', name: 'Ansari family' }]])
    expect(linkPlan(['x', 'y'], familyOf)).toEqual({ kind: 'create', studentIds: ['x', 'y'] })
    expect(linkPlan(['a', 'y'], familyOf)).toEqual({ kind: 'add', familyId: 'f1', familyName: 'Gupta family', studentIds: ['y'] })
    expect(linkPlan(['a', 'd'], familyOf)).toEqual({ kind: 'conflict', families: ['Gupta family', 'Ansari family'] })
  })
})

describe('csv', () => {
  it('writes one row per child with the contact', () => {
    const csv = familiesToCsv(familyViews(entries, students), { headers: ['Family', 'Contact', 'Phone', 'Student', 'Grade'], grade: (g) => `Grade ${g}` })
    expect(csv.split('\n')).toEqual(['Family,Contact,Phone,Student,Grade', 'Ansari family,Ojir Ansari,,Abdul Ansari,Grade UKG', 'Gupta family,Anil Gupta,9841000001,Aman Gupta,Grade 5', 'Gupta family,Anil Gupta,9841000001,Aastha Gupta,Grade 7'])
  })
})
