/**
 * FIT-6 — the counter's methods: the Nepal wallets only on PABSON schools,
 * with the backend's `manualPaymentGatewayEnum` wire values exactly.
 */
import { describe, expect, it } from 'vitest'
import { manualPaymentGatewayEnum } from '@aibrains/shared-types'
import {
  isWalletMethod,
  manualMethodLabel,
  manualMethodsFor,
  manualMethodWord,
  paymentMethodLabel,
  referenceRequired,
  WALLET_METHODS,
} from '../manual-methods'

const t = (key: string) => ({ 'gateway.fonepay': 'FonePay QR', 'gateway.esewa': 'eSewa', 'paymentsMonth.methods.cash': 'Cash', 'paymentsMonth.methods.online': 'Online' })[key] ?? key

describe('manual methods (FIT-6)', () => {
  it('PABSON schools get the four wallets; other or unknown archetypes do not', () => {
    expect(manualMethodsFor('PABSON')).toEqual(['cash', 'bank_transfer', 'cheque', 'esewa', 'khalti', 'fonepay', 'connectips'])
    expect(manualMethodsFor('GENERIC')).toEqual(['cash', 'bank_transfer', 'cheque'])
    expect(manualMethodsFor(null)).toEqual(['cash', 'bank_transfer', 'cheque'])
  })

  it('card is offered only where the server takes it', () => {
    expect(manualMethodsFor('GENERIC', true)).toEqual(['cash', 'card', 'bank_transfer', 'cheque'])
    expect(manualMethodsFor('PABSON', true).slice(0, 2)).toEqual(['cash', 'card'])
  })

  it('every value is one the backend accepts; FonePay QR is `fonepay`, never `fonepay_qr`', () => {
    for (const m of manualMethodsFor('PABSON')) expect(manualPaymentGatewayEnum.safeParse(m).success).toBe(true)
    expect(WALLET_METHODS).toContain('fonepay')
    expect(WALLET_METHODS as readonly string[]).not.toContain('fonepay_qr')
  })

  it('a bank transfer or cheque needs its reference; a wallet transaction id is optional', () => {
    expect(referenceRequired('bank_transfer')).toBe(true)
    expect(referenceRequired('cheque')).toBe(true)
    expect(referenceRequired('cash')).toBe(false)
    for (const w of WALLET_METHODS) expect(referenceRequired(w)).toBe(false)
  })

  it('labels a wallet by its own name and keeps its capitals inside a sentence', () => {
    expect(manualMethodLabel(t, 'fonepay')).toBe('FonePay QR')
    expect(manualMethodWord(t, 'esewa')).toBe('eSewa')
    expect(manualMethodWord(t, 'cash')).toBe('cash')
  })

  it('a list row names a recorded wallet; other gateways keep their Payments group', () => {
    expect(paymentMethodLabel(t, 'fonepay')).toBe('FonePay QR')
    expect(paymentMethodLabel(t, 'eSewa')).toBe('eSewa')
    expect(paymentMethodLabel(t, 'cash')).toBe('Cash')
    expect(paymentMethodLabel(t, 'stripe')).toBe('Online')
    expect(isWalletMethod('stripe')).toBe(false)
  })
})
