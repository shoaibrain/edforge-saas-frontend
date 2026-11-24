import { describe, it, expect } from 'vitest'
import { applicableTo, bandOf, creditNoteRefusal, stateOf } from '../credit-note-view'
import { note } from './credit-note-fixture'

const TODAY = '2026-11-24'

describe('credit note view', () => {
  it('reads an active note past its expiry as expired, and one not started as upcoming', () => {
    expect(stateOf(note(), TODAY)).toBe('active')
    expect(stateOf(note({ expiryDate: '2026-11-23' }), TODAY)).toBe('expired')
    expect(stateOf(note({ expiryDate: TODAY }), TODAY)).toBe('active')
    expect(stateOf(note({ effectiveDate: '2026-12-01' }), TODAY)).toBe('upcoming')
    expect(stateOf(note({ status: 'cancelled', expiryDate: '2026-01-01' }), TODAY)).toBe('cancelled')
  })

  it('counts what is in effect, left and applied', () => {
    const band = bandOf(
      [
        note({ id: 'a', remainingAmount: 3000, appliedToInvoices: [{ invoiceId: 'i1', amount: 2000, appliedAt: '2026-11-10' }] }),
        note({ id: 'b', studentId: 'st-2', effectiveDate: '2026-12-01', amount: 1000, remainingAmount: 1000 }),
        note({ id: 'c', status: 'applied', remainingAmount: 0, appliedToInvoices: [{ invoiceId: 'i2', amount: 5000, appliedAt: '2026-11-11' }] }),
        note({ id: 'd', status: 'cancelled', remainingAmount: 5000 }),
      ],
      TODAY,
    )
    expect(band).toEqual({ active: 1, students: 1, upcoming: 1, left: 4000, granted: 6000, applied: 7000, invoices: 2, fullyApplied: 1, ended: 1 })
  })

  it('offers only the student’s notes in effect, of a type that applies, in the invoice currency, with something left', () => {
    const notes = [
      note({ id: 'ok' }),
      note({ id: 'other', studentId: 'st-2' }),
      note({ id: 'refund', type: 'refund' }),
      note({ id: 'usd', currency: 'USD' }),
      note({ id: 'spent', remainingAmount: 0 }),
      note({ id: 'later', effectiveDate: '2026-12-01' }),
    ]
    expect(applicableTo(notes, { studentId: 'st-1', currency: 'NPR' }, TODAY).map((n) => n.id)).toEqual(['ok'])
  })

  it('words the refusals the shared finance messages do not cover', () => {
    const t = (k: string) => k
    const envelope = (code: string) => ({ response: { status: 409, data: { statusCode: 409, errorCode: 'CONFLICT', code, message: 'raw' } } })
    expect(creditNoteRefusal(envelope('CONCURRENT_UPDATE'), t)).toBe('creditNotes.refused.concurrent')
    expect(creditNoteRefusal(envelope('CREDIT_NOTE_EXPIRED'), t)).toBe('financeErrors.creditNoteExpired')
    expect(creditNoteRefusal(envelope('SOMETHING_ELSE'), t)).toBeNull()
  })
})
