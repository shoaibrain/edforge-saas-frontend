import { describe, expect, it } from 'vitest'
import { childGrades, familiesToCsv, familyContact, familySearchViews, familyStats, familyViews, householdGuardians, lateInvoices, linkPlan, matchesSize, sharedGuardian } from './families'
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

const child = (id: string, grade: string, guardians: Array<Record<string, unknown>>) =>
  ({ studentId: id, firstName: 'A', lastName: 'B', currentGradeLevel: grade, status: 'active', guardians }) as never

describe('householdGuardians', () => {
  it('lists each guardian once across the children, the billed contact first', () => {
    const mother = { guardianId: 'g2', firstName: 'Maya', lastName: 'Tamang', relationship: 'mother' }
    const father = { guardianId: 'g1', firstName: 'Prakash', lastName: 'Tamang', relationship: 'father', phone: '9800000001', hasPortalAccess: true }
    const out = householdGuardians([child('s1', '5', [mother, father]), child('s2', '1', [{ ...mother, phone: '9811111111' }, father])], { name: 'Prakash  Tamang' })
    expect(out.map((g) => [g.name, g.billed, g.phone, g.studentId])).toEqual([
      ['Prakash Tamang', true, '9800000001', 's1'],
      ['Maya Tamang', false, '9811111111', 's1'],
    ])
  })

  it('matches guardians without an id by name and phone, and keeps a masked contact masked', () => {
    const g = { firstName: 'Hari', lastName: 'Rai', relationship: 'guardian', contactMasked: true }
    const out = householdGuardians([child('s1', '3', [g]), child('s2', '4', [g])], null)
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ masked: true, billed: false, phone: null })
  })

  it('marks the paying contact by contact id when the family has one, not by name', () => {
    const mother = { guardianId: 'g2', contactId: 'c2', firstName: 'Maya', lastName: 'Tamang', relationship: 'mother' }
    const father = { guardianId: 'g1', contactId: 'c1', firstName: 'Prakash', lastName: 'Tamang', relationship: 'father' }
    const out = householdGuardians([child('s1', '5', [father, mother])], { name: 'Prakash Tamang' }, 'c2')
    expect(out.find((g) => g.name === 'Maya Tamang')?.billed).toBe(true)
    expect(out.find((g) => g.name === 'Prakash Tamang')?.billed).toBe(false)
  })

  it('bills no one when there is no payer and no primary contact', () => {
    const g = { guardianId: 'g1', contactId: 'c1', firstName: 'Hari', lastName: 'Rai', relationship: 'father' }
    expect(householdGuardians([child('s1', '3', [g])], null, null).every((x) => !x.billed)).toBe(true)
  })
})

describe('lateInvoices', () => {
  it('counts invoices past due and the oldest one in days', () => {
    expect(lateInvoices([{ dueDate: '2026-11-19' }, { dueDate: '2026-11-30' }, { dueDate: '2026-12-05' }], '2026-12-01')).toEqual({ count: 2, days: 12 })
  })
  it('is null when nothing is late', () => {
    expect(lateInvoices([{ dueDate: '2026-12-01' }], '2026-12-01')).toBeNull()
  })
})

describe('childGrades', () => {
  it('gives each grade once in school order', () => {
    expect(childGrades([{ currentGradeLevel: '8' }, { currentGradeLevel: '1' }, { currentGradeLevel: '8' }, { currentGradeLevel: '' }])).toEqual(['1', '8'])
  })
})

describe('a contact-restricted guardian in a household', () => {
  const restricted = { key: 'r', firstName: 'Hari', lastName: 'Thapa', phone: '9841000009', contactMasked: false, contactRestricted: true, linkStatus: 'missing' as const, students: [] as never }
  const other = { key: 'o', firstName: 'Mina', lastName: 'Thapa', phone: '9841000008', contactMasked: false, linkStatus: 'missing' as const, students: [] as never }
  const hit = (guardians: (typeof restricted | typeof other)[]) => ({ family: null, children: [{ studentId: 'e', firstName: 'Ram', lastName: 'Thapa', status: 'active' }], guardians, matchedOn: ['child_name' as const] })

  it('is never the number a search result shows', () => {
    const [swapped, alone] = familySearchViews([hit([restricted, other]), hit([restricted])])
    expect(swapped!.contact).toEqual({ name: 'Mina Thapa', phone: '9841000008' })
    expect(alone!.contact).toEqual({ name: 'Hari Thapa', restricted })
    expect(familiesToCsv([alone!], { headers: ['F', 'C', 'P', 'S', 'G'], grade: (g) => g })).not.toContain('9841000009')
  })

  it('has no number in the household, whichever child carries the restriction', () => {
    const father = { guardianId: 'g1', firstName: 'Hari', lastName: 'Thapa', relationship: 'father', phone: '9841000009' }
    const child = (studentId: string, contactRestricted: boolean) => ({ studentId, firstName: 'A', lastName: 'Thapa', currentGradeLevel: '1', status: 'active', guardians: [{ ...father, contactRestricted }] })
    for (const order of [[child('s1', false), child('s2', true)], [child('s1', true), child('s2', false)]]) {
      expect(householdGuardians(order, null)).toMatchObject([{ restricted: true, phone: null }])
    }
  })
})

describe('a family contact marked no contact', () => {
  const ram = { name: 'Ram Sharma', phone: '9841000001' }
  const guardian = (extra: object) => ({ key: 'k', firstName: 'Ram', lastName: 'Sharma', phone: '9841000001', contactMasked: false, linkStatus: 'missing' as const, students: [] as never, ...extra })

  it('carries the number only when the children were read and none of their guardians forbids it', () => {
    expect(familyContact(ram, undefined, [guardian({})], 1)).toEqual(ram)
    expect(familyContact(ram, undefined, [guardian({ contactRestricted: true })], 2)).toEqual({ name: 'Ram Sharma', restricted: { contactRestricted: true } })
    expect(familyContact(ram, undefined, undefined, 1)).toEqual({ name: 'Ram Sharma' })
    expect(familyContact(ram, undefined, [], 0)).toEqual({ name: 'Ram Sharma' })
    expect(familyContact(ram, undefined, [guardian({ contactMasked: true, phone: '*******001' })], 1)).toEqual({ name: 'Ram Sharma', masked: true })
    expect(familiesToCsv([{ familyId: 'f', name: 'Sharma', contact: familyContact(ram, undefined, [guardian({ contactRestricted: true })], 1), children: [s('a', 'Aastha', 'Sharma', '7')] }], { headers: ['a', 'b', 'c', 'd', 'e'], grade: (g) => g })).not.toContain('9841000001')
  })

  it('holds for the same person on a brother’s or sister’s record', () => {
    const child = (id: string, contactRestricted: boolean) => s(id, 'Kid', 'Sharma', '5', { guardians: [{ guardianId: `g-${id}`, firstName: 'Ram', lastName: 'Sharma', relationship: 'father', phone: '9841000001', ...(contactRestricted && { contactRestricted }) }] })
    const out = householdGuardians([child('a', false), child('b', true)] as never, ram)
    expect(out.every((g) => g.restricted && g.phone === null)).toBe(true)
  })
})
