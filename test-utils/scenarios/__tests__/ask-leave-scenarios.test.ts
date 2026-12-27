// Ask for leave on the sample school: the published shapes, the drawn days, and a request that is kept until it is taken back.
import { leaveListResponseSchema, leaveRequestResponseSchema } from '@aibrains/shared-types'
import { getResponse, type RequestHandler } from 'msw'
import { describe, expect, it } from 'vitest'
import { reviewScenario } from '../../../e2e/fixtures/review-school'
import { sessionPersona } from '../../fixtures/sample-school'

const STAFF = sessionPersona('teacher').persona.staffId!
const URL_ = `http://localhost/api/staff/${STAFF}/leave`
const scenario = (state: string) => reviewScenario(`people-leave-ask-for-leave:${state}`)!
const call = async (handlers: RequestHandler[], method = 'GET', body?: object, path = '') =>
  (await getResponse(handlers, new Request(URL_ + path, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) }), { baseUrl: 'http://localhost' }))!
const list = async (handlers: RequestHandler[]) => leaveListResponseSchema.parse(await (await call(handlers)).json()).items
const ASK = { leaveType: 'personal', startDate: '2027-02-18', endDate: '2027-02-18', durationType: 'full_day' }

describe('Ask for leave on the sample school', () => {
  it('starts with seven days taken and three approved, and nothing waiting', async () => {
    const items = await list(scenario('default'))
    expect(items.map((l) => [l.startDate, l.totalDays, l.status])).toEqual([['2026-12-14', 4, 'approved'], ['2027-02-02', 3, 'approved'], ['2027-03-23', 3, 'approved']])
  })

  it('keeps a request, and lets it be taken back', async () => {
    const handlers = scenario('sent')
    const sent = await call(handlers, 'POST', ASK)
    expect(sent.status).toBe(201)
    const asked = leaveRequestResponseSchema.parse(await sent.json())
    expect(asked).toMatchObject({ status: 'pending', totalDays: 1 })
    expect(await list(handlers)).toHaveLength(4)
    expect(await list(scenario('sent'))).toHaveLength(3)
    expect((await call(handlers, 'PATCH', { cancellationReason: 'x' }, `/${asked.leaveId}/cancel`)).status).toBe(200)
    expect(await list(handlers)).toHaveLength(3)
  })

  it('refuses a request the server would refuse, and fails when the state is a failed save', async () => {
    expect((await call(scenario('sent'), 'POST', { ...ASK, endDate: '2027-02-01' })).status).toBe(400)
    expect((await call(scenario('save-error'), 'POST', ASK)).status).toBe(500)
    expect(reviewScenario('people-leave-ask-for-leave:nope')).toBeUndefined()
  })
})
