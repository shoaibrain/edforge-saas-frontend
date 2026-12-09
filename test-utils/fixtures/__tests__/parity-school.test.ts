/**
 * Self-check for the parity school (S0-04): parts add up to wholes, so a
 * surface that shows a different figure is wrong, not the fixture. Mirrors
 * the design branch's `_build/checks.mjs`.
 */

import { describe, expect, it } from 'vitest'
import {
  PARITY,
  PARITY_ACCOUNTS,
  PARITY_CLASSROOMS,
  PARITY_GRADE_COUNTS,
  PARITY_INVOICES,
  PARITY_LATE_AGES,
  PARITY_METHODS,
  PARITY_MONTH_LAKH,
  PARITY_PAYMENTS,
  PARITY_STAFF,
  PARITY_STAGES,
  PARITY_STUDENTS,
  PARITY_TODAY_PAYMENTS,
  parityPage,
} from '../parity-school'

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const LAKH = 100_000

describe('parity school', () => {
  it('grades and stages add up to enrolled, and the roster has that many students', () => {
    expect(sum(PARITY_GRADE_COUNTS.map(([, n]) => n))).toBe(PARITY.enrolled)
    expect(sum(PARITY_STAGES.map(([, n]) => n))).toBe(PARITY.enrolled)
    expect(PARITY_STUDENTS).toHaveLength(PARITY.enrolled)
    expect(PARITY_CLASSROOMS).toHaveLength(PARITY.classrooms)
    expect(new Set(PARITY_STUDENTS.map((s) => s.id)).size).toBe(PARITY.enrolled)
  })

  it("today's attendance is partly marked: 113 of 272, 4 of 10 classrooms, present + absent = marked", () => {
    const taken = PARITY_CLASSROOMS.filter(([, , p]) => p !== null)
    expect(taken).toHaveLength(PARITY.classroomsTaken)
    expect(sum(taken.map(([, n]) => n))).toBe(PARITY.marked)
    expect(sum(taken.map(([, , p]) => p ?? 0))).toBe(PARITY.presentToday)
    expect(PARITY.presentToday + PARITY.absentToday).toBe(PARITY.marked)
  })

  it('owed = not due + late, and billed = paid so far + owed', () => {
    expect(PARITY.notDue + PARITY.late).toBe(PARITY.owed)
    expect(PARITY.collectedYear + PARITY.owed).toBe(PARITY.billed)
  })

  it('late ages add up to late', () => {
    expect(sum(PARITY_LATE_AGES.map(([, amount]) => amount))).toBe(PARITY.late)
    expect(PARITY.late1to30 + PARITY.late31to60 + PARITY.lateOver60).toBe(PARITY.late)
  })

  it('the month strip adds up to paid so far, and Mangsir is the month collected', () => {
    expect(sum(PARITY_MONTH_LAKH) * LAKH).toBeCloseTo(PARITY.collectedYear, -3)
    expect(PARITY_MONTH_LAKH[7]).toBe(Math.round(PARITY.monthCollected / 10_000) / 10)
    expect(Math.round((PARITY.collectedYear / PARITY.billed) * 100)).toBe(23)
  })

  it('invoices carry the same totals: billed, paid, owed, late by age, not due', () => {
    expect(PARITY_INVOICES).toHaveLength(PARITY.invoices)
    expect(Math.ceil(PARITY_INVOICES.length / PARITY.financePageLimit)).toBe(13)
    expect(sum(PARITY_INVOICES.map((i) => i.grandTotal))).toBe(PARITY.billed)
    expect(sum(PARITY_INVOICES.map((i) => i.amountPaid))).toBe(PARITY.collectedYear)
    expect(sum(PARITY_INVOICES.map((i) => i.amountDue))).toBe(PARITY.owed)
    const due = (date: string) => sum(PARITY_INVOICES.filter((i) => i.amountDue > 0 && i.dueDate === date).map((i) => i.amountDue))
    expect(due('2026-11-20')).toBe(PARITY.late1to30)
    expect(due('2026-10-20')).toBe(PARITY.late31to60)
    expect(due('2026-09-05')).toBe(PARITY.lateOver60)
    expect(sum(PARITY_INVOICES.filter((i) => i.status === 'issued').map((i) => i.amountDue))).toBe(PARITY.notDue)
    expect(PARITY_INVOICES.filter((i) => i.status === 'paid')).toHaveLength(PARITY.paidInvoices)
    for (const [, amount, count] of PARITY_LATE_AGES) expect(amount / count).toBeGreaterThan(10_000)
  })

  it('accounts: balances sum to owed; owes + nothing owed = enrolled; late and 60+ account counts', () => {
    expect(sum(PARITY_ACCOUNTS.map((a) => a.balance))).toBe(PARITY.owed)
    expect(sum(PARITY_ACCOUNTS.map((a) => a.totalPaid))).toBe(PARITY.collectedYear)
    expect(PARITY_ACCOUNTS.filter((a) => a.balance > 0)).toHaveLength(PARITY.accountsOwing)
    expect(PARITY.accountsOwing + PARITY.accountsNothingOwed).toBe(PARITY.enrolled)
    const lateAccounts = new Set(PARITY_INVOICES.filter((i) => i.status === 'overdue').map((i) => i.studentId))
    expect(lateAccounts.size).toBe(PARITY.lateAccounts)
    const over60 = new Set(PARITY_INVOICES.filter((i) => i.dueDate === '2026-09-05' && i.amountDue > 0).map((i) => i.studentId))
    expect(over60.size).toBe(PARITY.over60Accounts)
  })

  it("payments: the month's 186 add up by method; today's 11 are cash + bank = collected today", () => {
    expect(PARITY_PAYMENTS).toHaveLength(PARITY.monthPayments)
    expect(sum(PARITY_PAYMENTS.map((p) => p.amount))).toBe(PARITY.monthCollected)
    expect(sum(PARITY_METHODS.map(([, v]) => v))).toBe(PARITY.monthCollected)
    expect(sum(PARITY_METHODS.map(([, , n]) => n))).toBe(PARITY.monthPayments)
    for (const [method, total, count] of PARITY_METHODS) {
      const rows = PARITY_PAYMENTS.filter((p) => p.gateway === method)
      expect(rows).toHaveLength(count)
      expect(sum(rows.map((p) => p.amount))).toBe(total)
    }
    expect(PARITY_TODAY_PAYMENTS).toHaveLength(PARITY.paymentsToday)
    expect(sum(PARITY_TODAY_PAYMENTS.map((p) => p[4]))).toBe(PARITY.collectedToday)
    expect(PARITY.cashToday + PARITY.bankToday).toBe(PARITY.collectedToday)
    expect(sum(PARITY_TODAY_PAYMENTS.filter((p) => p[2] === 'cash').map((p) => p[4]))).toBe(PARITY.cashToday)
    expect(new Set(PARITY_PAYMENTS.map((p) => p.receiptNumber)).size).toBe(PARITY.monthPayments)
  })

  it('staff: working + away = on staff; 3 can’t sign in', () => {
    expect(PARITY_STAFF).toHaveLength(PARITY.staff)
    expect(PARITY_STAFF.filter((s) => s.away)).toHaveLength(PARITY.staffAway)
    expect(PARITY.staffIn + PARITY.staffAway).toBe(PARITY.staff)
    expect(PARITY_STAFF.filter((s) => s.signIn !== 'ok')).toHaveLength(PARITY.cantSignIn)
  })

  it('pages like the API: limit and cursor, lastEvaluatedKey only while more remain', () => {
    const first = parityPage(PARITY_STUDENTS, 200)
    expect(first.items).toHaveLength(200)
    expect(first.hasMore).toBe(true)
    const second = parityPage(PARITY_STUDENTS, 200, first.lastEvaluatedKey)
    expect(second.items).toHaveLength(PARITY.enrolled - 200)
    expect(second).toEqual({ items: expect.any(Array), hasMore: false })
  })
})
