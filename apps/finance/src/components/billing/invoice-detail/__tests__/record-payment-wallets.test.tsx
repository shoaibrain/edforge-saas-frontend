/**
 * FIT-6 — Record Payment on a PABSON school also records eSewa, Khalti,
 * FonePay QR and ConnectIPS: recorded only (no wallet API), the optional
 * transaction id sent as `referenceNumber`. The wire value for FonePay QR is
 * `fonepay`. Other schools keep cash, bank transfer and cheque only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Invoice, Payment, RecordManualPaymentDto } from '@edforge/types'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'

const recordedDtos: RecordManualPaymentDto[] = []
const mutateAsync = vi.fn(async (dto: RecordManualPaymentDto): Promise<Payment> => {
  recordedDtos.push(dto)
  return { id: 'pay-1', receiptNumber: 'RCP-0001', gateway: dto.gateway, amount: dto.amount } as Payment
})

vi.mock('@edforge/finance-services', () => ({
  useRecordManualPayment: () => ({ mutateAsync, isPending: false }),
  useRereadInvoice: () => vi.fn(),
  useInvoicePayments: () => ({ data: [] }),
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', enableDualDateDisplay: false }),
}))
vi.mock('../../../../hooks/useCurrentUserName', () => ({ useCurrentUserName: () => null }))

import { RecordPaymentDrawer } from '../RecordPaymentDrawer'

const invoice = { id: 'inv-1', invoiceNumber: 'INV-0001', studentName: 'Test Student', currency: 'NPR', amountDue: 5000 } as Invoice

const methodNames = () => screen.getAllByRole('radio').map((r) => r.textContent)
const recordButton = () =>
  screen.getAllByRole('button').find((b) => /^recordPayment\.drawer\.recordAmount/.test(b.textContent ?? '')) as HTMLButtonElement

function setArchetype(archetype: string | null) {
  broadcastSchoolChange('school-1', 'active', undefined, 'tenant-1', archetype)
}

beforeEach(() => {
  recordedDtos.length = 0
  mutateAsync.mockClear()
})
afterEach(() => {
  cleanup()
  resetSchoolContext()
})

describe('Record Payment: record-only Nepal wallets (FIT-6)', () => {
  it('a GENERIC school is offered cash, card, bank transfer and cheque only', async () => {
    setArchetype('GENERIC')
    render(<RecordPaymentDrawer open onClose={vi.fn()} invoice={invoice} schoolId="school-1" />)
    expect(methodNames()).toEqual(['words.method.cash', 'words.method.card', 'words.method.bank', 'words.method.cheque'])
    await act(async () => {})
  })

  it('an unknown archetype is offered no wallets', async () => {
    setArchetype(null)
    render(<RecordPaymentDrawer open onClose={vi.fn()} invoice={invoice} schoolId="school-1" />)
    expect(methodNames()).not.toContain('words.method.fonepay')
    await act(async () => {})
  })

  it('a PABSON school also gets eSewa, Khalti, FonePay QR and ConnectIPS', async () => {
    setArchetype('PABSON')
    render(<RecordPaymentDrawer open onClose={vi.fn()} invoice={invoice} schoolId="school-1" />)
    expect(methodNames()).toEqual([
      'words.method.cash',
      'words.method.card',
      'words.method.bank',
      'words.method.cheque',
      'words.method.esewa',
      'words.method.khalti',
      'words.method.fonepay',
      'words.method.connectips',
    ])
    await act(async () => {})
  })

  it('FonePay QR goes on the wire as `fonepay`, the transaction id as referenceNumber', async () => {
    setArchetype('PABSON')
    render(<RecordPaymentDrawer open onClose={vi.fn()} invoice={invoice} schoolId="school-1" />)
    fireEvent.click(screen.getByRole('radio', { name: 'words.method.fonepay' }))
    expect(screen.getByText('recordPayment.drawer.walletHint')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('recordPayment.drawer.walletReferenceLabel'), { target: { value: 'FP-12345' } })
    await act(async () => {
      fireEvent.click(recordButton())
    })
    expect(recordedDtos).toHaveLength(1)
    expect(recordedDtos[0]!.gateway).toBe('fonepay')
    expect(recordedDtos[0]!.referenceNumber).toBe('FP-12345')
  })

  it('a wallet records without a transaction id (it is optional)', async () => {
    setArchetype('PABSON')
    render(<RecordPaymentDrawer open onClose={vi.fn()} invoice={invoice} schoolId="school-1" />)
    fireEvent.click(screen.getByRole('radio', { name: 'words.method.esewa' }))
    await act(async () => {
      fireEvent.click(recordButton())
    })
    expect(recordedDtos).toHaveLength(1)
    expect(recordedDtos[0]!.gateway).toBe('esewa')
    expect(recordedDtos[0]!.referenceNumber).toBeUndefined()
  })
})
