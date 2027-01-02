import { describe, expect, it } from 'vitest'
import { lateWhat } from '../record'

const bill = { id: 'i', status: 'overdue', dueDate: '2027-01-30', amountDue: 4500, grandTotal: 4500 }

describe('lateWhat: what the late money on a student record is for', () => {
  it('a bill with one fee names the fee and its period', () => {
    expect(lateWhat({ ...bill, billingPeriod: 'January', lineItems: [{ description: 'Tuition' }] }, 'en')).toEqual({ key: 'feeLateFor', fee: 'Tuition', period: 'January' })
  })
  it('a fee already named with its period is not named twice', () => {
    expect(lateWhat({ ...bill, billingPeriod: 'January', lineItems: [{ description: 'Tuition, January' }] }, 'en')).toEqual({ key: 'feeLateNamed', fee: 'Tuition, January' })
  })
  it('a fee named with its month needs no year', () => {
    expect(lateWhat({ ...bill, billingPeriod: 'January 2027', lineItems: [{ description: 'January tuition' }] }, 'en')).toEqual({ key: 'feeLateNamed', fee: 'January tuition' })
    expect(lateWhat({ ...bill, billingPeriod: 'January 2027', lineItems: [{ description: 'Tuition' }] }, 'en')).toEqual({ key: 'feeLateFor', fee: 'Tuition', period: 'January 2027' })
  })
  it('a bill with several fees names the period', () => {
    expect(lateWhat({ ...bill, billingPeriod: 'January', lineItems: [{ description: 'Tuition' }, { description: 'Transport' }] }, 'en')).toEqual({ key: 'feeLateBill', period: 'January' })
  })
  it('a bill that says neither stays unnamed', () => {
    expect(lateWhat(bill, 'en')).toEqual({ key: 'feeLate' })
  })
})
