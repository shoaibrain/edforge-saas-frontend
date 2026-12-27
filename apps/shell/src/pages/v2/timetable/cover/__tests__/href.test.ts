import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../../../config/nav-v2-pages', async (actual) => ({
  ...(await actual<object>()),
  isPlaceWired: (place: string) => place === 'timetable',
  hasV2Page: (place: string, role: string) => place === 'timetable' && ['admin', 'principal', 'vice-principal'].includes(role),
}))

import { coverHref, coverParams } from '../href'

describe('where Find a cover opens', () => {
  it('the cover sheet of one class\'s period, for the roles that set covers', () => {
    for (const role of ['admin', 'principal', 'vice-principal'] as const) {
      expect(coverHref(role, 'sec 1', 'per/2')).toBe('/academics/timetable?view=cover&section=sec%201&period=per%2F2')
    }
  })

  it('nowhere for anyone else, so their button stays hidden', () => {
    for (const role of ['teacher', 'accountant', 'parent'] as const) expect(coverHref(role, 's', 'p')).toBeNull()
  })

  it('reads back the class and period, and nothing from a bare timetable address', () => {
    expect(coverParams('?view=cover&section=sec%201&period=per%2F2')).toEqual({ sectionId: 'sec 1', classPeriodId: 'per/2' })
    expect(coverParams('')).toBeNull()
    expect(coverParams('?view=cover&section=s')).toBeNull()
    expect(coverParams('?section=s&period=p')).toBeNull()
  })
})
