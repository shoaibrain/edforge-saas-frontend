import { describe, expect, it } from 'vitest'
import { looser, matches, nearMisses } from '../match'
import type { SearchHit } from '../types'

const hit = (kind: SearchHit['kind'], title: string, more: Partial<SearchHit> = {}): SearchHit => ({ key: `${kind}:${title}`, kind, title, href: '/x', ...more })
const titles = (query: string, hits: SearchHit[]) => matches(query, hits).map((h) => h.title)
const near = (query: string, hits: SearchHit[]) => nearMisses(query, hits).map((h) => h.title)

const ETHAN = hit('student', 'Ethan Carter', { detail: 'Grade 8 B' })
const CLAIRE = hit('staff', 'Claire Greene', { detail: 'Math and Science teacher' })
const MONICA = hit('contact', 'Monica Greene')

describe('matches', () => {
  it('puts a title that starts with the query first, then a whole word, then the start of a word, then the middle of one', () => {
    const hits = [hit('student', 'Bethany Cooper'), hit('student', 'Anna Ethridge'), hit('student', 'Noah Eth'), hit('student', 'Ethan Carter')]
    expect(titles('eth', hits)).toEqual(['Ethan Carter', 'Noah Eth', 'Anna Ethridge', 'Bethany Cooper'])
  })

  it('needs three letters to look inside a word', () => {
    expect(titles('ha', [hit('student', 'Bethany Cooper')])).toEqual([])
  })

  it('finds a row by its line or its other words, after every title', () => {
    const hits = [hit('setting', 'Two-step sign-in', { words: ['MFA'] }), hit('page', 'Payments', { detail: 'Finance' }), hit('page', 'Finance')]
    expect(titles('mfa', hits)).toEqual(['Two-step sign-in'])
    expect(titles('finance', hits)).toEqual(['Finance', 'Payments'])
    expect(titles('two step', hits)).toEqual(['Two-step sign-in'])
  })

  it('ignores case and accents', () => {
    expect(titles('ZOE', [hit('student', 'Zoë Lind')])).toEqual(['Zoë Lind'])
  })

  it('keeps ties in the order they came', () => {
    expect(titles('ethan', ['B', 'A'].map((x) => hit('student', `Ethan ${x}`)))).toEqual(['Ethan B', 'Ethan A'])
  })
})

describe('nearMisses', () => {
  it('puts the whole name first, then the others of that family name', () => {
    expect(near('clair grene', [ETHAN, MONICA, CLAIRE])).toEqual(['Claire Greene', 'Monica Greene'])
  })
  it('does not guess from a family name alone, a short word or nothing like it', () => {
    expect(near('zane grene', [CLAIRE, MONICA])).toEqual([])
    expect(near('lea', [hit('student', 'Lee Moss')])).toEqual([])
    expect(near('zzzq', [ETHAN, CLAIRE, MONICA])).toEqual([])
    expect(near('  ', [ETHAN])).toEqual([])
  })
  it('allows two swapped letters, and two slips only in a long word', () => {
    expect(near('studnets', [hit('page', 'Students')])).toEqual(['Students'])
    expect(near('attendence', [hit('action', 'Take attendance')])).toEqual(['Take attendance'])
    expect(near('clrre', [CLAIRE])).toEqual([])
  })
})

describe('looser', () => {
  it('is the first letters of the longest word, for one more ask of the server', () => {
    expect(looser('clair grene')).toBe('cla')
    expect(looser('henderssen')).toBe('hende')
  })
  it('leaves short words and numbers alone', () => {
    expect(looser('lea')).toBeNull()
    expect(looser('INV-20260412')).toBeNull()
  })
})
