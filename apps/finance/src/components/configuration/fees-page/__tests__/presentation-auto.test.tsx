/**
 * S13-11 (#952): finance dialogs are the shared Modal with presentation="auto":
 * a bottom sheet on a phone, the centred dialog from 768 px.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resetViewport, setDesktop, setPhone } from '../../../../../../../test-utils/phone'
import type { CatalogEntry } from '../../../../lib/finance'

vi.mock('@edforge/i18n', async (orig) => ({ ...(await orig<object>()), useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))
vi.mock('@edforge/finance-services', () => ({
  useUpdateFeeStructure: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteFeeStructure: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

import { FeeActionDialog } from '../FeeActionDialog'

const row = { fee: { id: 'f1', name: 'Tuition', isActive: true }, members: [{ id: 'f1', isActive: true }], usage: null } as unknown as CatalogEntry
const open = () => render(<FeeActionDialog row={row} action="delete" schoolId="s" money={String} onClose={vi.fn()} onDone={vi.fn()} />)

afterEach(() => resetViewport())

describe('finance dialogs, presentation="auto"', () => {
  it('Delete fee is a sheet on a phone and the centred dialog on a desktop', async () => {
    setPhone()
    const { unmount } = open()
    expect(document.querySelector('[data-sheet]')).not.toBeNull()
    unmount()
    setDesktop({ width: 1280, height: 800 })
    open()
    expect(document.querySelector('[data-sheet]')).toBeNull()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await act(async () => {})
  })

  it('every finance Modal asks for auto', () => {
    const root = resolve(__dirname, '../../../..')
    for (const f of [
      'components/configuration/fees-page/FeeActionDialog.tsx',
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
