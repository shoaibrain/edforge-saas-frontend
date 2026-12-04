import { describe, expect, it } from 'vitest'
import { internalTenantIds } from '../acad-flags'
import { CALENDAR_UI_FLAGS, isCalendarFlagOn, withCalendarFlagOverrides, type CalendarFlagMap } from '../calendar-flags'

describe('calendar flags (FL-01)', () => {
  it('ships calendarHomes on: the calendar and the school year live in Academics (#752 UI-25)', () => {
    expect(CALENDAR_UI_FLAGS.calendarHomes).toBe('all')
    expect(isCalendarFlagOn('calendarHomes', 't-1', [])).toBe(true)
  })

  it('internal turns it on only for the tenants in the env', () => {
    const flags: CalendarFlagMap = { calendarHomes: 'internal' }
    const ids = internalTenantIds('t-1, t-2')
    expect(isCalendarFlagOn('calendarHomes', 't-2', ids, flags)).toBe(true)
    expect(isCalendarFlagOn('calendarHomes', 't-3', ids, flags)).toBe(false)
    expect(isCalendarFlagOn('calendarHomes', undefined, ids, flags)).toBe(false)
  })

  it('all turns it on for every tenant', () => {
    expect(isCalendarFlagOn('calendarHomes', 'anyone', [], { calendarHomes: 'all' })).toBe(true)
  })

  it('applies dev/e2e overrides outside production only', () => {
    const raw = JSON.stringify({ calendarHomes: 'off', other: 'all' })
    const dev = withCalendarFlagOverrides(raw, false)
    expect(dev.calendarHomes).toBe('off')
    expect('other' in dev).toBe(false)
    expect(withCalendarFlagOverrides(raw, true)).toBe(CALENDAR_UI_FLAGS)
    expect(withCalendarFlagOverrides(JSON.stringify({ calendarHomes: 'maybe' }), false).calendarHomes).toBe('all')
    expect(withCalendarFlagOverrides('{nope', false)).toBe(CALENDAR_UI_FLAGS)
    expect(withCalendarFlagOverrides('[]', false)).toBe(CALENDAR_UI_FLAGS)
    expect(withCalendarFlagOverrides(undefined, false)).toBe(CALENDAR_UI_FLAGS)
  })
})
