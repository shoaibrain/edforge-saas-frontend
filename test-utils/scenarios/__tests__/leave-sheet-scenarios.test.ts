// Record leave and Decide a request on the sample school: what is recorded is kept until it is taken back, and an answer follows the server's rules.
import { leaveListResponseSchema, leaveRequestResponseSchema } from '@aibrains/shared-types'
import { getResponse, type RequestHandler } from 'msw'
import { describe, expect, it } from 'vitest'
import { reviewScenario } from '../../../e2e/fixtures/review-school'
import { SAMPLE, staffNamed } from '../../fixtures/sample-school'

const url = (name: string) => `http://localhost/api/staff/${staffNamed(name).id}/leave`
const call = async (handlers: RequestHandler[], at: string, method = 'GET', body?: object) =>
  (await getResponse(handlers, new Request(at, { method, ...(body && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }) }), { baseUrl: 'http://localhost' }))!
const list = async (handlers: RequestHandler[], at: string) => leaveListResponseSchema.parse(await (await call(handlers, at)).json()).items

describe('Record leave on the sample school', () => {
  const PAUL = url('Paul Rivera')
  const SICK = { leaveType: 'sick', startDate: SAMPLE.now.date, endDate: SAMPLE.now.date, durationType: 'full_day' }
  const scenario = (state: string) => reviewScenario(`people-leave-record-leave:${state}`)!

  it('keeps what is recorded and approved, until it is taken back', async () => {
    const handlers = scenario('saved')
    const made = leaveRequestResponseSchema.parse(await (await call(handlers, PAUL, 'POST', SICK)).json())
    expect(made).toMatchObject({ staffName: 'Paul Rivera', status: 'pending', totalDays: 1 })
    await call(handlers, `${PAUL}/${made.leaveId}/approve`, 'PATCH', {})
    expect((await list(handlers, PAUL)).map((l) => l.status)).toEqual(['approved'])
    await call(handlers, `${PAUL}/${made.leaveId}/cancel`, 'PATCH', { cancellationReason: 'x' })
    expect(await list(handlers, PAUL)).toEqual([])
  })

  it('fails when the state is a failed save, and knows no other state', async () => {
    expect((await call(scenario('save-error'), PAUL, 'POST', SICK)).status).toBe(500)
    expect(reviewScenario('people-leave-record-leave:nope')).toBeUndefined()
  })
})

describe('Decide a request on the sample school', () => {
  const ANGELINA = url('Angelina Turner')
  const scenario = (state: string) => reviewScenario(`people-leave-decide-leave:${state}`)!

  it('says why she asks and the three days she has had', async () => {
    const [ask, ...had] = await list(scenario('default'), ANGELINA)
    expect(ask).toMatchObject({ status: 'pending', reason: 'My sister’s wedding in Boulder. I travel on Friday morning.' })
    expect(had.map((l) => [l.startDate, l.endDate, l.status])).toEqual([['2026-12-10', '2026-12-10', 'approved'], ['2027-01-14', '2027-01-15', 'approved']])
  })

  it('refuses to turn it down without a reason, as the server does', async () => {
    const reject = async (state: string, body: object) => {
      const handlers = scenario(state)
      const [ask] = await list(handlers, ANGELINA)
      return (await call(handlers, `${ANGELINA}/${ask!.leaveId}/reject`, 'PATCH', body)).status
    }
    expect(await reject('turned-down', {})).toBe(400)
    expect(await reject('turned-down', { rejectionReason: '' })).toBe(400)
    expect(await reject('turned-down', { rejectionReason: 'Exams' })).toBe(200)
    expect(await reject('save-error', { rejectionReason: 'Exams' })).toBe(500)
  })

  it('has no undone state: an answered request can’t be reopened', () => {
    expect(reviewScenario('people-leave-decide-leave:undone')).toBeUndefined()
  })
})
