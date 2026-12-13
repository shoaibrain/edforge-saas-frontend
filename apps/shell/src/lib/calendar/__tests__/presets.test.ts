import { describe, expect, it } from 'vitest'
import type { SchoolRole } from '@edforge/types'
import { defaultLensFor, isCalendarLens, lensLayers } from '../lens'
import { defaultViewFor } from '../presets'
import { validateCalendarSearch } from '../search'

const view = (roles: SchoolRole[], portalOnly = false) => defaultViewFor({ phone: false, roles, portalOnly })

describe('the first view on /calendar (SET-B12a)', () => {
  it('opens on the day for a teacher, the week for a principal or vice principal, and the month for the office', () => {
    expect(view(['Teacher'])).toBe('day')
    expect(view(['Principal'])).toBe('week')
    expect(view(['VicePrincipal'])).toBe('week')
    expect(view(['Accountant'])).toBe('month')
    expect(view(['Staff'])).toBe('month')
  })

  it("opens on the day for a student or parent, and the month for an organization admin", () => {
    expect(view(['Student'], true)).toBe('day')
    expect(view(['Parent'], true)).toBe('day')
    expect(view([])).toBe('month')
  })

  it('keeps the term list first on a phone, whatever the role', () => {
    expect(defaultViewFor({ phone: true, roles: ['Teacher'], portalOnly: false })).toBe('schedule')
    expect(defaultViewFor({ phone: true, roles: ['Principal'], portalOnly: false })).toBe('schedule')
  })
})

describe('the lens on /calendar (SET-B12a)', () => {
  it('starts a teacher on their classes, a student or parent on themselves, and everyone else on the whole school', () => {
    expect(defaultLensFor({ roles: ['Teacher'], portalOnly: false })).toBe('classes')
    expect(defaultLensFor({ roles: ['Parent'], portalOnly: true })).toBe('me')
    expect(defaultLensFor({ roles: ['Principal'], portalOnly: false })).toBe('school')
  })

  it('offers only layers the person may read, in the canonical order', () => {
    expect(lensLayers('me', ['leave', 'closures', 'fees', 'staff'])).toEqual(['closures', 'staff', 'leave'])
    expect(lensLayers('classes', ['terms', 'events', 'closures', 'fees'])).toEqual(['events', 'closures', 'terms'])
    expect(lensLayers('school', ['fees', 'events'])).toEqual(['events', 'fees'])
  })

  it('keeps the URL value only when it is one of the three lenses', () => {
    expect(isCalendarLens('classes')).toBe(true)
    expect(isCalendarLens('staff')).toBe(false)
    expect(validateCalendarSearch({ lens: 'me' }).lens).toBe('me')
    expect(validateCalendarSearch({ lens: 'mine' }).lens).toBeUndefined()
  })
})
