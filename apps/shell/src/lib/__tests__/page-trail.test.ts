/**
 * The pages you came through (design 2.0.2, app/walk.js `cameThrough` and
 * kit shell.js `openTrail`).
 */
import { afterEach, describe, expect, it } from 'vitest'
import { goBackRows, namePage, pageTrail, resetPageTrail, visitPage } from '../page-trail'

const TODAY = '/home'
function walk(...pages: [string, string][]) {
  for (const [href, label] of pages) {
    visitPage(href, TODAY)
    namePage(href, label)
  }
}

afterEach(() => resetPageTrail())

describe('pageTrail', () => {
  it('lists the pages before this one, oldest first', () => {
    walk(['/home', 'Today'], ['/academics/students', 'Students'], ['/academics/students/s-1', 'Ethan Carter'], ['/finance/invoices/i-1', 'Invoice 1042'])
    expect(pageTrail().map((p) => p.label)).toEqual(['Students', 'Ethan Carter'])
  })

  it('Today starts it over', () => {
    walk(['/academics/students', 'Students'], ['/home', 'Today'], ['/people/staff', 'Staff'], ['/people/staff/t-1', 'Claire Greene'])
    expect(pageTrail().map((p) => p.label)).toEqual(['Staff'])
  })

  it('coming back to a page already listed drops what came after it, and the page on screen is never listed', () => {
    walk(['/a', 'A'], ['/b', 'B'], ['/c', 'C'], ['/b', 'B'], ['/d', 'D'])
    expect(pageTrail().map((p) => p.label)).toEqual(['A', 'B'])
    walk(['/a', 'A'])
    expect(pageTrail().map((p) => p.label)).toEqual(['B', 'D'])
  })

  it('keeps the last six, and skips a page that never named itself', () => {
    for (let i = 1; i <= 8; i++) walk([`/p${i}`, `P${i}`])
    visitPage('/blank', TODAY)
    walk(['/end', 'End'])
    expect(pageTrail().map((p) => p.label)).toEqual(['P3', 'P4', 'P5', 'P6', 'P7', 'P8'])
  })

  it('the same address seen twice in a row is one visit', () => {
    walk(['/a', 'A'], ['/b', 'B'])
    visitPage('/b', TODAY)
    expect(pageTrail().map((p) => p.label)).toEqual(['A'])
  })
})

describe('goBackRows (hold Back)', () => {
  const trail = [
    { href: '/academics/students', label: 'Students' },
    { href: '/academics/students/s-1', label: 'Ethan Carter' },
  ]

  it('Today first, the pages you came through, the page Back opens last', () => {
    expect(goBackRows(trail, 'Ethan Carter', 'Today', true)).toEqual([
      { label: 'Today', today: true },
      { label: 'Students', href: '/academics/students' },
      { label: 'Ethan Carter', back: true },
    ])
  })

  it('a role with no Today starts with the trail', () => {
    expect(goBackRows(trail, 'Ethan Carter', 'Today', false).map((r) => r.label)).toEqual(['Students', 'Ethan Carter'])
  })

  it('with nothing before it: Today, then where Back goes', () => {
    expect(goBackRows([], 'Settings', 'Today', true)).toEqual([
      { label: 'Today', today: true },
      { label: 'Settings', back: true },
    ])
  })

  it('Back to Today lists Today once', () => {
    expect(goBackRows([], 'Today', 'Today', true)).toEqual([{ label: 'Today', today: true }])
  })
})
