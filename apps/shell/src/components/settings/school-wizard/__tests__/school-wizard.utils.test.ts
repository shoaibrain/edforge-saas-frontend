import { describe, it, expect } from 'vitest'
import { conflictField, generateSchoolCode, getDefaultSchoolDays } from '../school-wizard.utils'

describe('getDefaultSchoolDays', () => {
  it('returns Sun–Fri [0,1,2,3,4,5] for bikram_sambat', () => {
    expect(getDefaultSchoolDays('bikram_sambat')).toEqual([0, 1, 2, 3, 4, 5])
  })

  it('returns Mon–Fri [1,2,3,4,5] for gregorian', () => {
    expect(getDefaultSchoolDays('gregorian')).toEqual([1, 2, 3, 4, 5])
  })

  it('returns Mon–Fri [1,2,3,4,5] for unknown calendar systems', () => {
    expect(getDefaultSchoolDays('islamic')).toEqual([1, 2, 3, 4, 5])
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
