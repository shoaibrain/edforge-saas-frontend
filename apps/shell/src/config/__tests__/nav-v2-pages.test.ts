import { describe, expect, it } from 'vitest'
import { hasV2Page, isPlaceWired, v2PageFor, v2PagePlaces, wirePlace, type V2PageSource } from '../nav-v2-pages'

const page = () => Promise.resolve({ default: () => null })
const SOURCE: V2PageSource = {
  roles: { today: ['teacher', 'admin'], calendar: [] },
  loaders: { today: page, calendar: page, messages: page },
}

describe('the v2 place pages (pages/v2/<place>)', () => {
  it('a page is used only for the roles its roles.ts lists', () => {
    expect(hasV2Page('today', 'teacher', SOURCE)).toBe(true)
    expect(hasV2Page('today', 'parent', SOURCE)).toBe(false)
    expect(hasV2Page('calendar', 'teacher', SOURCE)).toBe(false)
    expect(hasV2Page('messages', 'teacher', SOURCE)).toBe(false)
    expect(hasV2Page('students', 'teacher', SOURCE)).toBe(false)
  })

  it('the same lazy page every time, and null where today\'s page stays', () => {
    const first = v2PageFor('today', 'teacher', SOURCE)
    expect(first).not.toBeNull()
    expect(v2PageFor('today', 'admin', SOURCE)).toBe(first)
    expect(v2PageFor('today', 'parent', SOURCE)).toBeNull()
  })

  it('lists the places that have a page with roles, and a test build carries none', () => {
    expect(v2PagePlaces(SOURCE)).toEqual(['calendar', 'today'])
    expect(v2PagePlaces()).toEqual([])
    expect(hasV2Page('today', 'teacher')).toBe(false)
  })

  it('a place is wired once a route renders it through placePage', () => {
    expect(isPlaceWired('zz-place')).toBe(false)
    wirePlace('zz-place')
    expect(isPlaceWired('zz-place')).toBe(true)
  })
})
