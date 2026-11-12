import { describe, it, expect } from 'vitest'
import type { BilledFee } from '@edforge/finance-services'
import type { FeeStructure } from '@edforge/types'
import { billedFor, catalogKey, collapseFees, serverVerdict } from '../catalog'

const fee = (id: string, over: Partial<FeeStructure> = {}) =>
  ({
    id,
    name: 'New Admission Fee',
    feeType: 'admission',
    amount: 5000,
    taxRate: 0,
    frequency: 'one_time',
    gradeLevels: [],
    isActive: true,
    academicYear: '2083',
    effectiveFrom: '2026-01-01',
    createdAt: '2026-03-01T00:00:00Z',
    ...over,
  }) as FeeStructure

const billed = (feeStructureId: string, over: Partial<BilledFee> = {}): BilledFee => ({
  feeStructureId,
  invoiceId: `inv-${feeStructureId}`,
  invoiceNumber: `INV-${feeStructureId}`,
  academicYear: '2083',
  billingPeriod: 'First Term',
  status: 'issued',
  ...over,
})

describe('collapseFees', () => {
  it('shows identical copies once, and bills the oldest copy in effect', () => {
    const rows = collapseFees(
      [
        fee('c', { createdAt: '2026-05-01T00:00:00Z' }),
        fee('a', { createdAt: '2026-04-01T00:00:00Z', effectiveTo: '2026-06-30' }),
        fee('b', { createdAt: '2026-04-15T00:00:00Z', name: '  new admission fee ' }),
      ],
      '2026-12-15',
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].copyIds.sort()).toEqual(['a', 'b', 'c'])
    // 'a' is oldest but expired by the due date.
    expect(rows[0].fee.id).toBe('b')
  })

  it('keeps fees apart when anything billed differs', () => {
    const rows = collapseFees(
      [
        fee('a'),
        fee('b', { amount: 6000 }),
        fee('c', { gradeLevels: ['1'] }),
        fee('d', { taxRate: 13 }),
        fee('e', { enrollmentTypes: ['new_admission'] }),
        fee('f', { autoApplyOnEnrollment: true }),
      ],
      '',
    )
    expect(rows).toHaveLength(6)
  })

  it('treats grade order, repeats and an unset tax type as the server does', () => {
    expect(catalogKey(fee('a', { gradeLevels: ['2', '1', '2'] }))).toBe(catalogKey(fee('b', { gradeLevels: ['1', '2'] })))
    expect(catalogKey(fee('a', { taxType: 'none' }))).toBe(catalogKey(fee('b')))
  })
})

describe('billedFor', () => {
  const copies = collapseFees([fee('a'), fee('b')], '')[0]
  const all = [fee('a'), fee('b')]

  it('counts a one-time fee billed with any copy this year, even on a cancelled invoice', () => {
    expect(billedFor(copies, [billed('b', { status: 'cancelled' })], all, '2083', 'Second Term')?.invoiceNumber).toBe('INV-b')
    expect(billedFor(copies, [billed('b', { academicYear: '2082' })], all, '2083', 'First Term')).toBeUndefined()
  })

  it('counts an annual fee once per year, ignoring cancelled invoices', () => {
    const annual = collapseFees([fee('t', { frequency: 'annual', name: 'Tuition', feeType: 'tuition' })], '')[0]
    const allA = [fee('t', { frequency: 'annual', name: 'Tuition', feeType: 'tuition' })]
    expect(billedFor(annual, [billed('t', { billingPeriod: 'First Term' })], allA, '2083', 'Third Term')).toBeDefined()
    expect(billedFor(annual, [billed('t', { status: 'cancelled' })], allA, '2083', 'Third Term')).toBeUndefined()
  })

  it('counts a recurring fee per billing period, paid invoices included', () => {
    const q = collapseFees([fee('q', { frequency: 'quarterly', name: 'Exam', feeType: 'exam' })], '')[0]
    const allQ = [fee('q', { frequency: 'quarterly', name: 'Exam', feeType: 'exam' })]
    expect(billedFor(q, [billed('q', { status: 'paid', billingPeriod: ' first term ' })], allQ, '2083', 'First Term')).toBeDefined()
    expect(billedFor(q, [billed('q')], allQ, '2083', 'Second Term')).toBeUndefined()
  })

  it('follows a fee across its edits', () => {
    const current = fee('v2', { versionParentId: 'v1' })
    const row = collapseFees([current], '')[0]
    const all = [fee('v1', { isActive: false }), current]
    expect(billedFor(row, [billed('v1')], all, '2083', 'First Term')).toBeDefined()
  })
})

describe('serverVerdict', () => {
  it('reads every copy: billed when any copy is', () => {
    const row = collapseFees([fee('a'), fee('b')], '')[0]
    const verdict = serverVerdict(row, {
      fees: [
        { feeStructureId: 'a', applies: true, autoAppliedAtEnrollment: false },
        { feeStructureId: 'b', applies: true, autoAppliedAtEnrollment: true, billed: { invoiceId: 'i', invoiceNumber: 'INV-1', status: 'issued' } },
      ],
    })
    expect(verdict).toMatchObject({ applies: true, autoAppliedAtEnrollment: true, billed: { invoiceNumber: 'INV-1' } })
  })
})
