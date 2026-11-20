/** Shared mocks for the Invoices page tests: a school on the BS calendar, one year, a few invoices. */
import { vi } from 'vitest'
import type { Invoice } from '@edforge/types'

export const navigate = vi.fn()
export const state = {
  search: {} as Record<string, unknown>,
  settingsReady: true,
  invoices: [] as Partial<Invoice>[],
  agreementItems: [] as Partial<Invoice>[],
  agreementFilters: undefined as unknown,
  yearError: false,
}

export function invoice(o: Partial<Invoice>): Partial<Invoice> {
  return {
    id: o.id ?? 'inv-1',
    invoiceNumber: 'INV-420-2611-0001',
    studentId: 's-1',
    studentName: 'Aashik Chaudhary',
    billingPeriod: 'Mangsir 2083',
    status: 'issued',
    grandTotal: 900,
    amountPaid: 0,
    amountDue: 900,
    dueDate: '2026-11-18',
    issuedDate: '2026-11-01',
    lineItems: [],
    ...o,
  }
}

export function reset() {
  navigate.mockReset()
  state.search = {}
  state.settingsReady = true
  state.invoices = []
  state.agreementItems = []
  state.agreementFilters = undefined
  state.yearError = false
}
