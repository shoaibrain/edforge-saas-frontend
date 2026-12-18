/**
 * The receipt crash on the parity harness: GET /finance/payments/:id had no
 * handler, so the shell catch-all answered `200 {}`, a Payment with no
 * `status`, and the receipt route read it as a payment in an unknown state.
 * The records fixture answers the review world's records by id, schema-whole,
 * and leaves every other id to the layers under it.
 */
import { describe, expect, it } from 'vitest'
import type { Page, Route } from '@playwright/test'
import { paymentResponseSchema } from '@aibrains/shared-types'
import { reviewWorld } from '../../test-utils/fixtures/finance-review'
import { mockFinanceRecords } from './finance-records'

type Handler = (route: Route) => unknown

async function routes() {
  const table: Array<[(url: URL) => boolean, Handler]> = []
  await mockFinanceRecords({ route: async (m: (url: URL) => boolean, h: Handler) => void table.push([m, h]) } as unknown as Page)
  return async (path: string, method = 'GET') => {
    const url = new URL(`http://localhost${path}`)
    for (const [match, handler] of [...table].reverse()) {
      if (!match(url)) continue
      let out: { body?: unknown; fellBack?: boolean } = {}
      await handler({
        request: () => ({ url: () => url.toString(), method: () => method }),
        fulfill: async (r: { body: string }) => void (out = { body: JSON.parse(r.body) }),
        fallback: async () => void (out = { fellBack: true }),
      } as unknown as Route)
      if (!out.fellBack) return out.body
    }
    return undefined
  }
}

describe('the finance records fixture', () => {
  const REVIEW_PAYMENT = '00000007-0000-4000-8000-000000000002'

  it('answers the review payment as a whole Payment, status included', async () => {
    const get = await routes()
    const body = (await get(`/api/finance/payments/${REVIEW_PAYMENT}`)) as { status?: string }
    expect(body?.status).toBeTruthy()
    expect(paymentResponseSchema.safeParse(body).success).toBe(true)
  })

  it('answers its receipt', async () => {
    const get = await routes()
    const body = (await get(`/api/finance/payments/${REVIEW_PAYMENT}/receipt`)) as { paymentId?: string }
    expect(body?.paymentId).toBe(REVIEW_PAYMENT)
  })

  it('answers a review invoice and student account by id', async () => {
    const w = reviewWorld()
    const get = await routes()
    expect(((await get(`/api/finance/schools/s/invoices/${w.invoices[0].id}`)) as { id: string }).id).toBe(w.invoices[0].id)
    expect(await get(`/api/finance/schools/s/student-accounts/${w.accounts[0].studentId}`)).toBeTruthy()
  })

  it('leaves unknown ids and writes to the layers under it', async () => {
    const get = await routes()
    expect(await get('/api/finance/payments/not-a-review-id')).toBeUndefined()
    expect(await get(`/api/finance/payments/${REVIEW_PAYMENT}`, 'POST')).toBeUndefined()
    expect(await get('/api/finance/schools/s/invoices')).toBeUndefined()
  })
})
