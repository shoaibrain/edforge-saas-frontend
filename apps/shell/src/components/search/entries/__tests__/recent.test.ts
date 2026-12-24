import { beforeEach, describe, expect, it } from 'vitest'
import { purgeUserScopedStorage, searchRecentKey } from '@edforge/config/user-storage'
import { readRecent, rememberRecent } from '../recent'
import type { SearchHit } from '../types'

const student = (n: number): SearchHit => ({ key: `student:${n}`, kind: 'student', title: `Student ${n}`, detail: 'Owes $4,500', say: 'Owes $4,500, 11 days late.', href: `/academics/students/${n}` })

describe('recently opened', () => {
  beforeEach(() => localStorage.clear())

  it('keeps the last eight at each school, newest first, each once', () => {
    for (let n = 1; n <= 9; n++) rememberRecent('a', student(n))
    rememberRecent('a', student(5))
    expect(readRecent('a').map((h) => h.key)).toEqual([5, 9, 8, 7, 6, 4, 3, 2].map((n) => `student:${n}`))
    expect(readRecent('b')).toEqual([])
  })
  it('never keeps what the row said about the person', () => {
    rememberRecent('a', student(1))
    expect(localStorage.getItem(searchRecentKey('a'))).not.toContain('4,500')
  })
  it('keeps records only, and goes at sign-out', () => {
    rememberRecent('a', { key: 'page:x', kind: 'page', title: 'Finance', href: '/finance' })
    expect(readRecent('a')).toEqual([])
    rememberRecent('a', student(1))
    purgeUserScopedStorage()
    expect(readRecent('a')).toEqual([])
  })
  it('reads nothing from a broken store', () => {
    localStorage.setItem(searchRecentKey('a'), '{"x":')
    expect(readRecent('a')).toEqual([])
    localStorage.setItem(searchRecentKey('a'), '[null, {"kind":"student"}]')
    expect(readRecent('a')).toEqual([])
  })
})
