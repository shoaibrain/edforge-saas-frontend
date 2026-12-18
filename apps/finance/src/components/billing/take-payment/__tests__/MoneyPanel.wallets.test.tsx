/**
 * FIT-6 — Take a payment (desktop money panel): the wallets show only when
 * the counter offers them (PABSON), FonePay QR picks `fonepay`, and a wallet
 * asks for an optional transaction id with a short "recorded only" hint.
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
    ticked: 0,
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
    children: [],
    plan: { kind: 'none' },
    blocked: null,
    busy: false,
    onRecord: vi.fn(),
    amount: 0,
    lang: 'en',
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
    expect(radios()).toEqual(['paymentsMonth.methods.cash', 'paymentsMonth.methods.bank_transfer', 'paymentsMonth.methods.cheque'])
    expect(screen.queryByRole('group', { name: 'takePayment.money.wallets' })).toBeNull()
  })

  it('a PABSON counter adds eSewa, Khalti, FonePay QR and ConnectIPS; FonePay QR picks `fonepay`', () => {
    const props = panel({ methods: manualMethodsFor('PABSON') })
    expect(radios()).toEqual([
      'paymentsMonth.methods.cash',
      'paymentsMonth.methods.bank_transfer',
      'paymentsMonth.methods.cheque',
      'gateway.esewa',
      'gateway.khalti',
      'gateway.fonepay',
      'gateway.connectips',
    ])
    fireEvent.click(screen.getByRole('radio', { name: 'gateway.fonepay' }))
    expect(props.onMethod).toHaveBeenCalledWith<[ManualMethod]>('fonepay')
  })

  it('a wallet asks for an optional transaction id, described by the recorded-only hint', () => {
    panel({ methods: manualMethodsFor('PABSON'), method: 'khalti' })
    const input = screen.getByLabelText(/takePayment\.money\.walletReference/)
    expect(input.getAttribute('aria-describedby')).toBe('take-payment-wallet-hint')
    expect(screen.getByText('takePayment.money.walletHint')).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'gateway.khalti' }).getAttribute('aria-checked')).toBe('true')
  })
})

describe('MoneyPanel record bar (S13-17)', () => {
  it('keeps Record in a sticky save bar at the foot of the panel, with the amount in words', () => {
    const props = panel({ allocation: { ...allocation, applied: 1500 } })
    const record = screen.getByRole('button', { name: 'takePayment.money.record' })
    const bar = record.closest('[data-save-bar]')
    expect(bar).not.toBeNull()
    expect(bar?.className).toContain('ef-glass')
    // The panel itself no longer clips, so the bar can stick while the page scrolls.
    expect(screen.getByRole('region', { name: 'takePayment.money.label' }).className).not.toContain('overflow-hidden')
    expect(bar).toHaveTextContent(/fifteen hundred|one thousand five hundred/i)
    fireEvent.click(record)
    expect(props.onRecord).toHaveBeenCalledTimes(1)
  })

  it('says what is missing on the button until the payment can be recorded', () => {
    panel({ blocked: 'Pick who to bill' })
    expect(screen.getByRole('button', { name: 'Pick who to bill' }).closest('[data-save-bar]')).not.toBeNull()
  })

  it('a blocked button is muted and described by the reason; a ready one is neither (R9)', () => {
    panel({ blocked: 'Pick who to bill' })
    const blocked = screen.getByRole('button', { name: 'Pick who to bill' })
    expect(blocked).toHaveAccessibleDescription('Pick who to bill')
    expect(blocked.className).toContain('bg-[rgb(var(--background-tertiary))]')
    cleanup()
    panel()
    const ready = screen.getByRole('button', { name: 'takePayment.money.record' })
    expect(ready).not.toHaveAttribute('aria-describedby')
    expect(ready.className).not.toContain('bg-[rgb(var(--background-tertiary))]')
  })
})
