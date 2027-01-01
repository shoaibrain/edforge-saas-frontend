import { describe, expect, it } from 'vitest'
import { classCode, classSections, inPreset, joinedDay, maskPhone, personaSees, registerSectionOf, reviewReasons, rollEntryDay, sectionsPerGrade, studentsPersona, termAttendance } from './students-list'

const words = { gradeName: (g: string) => (/^\d+$/.test(g) ? `Grade ${g}` : g), short: (g: string) => g, section: (g: string, l: string) => `${g} ${l}` }

describe('students list rules', () => {
  it('picks the sheet from the role at this school; a parent gets none', () => {
    expect(studentsPersona({ globalRole: 'TenantAdmin' } as never, 's1')).toBe('admin')
    expect(studentsPersona({ globalRole: 'User', assignments: { s1: 'VicePrincipal' } } as never, 's1')).toBe('vice-principal')
    expect(studentsPersona({ globalRole: 'User', assignments: { s1: 'Staff' } } as never, 's1')).toBe('staff')
    expect(studentsPersona({ globalRole: 'User', assignments: { s1: 'Parent' } } as never, 's1')).toBeNull()
    expect(studentsPersona({ globalRole: 'User', assignments: { s2: 'Teacher' } } as never, 's1')).toBeNull()
    expect(studentsPersona(null, 's1')).toBeNull()
  })

  it('names a class "7 B" where the grade has several sections and by the grade where it has one', () => {
    const sections = classSections([
      { sectionId: 'a', gradeLevel: '7', sectionName: 'A' },
      { sectionId: 'b', gradeLevel: '7', sectionName: 'B' },
      { sectionId: 'n', gradeLevel: '9', sectionName: 'A' },
      { sectionId: 'c', gradeLevel: '7', sectionName: 'Computer club', keepsDailyRegister: false },
    ])
    const perGrade = sectionsPerGrade(sections.values())
    expect(classCode('7', registerSectionOf(['c', 'b'], '7', sections), perGrade, words)).toBe('7 B')
    expect(classCode('9', registerSectionOf(['n'], '9', sections), perGrade, words)).toBe('Grade 9')
    expect(classCode('LKG', null, perGrade, words)).toBe('LKG')
  })

  it('reads the term figure and the days missed from the row', () => {
    expect(termAttendance({ rate: 70, markedRate: 74, presentDays: 18.5, recordedDays: 25 })).toEqual({ rate: 74, missed: 6.5 })
    expect(termAttendance({ rate: null, presentDays: 0, recordedDays: 0 })).toEqual({ rate: null, missed: 0 })
    expect(termAttendance(undefined)).toBeNull()
  })

  it('flags a live record with no class, no guardian phone or a possible duplicate, and never a student who left', () => {
    const guardians = [{ hasPhone: false }]
    expect(reviewReasons({ status: 'active', guardians } as never, { hasClass: false, duplicate: true })).toEqual(['no_classroom', 'no_phone', 'duplicate'])
    expect(reviewReasons({ status: 'active', guardians: [{ hasPhone: true }] } as never, { hasClass: null, duplicate: false })).toEqual([])
    expect(reviewReasons({ status: 'withdrawn', guardians } as never, { hasClass: false, duplicate: true })).toEqual([])
  })

  it('splits the presets the way the approved counts add up', () => {
    const row = (status: string, review: string[] = [], missed = 0, leftThisYear: boolean | null = false, joined: string | null = null, duplicate = false) => ({ status, review: review as never, leftThisYear, attendance: { rate: 90, missed }, joined, duplicate })
    expect(inPreset(row('active', ['no_phone']), 'review')).toBe(true)
    expect(inPreset(row('active', ['duplicate']), 'review')).toBe(false)
    expect(inPreset(row('active', [], 0, false, '2026-08-24'), 'new')).toBe(true)
    expect(inPreset(row('withdrawn', [], 0, true, '2026-08-24'), 'new')).toBe(false)
    expect(inPreset(row('withdrawn', [], 0, true), 'left')).toBe(true)
    expect(inPreset(row('withdrawn', [], 0, null), 'left')).toBe(false)
    expect(inPreset(row('active', [], 5), 'absent')).toBe(true)
    expect(inPreset(row('active', [], 4.5), 'absent')).toBe(false)
    expect(inPreset(row('withdrawn', [], 9, true), 'absent')).toBe(false)
    expect(inPreset(row('active', ['duplicate'], 0, false, null, true), 'tofix')).toBe(true)
  })

  it("counts a pair's other record like any other until the pair is merged or dismissed", () => {
    const other = { status: 'active', review: [] as never, leftThisYear: false, attendance: { rate: 70, missed: 6 }, joined: '2027-02-03', duplicate: true }
    for (const p of ['tofix', 'new', 'absent'] as const) expect(inPreset(other, p)).toBe(true)
  })

  it('shows a parent phone in full only to leaders and the office', () => {
    expect(maskPhone('(970) 555-0123')).toBe('(970) •••-0123')
    expect(personaSees('vice-principal')).toEqual({ fullPhone: true, bulk: true })
    expect(personaSees('staff')).toEqual({ fullPhone: true, bulk: false })
    expect(personaSees('teacher')).toEqual({ fullPhone: false, bulk: false })
  })
})

describe('the day the roll was entered', () => {
  const days = (shared: number, others: number) => [...Array(shared).fill('2026-05-08'), ...Array.from({ length: others }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`)]

  it('is the date most of the school shares, so nobody entered with it reads as new', () => {
    expect(rollEntryDay(days(271, 2))).toBe('2026-05-08')
  })

  it('is no date when joining days are spread, or the list is too short to tell', () => {
    expect(rollEntryDay(days(9, 20))).toBeNull()
    expect(rollEntryDay(days(19, 0))).toBeNull()
    expect(rollEntryDay(Array(40).fill(undefined))).toBeNull()
  })
})

describe('the day a student joined', () => {
  const on = (entered: string | undefined, source?: 'admission' | 'transfer' | 'import') => joinedDay(entered, source, '2026-08-24', '2026-08-24')

  it('reads how the enrollment began when the read says so', () => {
    expect(on('2026-08-25', 'admission')).toBe('2026-08-25')
    expect(on('2026-08-25', 'transfer')).toBe('2026-08-25')
    expect(on('2026-09-08', 'import')).toBeNull()
  })

  it('falls back to the day the roll was entered when it does not', () => {
    expect(on('2026-08-24')).toBeNull()
    expect(on('2026-09-08')).toBe('2026-09-08')
  })

  it('does not count a student who started with the year', () => {
    expect(on('2026-08-24', 'admission')).toBeNull()
  })

  it('is nothing before this year, or with no date', () => {
    expect(on('2025-09-01', 'admission')).toBeNull()
    expect(on(undefined, 'admission')).toBeNull()
  })
})
