import { describe, expect, it, vi } from 'vitest'

vi.mock('../nav-v2-pages', async (actual) => ({
  ...(await actual<object>()),
  isPlaceWired: (place: string) => place === 'today' || place === 'messages' || place === 'accounts',
  hasV2Page: (place: string, role: string) =>
    (place === 'today' && role === 'parent') || (place === 'messages' && role === 'student') || (place === 'accounts' && role === 'principal'),
}))

import { placeHref, routeOnUat, rolePlaces } from '../nav-v2'

describe('placeHref: a design link as a URL on uat', () => {
  it('a place, a place and view, and an anchor riding along as the hash', () => {
    expect(placeHref('classes/list#not-marked', 'teacher')).toBe('/academics/classrooms#not-marked')
    expect(placeHref('accounts/by-family#late', 'accountant')).toBe('/finance/accounts#late')
    expect(placeHref('leave/leave', 'principal')).toBe('/people/leave')
    expect(placeHref('counter', 'accountant')).toBe('/finance/payments/record')
  })

  it('a view other than the first rides as ?view=, only where the role\'s v2 page reads it', () => {
    expect(placeHref('accounts/by-bill#late', 'principal')).toBe('/finance/accounts?view=by-bill#late')
    expect(placeHref('accounts/by-family', 'principal')).toBe('/finance/accounts')
    // Today's Accounts page has no by-bill view to open, so the button has nowhere to go yet.
    expect(placeHref('accounts/by-bill#late', 'accountant')).toBeNull()
    expect(placeHref('accounts/no-such-view', 'principal')).toBeNull()
    expect(placeHref('admit/admit', 'principal')).toBe('/academics/students/new')
    expect(placeHref('admit/no-such-view', 'principal')).toBeNull()
  })

  it('null where nothing on uat opens it yet', () => {
    expect(placeHref('messages', 'counselor')).toBeNull()
    expect(placeHref('sick-bay/sick-bay#log', 'nurse')).toBeNull()
    expect(placeHref('no-such-place', 'admin')).toBeNull()
  })

  it('a record route takes its params, and is null without them', () => {
    const route = routeOnUat('student-record', 'principal')
    expect(route).toMatch(/\$/)
    const name = /\$([A-Za-z]+)/.exec(route!)![1]
    expect(placeHref('student-record', 'principal', { [name]: 'stu 1' })).toBe(route!.replace(`$${name}`, 'stu%201'))
    expect(placeHref('student-record', 'principal')).toBeNull()
  })
})

describe('a v2 page built for the role opens at the design\'s route', () => {
  it('a parent\'s Today moves from the family portal to /home once a v2 Today lists parents', () => {
    expect(routeOnUat('today', 'parent')).toBe('/home')
    expect(rolePlaces('parent').dock[0]).toMatchObject({ id: 'today', href: '/home' })
  })

  it('a place with no page on uat joins the dock once its v2 page lists the role', () => {
    expect(routeOnUat('messages', 'student')).toBe('/messages')
    expect(rolePlaces('student').dock.map((p) => p.id)).toEqual(['today', 'messages', 'calendar'])
    expect(routeOnUat('messages', 'counselor')).toBeNull()
  })

})
