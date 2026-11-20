import { describe, it, expect } from 'vitest'
import { validateBillSearch, validateInvoicesSearch, validatePaySearch, validatePaymentsSearch } from '../search'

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
