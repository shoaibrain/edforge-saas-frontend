import { describe, expect, it } from 'vitest'
import { needsYouRows } from '../today-cards'

describe('Needs you from the approvals inbox', () => {
  it('puts student leave and forms in the principal’s list, ahead of the classes', () => {
    const rows = needsYouRows('principal', { studentLeave: 2, guardianForms: 1, classesNotMarked: 3 })
    expect(rows.map((r) => r.id)).toEqual(['studentLeave', 'guardianForms', 'classes'])
  })

  it('gives a teacher only student leave', () => {
    expect(needsYouRows('teacher', { studentLeave: 1, guardianForms: 4 }).map((r) => r.id)).toEqual(['studentLeave'])
  })

  it('keeps a kind it could not check as its own row, never a zero', () => {
    const rows = needsYouRows('principal', { studentLeave: null, inboxUnavailable: ['finance'] })
    expect(rows).toEqual([{ id: 'inboxUnavailable', kinds: ['finance'] }])
  })

  it('says nothing about a kind with no one waiting', () => {
    expect(needsYouRows('principal', { studentLeave: 0, guardianForms: 0, inboxUnavailable: [] })).toEqual([])
  })
})
