import { describe, expect, it } from 'vitest'
import { studentRefusal } from '../student-refusals'

const t = (k: string) => k
const failure = (status: number, code: string) => ({ response: { status, data: { code, message: 'server words' } } })

describe('studentRefusal: contact codes (#1626, #1628)', () => {
  it('says each by its code, never the server text', () => {
    expect(studentRefusal(failure(400, 'CONTACT_REPEATED_ON_STUDENT'), t).text).toBe('school.students.refusal.contactOnStudent')
    expect(studentRefusal(failure(400, 'FAMILY_CONTACT_REQUIRED'), t).text).toBe('school.students.refusal.familyContact')
  })
  it('keeps the server words for a code it does not know', () => {
    expect(studentRefusal(failure(400, 'SOMETHING_NEW'), t).text).toBe('server words')
  })
})
