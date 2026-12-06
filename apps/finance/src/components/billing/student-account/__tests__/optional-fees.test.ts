/**
 * S3-14 (W2-D3 part 3): the one rule for the opt-in fees offered on the
 * account page and on the phone.
 */
import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { optInCatalog, optionalFeeChoices } from '../optional-fees'

const TODAY = '2026-11-29'
const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure =>
  ({
    id,
    name: `Fee ${id}`,
    amount: 1500,
    taxRate: 0,
    taxType: 'none',
    frequency: 'monthly',
    feeType: 'transport',
    gradeLevels: [],
    isActive: true,
    assignmentMode: 'opt_in',
    effectiveFrom: '2026-04-01',
    createdAt: `2026-04-01T00:00:0${id.length}Z`,
    ...over,
  }) as FeeStructure

describe('optInCatalog', () => {
  it('keeps active opt-in fees only', () => {
    const fees = [fee('a'), fee('b', { isActive: false }), fee('c', { assignmentMode: 'auto' as never }), fee('d', { name: 'Hostel', feeType: 'hostel' as never })]
    expect(optInCatalog(fees, TODAY).map((r) => r.fee.id)).toEqual(['a', 'd'])
  })

  it('lists copies of the same fee once, with every copy id', () => {
    const rows = optInCatalog([fee('a'), fee('a2', { name: 'Fee a' }), fee('b', { name: 'Bus B' })], TODAY)
    expect(rows.map((r) => r.fee.id)).toEqual(['a', 'b'])
    expect(rows[0].copyIds).toEqual(['a', 'a2'])
  })

  it('never offers a fee that has ended', () => {
    expect(optInCatalog([fee('a', { effectiveTo: '2026-11-28' }), fee('b', { name: 'Bus B', effectiveTo: TODAY })], TODAY).map((r) => r.fee.id)).toEqual(['b'])
  })
})

describe('optionalFeeChoices', () => {
  const fees = [fee('bus-a', { name: 'Route A' }), fee('bus-a2', { name: 'Route A' }), fee('bus-b', { name: 'Route B' }), fee('hostel', { name: 'Hostel', feeType: 'hostel' as never })]

  it('offers every distinct fee the student does not have, once each', () => {
    expect(optionalFeeChoices(fees, new Set(), TODAY).map((f) => f.id)).toEqual(['bus-a', 'bus-b', 'hostel'])
  })

  it('leaves out a fee the student has under any of its copies', () => {
    expect(optionalFeeChoices(fees, new Set(['bus-a2']), TODAY).map((f) => f.id)).toEqual(['bus-b', 'hostel'])
  })

  it('a change offers only fees of the same kind', () => {
    expect(optionalFeeChoices(fees, new Set(['bus-a']), TODAY, 'bus-a').map((f) => f.id)).toEqual(['bus-b'])
    expect(optionalFeeChoices(fees, new Set(['hostel']), TODAY, 'hostel')).toEqual([])
  })

  it('offers no change for a fee the catalog no longer holds', () => {
    expect(optionalFeeChoices(fees, new Set(['gone']), TODAY, 'gone')).toEqual([])
  })
})
