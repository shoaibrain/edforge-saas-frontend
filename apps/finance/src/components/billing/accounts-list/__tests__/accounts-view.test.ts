import { describe, it, expect } from 'vitest'
import type { StudentAccount } from '@edforge/types'
import { accountChipOf, accountListParams, cutAtFirstPage, accountRow, loadedAccountsView } from '../accounts-view'

const acc = (id: string, grade: string, balance: number, over: Partial<StudentAccount> = {}) =>
  ({ id, studentId: id, schoolId: 's', studentName: id, gradeLevel: grade, balance, totalPaid: 0, createdAt: '', updatedAt: '', ...over }) as StudentAccount

describe('accountRow', () => {
  it('reads one account as the list sends it: owed, previous dues inside it, and overdue only when the server says', () => {
    expect(accountRow(acc('a', '3', 9000.004, { openingBalanceRemaining: 4000, overdueAmount: 2500 }))).toMatchObject({ owed: 9000, previous: 4000, late: 2500 })
    expect(accountRow(acc('b', '3', 100)).late).toBeNull()
  })
})

describe('loadedAccountsView', () => {
  const list = [acc('low', '2', 100), acc('high', '3', 900), acc('mid', '3', 500)]
  const byGrade = (a: string, b: string) => Number(a) - Number(b)

  it('sorts the loaded rows most owed first and lists their grades', () => {
    const view = loadedAccountsView(list, undefined, byGrade)
    expect(view.rows.map((r) => r.name)).toEqual(['high', 'mid', 'low'])
    expect(view.grades).toEqual(['2', '3'])
  })

  it('narrows to a grade, keeping every grade in the filter', () => {
    const view = loadedAccountsView(list, '3', byGrade)
    expect(view.rows.map((r) => r.name)).toEqual(['high', 'mid'])
    expect(view.grades).toEqual(['2', '3'])
  })
})

describe('accountChipOf', () => {
  it('widens to everyone for All or the old Nothing owed; any other chip is Owes', () => {
    expect(accountChipOf({ chip: 'all' })).toBe('all')
    expect(accountChipOf({ chip: 'clear' })).toBe('all')
    expect(accountChipOf({ chip: 'late' })).toBe('late')
    expect(accountChipOf({ chip: 'previous' })).toBe('owes')
    expect(accountChipOf({})).toBe('owes')
  })
})

describe('Late, families to contact (R4B-5)', () => {
  const byGrade = (a: string, b: string) => Number(a) - Number(b)
  it('only the amount order, which the server cannot page, is cut at its first 50', () => {
    expect(cutAtFirstPage({ sort: 'overdueAmount' }, 50, false)).toBe(true)
    expect(cutAtFirstPage({ sort: 'overdueAmount' }, 49, false)).toBe(false)
    expect(cutAtFirstPage({ sort: 'daysLate' }, 150, false)).toBe(false)
    expect(cutAtFirstPage({ sort: 'followUp' }, 100, false)).toBe(false)
  })

  it('asks the server to rank who is late, with who to call', () => {
    expect(accountListParams({}, 'late', null)).toEqual({ sort: 'daysLate', late: true, include: 'payerContact', enrollment: 'active' })
    expect(accountListParams({ sort: 'owed', status: 'all' }, 'late', null)).toEqual({ sort: 'overdueAmount', include: 'payerContact' })
    expect(accountListParams({}, 'late', 'asha')).toEqual({ search: 'asha' })
    expect(accountListParams({}, 'owes', null)).toEqual({ hasOutstandingBalance: true, enrollment: 'active' })
  })
  it('with the 1768 contract the grade and Show go to the server; without it nothing new is sent', () => {
    expect(accountListParams({ grade: '5', show: 'over60' }, 'owes', null)).toEqual({ hasOutstandingBalance: true, enrollment: 'active' })
    expect(accountListParams({ grade: '5', show: 'over60' }, 'owes', null, true)).toEqual({ hasOutstandingBalance: true, enrollment: 'active', gradeLevel: '5', over60: true })
    expect(accountListParams({ grade: '5', show: 'neverPaid' }, 'all', null, true)).toEqual({ enrollment: 'active', gradeLevel: '5', neverPaid: true })
    expect(accountListParams({ grade: '5' }, 'owes', 'asha', true)).toEqual({ search: 'asha' })
  })
  it("keeps the server's order and reads days late and the contact; null is no one to call, absent is unread", () => {
    const list = [
      acc('a', '3', 100, { overdueAmount: 100, daysLate: 70, payerContact: { name: 'Sita', relationship: 'mother', phone: '+977 98', source: 'contact' } }),
      acc('b', '3', 900, { overdueAmount: 900, daysLate: 12, payerContact: null }),
      acc('c', '3', 500, { overdueAmount: 500, daysLate: 5 }),
    ]
    const view = loadedAccountsView(list, undefined, byGrade, { ranked: true })
    expect(view.rows.map((r) => r.name)).toEqual(['a', 'b', 'c'])
    expect(view.rows.map((r) => [r.daysLate, r.contact === undefined ? 'unread' : r.contact?.name ?? null])).toEqual([[70, 'Sita'], [12, null], [5, 'unread']])
  })
})
