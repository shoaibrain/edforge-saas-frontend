import { describe, it, expect } from 'vitest'
import type { Invoice, StudentAccount } from '@edforge/types'
import { buildAccountsView } from '../accounts-view'

const acc = (id: string, name: string, grade: string, balance: number, extra: Partial<StudentAccount> = {}) =>
  ({ id: `acc-${id}`, studentId: id, schoolId: 's', studentName: name, gradeLevel: grade, balance, totalPaid: 0, lastPaymentDate: '2026-11-20', createdAt: '', updatedAt: '', ...extra }) as StudentAccount
const inv = (id: string, studentId: string, due: string, amountDue: number, extra: Partial<Invoice> = {}) =>
  ({ id, invoiceNumber: id, studentId, status: 'issued', dueDate: due, amountDue, amountPaid: 0, grandTotal: amountDue, lineItems: [], ...extra }) as unknown as Invoice

const accounts = [
  acc('aahil', 'Aahil Ansari', '3', 93200),
  acc('aaisha', 'Aaisha Khatun', '2', 57388.87),
  acc('aadarsh', 'Aadarsh Mahato', '4', 30500, { openingBalanceRemaining: 9000 }),
  acc('aafrin', 'Aafrin Khatun', '1', 4800, { lastPaymentDate: null }),
  acc('sah1', 'Aakash Kumar Sah', '2', 1800),
  acc('sah2', 'Aakash Kumar Sah', '2', 9611),
  acc('aadesh', 'Aadesh Chaudhary', '3', 0),
]
const invoices = [
  inv('i1', 'aahil', '2026-05-15', 20000, { lineItems: [{ feeStructureId: 'adm' }] as never, billingPeriod: 'a' }),
  inv('i2', 'aahil', '2026-10-05', 73200, { lineItems: [{ feeStructureId: 'adm' }] as never, billingPeriod: 'b' }),
  inv('i3', 'aaisha', '2026-12-10', 8000),
  inv('i4', 'aaisha', '2026-10-05', 49388.87),
  inv('i5', 'aadesh', '2026-09-01', 0, { status: 'paid', amountPaid: 149200 }),
]
const base = {
  accounts, invoices, onAgreement: new Set(['aafrin', 'aadesh']), onceFees: new Set(['adm']), today: '2026-11-21',
  gradeLabel: (g: string) => `Grade ${g}`, compareGrades: (a: string, b: string) => Number(a) - Number(b),
}

describe('buildAccountsView', () => {
  it('lists who owes, most owed first, and counts every chip', () => {
    const v = buildAccountsView({ ...base, search: {} })
    expect(v.rows.map((r) => r.account.studentId)).toEqual(['aahil', 'aaisha', 'aadarsh', 'sah2', 'aafrin', 'sah1'])
    expect(v.chips).toMatchObject({ owes: 6, clear: 1, all: 7, previous: 1, agreement: 2, late: 2 })
  })

  it('ages what is owed, previous dues apart, and finds the repeats and the never-paid', () => {
    const v = buildAccountsView({ ...base, search: {} })
    const aahil = v.all.find((r) => r.account.studentId === 'aahil')!
    expect(aahil.age).toMatchObject({ d31_60: 73200, d60plus: 20000, oldestDaysLate: 190 })
    expect(aahil.repeats.count).toBe(1)
    expect(v.flags).toEqual({ over60: 1, repeats: 1, never_paid: 1 })
    expect(v.band).toMatchObject({ owing: 6, accounts: 7, notDue: 8000, previous: 9000 })
    expect(v.all.find((r) => r.account.studentId === 'aadesh')!.paidYear).toBe(149200)
  })

  it('tells apart two children with one name in one grade', () => {
    const v = buildAccountsView({ ...base, search: {} })
    expect(v.all.filter((r) => r.sameName === 1).map((r) => r.account.studentId)).toEqual(['sah1', 'sah2'])
  })

  it('a search reaches every account whatever the chip; a grade narrows everything', () => {
    expect(buildAccountsView({ ...base, search: { q: 'chaudhary', chip: 'owes' } }).rows.map((r) => r.account.studentId)).toEqual(['aadesh'])
    const g2 = buildAccountsView({ ...base, search: { grade: '2', sort: 'name' } })
    expect(g2.rows.map((r) => r.name)).toEqual(['Aaisha Khatun', 'Aakash Kumar Sah', 'Aakash Kumar Sah'])
    expect(g2.chips.all).toBe(3)
  })

  it('sorts by days late, and by last payment', () => {
    expect(buildAccountsView({ ...base, search: { sort: 'late' } }).rows[0].account.studentId).toBe('aahil')
    expect(buildAccountsView({ ...base, search: { flag: 'never_paid' } }).rows.map((r) => r.account.studentId)).toEqual(['aafrin'])
  })
})
