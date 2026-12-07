/**
 * #871: Bill students, many students. The bulk preview names the invoice that
 * already bills each student with its status, so the page counts who already
 * has a draft for the label; when a status is missing it counts nothing.
 */
import { describe, expect, it } from 'vitest'
import { manyDrafts } from '../useBillMany'

const dup = (studentId: string, status?: string) => ({ studentId, invoiceId: `inv-${studentId}`, invoiceNumber: `INV-${studentId}`, ...(status ? { status: status as never } : {}) })

describe('manyDrafts', () => {
  it('counts the students whose existing invoice for the label is a draft, across grades', () => {
    expect(manyDrafts([{ duplicates: [dup('a', 'draft'), dup('b', 'issued')] }, { duplicates: [dup('c', 'draft')] }])).toBe(2)
  })

  it("reads the detail rows' duplicate invoice too, once per student", () => {
    const students = [{ studentId: 'a', billingSource: 'standard' as const, status: 'duplicate' as const, duplicateInvoice: { invoiceId: 'i', invoiceNumber: 'INV-1', status: 'draft' as const } }]
    expect(manyDrafts([{ duplicates: [dup('a', 'draft')], students }])).toBe(1)
  })

  it('says nothing when a duplicate comes with no status', () => {
    expect(manyDrafts([{ duplicates: [dup('a', 'draft'), dup('b')] }])).toBeNull()
  })

  it('is zero when nobody is billed yet', () => {
    expect(manyDrafts([{ duplicates: [] }, {}])).toBe(0)
  })
})
