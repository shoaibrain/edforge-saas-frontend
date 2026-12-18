import type { PaymentGateway } from '@edforge/types'

/** The online methods a school can connect, in the order families see them. */
export const ONLINE_METHODS = ['esewa', 'khalti', 'fonepay', 'connectips', 'stripe'] as const satisfies readonly PaymentGateway[]
export type OnlineMethod = (typeof ONLINE_METHODS)[number]

/** The keys each online method needs from the school's merchant account; secret ones are typed hidden. */
export const GATEWAY_KEYS: Record<OnlineMethod, ReadonlyArray<{ key: string; secret: boolean }>> = {
  esewa: [{ key: 'merchantCode', secret: false }, { key: 'secretKey', secret: true }],
  khalti: [{ key: 'publicKey', secret: false }, { key: 'secretKey', secret: true }],
  fonepay: [{ key: 'merchantCode', secret: false }, { key: 'secretKey', secret: true }],
  connectips: [{ key: 'merchantCode', secret: false }, { key: 'apiKey', secret: true }, { key: 'secretKey', secret: true }],
  stripe: [{ key: 'publicKey', secret: false }, { key: 'secretKey', secret: true }],
}

/**
 * The merchant ID a connected method shows ("Merchant 9801xxxx21"): its one
 * key that is not secret. The server masks every saved key as `****` today,
 * so this is empty until it sends that key unmasked.
 */
export function merchantOf(method: OnlineMethod, config: { credentials?: Record<string, string> } | null | undefined): string {
  const field = GATEWAY_KEYS[method].find((f) => !f.secret)
  const value = field ? (config?.credentials?.[field.key]?.trim() ?? '') : ''
  return /^\**$/.test(value) ? '' : value
}
