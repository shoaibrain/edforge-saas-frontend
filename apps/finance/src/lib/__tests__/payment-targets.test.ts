import { describe, expect, it } from 'vitest'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { readPaymentTargets } from '@edforge/types'
import en from '@edforge/i18n/locales/en/payments.json'
import ne from '@edforge/i18n/locales/ne/payments.json'
import {
  paymentSearchText,
  paymentSoleInvoice,
  paymentStudents,
  paymentTargetLabel,
} from '../payment-targets'

type Dict = Record<string, unknown>

function translator(bundle: Dict) {
  return (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Dict>((node, part) => (node[part] as Dict) ?? {}, bundle)
    const plural = typeof options.count === 'number' && options.count !== 1 ? parent[`${leaf}_other`] : undefined
    const text = (plural ?? parent[leaf]) as string | undefined
    if (typeof text !== 'string') throw new Error(`missing ${key}`)
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
}

const t = translator(en as Dict)
const settings = {
  locale: 'en-US',
  dateFormat: 'YYYY-MM-DD',
  calendarSystem: 'bikram_sambat',
  enableDualDateDisplay: true,
  timezone: 'Asia/Kathmandu',
} as unknown as ResolvedSettings
const gregorian = { ...settings, calendarSystem: 'gregorian', enableDualDateDisplay: false } as unknown as ResolvedSettings

const inv = (invoiceNumber: string, studentId: string, studentName: string, amount = 1000) => ({
  kind: 'invoice',
  invoiceId: `id-${invoiceNumber}`,
  invoiceNumber,
  studentId,
  studentName,
  amount,
})
const prev = (studentId: string, studentName: string, asOf?: string, amount = 500) => ({
  kind: 'previous_balance',
  studentId,
  studentName,
  ...(asOf ? { asOf } : {}),
  amount,
})

const base = { invoiceId: null, studentName: undefined, invoiceNumber: null }

describe('readPaymentTargets', () => {
  it('returns null for an older response or an unknown shape', () => {
    expect(readPaymentTargets({})).toBeNull()
    expect(readPaymentTargets({ targets: [] })).toBeNull()
    expect(readPaymentTargets({ targets: [{ kind: 'credit_note', amount: 5 }] })).toBeNull()
    expect(readPaymentTargets({ targets: [{ kind: 'invoice', invoiceId: 'x' }] })).toBeNull()
    expect(readPaymentTargets({ targets: 'nope' })).toBeNull()
  })

  it('accepts `type` as the discriminator and fills missing strings', () => {
    expect(readPaymentTargets({ targets: [{ type: 'previous_balance', studentId: 's1', amount: 3 }] })).toEqual([
      { kind: 'previous_balance', studentId: 's1', studentName: '', asOf: null, amount: 3 },
    ])
  })
})

describe('payment target labels', () => {
  it('plain invoice payment', () => {
    const p = { ...base, studentName: 'Ramesh Shrestha', invoiceNumber: 'INV-1', targets: [inv('INV-1', 's1', 'Ramesh Shrestha')] }
    expect(paymentStudents(p, t)).toEqual({ label: 'Ramesh Shrestha', names: ['Ramesh Shrestha'], multiple: false, studentId: 's1' })
    expect(paymentTargetLabel(p, t, settings)).toBe('INV-1')
    expect(paymentSoleInvoice({ ...p, invoiceId: 'id-INV-1' })).toEqual({ id: 'id-INV-1', number: 'INV-1' })
  })

  it('previous balance only, with its as-of day in AD and BS', () => {
    const p = { ...base, studentName: 'Sunita Rai', targets: [prev('s2', 'Sunita Rai', '2026-04-14')] }
    expect(paymentStudents(p, t).label).toBe('Sunita Rai')
    expect(paymentStudents(p, t).studentId).toBe('s2')
    expect(paymentTargetLabel(p, t, settings)).toBe('Previous balance · as of 2026-04-14 (BS: 2083/01/01)')
    expect(paymentTargetLabel(p, t, gregorian)).toBe('Previous balance · as of 2026-04-14')
    expect(paymentTargetLabel({ ...p, targets: [prev('s2', 'Sunita Rai')] }, t, settings)).toBe('Previous balance')
    expect(paymentSoleInvoice({ ...p, invoiceId: null })).toBeNull()
  })

  it('mixed: one invoice plus the same student previous balance', () => {
    const p = { ...base, targets: [inv('INV-2083-0101', 's3', 'Bikash Thapa', 2000), prev('s3', 'Bikash Thapa', '2026-04-14')] }
    expect(paymentStudents(p, t)).toEqual({ label: 'Bikash Thapa', names: ['Bikash Thapa'], multiple: false, studentId: 's3' })
    expect(paymentTargetLabel(p, t, settings)).toBe('INV-2083-0101 + Previous balance')
  })

  it('family: two siblings invoices', () => {
    const p = { ...base, studentName: 'Asha Gurung, Anil Gurung', targets: [inv('INV-1', 'a', 'Asha Gurung'), inv('INV-2', 'b', 'Anil Gurung')] }
    expect(paymentStudents(p, t)).toEqual({ label: '2 students', names: ['Asha Gurung', 'Anil Gurung'], multiple: true, studentId: null })
    expect(paymentTargetLabel(p, t, settings)).toBe('2 invoices')
    const search = paymentSearchText(p, t, settings)
    for (const needle of ['Asha Gurung', 'Anil Gurung', 'INV-1', 'INV-2', '2 students', '2 invoices']) {
      expect(search).toContain(needle)
    }
  })

  it('siblings previous balances, and invoices plus a previous balance', () => {
    const siblings = { ...base, targets: [prev('a', 'Asha Gurung'), prev('b', 'Anil Gurung')] }
    expect(paymentStudents(siblings, t).label).toBe('2 students')
    expect(paymentTargetLabel(siblings, t, settings)).toBe('2 previous balances')
    const several = { ...base, targets: [inv('INV-1', 'a', 'Asha'), inv('INV-2', 'b', 'Anil'), prev('a', 'Asha')] }
    expect(paymentTargetLabel(several, t, settings)).toBe('2 invoices + Previous balance')
  })

  it('falls back to studentName / invoiceNumber without targets', () => {
    const p = { ...base, studentName: 'Ramesh', invoiceNumber: 'INV-9' }
    expect(paymentStudents(p, t).label).toBe('Ramesh')
    expect(paymentStudents(p, t).studentId).toBeNull()
    expect(paymentTargetLabel(p, t, settings)).toBe('INV-9')
    expect(paymentSoleInvoice({ ...p, invoiceId: 'i9' })).toEqual({ id: 'i9', number: 'INV-9' })
    expect(paymentStudents(base, t).label).toBeNull()
    expect(paymentStudents(base, t).studentId).toBeNull()
    expect(paymentTargetLabel(base, t, settings)).toBeNull()
    expect(paymentSearchText(base, t, settings)).toBe('')
  })

  it('has every label in Nepali', () => {
    const tn = translator(ne as Dict)
    const p = { ...base, targets: [inv('INV-1', 'a', 'Asha'), prev('b', 'Anil')] }
    expect(paymentStudents(p, tn).label).toBe('2 विद्यार्थी')
    expect(paymentTargetLabel(p, tn, settings)).toBe('INV-1 + अघिल्लो बाँकी')
    expect(paymentTargetLabel({ ...base, targets: [prev('b', 'Anil', '2026-04-14')] }, tn, gregorian)).toBe(
      'अघिल्लो बाँकी · 2026-04-14 सम्मको',
    )
    expect(tn('paymentTargets.invoices', { count: 3 })).toBe('3 बीजक')
    expect(tn('paymentTargets.previousBalances', { count: 2 })).toBe('2 अघिल्लो बाँकी')
  })
})
