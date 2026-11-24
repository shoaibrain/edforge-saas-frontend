import { describe, expect, it } from 'vitest'
import { academicYearLabel, isAcademicYearSlug } from './academic-year-label'

const BS_2083 = { startDate: '2026-04-14', endDate: '2027-04-13' }

describe('academicYearLabel', () => {
  it('keeps a name the school chose', () => {
    expect(academicYearLabel({ name: 'Session 2083/84', ...BS_2083 }, 'bikram_sambat')).toBe('Session 2083/84')
    expect(academicYearLabel({ name: '  2082  ' }, 'bikram_sambat')).toBe('2082')
    expect(academicYearLabel({ name: 'Academic Year 2083' }, 'gregorian')).toBe('Academic Year 2083')
  })

  it('gives a Bikram Sambat school the BS year of a slug-named year', () => {
    expect(academicYearLabel({ name: '2083-academic-year', ...BS_2083 }, 'bikram_sambat')).toBe('2083')
  })

  it('reads the same year when the end is stored as the next year\'s first day', () => {
    expect(academicYearLabel({ name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-15' }, 'bikram_sambat')).toBe('2083')
  })

  it('keeps the year number when the school\'s new year is a day off the calendar\'s', () => {
    // The converter puts 2027-04-14 on 30 Chaitra 2083; the school starts 2084 that day.
    expect(academicYearLabel({ name: '2084-academic-year', startDate: '2027-04-14', endDate: '2028-04-12' }, 'bikram_sambat')).toBe('2084')
    expect(academicYearLabel({ name: '2084-academic-year', startDate: '2027-04-14' }, 'bikram_sambat')).toBe('2084')
  })

  it('gives a Gregorian year that spans two years both years', () => {
    expect(academicYearLabel({ name: '2026-academic-year', startDate: '2026-04-01', endDate: '2027-03-31' }, 'gregorian')).toBe('2026–27')
    expect(academicYearLabel({ name: '1999 Academic Year', startDate: '1999-09-01', endDate: '2000-06-30' }, 'gregorian')).toBe('1999–2000')
  })

  it('gives a calendar-year Gregorian year one year, whether its end is inclusive or not', () => {
    expect(academicYearLabel({ name: '2026_academic_year', startDate: '2026-01-01', endDate: '2026-12-31' }, 'gregorian')).toBe('2026')
    expect(academicYearLabel({ name: '2026_academic_year', startDate: '2026-01-01', endDate: '2027-01-01' }, 'gregorian')).toBe('2026')
  })

  it('reads a missing or unknown calendar as Gregorian', () => {
    expect(academicYearLabel({ name: '2083-academic-year', ...BS_2083 })).toBe('2026–27')
  })

  it('falls back to the slug\'s own digits without dates', () => {
    expect(academicYearLabel({ name: '2083-academic-year' }, 'bikram_sambat')).toBe('2083')
    expect(academicYearLabel({ name: '2026-27 academic year' }, 'gregorian')).toBe('2026–27')
    expect(academicYearLabel({ name: '2026-2027-AcademicYear' }, 'gregorian')).toBe('2026–27')
  })

  it('is empty for no year or no name and no dates', () => {
    expect(academicYearLabel(null)).toBe('')
    expect(academicYearLabel({ name: '' })).toBe('')
  })

  it('uses the dates when the name is empty', () => {
    expect(academicYearLabel({ name: '', ...BS_2083 }, 'bikram_sambat')).toBe('2083')
  })
})

describe('isAcademicYearSlug', () => {
  it('spots generated names only', () => {
    expect(isAcademicYearSlug('2083-academic-year')).toBe(true)
    expect(isAcademicYearSlug('2026-27 Academic Year')).toBe(true)
    expect(isAcademicYearSlug('2083')).toBe(false)
    expect(isAcademicYearSlug('Academic Year 2083')).toBe(false)
    expect(isAcademicYearSlug(undefined)).toBe(false)
  })
})
