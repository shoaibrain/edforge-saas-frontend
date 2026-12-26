import { describe, expect, it } from 'vitest'
import { withFamilyMarks } from './family-contact'

const guardian = (firstName: string, phone: string, contactRestricted?: boolean) => ({ firstName, lastName: 'Sharma', phone, contactRestricted })
const child = (studentId: string, ...guardians: ReturnType<typeof guardian>[]) => ({ studentId, guardians })
const marks = (students: { guardians: { contactRestricted?: boolean }[] }[]) => students.map((s) => s.guardians.map((g) => !!g.contactRestricted))

describe('withFamilyMarks', () => {
  const marked = child('a', guardian('Ram', '9841000001', true))
  const sibling = child('b', guardian('Ram', '+977 9841000001'), guardian('Sita', '9841000002'))
  const other = child('c', guardian('Ram', '9841000001'))

  it("marks the same guardian on a brother's or sister's record, and nobody else", () => {
    expect(marks(withFamilyMarks([marked, sibling, other], [{ memberStudentIds: ['a', 'b'] }]))).toEqual([[true], [true, false], [false]])
  })
  it('leaves the records as they are with no family or no mark', () => {
    expect(withFamilyMarks([marked, sibling], [])).toEqual([marked, sibling])
    expect(withFamilyMarks([sibling, other], [{ memberStudentIds: ['b', 'c'] }])).toEqual([sibling, other])
  })
})
