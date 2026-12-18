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
