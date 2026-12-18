/** Global search's pure half: matching, ranking, the shortcut, pages and recent records. */
import { beforeEach, describe, expect, it } from 'vitest'
import { Home } from 'lucide-react'
import { purgeUserScopedStorage } from '@edforge/config/user-storage'
import { collectPages, fold, isSearchShortcut, listHref, listSourceFor, matchScore, rankHits, readRecent, rememberRecent, understand, usualJobs, type SearchHit } from '../global-search'

const hit = (title: string, detail?: string): SearchHit => ({ key: title, kind: 'page', title, detail, href: `/${title}` })

describe('matchScore', () => {
  it('needs every query word to start a word of the text', () => {
    expect(matchScore('stu acc', 'Student accounts')).toBeGreaterThan(0)
    expect(matchScore('dent', 'Student accounts')).toBe(0)
    expect(matchScore('', 'Students')).toBe(0)
  })
  it('ranks a match at the start over a whole word over the rest', () => {
    expect(matchScore('stu', 'Students')).toBe(3)
    expect(matchScore('fee', 'Discount fee rules')).toBe(2)
    expect(matchScore('fee', 'Discount fees')).toBe(1)
    expect(matchScore('fee rules', 'Fee rules')).toBe(3)
  })
  it('ignores case and accents', () => {
    expect(fold('École')).toBe('ecole')
    expect(matchScore('SHYAM', 'shyam thapa')).toBe(3)
  })
})

describe('rankHits', () => {
  it('keeps the best matches first and caps the list', () => {
    const hits = [hit('Bill students'), hit('Students', 'Academics'), hit('Student accounts', 'Finance'), hit('Staff')]
    expect(rankHits('stu', hits, 2).map((h) => h.title)).toEqual(['Students', 'Student accounts'])
  })
  it('matches the detail line too', () => {
    expect(rankHits('finance', [hit('Payments', 'Finance'), hit('Staff', 'People')], 5).map((h) => h.title)).toEqual(['Payments'])
  })
})

describe('isSearchShortcut', () => {
  const key = (k: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods })
  it('opens on ⌘K and Ctrl+K, even while typing', () => {
    expect(isSearchShortcut(key('k', { metaKey: true }), true)).toBe(true)
    expect(isSearchShortcut(key('K', { ctrlKey: true }), false)).toBe(true)
  })
  it('opens on "/" only when no field has focus', () => {
    expect(isSearchShortcut(key('/'), false)).toBe(true)
    expect(isSearchShortcut(key('/'), true)).toBe(false)
  })
  it('leaves other chords alone', () => {
    expect(isSearchShortcut(key('k'), false)).toBe(false)
    expect(isSearchShortcut(key('k', { metaKey: true, shiftKey: true }), false)).toBe(false)
  })
})

describe('collectPages', () => {
  it('lists each linked page once, owned by the first module that has it', () => {
    const pages = collectPages([
      { id: 'home', groups: [{ id: 'main', items: [{ id: 'calendar', label: 'Calendar', icon: Home, href: '/calendar' }, { id: 'nolink', label: 'x', icon: Home }] }] },
      { id: 'academics', groups: [{ id: 'main', items: [{ id: 'cal', label: 'Calendar', icon: Home, href: '/calendar' }, { id: 'students', label: 'Students', icon: Home, href: '/academics/students' }] }] },
    ])
    expect(pages.map((p) => [p.item.href, p.module])).toEqual([
      ['/calendar', 'home'],
      ['/academics/students', 'academics'],
    ])
  })
})

