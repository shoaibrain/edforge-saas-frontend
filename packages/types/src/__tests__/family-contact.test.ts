import { describe, expect, it } from 'vitest'
import { mayReachContact } from '../family-contact'

const mother = { firstName: 'Ana', lastName: 'Example', phone: '+1 970 555 0111' }
const father = { firstName: 'Ben', lastName: 'Example', phone: '970-555-0122', contactId: 'c-ben', contactRestricted: true }

describe('mayReachContact', () => {
  it('says no until the guardian records are read', () => {
    expect(mayReachContact({ name: 'Ana Example' }, undefined)).toBe(false)
  })
  it('offers any contact when no guardian is restricted', () => {
    expect(mayReachContact({ name: 'Someone Else' }, [mother])).toBe(true)
  })
  it.each([
    ['name', { name: 'example  ben' }],
    ['number', { name: 'Dad', phone: '(970) 555-0122' }],
    ['guardian link', { name: 'Dad', contactId: 'c-ben' }],
  ])('withholds a restricted guardian matched by %s', (_, contact) => {
    expect(mayReachContact(contact, [mother, father])).toBe(false)
  })
  it('offers a contact recognised as an unrestricted guardian', () => {
    expect(mayReachContact({ name: 'Ana Example', phone: '9705550111' }, [mother, father])).toBe(true)
  })
  it('withholds a contact it cannot recognise where someone is restricted', () => {
    expect(mayReachContact({ name: 'Uncle', phone: '9705550199' }, [mother, father])).toBe(false)
  })
})
