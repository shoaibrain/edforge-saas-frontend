import { describe, it, expect } from 'vitest'
import type { StudentAccount } from '@edforge/types'
import { accountChipOf, accountRow, loadedAccountsView } from '../accounts-view'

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
    expect(accountChipOf({ chip: 'late' })).toBe('owes')
    expect(accountChipOf({})).toBe('owes')
  })
})
