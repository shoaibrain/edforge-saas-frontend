import { describe, expect, it } from 'vitest'
import { validateCalendarSearch } from '../search'

describe('the calendar’s address', () => {
  it('keeps the views it names, the term among them, and drops what it doesn’t know', () => {
    expect(validateCalendarSearch({ view: 'term' }).view).toBe('term')
    expect(validateCalendarSearch({ view: 'week' }).view).toBe('week')
    expect(validateCalendarSearch({ view: 'decade' }).view).toBeUndefined()
  })
})
