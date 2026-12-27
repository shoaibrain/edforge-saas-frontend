/**
 * S13-11 (#952): finance dialogs are the shared Modal with presentation="auto":
 * a bottom sheet on a phone, the centred dialog from 768 px.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('finance dialogs, presentation="auto"', () => {
  it('every finance Modal asks for auto', () => {
    const root = resolve(__dirname, '../../../..')
    for (const f of [
      'components/billing/repeats/CancelCopiesDialog.tsx',
      'components/billing/bill/BillNotices.tsx',
      'components/billing/bill/BillDialogs.tsx',
      'components/billing/bill/BillStudentsPage.tsx',
      'components/billing/invoices-month/useInvoiceActions.tsx',
      'components/billing/invoices-month/CancelOldDraftsDialog.tsx',
      'components/billing/audit/AuditExportDialog.tsx',
    ]) {
      const opens = readFileSync(resolve(root, f), 'utf8').match(/<Modal\b[^>]*?>/gs) ?? []
      expect(opens.length, f).toBeGreaterThan(0)
      for (const tag of opens) expect(tag, f).toContain('presentation="auto"')
    }
  })
})
