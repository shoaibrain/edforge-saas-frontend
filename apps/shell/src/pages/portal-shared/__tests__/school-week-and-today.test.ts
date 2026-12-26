import { describe, expect, it, vi, afterEach } from 'vitest'
import { buildHeatmapDays, weeklyDaysOff } from '../heatmap'
import { isWeekend, timeOfDayGreeting, todayEmptyMessage } from '../insights'

describe('Portal school week and school today (FE#1094)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps a Sunday the school marked, and shades Saturday off', () => {
    // 2026-04-11 is Saturday, 2026-04-12 is Sunday
    const days = buildHeatmapDays(
      '2026-04',
      [{ date: '2026-04-12', status: 'present' }],
      undefined,
      { today: '2026-04-15', timeZone: 'Asia/Kathmandu' }
    )

    const sat = days.find((d) => d.date === '2026-04-11')
    const sun = days.find((d) => d.date === '2026-04-12')
    const mon = days.find((d) => d.date === '2026-04-13')

    expect(sat?.status).toBe('weekend')
    expect(sun?.status).toBe('present')
    expect(mon?.status).toBe('none')
  })

  it('treats Saturday and Sunday as the weekend when nothing says otherwise', () => {
    const days = buildHeatmapDays('2026-04', [], undefined, { today: '2026-04-15' })
    expect(days.find((d) => d.date === '2026-04-11')?.status).toBe('weekend')
    expect(days.find((d) => d.date === '2026-04-12')?.status).toBe('weekend')
  })

  it('stops shading a weekend day the calendar or the register shows the school meeting', () => {
    expect(weeklyDaysOff()).toEqual([0, 6])
    expect(weeklyDaysOff([{ date: '2026-04-12', isHoliday: false, isInstructionalDay: true }])).toEqual([6])
    expect(weeklyDaysOff(undefined, [{ date: '2026-04-12' }])).toEqual([6])
  })

  it('uses calendarDates instructional/holiday flags when provided', () => {
    const days = buildHeatmapDays(
      '2026-04',
      [],
      [
        { date: '2026-04-13', isHoliday: true, isInstructionalDay: false },
        { date: '2026-04-11', isHoliday: false, isInstructionalDay: true },
      ],
      { today: '2026-04-15' }
    )

    expect(days.find((d) => d.date === '2026-04-13')?.status).toBe('holiday')
    expect(days.find((d) => d.date === '2026-04-11')?.status).toBe('none')
  })

  it('evaluates isWeekend and todayEmptyMessage using school week and school time zone', () => {
    // 2026-04-12T03:00:00Z is Sunday 08:45 in Asia/Kathmandu (+05:45),
    // even if device UTC/US clock is Saturday night.
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-04-12T03:00:00Z'))

    expect(isWeekend({ timeZone: 'Asia/Kathmandu' })).toBe(true)
    expect(timeOfDayGreeting('Asia/Kathmandu')).toBe('Good morning')

    const msg = todayEmptyMessage('Aarav', { timeZone: 'Asia/Kathmandu' })
    expect(msg.line1).toContain('weekend')
  })
})
