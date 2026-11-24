import { describe, it, expect } from 'vitest'
import { pageOf, validateAccountsSearch, validateAgreementsSearch, validateBillSearch, validateInvoicesSearch, validatePaySearch, validatePaymentsSearch, withPageReset } from '../search'

describe('invoices search', () => {
  it('keeps known values, drops the rest, accepts strings for flags', () => {
    expect(validateInvoicesSearch({ month: '2083-08', by: 'issued', chip: 'open', late: 'true', sort: 'owed', flag: 'same_fee', sel: 'inv-1' })).toMatchObject({
      month: '2083-08', by: 'issued', chip: 'open', late: true, sort: 'owed', flag: 'same_fee', sel: 'inv-1',
    })
    const bad = validateInvoicesSearch({ month: 'mangsir', by: 'x', chip: 'cancelled', late: 'no', flag: 'reminder' })
    expect(bad).toMatchObject({ month: undefined, by: undefined, chip: undefined, late: undefined, flag: undefined })
    expect(validateInvoicesSearch({ month: 'all' }).month).toBe('all')
  })
  it('keeps the links agreements and batch results already send', () => {
    expect(validateInvoicesSearch({ status: 'draft', agreementChainId: 'ch-1', agreementTitle: 'Ansari 2083' })).toMatchObject({ status: 'draft', agreementChainId: 'ch-1', agreementTitle: 'Ansari 2083' })
  })
})

describe('payments search', () => {
  it('validates method and flags', () => {
    expect(validatePaymentsSearch({ method: 'cheque', flag: 'twice', month: '2083-08' })).toMatchObject({ method: 'cheque', flag: 'twice', month: '2083-08' })
    expect(validatePaymentsSearch({ method: 'card' }).method).toBeUndefined()
  })
})

describe('bill search', () => {
  it('accepts month, term and year periods only', () => {
    expect(validateBillSearch({ period: 'm:2083-08,2083-09' }).period).toBe('m:2083-08,2083-09')
    expect(validateBillSearch({ period: 't:term-2' }).period).toBe('t:term-2')
    expect(validateBillSearch({ period: 'y' }).period).toBe('y')
    expect(validateBillSearch({ period: 'Second Term' }).period).toBeUndefined()
    expect(validateBillSearch({ studentId: 's-1', studentName: 'Aashik' })).toMatchObject({ studentId: 's-1', studentName: 'Aashik' })
  })
})

describe('pay search', () => {
  it('keeps a positive amount and the existing prefill links', () => {
    expect(validatePaySearch({ studentId: 's-1', invoiceId: 'i-1', amount: '900' })).toMatchObject({ studentId: 's-1', invoiceId: 'i-1', amount: 900 })
    expect(validatePaySearch({ amount: '-5' }).amount).toBeUndefined()
    expect(validatePaySearch({ amount: 'lots' }).amount).toBeUndefined()
  })
})

describe('typed search', () => {
  it('keeps the space being typed between two words, and drops a blank query', () => {
    expect(validateInvoicesSearch({ q: 'anu ' }).q).toBe('anu ')
    expect(validatePaymentsSearch({ q: 'anu kumari' }).q).toBe('anu kumari')
    expect(validateInvoicesSearch({ q: '   ' }).q).toBeUndefined()
  })
})

describe('pages', () => {
  it('reads page and size from the URL, dropping page 1 and sizes not offered', () => {
    expect(validateInvoicesSearch({ page: '3', size: '100' })).toMatchObject({ page: 3, size: 100 })
    expect(validateInvoicesSearch({ page: '1', size: '30' })).toMatchObject({ page: undefined, size: undefined })
    expect(validatePaymentsSearch({ page: 'x', size: 25 })).toMatchObject({ page: undefined, size: 25 })
  })

  it('slices a page and clamps a page past the end to the last', () => {
    const rows = Array.from({ length: 515 }, (_, i) => i)
    expect(pageOf(rows, undefined, 50)).toMatchObject({ page: 1, pages: 11, from: 1, to: 50, total: 515 })
    expect(pageOf(rows, 11, 50)).toMatchObject({ page: 11, from: 501, to: 515 })
    expect(pageOf(rows, 40, 50).page).toBe(11)
    expect(pageOf([], 2, 50)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, rows: [] })
  })

  it('goes back to page 1 when what is listed changes, not when a row opens', () => {
    expect(withPageReset<{ page?: number; sel?: string; q?: string }>({ q: 'inv' })).toEqual({ page: undefined, q: 'inv' })
    expect(withPageReset<{ page?: number; sel?: string }>({ sel: 'i-1' })).toEqual({ sel: 'i-1' })
    expect(withPageReset<{ page?: number; sel?: string }>({ page: 4 })).toEqual({ page: 4 })
  })
})

describe('agreements and accounts search', () => {
  it('keeps typed text as typed and drops values not offered', () => {
    expect(validateAgreementsSearch({ q: 'santosh ', chip: 'ended', flag: 'behind', sort: 'ends', view: 'map', page: '2', size: '25' })).toMatchObject({ q: 'santosh ', chip: 'ended', flag: 'behind', sort: 'ends', view: 'map', page: 2, size: 25 })
    expect(validateAgreementsSearch({ chip: 'superseded', flag: 'x', view: 'grid' })).toMatchObject({ chip: undefined, flag: undefined, view: undefined })
    expect(validateAccountsSearch({ q: 'aakash kumar', chip: 'previous', flag: 'repeats', group: 'family', sort: 'late' })).toMatchObject({ q: 'aakash kumar', chip: 'previous', flag: 'repeats', group: 'family', sort: 'late' })
    expect(validateAccountsSearch({ chip: 'credit', group: 'grade' })).toMatchObject({ chip: undefined, group: undefined })
  })
})

describe('validateOverviewSearch and validateFeesSearch', () => {
  it('keeps the period, the due date and the fee filters, and drops anything else', async () => {
    const { validateOverviewSearch, validateFeesSearch } = await import('../search')
    expect(validateOverviewSearch({ period: '2083-08', due: '2026-12-16' })).toEqual({ year: undefined, period: '2083-08', due: '2026-12-16' })
    expect(validateOverviewSearch({ period: 'week', due: 'soon' })).toEqual({ year: undefined, period: undefined, due: undefined })
    expect(validateOverviewSearch({ period: 'today' }).period).toBe('today')
    expect(validateFeesSearch({ view: 'sheet', q: 'tuition pri', type: 'exam', chip: 'retired', flag: 'copies', grade: '3', per: 'month', sel: 'f1', year: 'y' })).toEqual({ year: 'y', view: 'sheet', q: 'tuition pri', type: 'exam', chip: 'retired', flag: 'copies', grade: '3', per: 'month', sel: 'f1' })
    expect(validateFeesSearch({ view: 'grid', chip: 'deleted', per: 'week' })).toMatchObject({ view: undefined, chip: undefined, per: undefined })
  })
})
