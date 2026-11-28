import { describe, it, expect } from 'vitest'
import type { BillableFee } from '@edforge/finance-services'
import { bulkReach, chunkIds, feeGroup, groupStudentFees } from '../fees'

const fee = (o: Partial<BillableFee> = {}): BillableFee => ({ feeStructureId: 'f', applies: true, autoAppliedAtEnrollment: false, ...o })

describe('fee groups', () => {
  it('groups a fee an agreement covers by its cycle, so a due one is ticked and the server prices it', () => {
    const covered = { agreementCovered: { agreementId: 'ag' } }
    expect(feeGroup(fee(covered), 'monthly', 'month')).toBe('due')
    expect(feeGroup(fee(covered), 'quarterly', 'term')).toBe('due')
    expect(feeGroup(fee(covered), 'one_time', 'month')).toBe('once')
    expect(feeGroup(fee({ ...covered, applies: false, notApplicableReason: 'grade' }), 'monthly', 'month')).toBe('not_applicable')
    expect(feeGroup(fee({ ...covered, billed: { invoiceId: 'i', invoiceNumber: 'INV-1', status: 'issued' } }), 'monthly', 'month')).toBe('billed')
  })
  it('follows the server first: not applicable, billed', () => {
    expect(feeGroup(fee({ applies: false, notApplicableReason: 'grade' }), 'monthly', 'month')).toBe('not_applicable')
    expect(feeGroup(fee({ billed: { invoiceId: 'i', invoiceNumber: 'INV-1', status: 'draft' } }), 'quarterly', 'term')).toBe('billed')
  })
  it('then the period: due on its own cycle, once-a-year apart', () => {
    expect(feeGroup(fee(), 'monthly', 'month')).toBe('due')
    expect(feeGroup(fee(), 'quarterly', 'term')).toBe('due')
    expect(feeGroup(fee(), 'annual', 'month')).toBe('once')
    expect(feeGroup(fee(), 'one_time', 'year')).toBe('once')
  })
  it('offers shorter cycles inside a term or year, and parks term fees while billing a month', () => {
    expect(feeGroup(fee(), 'monthly', 'term')).toBe('inside')
    expect(feeGroup(fee(), 'quarterly', 'year')).toBe('inside')
    expect(feeGroup(fee(), 'quarterly', 'month')).toBe('other_cycle')
  })
  it('leaves out fees missing from the catalogue', () => {
    const g = groupStudentFees([fee({ feeStructureId: 'a' }), fee({ feeStructureId: 'retired' })], new Map([['a', 'monthly' as const]]), 'month')
    expect(g.map((x) => x.fee.feeStructureId)).toEqual(['a'])
  })
})

describe('bulk reach', () => {
  it('counts students per fee and keeps unpriced students apart', () => {
    const r = bulkReach([
      { studentId: '1', status: 'billable', lines: [{ feeStructureId: 'exam' }, { feeStructureId: 'tech' }] },
      { studentId: '2', status: 'billable', lines: [{ feeStructureId: 'tech' }, { feeStructureId: 'exam', suppressed: true }] },
      { studentId: '3', status: 'duplicate' },
      { studentId: '4', status: 'unavailable' },
    ])
    expect(r.byFee.get('tech')).toBe(2)
    expect(r.byFee.get('exam')).toBe(1)
    expect(r.priced).toBe(2)
    expect(r.duplicate).toBe(1)
    expect(r.unavailable).toEqual(['4'])
  })
  it('chunks at 500 students', () => {
    const ids = Array.from({ length: 1201 }, (_, i) => String(i))
    expect(chunkIds(ids).map((c) => c.length)).toEqual([500, 500, 201])
  })
})
