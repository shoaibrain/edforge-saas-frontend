import type { Invoice } from '@edforge/types'

/** What the school charges for: a cancelled or draft invoice is not a charge. */
export const chargedInvoices = (invoices: readonly Invoice[]): Invoice[] => invoices.filter((i) => i.status !== 'cancelled' && i.status !== 'draft')

/** An invoice's charge net of credit notes and adjustments. */
export const chargeOf = (i: Invoice): number => Math.round(((i.grandTotal ?? 0) - (i.amountCredited ?? 0)) * 100) / 100
