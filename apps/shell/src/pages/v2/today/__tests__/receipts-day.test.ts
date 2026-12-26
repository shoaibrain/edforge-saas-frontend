import { describe, expect, it } from 'vitest'
import { dayIn } from '../useReceiptsToday'
import { drawerOf, takenToday } from '../model/accountant-today'

describe('the day money was taken, at a school west of UTC', () => {
  const dayOf = dayIn('America/Denver')

  it('is the day itself when the payment was saved with only its day', () => {
    const paid = { id: 'p', paidAt: '2027-02-10', status: 'completed', gateway: 'cash', amount: 40 } as never
    expect(takenToday([paid], '2027-02-10', dayOf).map((p) => p.id)).toEqual(['p'])
    expect(takenToday([paid], '2027-02-09', dayOf)).toEqual([])
  })

  it('is read on the school’s clock for a moment', () => {
    expect(dayOf('2027-02-10T06:00:00Z')).toBe('2027-02-09')
  })
})

describe('the drawer', () => {
  it('names no start time from a payment saved with only its day', () => {
    const paid = (id: string, paidAt: string) => ({ id, paidAt, status: 'completed', gateway: 'cash', amount: 40 }) as never
    expect(drawerOf([paid('d', '2027-02-10')]).since).toBeUndefined()
    expect(drawerOf([paid('d', '2027-02-10'), paid('t', '2027-02-10T15:00:00Z')]).since).toBe('2027-02-10T15:00:00Z')
  })
})
