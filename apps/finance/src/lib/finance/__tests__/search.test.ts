import { describe, it, expect } from 'vitest'
import { validatePaymentsTableSearch, pageOf, validateAccountsSearch, validateAgreementsSearch, validateInvoicesSearch, validatePaymentsSearch, withPageReset } from '../search'

describe('invoices search', () => {
  it('keeps known presets, filters and sorts, and drops the rest', () => {
    expect(validateInvoicesSearch({ status: 'late60', month: '2083-08', grade: '5', sort: '-owed', sel: 'inv-1' })).toMatchObject({
      status: 'late60', month: '2083-08', grade: '5', sort: '-owed', sel: 'inv-1',
    })
    expect(validateInvoicesSearch({ view: 'cards' }).view).toBe('cards')
    expect(validateInvoicesSearch({ view: 'grid' }).view).toBeUndefined()
    expect(validateInvoicesSearch({ status: 'paid', month: 'mangsir', sort: 'name' })).toMatchObject({ status: undefined, month: undefined, sort: undefined })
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
    expect(validateAccountsSearch({ q: 'aakash kumar', show: 'promised', grade: '4', sel: 'a1', focus: 'search' })).toEqual({ q: 'aakash kumar', show: 'promised', grade: '4', sel: 'a1', focus: 'search' })
    expect(validateAccountsSearch({ view: 'cards' }).view).toBe('cards')
    expect(validateAccountsSearch({ view: 'grid' }).view).toBeUndefined()
    expect(validateAccountsSearch({ show: 'credit', chip: 'late' })).toEqual({ q: undefined, show: undefined, grade: undefined, sel: undefined, focus: undefined })
  })
})

describe('validateOverviewSearch and validateFeesSearch', () => {
  it('keeps the year and the fee filters, and drops anything else', async () => {
    const { validateOverviewSearch, validateFeesSearch } = await import('../search')
    expect(validateOverviewSearch({ year: 'y', period: '2083-08', due: '2026-12-16' })).toEqual({ year: 'y' })
    expect(validateOverviewSearch({ period: 'today' })).toEqual({ year: undefined })
    expect(validateFeesSearch({ view: 'sheet', q: 'tuition pri', type: 'exam', chip: 'retired', flag: 'copies', grade: '3', per: 'month', sel: 'f1', year: 'y' })).toEqual({ year: 'y', view: 'sheet', q: 'tuition pri', type: 'exam', chip: 'retired', flag: 'copies', grade: '3', per: 'month', sel: 'f1' })
    expect(validateFeesSearch({ view: 'grid', chip: 'deleted', per: 'week' })).toMatchObject({ view: undefined, chip: undefined, per: undefined })
  })
})

describe('validatePaymentsTableSearch', () => {
  it('keeps the card view apart from the preset, and reads an older view=today link as the preset', () => {
    expect(validatePaymentsTableSearch({ view: 'cards', show: 'month' })).toMatchObject({ view: 'cards', show: 'month' })
    expect(validatePaymentsTableSearch({ view: 'today' })).toMatchObject({ view: undefined, show: 'today' })
    expect(validatePaymentsTableSearch({ view: 'grid' }).view).toBeUndefined()
  })
})
