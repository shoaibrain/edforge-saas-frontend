import type { CreditNote } from '@edforge/types'

/** A credit note as the server returns it; patch what the test is about. */
export const note = (patch: Partial<CreditNote> = {}): CreditNote => ({
  id: 'cn-1',
  studentAccountId: 'acc-1',
  studentId: 'st-1',
  schoolId: 's-1',
  amount: 5000,
  remainingAmount: 5000,
  currency: 'NPR',
  type: 'scholarship',
  description: 'Merit scholarship',
  appliedToInvoices: [],
  status: 'active',
  effectiveDate: '2026-11-01',
  expiryDate: null,
  approvedBy: 'u-1',
  createdAt: '2026-11-01T04:00:00.000Z',
  updatedAt: '2026-11-01T04:00:00.000Z',
  ...patch,
})
