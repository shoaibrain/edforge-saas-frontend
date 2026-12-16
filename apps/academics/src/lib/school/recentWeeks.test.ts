import { describe, expect, it } from 'vitest'
import { dayState, recentWeeks } from './recentWeeks'

describe('recentWeeks', () => {
  // 2026-12-01 is a Tuesday; a Sunday-to-Friday school week.
  const days = [0, 1, 2, 3, 4, 5]
  const marks = new Map([
    ['2026-11-26', 'absent'],
    ['2026-11-27', 'late'],
    ['2026-11-30', 'present'],
  ])

  it('lays out the last weeks oldest first, school days only, with days to come', () => {
    const weeks = recentWeeks(marks, '2026-12-01', days, 2)
    expect(weeks.map((w) => w.map((d) => d.date))).toEqual([
      ['2026-11-22', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'],
      ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'],
    ])
    expect(weeks[0]!.map((d) => d.state)).toEqual(['none', 'none', 'none', 'none', 'absent', 'late'])
    expect(weeks[1]!.map((d) => d.state)).toEqual(['none', 'present', 'none', 'upcoming', 'upcoming', 'upcoming'])
  })

  it('starts the week on the school\'s first day', () => {
    const weeks = recentWeeks(marks, '2026-12-01', [1, 2, 3, 4, 5], 1)
    expect(weeks[0]!.map((d) => d.date)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
  })

  it('reads an excused day as absent and a half day as late', () => {
    expect(dayState('excused')).toBe('absent')
    expect(dayState('half_day')).toBe('late')
    expect(dayState('remote')).toBe('present')
    expect(dayState(null)).toBe('none')
  })
})
