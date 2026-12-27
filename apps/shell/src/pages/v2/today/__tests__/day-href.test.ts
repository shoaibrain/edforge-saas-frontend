import { describe, expect, it } from 'vitest'
import { validateCalendarSearch } from '../../../../lib/calendar/search'
import { dayHref } from '../day-href'

describe('dayHref', () => {
  it('names the day in the form the calendar reads back', () => {
    const href = dayHref('/calendar', '2026-12-27')!
    const search = validateCalendarSearch(Object.fromEntries(new URLSearchParams(href.split('?')[1])))
    expect(search.view).toBe('day')
    expect(search.date).toBe('2083-09-12')
  })

  it('leads nowhere when the role has no calendar', () => {
    expect(dayHref(null, '2026-12-27')).toBeUndefined()
  })
})
