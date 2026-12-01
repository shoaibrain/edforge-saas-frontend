import { describe, expect, it } from 'vitest'
import { needsYou, rankMoments, titleStep, topMoment, usualRate, type TodaySignals } from '../today-moments'

const attendance = (over: Partial<TodaySignals['attendance']> = {}): TodaySignals['attendance'] => ({
  status: 'ready',
  taken: 38,
  total: 41,
  rate: 93,
  ...over,
})

describe('rankMoments', () => {
  it('attendance open: classes still to mark on a school day', () => {
    expect(topMoment({ attendance: attendance() })).toEqual({ kind: 'attendance_open', taken: 38, total: 41, rate: 93 })
  })

  it('a morning with nothing marked yet is still the open moment, with no rate', () => {
    expect(topMoment({ attendance: attendance({ taken: 0, rate: null }) })).toEqual({ kind: 'attendance_open', taken: 0, total: 41, rate: null })
  })

  it('attendance done: every class marked', () => {
    expect(topMoment({ attendance: attendance({ taken: 41 }) })).toEqual({ kind: 'attendance_done', total: 41, rate: 93 })
  })

  it('marks due: built and ranked below attendance, above a quiet day', () => {
    const marks = { exam: 'Term 2', entered: 15, total: 24 }
    expect(rankMoments({ attendance: attendance(), marks }).map((m) => m.kind)).toEqual(['attendance_open', 'marks_due'])
    expect(rankMoments({ attendance: attendance({ taken: 41 }), marks }).map((m) => m.kind)).toEqual(['attendance_done', 'marks_due'])
    expect(topMoment({ attendance: attendance({ total: 0, taken: 0 }), marks })).toEqual({ kind: 'marks_due', exam: 'Term 2', entered: 15, total: 24 })
  })

  it('marks fully entered, or no marks signal (today’s data gap): no marks moment', () => {
    expect(rankMoments({ attendance: attendance(), marks: { exam: 'Term 2', entered: 24, total: 24 } }).map((m) => m.kind)).toEqual(['attendance_open'])
    expect(rankMoments({ attendance: attendance() }).some((m) => m.kind === 'marks_due')).toBe(false)
  })

  it.each(['loading', 'failed', 'refused', 'no_school'] as const)('attendance %s: a quiet day, never a made-up count', (status) => {
    expect(rankMoments({ attendance: attendance({ status }) })).toEqual([{ kind: 'quiet' }])
  })

  it('no class due to mark today: a quiet day', () => {
    expect(topMoment({ attendance: attendance({ taken: 0, total: 0, rate: null }) })).toEqual({ kind: 'quiet' })
  })
})

describe('needsYou', () => {
  it('open attendance and marks due need the person; done and quiet do not', () => {
    expect(needsYou({ kind: 'attendance_open', taken: 1, total: 2, rate: null })).toBe(true)
    expect(needsYou({ kind: 'marks_due', exam: 'T2', entered: 1, total: 2 })).toBe(true)
    expect(needsYou({ kind: 'attendance_done', total: 2, rate: 90 })).toBe(false)
    expect(needsYou({ kind: 'quiet' })).toBe(false)
  })
})

describe('usualRate', () => {
  it('is the median of the daily rates', () => {
    expect(usualRate([91, 80, 95])).toBe(91)
    expect(usualRate([90, 92, 80, 96])).toBe(91)
  })

  it('needs two days at least', () => {
    expect(usualRate([])).toBeNull()
    expect(usualRate([91])).toBeNull()
    expect(usualRate([Number.NaN, 90])).toBeNull()
  })
})

describe('titleStep', () => {
  it('steps the school name 26/22/20px by length (§11.5)', () => {
    expect(titleStep('Hillside School')).toBe(26)
    expect(titleStep('A'.repeat(22))).toBe(26)
    expect(titleStep('Annapurna Valley Secondary School')).toBe(22)
    expect(titleStep('Shree Annapurna Valley Secondary English Boarding School')).toBe(20)
  })

  it('counts Devanagari by character', () => {
    expect(titleStep('श्री अन्नपूर्ण माध्यमिक विद्यालय')).toBe(22)
  })
})
