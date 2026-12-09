import { describe, expect, it } from 'vitest'
import { contactLink, emailOf, phoneOf } from './contacts'

const contact = (over: Record<string, unknown> = {}) =>
  ({ contactId: 'c1', firstName: 'Maya', lastSurname: 'Tamang', phones: [], emails: [], studentAssociations: [], ...over }) as never

describe('contactLink', () => {
  it('is linked when the adult has a login, whatever the children say', () => {
    expect(contactLink(contact({ loginUserId: 'u1', studentAssociations: [{ portalAccess: 'failed' }] }))).toBe('linked')
  })
  it('takes the most urgent child link: failed, then invited, then linked', () => {
    expect(contactLink(contact({ studentAssociations: [{ portalAccess: 'linked' }, { portalAccess: 'failed' }] }))).toBe('failed')
    expect(contactLink(contact({ studentAssociations: [{ portalAccess: 'linked' }, { portalAccess: 'invited' }] }))).toBe('invited')
    expect(contactLink(contact({ studentAssociations: [{ portalAccess: 'linked' }] }))).toBe('linked')
  })
  it('is missing with no link at all', () => {
    expect(contactLink(contact())).toBe('missing')
  })
})

describe('phoneOf / emailOf', () => {
  it('gives the first phone by priority and the primary email', () => {
    const c = contact({
      phones: [{ telephoneNumber: '9811111111', orderOfPriority: 2 }, { telephoneNumber: '9800000001', orderOfPriority: 1 }],
      emails: [{ electronicMailAddress: 'a@x.test' }, { electronicMailAddress: 'b@x.test', primaryEmailAddressIndicator: true }],
    })
    expect(phoneOf(c)).toBe('9800000001')
    expect(emailOf(c)).toBe('b@x.test')
  })
  it('is undefined when there is none', () => {
    expect(phoneOf(contact())).toBeUndefined()
    expect(emailOf(contact())).toBeUndefined()
  })
})
