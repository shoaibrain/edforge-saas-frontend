/**
 * FIT-6 — the methods a cashier records by hand. Cash, card, bank transfer
 * and cheque everywhere; on PABSON schools also the Nepal wallets (eSewa, Khalti,
 * FonePay QR, ConnectIPS), recorded after the money arrived. Nothing calls a
 * wallet: the wallet's transaction id, when typed, goes as `referenceNumber`.
 *
 * Wire values are the backend's `manualPaymentGatewayEnum` exactly
 * (`fonepay`, never `fonepay_qr`).
 */
import type { ManualPaymentGateway } from '@aibrains/shared-types'
import { paymentMethod } from './payments'

export type ManualMethod = ManualPaymentGateway

const OFFLINE_METHODS = ['cash', 'card', 'bank_transfer', 'cheque'] as const satisfies readonly ManualMethod[]
export const WALLET_METHODS = ['esewa', 'khalti', 'fonepay', 'connectips'] as const satisfies readonly ManualMethod[]

export type WalletMethod = (typeof WALLET_METHODS)[number]

/** The methods the counter offers: the wallets only on PABSON schools. */
export function manualMethodsFor(archetype: string | null | undefined): readonly ManualMethod[] {
  return archetype === 'PABSON' ? [...OFFLINE_METHODS, ...WALLET_METHODS] : OFFLINE_METHODS
}

export function isWalletMethod(method: string | null | undefined): method is WalletMethod {
  return (WALLET_METHODS as readonly string[]).includes(method ?? '')
}

export function isManualMethod(method: unknown): method is ManualMethod {
  return typeof method === 'string' && ((OFFLINE_METHODS as readonly string[]).includes(method) || isWalletMethod(method))
}

/** A bank transfer or cheque needs its reference; a wallet's transaction id is optional. */
export function referenceRequired(method: ManualMethod): boolean {
  return method === 'bank_transfer' || method === 'cheque'
}

type T = (key: string, options?: Record<string, unknown>) => string

/** The method's name: a wallet by its own name (`gateway.*`), the rest as Payments names them. */
export function manualMethodLabel(t: T, method: ManualMethod): string {
  if (method === 'card') return t('words.method.card')
  return isWalletMethod(method) ? t(`gateway.${method}`) : t(`paymentsMonth.methods.${method}`)
}

/** The method inside a sentence ("Record Rs 500 by cash"): brand names keep their capitals. */
export function manualMethodWord(t: T, method: ManualMethod): string {
  const label = manualMethodLabel(t, method)
  return isWalletMethod(method) ? label : label.toLowerCase()
}

/**
 * A recorded payment's method on a list row: a wallet by its own name
 * (eSewa, FonePay QR, …), everything else by its Payments group
 * (Cash, Bank transfer, Cheque, Online).
 */
export function paymentMethodLabel(t: T, gateway: string): string {
  const g = gateway.toLowerCase()
  if (g === 'card') return t('words.method.card')
  return isWalletMethod(g) ? t(`gateway.${g}`) : t(`paymentsMonth.methods.${paymentMethod(gateway)}`)
}
