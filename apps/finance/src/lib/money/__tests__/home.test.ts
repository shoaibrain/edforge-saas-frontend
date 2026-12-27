import { describe, expect, it } from 'vitest'
import type { StudentAccount } from '@edforge/types'
import { counterToday, lateFamilies, takenToday } from '../home'

const account = (over: Partial<StudentAccount>) => ({ id: over.studentId, studentName: 'Ana Reyes', ...over }) as StudentAccount

describe('lateFamilies', () => {
  it('makes one row a family: the sum owed, the longest late child and who to phone', () => {
    const { families, total } = lateFamilies([
      account({ studentId: 'a', familyId: 'f', studentName: 'Ana Reyes', overdueAmount: 100.1, oldestDaysLate: 40, payerContact: { name: 'Luz Reyes', phone: '555-0101', source: 'guardian' } }),
      account({ studentId: 'b', familyId: 'f', studentName: 'Ben Reyes', overdueAmount: 200.2, oldestDaysLate: 70 }),
      account({ studentId: 'c', studentName: 'Cy Fox', overdueAmount: 50, oldestDaysLate: 90 }),
    ])
    expect(families.map((f) => [f.key, f.child, f.days, f.amount])).toEqual([['c', 'Cy', 90, 50], ['f', 'Ben', 70, 300.3]])
    expect(families[1]).toMatchObject({ guardian: 'Luz Reyes', phone: '555-0101', studentIds: ['a', 'b'] })
    expect(total).toBe(350.3)
  })

  it('leaves out 30 days and under, and says the list is short when a row has no days', () => {
    expect(lateFamilies([account({ studentId: 'a', overdueAmount: 10, oldestDaysLate: 30 })])).toEqual({ families: [], total: 0, whole: true })
    expect(lateFamilies([account({ studentId: 'a', overdueAmount: 10 })]).whole).toBe(false)
  })
})

describe('counterToday', () => {
  const cash = { date: '2027-02-10', total: 300, paymentCount: 3, byMethod: { cash: 100, cheque: 200 } }

  it('counts the cash, and says when the first payment was only when the server does', () => {
    expect(counterToday(cash, '2027-02-10')).toEqual({ total: 300, count: 3, cash: 100, since: undefined })
    expect(counterToday({ ...cash, firstPaymentAt: '2027-02-10T15:05:00Z' }, '2027-02-10')?.since).toBe('2027-02-10T15:05:00Z')
  })

  it('is nothing when the server sends none, or another day’s', () => {
    expect(counterToday(undefined, '2027-02-10')).toBeNull()
    expect(counterToday(cash, '2027-02-11')).toBeNull()
  })
})

it('takenToday keeps today’s money, newest first', () => {
  const p = (id: string, paidAt: string, status = 'completed') => ({ id, paidAt, createdAt: paidAt, status })
  const rows = [p('1', '2027-02-10T15:00:00Z'), p('2', '2027-02-10T17:00:00Z'), p('3', '2027-02-09T17:00:00Z'), p('4', '2027-02-10T18:00:00Z', 'voided')]
  expect(takenToday(rows, '2027-02-10', 'America/Denver').map((r) => r.id)).toEqual(['2', '1'])
})