describe('recent records', () => {
  beforeEach(() => localStorage.clear())
  it('keeps the last eight things opened, newest first, and never pages or jobs', () => {
    rememberRecent('sch-1', { key: 'page:/x', kind: 'page', title: 'X', href: '/x' })
    rememberRecent('sch-1', { key: 'action:a', kind: 'action', title: 'A', href: '/a' })
    for (let i = 1; i <= 9; i++) rememberRecent('sch-1', { key: `student:${i}`, kind: 'student', title: `S${i}`, href: `/s/${i}` })
    rememberRecent('sch-1', { key: 'student:3', kind: 'student', title: 'S3', href: '/s/3' })
    expect(readRecent('sch-1').map((h) => h.title)).toEqual(['S3', 'S9', 'S8', 'S7', 'S6', 'S5', 'S4', 'S2'])
  })
  it('stores no icon, sentence or next step, only what draws the name button', () => {
    rememberRecent('sch-1', { key: 'student:1', kind: 'student', title: 'Aarav Sharma', href: '/s/1', icon: Home, say: 'x', next: { label: 'Take payment', href: '/p' }, person: { picture: '/a.svg' } })
    expect(readRecent('sch-1')).toEqual([{ key: 'student:1', kind: 'student', title: 'Aarav Sharma', href: '/s/1', person: { picture: '/a.svg' } }])
  })
  it('keeps each school apart, and remembers nothing without one', () => {
    rememberRecent('sch-1', { key: 'student:1', kind: 'student', title: 'S1', href: '/s/1' })
    rememberRecent(null, { key: 'student:2', kind: 'student', title: 'S2', href: '/s/2' })
    expect(readRecent('sch-2')).toEqual([])
    expect(readRecent(null)).toEqual([])
    expect(readRecent('sch-1').map((h) => h.title)).toEqual(['S1'])
  })
  it('is wiped with everything else at sign-out', () => {
    rememberRecent('sch-1', { key: 'student:1', kind: 'student', title: 'S1', href: '/s/1' })
    purgeUserScopedStorage()
    expect(readRecent('sch-1')).toEqual([])
  })
  it('reads nothing from a broken store', () => {
    localStorage.setItem('edforge-search-recent:sch-1', '{not json')
    expect(readRecent('sch-1')).toEqual([])
  })
})

describe('understand (S-4)', () => {
  it('reads a payment from a student', () => {
    expect(understand('pay aarav')).toEqual({ kind: 'pay', term: 'aarav' })
    expect(understand('Take a payment from  Aarav Sharma')).toEqual({ kind: 'pay', term: 'Aarav Sharma' })
    expect(understand('भुक्तानी आरव')).toEqual({ kind: 'pay', term: 'आरव' })
  })
  it('reads an invoice number', () => {
    expect(understand('inv 0412')).toEqual({ kind: 'invoice', term: '0412' })
    expect(understand('INV-2083-0412')).toEqual({ kind: 'invoice', term: '2083-0412' })
  })
  it('leaves a name alone, even one starting like a verb', () => {
    expect(understand('payal')).toEqual({ kind: 'plain', term: 'payal' })
    expect(understand('  aarav  ')).toEqual({ kind: 'plain', term: 'aarav' })
  })
})

describe('the list a page shows', () => {
  it('names the three record lists and nothing else', () => {
    expect(listSourceFor('/finance/invoices')).toBe('invoice')
    expect(listSourceFor('/academics/students/')).toBe('student')
    expect(listSourceFor('/people/staff')).toBe('staff')
    expect(listSourceFor('/academics/students/s-1')).toBeNull()
    expect(listSourceFor('/home')).toBeNull()
  })
  it('opens a list filtered by what was typed', () => {
    expect(listHref('student', 'aa rav')).toBe('/academics/students?q=aa%20rav')
    expect(listHref('contact', 'x')).toBeNull()
  })
})

describe('usual jobs', () => {
  const allowed = ['action-admit', 'action-invoices', 'action-leave', 'action-payment'].map((id) => ({ id }))
  it('are the first three the role does and may do', () => {
    expect(usualJobs('admin', allowed).map((j) => j.id)).toEqual(['action-admit', 'action-invoices', 'action-leave'])
    expect(usualJobs('accountant', allowed).map((j) => j.id)).toEqual(['action-payment', 'action-invoices', 'action-admit'])
    expect(usualJobs('teacher', allowed)).toEqual([])
    expect(usualJobs(null, allowed)).toEqual([])
  })
})
