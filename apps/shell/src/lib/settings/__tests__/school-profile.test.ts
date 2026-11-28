import { describe, expect, it } from 'vitest'
import { schoolProfilePatch, validateDay, validateProfile, type ProfileForm } from '../school-profile'

const EMPTY: ProfileForm = {
  name: 'Scoggins Middle School', shortName: '', schoolType: 'high', website: '', phone: '', email: '',
  street1: '', city: '', state: '', zipCode: '', wardNumber: '', municipality: '', district: '', province: '',
}

describe('schoolProfilePatch', () => {
  it('sends only the fields that changed, with the phone in E.164', () => {
    const after = { ...EMPTY, phone: '+977 1-400 0000' }
    expect(schoolProfilePatch(EMPTY, after, null, 'NPL')).toEqual({ phone: '+97714000000' })
  })

  it('sends the address whole, keeping what the server holds and its country', () => {
    const existing = { street1: '1 Main St', street2: 'Suite 4', city: 'Austin', state: 'TX', zipCode: '73301', country: 'USA', region: 'Central' }
    const before = { ...EMPTY, street1: '1 Main St', city: 'Austin', state: 'TX', zipCode: '73301' }
    const after = { ...before, city: 'Round Rock' }
    expect(schoolProfilePatch(before, after, existing, 'USA')).toEqual({
      address: { street1: '1 Main St', street2: 'Suite 4', city: 'Round Rock', state: 'TX', zipCode: '73301', country: 'USA', region: 'Central' },
    })
  })

  it("uses the archetype's country when the school has none on record (the server would read USA)", () => {
    const after = { ...EMPTY, street1: 'Lazimpat', district: 'Kathmandu', province: 'Bagmati' }
    const patch = schoolProfilePatch(EMPTY, after, null, 'NPL') as { address: Record<string, unknown> }
    expect(patch.address.country).toBe('NPL')
  })
})

describe('validateProfile', () => {
  it('asks for a street, district and province before a Nepal address is sent', () => {
    const after = { ...EMPTY, municipality: 'Kathmandu Metropolitan City' }
    expect(validateProfile(EMPTY, after, 'NPL')).toEqual({
      street1: 'schoolProfile.validation.required',
      district: 'schoolProfile.validation.required',
      province: 'schoolProfile.validation.required',
    })
  })

  it('asks for a state and ZIP for a US address', () => {
    const after = { ...EMPTY, street1: '1 Main St' }
    expect(validateProfile(EMPTY, after, 'USA')).toEqual({ state: 'schoolProfile.validation.required', zipCode: 'schoolProfile.validation.required' })
  })

  it('checks formats, and refuses clearing a value the server holds', () => {
    const before = { ...EMPTY, email: 'office@example.edu' }
    expect(validateProfile(before, { ...before, email: '' }, 'NPL')).toEqual({ email: 'schoolProfile.validation.cantClear' })
    expect(validateProfile(EMPTY, { ...EMPTY, website: 'school.example.edu' }, 'NPL')).toEqual({ website: 'schoolProfile.validation.website' })
    expect(validateProfile(EMPTY, { ...EMPTY, phone: '01-4000000' }, 'NPL')).toEqual({ phone: 'schoolProfile.validation.phone' })
    expect(validateProfile(EMPTY, { ...EMPTY, name: 'S' }, 'NPL')).toEqual({ name: 'schoolProfile.validation.name' })
    expect(validateProfile(EMPTY, { ...EMPTY, website: 'https://school.example.edu', phone: '+977 1 4000000' }, 'NPL')).toEqual({})
  })
})

describe('validateDay', () => {
  it('needs a day, an end after the start and a period of 15 to 180 minutes', () => {
    expect(validateDay({ schoolDays: [], startTime: '10:00', endTime: '09:00', periodDuration: 0 })).toEqual({
      schoolDays: 'schoolProfile.validation.days',
      endTime: 'schoolProfile.validation.times',
      periodDuration: 'schoolProfile.validation.period',
    })
    expect(validateDay({ schoolDays: [0, 1], startTime: '10:00', endTime: '16:00', periodDuration: 45 })).toEqual({})
  })
})
