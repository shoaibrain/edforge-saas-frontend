import { describe, it, expect } from 'vitest'
import type { Payment } from '@edforge/types'
import { drawerView, justPaid, momentOf } from '../model'

const pay = (id: string, paidBy: string, gateway: string, amount: number, extra: Partial<Payment> = {}) =>
  ({ id, paidBy, gateway, amount, status: 'completed', paidAt: '2027-02-10T16:00:00Z', applications: [], ...extra }) as unknown as Payment

const today = '2027-02-10'
const zone = 'America/Denver'

describe('the drawer', () => {
  const taken = [
    pay('a', 'me', 'cash', 100),
    pay('b', 'me', 'cheque', 50, { paidAt: '2027-02-10T17:00:00Z' }),
    pay('c', 'colleague', 'cash', 900),
    pay('d', 'me', 'cash', 40, { paidAt: '2027-02-09T16:00:00Z' }),
    pay('e', 'me', 'cash', 70, { status: 'cancelled' }),
  ]

  it('counts only what an accountant recorded themselves, today', () => {
    const view = drawerView(taken, today, zone, 'me')
    expect([view.total, view.count, view.cash]).toEqual([150, 2, 100])
    expect(view.taken.map((p) => p.id)).toEqual(['b', 'a'])
  })

  it('shows the whole counter to those who do not keep a drawer', () => {
    expect(drawerView(taken, today, zone, null).total).toBe(1050)
  })
})

describe('a payment that may be this one already', () => {
  const at = Date.parse('2027-02-10T16:05:00Z')

  it('finds one for a ticked bill in the last ten minutes', () => {
    expect(justPaid([pay('a', 'me', 'cash', 100, { invoiceId: 'inv-1' })], new Set(['inv-1']), at)?.id).toBe('a')
  })

  it('ignores an older one and one for another bill', () => {
    const list = [pay('a', 'me', 'cash', 100, { invoiceId: 'inv-1' })]
    expect(justPaid(list, new Set(['inv-2']), at)).toBeNull()
    expect(justPaid(list, new Set(['inv-1']), at + 20 * 60_000)).toBeNull()
  })
})

describe('a payment given only its day', () => {
  const dayOnly = pay('f', 'me', 'cash', 30, { paidAt: today, createdAt: '2027-02-10T20:15:00Z' })

  it('is timed by when it was recorded, never as midnight UTC', () => {
    expect(momentOf(dayOnly)).toBe('2027-02-10T20:15:00Z')
    expect(drawerView([dayOnly], today, zone, null).total).toBe(30)
  })

  it('still warns in the ten minutes after it', () => {
    const paid = { ...dayOnly, invoiceId: 'inv-1' }
    expect(justPaid([paid], new Set(['inv-1']), Date.parse('2027-02-10T20:20:00Z'))?.id).toBe('f')
  })
})
