import { describe, it, expect } from 'vitest'
import type { AgreementDetail } from '@edforge/types'
import { endContractBody, endPlan } from '../end-model'

const base = {
  effectiveFrom: '2026-09-01',
  effectiveTo: '2027-06-30',
  students: [
    { studentId: 'a', name: 'Aadesh', resolved: true, progress: { allocation: 12000, billed: 12000, paid: 12000, outstanding: 0, notYetBilled: 0, invoiceCount: 1 } },
  ],
  relatedInvoices: [
    { invoiceId: 'i1', invoiceNumber: 'INV-1', studentId: 'a', status: 'paid', amount: 12000, amountDue: 0, issuedDate: '2026-09-06' },
  ],
} as unknown as AgreementDetail
const owing = { ...base, relatedInvoices: [{ invoiceId: 'i2', invoiceNumber: 'INV-2', studentId: 'a', status: 'partially_paid', amount: 12000, amountDue: 3000, issuedDate: '2026-09-06' }] } as unknown as AgreementDetail
const input = { when: 'date' as const, endsOn: '2026-11-20', ahead: null, reason: 'Family left the school', today: '2026-11-20' }

describe('endPlan', () => {
  it('waits for the debt under it before anything else', () => {
    const p = endPlan(owing, { ...input, when: 'term' })
    expect(p.blocks).toEqual(['owed'])
    expect(p.open).toBe(1)
  })

  it('ending early asks what to do with the part paid ahead, and that end waits on the backend', () => {
    const p = endPlan(base, input)
    expect(p.aheadNeeded).toBe(true)
    expect(p.blocks).toEqual(['ahead'])
    const kept = endPlan(base, { ...input, ahead: 'keep' })
    expect(kept.blocks).toEqual([])
    expect(kept.action).toBe('pending')
  })

  it('ends today through the cancel the server has, when nothing was paid ahead', () => {
    const none = { ...base, students: [{ ...base.students![0], progress: { ...base.students![0].progress!, paid: 0 } }] } as AgreementDetail
    expect(endPlan(none, input)).toMatchObject({ blocks: [], action: 'cancel' })
    expect(endPlan(none, { ...input, endsOn: '2026-12-15' }).action).toBe('pending')
  })

  it('at its own end is scheduled, and never asks about paid ahead', () => {
    expect(endPlan(base, { ...input, when: 'term' })).toMatchObject({ blocks: [], aheadNeeded: false, action: 'pending' })
  })

  it('refuses a mistake once it priced an invoice, and allows it while it priced none', () => {
    expect(endPlan(base, { ...input, when: 'mistake' }).blocks).toContain('mistake')
    expect(endPlan({ ...base, relatedInvoices: [] }, { ...input, when: 'mistake' })).toMatchObject({ blocks: [], action: 'cancel' })
  })

  it('keeps the date inside the term and asks for a reason', () => {
    expect(endPlan(base, { ...input, endsOn: '2026-08-01', ahead: 'keep' }).blocks).toContain('date')
    expect(endPlan(base, { ...input, endsOn: '2027-06-30', ahead: 'keep' }).blocks).toContain('date')
    expect(endPlan(base, { ...input, ahead: 'keep', reason: 'no' }).blocks).toEqual(['reason'])
  })
})

describe('endContractBody (edforge#1768)', () => {
  const plan = { aheadNeeded: false }
  it('a dated end names its day and carries the paid-ahead choice only when money is paid ahead', () => {
    expect(endContractBody(3, { when: 'date', endsOn: '2026-12-31', ahead: 'refund', reason: 'moved away', plan: { aheadNeeded: true } })).toEqual({
      version: 3, mode: 'end', endMode: 'date', endsOn: '2026-12-31', paidAhead: { action: 'refund' }, reason: 'moved away',
    })
    expect(endContractBody(3, { when: 'date', endsOn: '2026-12-31', ahead: 'keep', reason: 'moved away', plan })).not.toHaveProperty('paidAhead')
  })
  it('term end and mistake carry no date', () => {
    expect(endContractBody(1, { when: 'term', endsOn: '2026-12-31', ahead: null, reason: 'term over', plan })).toEqual({ version: 1, mode: 'end', endMode: 'termEnd', reason: 'term over' })
    expect(endContractBody(1, { when: 'mistake', endsOn: null, ahead: null, reason: 'wrong child', plan }).endMode).toBe('mistake')
  })
})
