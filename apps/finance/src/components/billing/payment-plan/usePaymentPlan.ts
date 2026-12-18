/**
 * What the payment plan screen reads: the student's account (what is owed),
 * how the family has paid, the next term's first day, and any plan already
 * in effect.
 */
import { useMemo } from 'react'
import { useAcademicYears, useGradingPeriods, useInstalmentPlans, usePayerPayments, useStudentAccounts } from '@edforge/finance-services'
import { isoDateInTimeZone } from '@edforge/date-utils'
import type { Payment } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { calendarKind, looksLikeTest, termsOf } from '../../../lib/finance'
import { usableAcademicYears } from '../generate-invoice/labels'
import { familyRhythm } from './plan-model'

/** Money a family has handed over: a voided or failed payment is not part of how they pay. */
const kept = (p: Payment) => p.status === 'completed' || p.status === 'partially_refunded'

export function usePaymentPlan(schoolId: string, studentId: string) {
  const settings = useFinanceSettings()
  const kind = calendarKind(settings.calendarSystem)
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()

  const accounts = useStudentAccounts(schoolId, { studentId })
  const account = accounts.data?.find((a) => a.studentId === studentId) ?? null
  const payer = account ? (account.familyId ? { familyId: account.familyId } : { studentId }) : null
  const payments = usePayerPayments(schoolId, payer, { limit: 100 })
  const plans = useInstalmentPlans(schoolId, studentId)

  const years = useAcademicYears(schoolId)
  const year = useMemo(() => {
    const usable = usableAcademicYears(years.data)
    return usable.find((y) => y.isCurrent) ?? usable[0]
  }, [years.data])
  const periods = useGradingPeriods(schoolId, year?.yearId)
  const nextTerm = useMemo(() => {
    const terms = termsOf(periods.data ?? [], looksLikeTest)
      .map((p) => ({ name: p.name, startDate: p.startDate.slice(0, 10) }))
      .filter((p) => p.startDate > today)
      .sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
    return terms[0] ?? null
  }, [periods.data, today])

  const rhythm = useMemo(
    () =>
      familyRhythm(
        (payments.data ?? []).filter(kept).map((p) => {
          const at = p.paidAt ?? p.createdAt ?? ''
          return { day: at.length > 10 ? isoDateInTimeZone(timeZone, new Date(at)) : at.slice(0, 10), amount: p.amount }
        }),
        today,
        kind,
      ),
    [payments.data, today, kind, timeZone],
  )

  const activePlan = (plans.data ?? []).find((p) => p.state === 'active') ?? null

  return {
    kind,
    today,
    account,
    rhythm,
    nextTerm,
    activePlan,
    isLoading: accounts.isLoading || plans.isLoading || (!!payer && payments.isLoading),
    error: accounts.error ?? plans.error ?? null,
    refetch: () => {
      void accounts.refetch()
      void plans.refetch()
    },
  }
}
