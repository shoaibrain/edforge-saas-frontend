/**
 * FIT-6, F-5 — Take a payment (money panel): methods are words, in the
 * counter's order; the wallets show only when the counter offers them
 * (PABSON), Fonepay QR picks `fonepay`, and a wallet asks for an optional
 * transaction id with a short "recorded only" hint. The amount fills itself
 * with what the ticked bills owe.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { manualMethodsFor, type ManualMethod } from '../../../../lib/finance'
import { MoneyPanel, type MoneyPanelProps } from '../MoneyPanel'

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}))

afterEach(cleanup)

const allocation = { paying: new Map(), applied: 0, change: 0, overpaid: false, toCollect: 0, leftAfter: 0, cleared: 0, partPaid: 0, byChild: new Map() }

function panel(over: Partial<MoneyPanelProps> = {}) {
  const props: MoneyPanelProps = {
    received: '',
    onReceived: vi.fn(),
    presets: [],
    onPreset: vi.fn(),
    nameOf: () => '',
    method: 'cash',
    onMethod: vi.fn(),
    reference: '',
    onReference: vi.fn(),
    paidDate: '2026-12-05',
    onPaidDate: vi.fn(),
    today: '2026-12-05',
    calendar: 'ad',
    calendarSystem: 'gregorian',
    notes: '',
    onNotes: vi.fn(),
    allocation,
    amount: 0,
    money: (n: number) => String(n),
    currency: 'NPR',
    ...over,
  } as MoneyPanelProps
  render(<MoneyPanel {...props} />)
  return props
}

const radios = () => screen.getAllByRole('radio').map((r) => r.textContent)

describe('MoneyPanel wallets (FIT-6)', () => {
  it('a non-PABSON counter shows cash, bank transfer and cheque only (unchanged)', () => {
    panel({ methods: manualMethodsFor('GENERIC') })
    expect(radios()).toEqual(['words.method.cash', 'words.method.bank', 'words.method.cheque'])
  })

  it('a PABSON counter offers the QR and wallets after cash, then the bank; Fonepay QR picks `fonepay`', () => {
    const props = panel({ methods: manualMethodsFor('PABSON') })
    expect(radios()).toEqual([
      'words.method.cash',
      'words.method.fonepay',
      'words.method.esewa',
      'words.method.khalti',
      'words.method.bank',
      'words.method.connectips',
      'words.method.cheque',
    ])
    fireEvent.click(screen.getByRole('radio', { name: 'words.method.fonepay' }))
    expect(props.onMethod).toHaveBeenCalledWith<[ManualMethod]>('fonepay')
  })

  it('a wallet asks for an optional transaction id, described by the recorded-only hint', () => {
    panel({ methods: manualMethodsFor('PABSON'), method: 'khalti' })
    const input = screen.getByLabelText(/takePayment\.money\.walletReference/)
    expect(input.getAttribute('aria-describedby')).toBe('take-payment-wallet-hint')
    expect(screen.getByText('takePayment.money.walletHint')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'words.method.khalti' }).getAttribute('aria-checked')).toBe('true')
  })

  it('shows what the ticked bills owe until the money is typed, and what stays on the account', () => {
    panel({ amount: 6300, allocation: { ...allocation, toCollect: 8500, applied: 6300, leftAfter: 2200 } })
    expect(screen.getByLabelText('takePayment.money.amount')).toHaveValue('6300')
    expect(screen.getByText('takePayment.counter.stays')).toBeInTheDocument()
  })

  it('says a cheque waits to clear when cheques are on', () => {
    panel({ methods: manualMethodsFor('GENERIC'), method: 'cheque', chequeClears: true })
    expect(screen.getByText('takePayment.counter.chequePending')).toBeInTheDocument()
  })
})


