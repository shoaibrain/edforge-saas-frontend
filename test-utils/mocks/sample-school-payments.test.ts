// @vitest-environment node
// What the Payments screen is drawn on, and what each of its states changes.
import { billingAccountResponseSchema, ledgerAuditEntrySchema, paymentResponseSchema, refundRequestResponseSchema, type Payment } from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE, studentNamed } from '../fixtures/sample-school'
import { sampleSchoolHandlers } from './sample-school'
import { sampleScenarios } from './sample-school-scenarios'

const F = `/api/finance/schools/${SAMPLE.school.id}`
const TODAY = SAMPLE.now.date
const world = (state = 'default', persona = 'admin') => {
  const handlers = [...sampleScenarios[`finance-payments-payments:${state}`], ...sampleSchoolHandlers({ persona, drawn: true })]
  return async (path: string) => {
    const res = await getResponse(handlers, new Request(`http://localhost${path}`), { baseUrl: 'http://localhost' })
    if (!res) throw new Error(`The sample school does not answer ${path}`)
    return { status: res.status, ...(await res.json()) }
  }
}
const sum = (rows: Payment[]) => rows.reduce((n, p) => n + p.amount, 0)

describe('payments', () => {
  it('January: its payments sum from the rows held, and one was voided', async () => {
    const january = await world()(`${F}/payments/summary?from=2027-01-01&to=2027-01-31`)
    expect([january.voided, january.completed.count]).toEqual([{ count: 1, amount: 4500 }, 6])
  })
  it('February: 96 payments came to $251,620, and three were taken back, $7,050 in all', async () => {
    const ask = world()
    const month = await ask(`${F}/payments/summary?from=2027-02-01&to=2027-02-28`)
    expect([month.netCollected, month.completed.count + month.refunded.count]).toEqual([251620, 96])
    const inFebruary = (rows: Payment[]) => rows.filter((p) => p.createdAt.startsWith('2027-02'))
    const [voided, refunded] = [inFebruary((await ask(`${F}/payments?status=cancelled`)).items), inFebruary((await ask(`${F}/payments?status=refunded`)).items)]
    for (const p of [...voided, ...refunded]) paymentResponseSchema.parse(p)
    expect(voided.map((p: Payment) => [p.studentName, p.metadata.voidReason])).toEqual([['June Jordan', 'Wrong student chosen, taken again on the right one']])
    expect(refunded.map((p: Payment) => [p.studentName, p.refunds[0].reason])).toEqual([['Elijah Gordon', 'Enrollment fee paid twice'], ['Sophia Edwards', 'Paid for a field trip that was canceled']])
    expect(sum([...voided, ...refunded])).toBe(7050)
    expect([month.voided, month.refunded]).toEqual([{ count: 1, amount: 5100 }, { count: 2, amount: 1950 }])
  })
  it('$6,250 cash in the drawer today, $32,150 by other means', async () => {
    const { cashToday } = await world()(`${F}/dashboard/summary`)
    const { cash, ...rest } = cashToday.byMethod
    expect([cashToday.date, cash, Object.values(rest as Record<string, number>).reduce((n, v) => n + v, 0)]).toEqual([TODAY, 6250, 32150])
  })
  it('a list is the latest first, with no payment twice', async () => {
    const { items } = await world()(`${F}/payments?limit=100`)
    expect(items.map((p: Payment) => p.createdAt)).toEqual(items.map((p: Payment) => p.createdAt).sort().reverse())
    expect(new Set(items.map((p: Payment) => p.id)).size).toBe(items.length)
  })
  it('an Apple Pay payment is a card payment that names its wallet', async () => {
    const { items } = await world()(`${F}/payments`)
    const wallets = items.filter((p: Payment) => p.metadata.wallet)
    expect(wallets.length).toBeGreaterThan(0)
    for (const p of wallets) expect([p.gateway, p.metadata.wallet]).toEqual(['stripe', 'apple_pay'])
  })
  it('one refund waits; the two done were approved by the principal', async () => {
    const ask = world()
    for (const r of (await ask(`${F}/refunds`)).items) refundRequestResponseSchema.parse(r)
    expect((await ask(`${F}/refunds?status=pending_approval`)).items).toMatchObject([{ amount: 1140, reason: 'Bus fee paid twice', studentId: studentNamed('Blake Bennett').id }])
    expect((await ask(`${F}/refunds?status=completed`)).items.map((r: { approvedBy: string }) => r.approvedBy)).toEqual(Array(2).fill(SAMPLE.personas.find((p) => p.id === 'principal')!.userId))
  })
  it('the audit trail says who voided, and nothing about a refund', async () => {
    const ask = world()
    const trail = async (status: string) => (await ask(`${F}/audit?entityType=PAYMENT&entityId=${(await ask(`${F}/payments?status=${status}`)).items[0].id}`)).items
    expect(await trail('refunded')).toEqual([])
    const [entry] = await trail('cancelled')
    expect(ledgerAuditEntrySchema.parse(entry)).toMatchObject({ action: 'payment.voided', actorId: SAMPLE.personas.find((p) => p.id === 'accountant')!.userId, amount: 5100 })
  })
  it("two of today's receipts haven't gone to the parent, $13,050", async () => {
    const ask = world('unsent', 'accountant')
    const today: Payment[] = (await ask(`${F}/payments`)).items.filter((p: Payment) => p.paidAt!.startsWith(TODAY))
    const { items } = await ask(`${F}/billing-messages?kind=receipt&ids=${today.map((p) => p.id).join(',')}`)
    expect(items).toHaveLength(14)
    const unsent = new Set(items.filter((i: { state: string }) => i.state === 'not_sent').map((i: { id: string }) => i.id))
    expect([unsent.size, sum(today.filter((p) => unsent.has(p.id)))]).toEqual([2, 13050])
  })
  it('empty: nothing came in, and three families said they would pay today', async () => {
    const ask = world('empty')
    expect((await ask(`${F}/payments`)).items).toEqual([])
    expect(await ask(`${F}/payments/summary?from=${TODAY}&to=${TODAY}`)).toMatchObject({ netCollected: 0, totalCount: 0 })
    const accounts = (await ask(`${F}/student-accounts?hasOutstandingBalance=true`)).items
    for (const a of accounts) billingAccountResponseSchema.parse(a)
    expect(accounts.map((a: { studentName: string; promise: { amount: number; promisedDate: string } }) => [a.studentName, a.promise.amount, a.promise.promisedDate])).toEqual([['Chloe Greene', 5100, TODAY], ['Kyle Rivera', 4880, TODAY], ['Summer Porter', 4500, TODAY]])
    expect((await ask(`${F}/collection-notes?studentId=${accounts[0].studentId}`)).items).toMatchObject([{ kind: 'promise', text: 'answered the reminder: coming in today' }])
  })
  it("error: today's 14 answer, the earlier ones don't, and the ones taken back do", async () => {
    const ask = world('error')
    const first = await ask(`${F}/payments`)
    expect([first.items.length, first.hasMore]).toEqual([14, true])
    expect((await ask(`${F}/payments?cursor=${first.lastEvaluatedKey}`)).status).toBe(500)
    expect((await ask(`${F}/payments?status=cancelled`)).items).toHaveLength(2)
  })
  it('big: 77 payments today, 529 this month, 13 taken back for $31,800, 4 waiting', async () => {
    const ask = world('big')
    const today = await ask(`${F}/payments/summary?from=${TODAY}&to=${TODAY}`)
    const month = await ask(`${F}/payments/summary?from=2027-02-01&to=2027-02-28`)
    expect([today.netCollected, today.totalCount, month.netCollected, month.completed.count + month.refunded.count]).toEqual([211500, 77, 1385720, 529])
    expect([month.voided.count + month.refunded.count, month.voided.amount + month.refunded.amount]).toEqual([13, 31800])
    const { byMethod, total } = (await ask(`${F}/dashboard/summary`)).cashToday
    expect([byMethod.cash, total - byMethod.cash]).toEqual([34400, 177100])
    expect((await ask(`${F}/refunds?status=pending_approval`)).items).toHaveLength(4)
  })
})
