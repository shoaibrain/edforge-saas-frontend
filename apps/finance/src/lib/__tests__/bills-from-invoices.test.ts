import { describe, it, expect } from 'vitest'
import { billsFromInvoices, validateInvoicesSearch } from '../finance/search'

const to = (raw: Record<string, unknown>) => billsFromInvoices(validateInvoicesSearch(raw))

describe('an address of the old Invoices list', () => {
  it('opens the usual view when it asks for nothing', () => {
    expect(to({})).toEqual({ view: 'bills' })
  })

  it.each([
    [{ status: 'draft' }, 'draft'],
    [{ flag: 'drafts' }, 'draft'],
    [{ filters: 'status:draft' }, 'draft'],
    [{ chip: 'paid' }, 'paid'],
    [{ chip: 'written_off' }, 'written'],
    [{ chip: 'open' }, 'due'],
    [{ late: true }, 'late'],
    [{ status: 'partially_paid' }, 'part'],
  ])('keeps %o as its preset', (raw, preset) => {
    expect(to(raw).preset).toBe(preset)
  })

  it('keeps a search, an agreement and the year, over every bill', () => {
    expect(to({ q: 'Ansel', year: 'y1' })).toEqual({ view: 'bills', preset: 'all', q: 'Ansel', year: 'y1' })
    expect(to({ agreementChainId: 'c1', agreementTitle: 'Plan' })).toEqual({ view: 'bills', preset: 'all', agreement: 'c1', agreementTitle: 'Plan' })
  })
})
