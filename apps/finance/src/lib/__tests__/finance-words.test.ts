import { describe, expect, it } from 'vitest'
import en from '../../../../../packages/i18n/src/locales/en/payments.json'
import ne from '../../../../../packages/i18n/src/locales/ne/payments.json'
import { daysPastDue, invoiceWord, lateWord, methodName, paymentWord, planWord, receiptWord, refundWord } from '../finance-words'

const lookup = (bundle: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], bundle)
const t = (key: string, o?: Record<string, unknown>) => {
  const plural = o && typeof o.count === 'number' ? `${key}_${o.count === 1 ? 'one' : 'other'}` : key
  const raw = (lookup(en, plural) ?? lookup(en, key)) as string | undefined
  if (typeof raw !== 'string') throw new Error(`missing ${key}`)
  return raw.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(o?.[k]))
}
const TODAY = '2026-12-18'

describe('finance words', () => {
  it('names every method, never a glyph', () => {
    expect(methodName('fonepay', t)).toBe('Fonepay QR')
    expect(methodName('bank_transfer', t)).toBe('Bank transfer')
    expect(methodName('stripe', t)).toBe('Card')
    expect(methodName('unknown', t)).toBe('unknown')
  })

  it('reads lateness in warning ink, past 30 days in danger', () => {
    expect(lateWord(0, t)).toEqual({ tone: 'neutral', label: 'Not late', chip: false })
    expect(lateWord(1, t)).toMatchObject({ tone: 'warning', label: '1 day late', chip: true })
    expect(lateWord(30, t)).toMatchObject({ tone: 'warning' })
    expect(lateWord(31, t)).toMatchObject({ tone: 'danger', label: '31 days late' })
  })

  it('counts whole days past the due date in the school day', () => {
    expect(daysPastDue('2026-12-10', TODAY)).toBe(8)
    expect(daysPastDue('2026-12-20', TODAY)).toBe(0)
    expect(daysPastDue(undefined, TODAY)).toBe(0)
  })

  it('keeps ordinary bills plain and makes only exceptions chips', () => {
    expect(invoiceWord({ status: 'issued', dueDate: '2026-12-30', amountDue: 100 }, TODAY, t)).toEqual({ tone: 'neutral', label: 'Due', chip: false })
    expect(invoiceWord({ status: 'partially_paid', dueDate: '2026-12-30', amountDue: 50 }, TODAY, t)).toMatchObject({ label: 'Part paid', chip: false })
    expect(invoiceWord({ status: 'paid', amountDue: 0 }, TODAY, t)).toMatchObject({ label: 'Paid', tone: 'success', chip: false })
    expect(invoiceWord({ status: 'issued', dueDate: '2026-12-06', amountDue: 100 }, TODAY, t)).toMatchObject({ label: '12 days late', chip: true })
    expect(invoiceWord({ status: 'cancelled', amountDue: 100 }, TODAY, t)).toMatchObject({ label: 'Voided', chip: true })
    expect(invoiceWord({ status: 'draft', amountDue: 100 }, TODAY, t)).toMatchObject({ label: 'Draft', chip: false })
  })

  it('says nothing about an ordinary payment and names a reversal or a cheque', () => {
    expect(paymentWord({ status: 'completed', gateway: 'cash' }, t)).toBeNull()
    expect(paymentWord({ status: 'completed', gateway: 'cheque', clearance: 'cleared' }, t)).toBeNull()
    expect(paymentWord({ status: 'completed', gateway: 'cheque', clearance: 'pending' }, t)).toMatchObject({ label: 'Cheque not cleared', tone: 'warning' })
    expect(paymentWord({ status: 'cancelled', gateway: 'cheque', clearance: 'bounced' }, t)).toMatchObject({ label: 'Cheque bounced', tone: 'danger' })
    expect(paymentWord({ status: 'cancelled', gateway: 'cash' }, t)).toMatchObject({ label: 'Voided' })
    expect(paymentWord({ status: 'partially_refunded', gateway: 'esewa' }, t)).toMatchObject({ label: 'Part refunded' })
  })

  it('reads refunds as neutral, not a warning', () => {
    expect(paymentWord({ status: 'refunded', gateway: 'cash' }, t)).toMatchObject({ tone: 'neutral', chip: true })
    expect(paymentWord({ status: 'partially_refunded', gateway: 'cash' }, t)).toMatchObject({ tone: 'neutral', chip: true })
  })

  it('always gives a receipt record a word, Paid when nothing happened to it', () => {
    expect(receiptWord({ status: 'completed', gateway: 'cash' }, t)).toEqual({ tone: 'success', label: 'Paid', chip: true })
    expect(receiptWord({ status: 'cancelled', gateway: 'cash' }, t)).toMatchObject({ label: 'Voided', tone: 'neutral' })
    expect(receiptWord({ status: 'completed', gateway: 'cheque', clearance: 'bounced' }, t)).toMatchObject({ label: 'Cheque bounced', tone: 'danger' })
  })

  it('makes a done refund a plain word and a waiting or failed one a chip', () => {
    expect(refundWord('completed', t)).toEqual({ tone: 'neutral', label: 'Refunded', chip: false })
    expect(refundWord('pending', t)).toEqual({ tone: 'warning', label: 'Waiting', chip: true })
    expect(refundWord('failed', t)).toMatchObject({ tone: 'danger', chip: true })
  })

  it('keeps a payment plan plain unless it was cancelled', () => {
    expect(planWord('active', t)).toEqual({ tone: 'neutral', label: 'Active', chip: false })
    expect(planWord('expired', t)).toMatchObject({ label: 'Ended', chip: false })
    expect(planWord('superseded', t)).toMatchObject({ label: 'Replaced', chip: false })
    expect(planWord('draft', t)).toMatchObject({ label: 'Draft', chip: false })
    expect(planWord('cancelled', t)).toEqual({ tone: 'neutral', label: 'Cancelled', chip: true })
    expect(planWord('something_new', t)).toMatchObject({ label: 'something_new', chip: false })
  })

  it('has every word in Nepali too', () => {
    const keys = (node: unknown, at: string[] = []): string[] =>
      typeof node === 'string' ? [at.join('.')] : Object.entries(node as object).flatMap(([k, v]) => keys(v, [...at, k]))
    for (const key of keys((en as { words: unknown }).words, ['words'])) expect(typeof lookup(ne, key)).toBe('string')
  })
})
