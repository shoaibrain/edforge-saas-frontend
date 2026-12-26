import { describe, it, expect } from 'vitest'
import { conflictField, generateSchoolCode, getDefaultSchoolDays } from '../school-wizard.utils'

describe('getDefaultSchoolDays', () => {
  it('starts a new school on Monday to Friday', () => {
    expect(getDefaultSchoolDays()).toEqual([1, 2, 3, 4, 5])
  })
})

describe('generateSchoolCode', () => {
  it('takes the initials of the Latin words only', () => {
    expect(generateSchoolCode('Sunrise Secondary School')).toBe('SSS')
    expect(generateSchoolCode('Quality शिक्षा School')).toBe('QS')
  })
  it('gives no code for a name with no Latin letters, so the person types one', () => {
    expect(generateSchoolCode('शारदा जनता माध्यमिक विद्यालय')).toBe('')
  })
})

describe('conflictField', () => {
  it('names the field a 409 is about', () => {
    expect(conflictField(409, undefined)).toBe('schoolCode')
    expect(conflictField(409, 'SHORT_NAME_DUPLICATE')).toBe('shortName')
    expect(conflictField(409, 'DUPLICATE_IEMIS_CODE')).toBe('emisSchoolCode')
    expect(conflictField(400, undefined)).toBeNull()
  })
})
