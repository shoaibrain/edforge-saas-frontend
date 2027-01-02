import { describe, expect, it } from 'vitest'
import { classProgress, ranges } from '../class-progress'

const day = (date: string, statuses: string[]) => ({ date, items: statuses.map((status, i) => ({ studentId: `s${i}`, status })) })

describe('a classroom’s progress', () => {
  it('reads the term, its weekdays and who needs a look from the marks', () => {
    // Wednesdays: Jan 6, 13, 20 2027. Monday: Jan 11.
    const got = classProgress(
      [day('2027-01-06', ['present', 'absent']), day('2027-01-11', ['present', 'present']), day('2027-01-13', ['late', 'absent']), day('2027-01-20', ['present', 'excused'])],
      90,
    )
    expect(got.pct).toBe(63)
    expect(got.weekdays.map((w) => [w.weekday, w.pct])).toEqual([[1, 100], [3, 50]])
    expect(got.look).toHaveLength(1)
    expect(got.look[0]).toMatchObject({ studentId: 's1', away: 3, mostly: { weekday: 3, count: 3 } })
  })

  it('says nothing about a term with no marks', () => {
    expect(classProgress([], 90)).toEqual({ byDay: [], pct: null, weekdays: [], look: [] })
  })

  it('cuts a term into stretches the server reads', () => {
    expect(ranges('2026-11-01', '2027-02-10', 62)).toEqual([{ from: '2026-11-01', to: '2027-01-01' }, { from: '2027-01-02', to: '2027-02-10' }])
  })
})
