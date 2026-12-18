/**
 * MSW scenarios for the Cheques page (#1505, design `pending-cheques-cheques`),
 * keyed `<screen id>:<state>`. Kept beside the Finance scenarios, not in the
 * locked-manifest index, because the screen is in the pending manifest.
 *
 * A cheque world turns recent completed payments of different students into
 * cheques, so every figure still agrees with the invoices and accounts. The
 * clearance endpoint answers as the backend does: a settled cheque is never
 * settled again (409 CHEQUE_ALREADY_SETTLED) and a bounce needs a reason.
 */
import { delay, http, HttpResponse, type RequestHandler } from 'msw'
import type { Payment } from '@aibrains/shared-types'
import { REVIEW_TODAY, reviewWorld, type ReviewWorld } from '../fixtures/finance-review'
import { financeHandlers } from './finance'

const fin = '/api/finance/schools/:schoolId'
const SCREEN = 'pending-cheques-cheques'

const BANKS = ['Nabil Bank', 'NIC Asia Bank', 'Global IME Bank', 'Himalayan Bank', 'Everest Bank', 'Prabhu Bank']

/** A paid time `days` before the review day, at the counter's morning hour. */
const daysAgo = (days: number, hour = 10) => {
  const at = new Date(Date.parse(`${REVIEW_TODAY}T${String(hour).padStart(2, '0')}:15:00+05:45`) - days * 86_400_000)
  return at.toISOString()
}

export interface ChequeSpec {
  days: number
  clearance: 'pending' | 'cleared' | 'bounced'
  /** For a settled cheque: how many days ago the bank answered. */
  settledDays?: number
  bounceReason?: string
}

/** Turns one recent completed payment per student into a cheque for each spec, oldest spec first. */
export function withCheques(w: ReviewWorld, specs: readonly ChequeSpec[]): ReviewWorld {
  const seen = new Set<string>()
  const picks: number[] = []
  w.payments.forEach((p, i) => {
    if (picks.length >= specs.length || p.status !== 'completed' || !p.studentId || seen.has(p.studentId) || !p.payerName) return
    seen.add(p.studentId)
    picks.push(i)
  })
  const payments = [...w.payments]
  picks.forEach((index, n) => {
    const spec = specs[n]
    const p = payments[index]
    const settled = spec.clearance !== 'pending'
    payments[index] = {
      ...p,
      gateway: 'cheque',
      gatewayTransactionId: `${BANKS[n % BANKS.length]} ${String(100000 + ((n * 7919) % 899999)).slice(0, 6)}`,
      paidAt: daysAgo(spec.days),
      createdAt: daysAgo(spec.days),
      clearance: spec.clearance,
      ...(settled ? { clearanceAt: daysAgo(spec.settledDays ?? 0, 11), clearanceBy: '00000009-0000-4000-8000-000000000001' } : {}),
      ...(spec.clearance === 'bounced' ? { status: 'cancelled' as const, bounceReason: spec.bounceReason ?? 'Not enough money in the account' } : {}),
    } as Payment
  })
  return { ...w, payments }
}

/** Four at the bank (the oldest past the usual 2 days) and two cleared this week. */
export const chequeDefault = () =>
  withCheques(reviewWorld(), [
    { days: 4, clearance: 'pending' },
    { days: 2, clearance: 'pending' },
    { days: 1, clearance: 'pending' },
    { days: 0, clearance: 'pending' },
    { days: 3, clearance: 'cleared', settledDays: 1 },
    { days: 5, clearance: 'cleared', settledDays: 3 },
  ])

const chequeBounced = () =>
  withCheques(reviewWorld(), [
    { days: 4, clearance: 'pending' },
    { days: 1, clearance: 'pending' },
    { days: 0, clearance: 'pending' },
    { days: 2, clearance: 'bounced', settledDays: 0 },
    { days: 3, clearance: 'cleared', settledDays: 1 },
  ])

const chequeEmpty = () => withCheques(reviewWorld(), [{ days: 6, clearance: 'cleared', settledDays: 2 }])

const chequeBig = () =>
  withCheques(
    reviewWorld(),
    Array.from({ length: 46 }, (_, i): ChequeSpec => ({ days: i < 9 ? 3 + (i % 4) : i < 21 ? 2 : i % 2, clearance: 'pending' })),
  )

/** The clearance endpoint, settling the world's own payment. */
export function clearanceHandler(w: ReviewWorld): RequestHandler {
  return http.post(`${fin}/payments/:paymentId/clearance`, async ({ params, request }) => {
    const body = (await request.json()) as { outcome?: 'cleared' | 'bounced'; reason?: string }
    const at = w.payments.findIndex((p) => p.id === params.paymentId)
    const p = w.payments[at]
    if (!p) return HttpResponse.json({ statusCode: 404, errorCode: 'NOT_FOUND', message: 'Payment not found' }, { status: 404 })
    if (p.clearance !== 'pending') return HttpResponse.json({ statusCode: 409, errorCode: 'CONFLICT', code: 'CHEQUE_ALREADY_SETTLED', message: 'This cheque is already settled' }, { status: 409 })
    if (body.outcome === 'bounced' && !body.reason?.trim()) return HttpResponse.json({ statusCode: 400, errorCode: 'BAD_REQUEST', message: 'A bounced cheque needs a reason' }, { status: 400 })
    const settled: Payment = {
      ...p,
      clearance: body.outcome === 'bounced' ? 'bounced' : 'cleared',
      clearanceAt: `${REVIEW_TODAY}T10:52:00+05:45`,
      clearanceBy: '00000009-0000-4000-8000-000000000001',
      ...(body.outcome === 'bounced' ? { status: 'cancelled' as const, bounceReason: body.reason!.trim() } : {}),
    }
    w.payments[at] = settled
    return HttpResponse.json(settled)
  })
}

/** Every Finance read of the world, with the clearance endpoint in front. */
export function chequeHandlers(w: ReviewWorld): RequestHandler[] {
  return [clearanceHandler(w), ...financeHandlers(w)]
}

/** The cheque list read alone misbehaves; settings and the rest of Finance answer. */
const chequeRead = (resolver: () => Response | Promise<Response>) => (w: ReviewWorld): RequestHandler[] => [
  http.get(`${fin}/payments`, ({ request }) => (new URL(request.url).searchParams.get('gateway') === 'cheque' ? resolver() : undefined)),
  ...chequeHandlers(w),
]
const hangs = chequeRead(async () => {
  await delay('infinite')
  return HttpResponse.json({})
})
const fails = chequeRead(() => HttpResponse.json({ statusCode: 500, errorCode: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Try again in a minute.', requestId: 'req-review-0003', path: '/api/finance' }, { status: 500 }))
const drops = chequeRead(() => HttpResponse.error())

export const chequeScenarios: Record<string, () => RequestHandler[]> = {
  [`${SCREEN}:default`]: () => chequeHandlers(chequeDefault()),
  [`${SCREEN}:clear`]: () => chequeHandlers(chequeDefault()),
  [`${SCREEN}:bounce`]: () => chequeHandlers(chequeDefault()),
  [`${SCREEN}:bounced`]: () => chequeHandlers(chequeBounced()),
  [`${SCREEN}:empty`]: () => chequeHandlers(chequeEmpty()),
  [`${SCREEN}:loading`]: () => hangs(chequeDefault()),
  [`${SCREEN}:error`]: () => fails(chequeDefault()),
  [`${SCREEN}:offline`]: () => drops(chequeDefault()),
  [`${SCREEN}:big`]: () => chequeHandlers(chequeBig()),
}
