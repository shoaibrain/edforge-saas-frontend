import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, arrangeCards, examsInWindow, nextExam, phaseOf, readPrefs } from './phase'

const exam = (o: Partial<{ examId: string; examName: string; examType: string; status: string; startDate: string; endDate: string }>) =>
  ({ examId: 'e', examName: 'Exam', examType: 'terminal', status: 'scheduled', startDate: '2026-12-10', endDate: '2026-12-12', ...o }) as never
const year = { yearStart: '2026-04-14', yearEnd: '2027-04-13' }

describe('the school year phase', () => {
  it('is a new session for the first four weeks, teaching after', () => {
    expect(phaseOf({ ...year, today: '2026-05-01', exams: [] })).toBe('newSession')
    expect(phaseOf({ ...year, today: '2026-06-01', exams: [] })).toBe('teaching')
  })

  it('is exams from an exam start until its results are published', () => {
    expect(phaseOf({ ...year, today: '2026-12-11', exams: [exam({ status: 'in_progress' })] })).toBe('exams')
    expect(phaseOf({ ...year, today: '2026-12-20', exams: [exam({ status: 'closed' })] })).toBe('exams')
    expect(phaseOf({ ...year, today: '2026-12-20', exams: [exam({ status: 'published' })] })).toBe('teaching')
  })

  it('is year end once the final exam starts', () => {
    expect(phaseOf({ ...year, today: '2027-03-25', exams: [exam({ examType: 'final', status: 'published', startDate: '2027-03-20', endDate: '2027-03-24' })] })).toBe('yearEnd')
  })

  it('lists exams in window by end date and names the next one', () => {
    const exams = [exam({ examId: 'a', status: 'in_progress', endDate: '2026-12-15' }), exam({ examId: 'b', status: 'closed', endDate: '2026-12-11' }), exam({ examId: 'c', startDate: '2026-12-20', endDate: '2026-12-22' })]
    expect(examsInWindow(exams, '2026-12-11').map((e: { examId: string }) => e.examId)).toEqual(['b', 'a'])
    expect(nextExam(exams, '2026-12-11')).toMatchObject({ days: 9 })
  })
})

describe('arranging the cards', () => {
  it('leads with the phase card, then school-year order', () => {
    expect(arrangeCards('teaching', DEFAULT_PREFS)).toEqual(['attendance', 'admissions', 'marks', 'closing'])
    expect(arrangeCards('exams', DEFAULT_PREFS)[0]).toBe('marks')
  })

  it('keeps pinned cards on top, hides hidden ones until their phase comes', () => {
    const prefs = { follow: true, pinned: ['closing' as const], hidden: ['admissions' as const] }
    expect(arrangeCards('teaching', prefs)).toEqual(['closing', 'attendance', 'marks'])
    expect(arrangeCards('newSession', prefs)).toEqual(['closing', 'admissions', 'attendance', 'marks'])
  })

  it('keeps school-year order when not following the year', () => {
    expect(arrangeCards('exams', { ...DEFAULT_PREFS, follow: false })).toEqual(['admissions', 'attendance', 'marks', 'closing'])
  })

  it('reads stored preferences defensively', () => {
    expect(readPrefs('{bad')).toBe(DEFAULT_PREFS)
    expect(readPrefs(JSON.stringify({ follow: false, pinned: ['marks', 'nope'], hidden: 'x' }))).toEqual({ follow: false, pinned: ['marks'], hidden: [] })
  })
})
