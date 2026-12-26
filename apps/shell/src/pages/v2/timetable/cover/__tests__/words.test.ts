import { describe, expect, it } from 'vitest'
import type { CoverFree } from '@edforge/api-client/hooks'
import { clock, clockRange, coverLead, coverSub, coverTitle, coveredBanner, freeLine, noneFree, theirNext, yourNext } from '../words'

const head = { sectionName: 'Grade 6 A', courseName: 'Art', periodName: 'Period 2', startTime: '10:15', endTime: '11:00', room: 'Room 107', studentCount: 17 }
const free = (over: Partial<CoverFree['period']> = {}, signIn: CoverFree['signIn'] = 'read'): CoverFree => ({
  schoolId: 's',
  date: '2027-02-10',
  signIn,
  period: { sectionId: 'x', sectionName: 'Grade 6 A', classPeriodId: 'p', periodName: 'Period 2', startTime: '10:15', endTime: '11:00', teacher: { staffId: 't', name: 'Paige Lawson' }, teacherSignedIn: false, attendanceTakenIn: 'Period 1', ...over },
  free: [],
})

describe('cover words, as design 2.0.2 draws them', () => {
  it('the head: title, short title and the period line', () => {
    expect(coverTitle(head)).toBe('Cover Grade 6 A Art')
    expect(coverTitle(head, true)).toBe('Cover 6 A Art')
    expect(coverSub(head)).toBe('Period 2 · 10:15 to 11:00 AM · Room 107 · 17 students')
    expect(coverSub({ ...head, room: null, studentCount: 1 })).toBe('Period 2 · 10:15 to 11:00 AM · 1 student')
  })

  it('times on a 12-hour clock, the half of the day said once', () => {
    expect(clock('00:05')).toBe('12:05 AM')
    expect(clock('12:15')).toBe('12:15 PM')
    expect(clockRange('11:30', '12:15')).toBe('11:30 AM to 12:15 PM')
  })

  it('the lead names the teacher, never a reason, and counts the minutes left', () => {
    expect(coverLead(free(), '10:48')).toBe('Paige Lawson hasn’t signed in today. Attendance was taken in Period 1. 12 minutes of the period are left.')
    expect(coverLead(free(), '09:00')).toBe('Paige Lawson hasn’t signed in today. Attendance was taken in Period 1.')
  })

  it('no sign-in words unless the day\'s sign-in was read (ruling 01:56)', () => {
    for (const s of ['not_kept', 'not_marked', 'unavailable'] as const) expect(coverLead(free({}, s), '10:48')).not.toMatch(/signed in/)
    expect(coverLead(free({ teacherSignedIn: true }), '10:48')).not.toMatch(/signed in/)
  })

  it('a free teacher\'s line', () => {
    const elena = { staffId: 'e', name: 'Elena Cooper', attendance: 'present' as const, periodsToday: 3, freeUntil: '11:00', knows: 'section' as const, teaches: 'Grade 6 A Science', subject: 'Science' }
    expect(freeLine(elena)).toBe('Teaches Grade 6 A Science and knows the class · Free until 11:00 AM')
    expect(freeLine(elena, '10:48 AM')).toBe('Teaches Grade 6 A Science and knows the class · Free until 11:00 AM · Asked at 10:48 AM, no answer yet')
    expect(freeLine({ ...elena, knows: 'grade', teaches: 'Grade 6 Music' })).toMatch(/^Teaches Grade 6 Music ·/)
    expect(freeLine({ ...elena, knows: null, teaches: null, subject: 'History', freeUntil: '12:15' })).toBe('History teacher · Free until 12:15 PM')
  })

  it('covered and nobody free', () => {
    expect(coveredBanner('Elena Cooper', head)).toBe('Elena Cooper is covering Grade 6 A Art until 11:00 AM.')
    expect(noneFree('Period 2')).toBe('No teacher is free in Period 2.')
  })

  it('what happens next names people and gives no pronoun (RULINGS-build 01:57)', () => {
    const lines = [theirNext('Elena Cooper', head), yourNext('Elena Cooper', 'Grade 6 A', 'Paige Lawson')]
    expect(lines[1]).toBe('Grade 6 A shows as covered, by Elena Cooper. Paige Lawson’s absence stays open until Paige Lawson or People records it.')
    for (const l of lines) expect(l).not.toMatch(/\b(she|her|he|his|him|hers)\b/i)
    expect(yourNext('Elena Cooper', 'Grade 6 A')).toBe('Grade 6 A shows as covered, by Elena Cooper.')
  })
})
