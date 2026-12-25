import { describe, expect, it } from 'vitest'
import { keepWhileSearching } from '../keep-while-searching'

const rows = ['row']
const from = (queryKey: readonly unknown[]) => ({ queryKey })

describe('keepWhileSearching', () => {
  const key = ['invoices', 'school-1', { search: 'aah', status: 'overdue' }]

  it('keeps the last rows while only the search words change', () => {
    expect(keepWhileSearching(key)(rows, from(['invoices', 'school-1', { status: 'overdue' }]))).toBe(rows)
  })

  it("never shows another school's or another list's rows", () => {
    expect(keepWhileSearching(key)(rows, from(['invoices', 'school-2', { search: 'aa' }]))).toBeUndefined()
    expect(keepWhileSearching(key)(rows, from(['payments', 'school-1', { search: 'aa' }]))).toBeUndefined()
  })

  it('loads afresh when the same words are filtered another way', () => {
    expect(keepWhileSearching(key)(rows, from(['invoices', 'school-1', { search: 'aah' }]))).toBeUndefined()
  })
})
