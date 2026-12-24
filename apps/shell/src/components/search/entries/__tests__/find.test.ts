import { describe, expect, it } from 'vitest'
import { find } from '../find'
import type { SearchHit } from '../types'

const hit = (kind: SearchHit['kind'], title: string, detail?: string): SearchHit => ({ key: `${kind}:${title}`, kind, title, detail, href: '/x' })
const ETHAN = hit('student', 'Ethan Carter', 'Grade 8 B')
const SARAH = hit('contact', 'Sarah Carter', 'Linked to a child')
const CLAIRE = hit('staff', 'Claire Greene')
const held = { entries: [hit('page', 'Students', 'Academics'), hit('page', 'Payments', 'Finance'), hit('action', 'Take a payment', 'Finance')], recent: [ETHAN] }
const titles = (hits: SearchHit[]) => hits.map((h) => h.title)

describe('find', () => {
  it('answers from the browser at once, then with what the server found', () => {
    const typing = find('eth', held)
    expect(titles(typing.recent)).toEqual(['Ethan Carter'])
    expect(typing.hits).toEqual([])
    const answered = find('eth', held, { matched: [ETHAN] })
    expect(titles(answered.hits)).toEqual(['Ethan Carter'])
    expect(answered.recent).toEqual([])
  })
  it("keeps every row the server matched, whatever the row's words are", () => {
    expect(titles(find('s-1042', held, { matched: [SARAH] }).hits)).toEqual(['Sarah Carter'])
  })
  it('shows at most three of a kind, each once', () => {
    const many = ['A', 'B', 'C', 'D'].map((x) => hit('student', `Ethan ${x}`))
    expect(titles(find('ethan', { entries: [], recent: [] }, { matched: [many[0], ...many, CLAIRE] }).hits)).toEqual(['Ethan A', 'Ethan B', 'Ethan C', 'Claire Greene'])
  })
  it('asks the server once more when nothing matched, and offers the near miss by name', () => {
    const first = find('clair grene', held, { matched: [] })
    expect(first).toMatchObject({ hits: [], didYouMean: null, askAgain: 'cla' })
    const second = find('clair grene', held, { matched: [], loose: [hit('staff', 'Clark Webb'), CLAIRE] })
    expect(second).toMatchObject({ hits: [CLAIRE], didYouMean: 'Claire Greene' })
  })
  it('never shows a near miss beside a match', () => {
    const found = find('studen', held, { loose: [hit('staff', 'Studer Moss')] })
    expect(found).toMatchObject({ didYouMean: null, askAgain: null })
    expect(titles(found.hits)).toEqual(['Students'])
  })
  it('a payment, an invoice number and a class are about records only', () => {
    expect(find('pay ethan', held, { matched: [ETHAN] })).toMatchObject({ about: { kind: 'pay', term: 'ethan' }, hits: [ETHAN] })
    expect(find('8b', held)).toMatchObject({ about: { kind: 'class', term: '8 B' }, hits: [], askAgain: null })
    expect(find('inv 0412', held)).toMatchObject({ about: { kind: 'invoice', term: '0412' }, hits: [], askAgain: null })
  })
  it('a closed setting speaks only when nothing the person may open matched', () => {
    const closed = [hit('setting', 'Payments by card')]
    expect(find('payments', { ...held, closed })).toMatchObject({ notYours: null })
    expect(find('by card', { ...held, closed })).toMatchObject({ hits: [], notYours: 'setting' })
    expect(find('by card', { ...held, closed }, { matched: [ETHAN] })).toMatchObject({ hits: [ETHAN], notYours: null })
  })
  it('finds nothing for an empty field', () => {
    expect(find('  ', held)).toMatchObject({ hits: [], recent: [], didYouMean: null, askAgain: null })
  })
})
