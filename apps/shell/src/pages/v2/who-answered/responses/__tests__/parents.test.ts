import { describe, expect, it } from 'vitest'

import { readState } from '../parents'

describe('parents of those yet to answer', () => {
  it('leaves out an adult the school may not contact', () => {
    const guardian = (firstName: string, extra: object = {}) => ({ key: firstName, firstName, lastName: 'Wright', students: [{ studentId: 'b' }], ...extra })
    const { parents } = readState([{ guardians: [guardian('Dana'), guardian('Alex', { contactRestricted: true })] }] as never)
    expect(parents?.get('b')).toEqual(['Dana Wright'])
  })
})
