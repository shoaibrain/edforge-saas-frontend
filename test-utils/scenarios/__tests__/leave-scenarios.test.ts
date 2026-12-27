// Leave's states on the sample school, in the published shape and with the approved frame's figures.
import { schoolLeaveListResponseSchema } from '@aibrains/shared-types'
import { getResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { SAMPLE } from '../../fixtures/sample-school'
import { leaveScenarios } from '../leave'

async function read(state: string, from: string, to: string) {
  const res = await getResponse(leaveScenarios[`people-leave-leave:${state}`]!, new Request(`http://localhost/api/schools/${SAMPLE.school.id}/leave?from=${from}&to=${to}`), { baseUrl: 'http://localhost' })
  return schoolLeaveListResponseSchema.parse(await res!.json()).items
}
const on = (items: Awaited<ReturnType<typeof read>>, day: string, status: string) => items.filter((l) => l.status === status && l.startDate <= day && l.endDate >= day).length

describe('Leave on the sample school', () => {
  it('many waiting: fourteen ask, and each day has the drawn counts', async () => {
    const items = await read('big', '2027-02-01', '2027-02-28')
    expect(items.filter((l) => l.status === 'pending')).toHaveLength(14)
    const drawn: Record<string, [away: number, asking: number]> = {
      '10': [7, 0], '11': [2, 0], '12': [3, 1], '16': [2, 2], '17': [3, 3], '18': [2, 4], '22': [3, 2], '23': [2, 2], '25': [3, 3], '26': [2, 3],
    }
    for (const [day, [away, asking]] of Object.entries(drawn)) expect([day, on(items, `2027-02-${day}`, 'approved'), on(items, `2027-02-${day}`, 'pending')]).toEqual([day, away, asking])
    expect(new Set(items.map((l) => l.leaveId)).size).toBe(items.length)
  })

  it('March has the four approved and nobody asking', async () => {
    const items = await read('march', '2027-03-01', '2027-03-31')
    expect(items.map((l) => l.staffName)).toEqual(['Laura Brooks', 'Walter Dawson', 'Grace Rivera', 'Claire Greene'])
    expect(new Set(items.map((l) => l.status))).toEqual(new Set(['approved']))
  })

  it('none waiting keeps the six approved this month', async () => {
    const items = await read('none-waiting', '2027-02-01', '2027-02-28')
    expect(items).toHaveLength(6)
  })
})
