/**
 * Everything Bill students reads and decides, in one place: the year and its
 * terms, who is billed, the period pick and the labels it makes, the fee
 * choices, the due date, and the side (one student or many) that prices and
 * makes the bills. The school's year of invoices is never read (S4-07): one
 * child's drafts, repeats and billed months come from their payables; many
 * students are checked by the server's bulk preview for the picked label.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useAcademicYears, useFeeStructures, useGradingPeriods, useIssueInvoicesInChunks } from '@edforge/finance-services'
import type { FeeFrequency, Invoice } from '@edforge/types'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import {
  calendarKind,
  defaultPick,
  dueDateOf,
  dueMonthOf,
  labelsOf,
  looksLikeTest,
  monthOf,
  periodsOf,
  repeatedFees,
  termsOf,
  yearMonths,
  type DuePreset,
  type PeriodKind,
  type PeriodPick,
} from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { extractApiErrorCode } from '../../../lib/api-validation-errors'
import { parseAgreementActive, type AgreementActiveError } from '../../../lib/agreement-errors'
import { collapseFees } from '../generate-invoice/catalog'
import { isBillableFee } from '../generate-invoice/compute'
import { usableAcademicYears } from '../generate-invoice/labels'
import { type CustomLine } from '../generate-invoice/types'
import { runBills, type RunOutcome } from './bill-run'
import { useBillMany } from './useBillMany'
import { useBillOne } from './useBillOne'
import { useBillWho } from './useBillWho'

const ONCE: FeeFrequency[] = ['one_time', 'annual']
const NO_INVOICES: Invoice[] = []
/** The list carries the grade the invoice was billed in; the shared type does not declare it yet. */
export const gradeOf = (i: object): string => (i as { gradeLevel?: string | null }).gradeLevel ?? ''

export function useBillPage(schoolId: string, initial?: { studentId: string; studentName?: string }) {
  const { t } = useTranslation('payments')
  const settings = useFinanceSettings()
  const calendar = calendarKind(settings.calendarSystem)
  const today = useSchoolToday()

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => usableAcademicYears(yearsQuery.data), [yearsQuery.data])
  const year = years.find((y) => y.isCurrent) ?? years[0]
  const termsQuery = useGradingPeriods(schoolId, year?.yearId)
  const terms = useMemo(() => termsOf(termsQuery.data ?? [], looksLikeTest).map((p) => ({ id: p.termId ?? p.periodId ?? p.name, name: p.name, startDate: p.startDate.slice(0, 10), endDate: p.endDate.slice(0, 10) })), [termsQuery.data])
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])

  const who = useBillWho(schoolId, initial)
  const one = who.resolved.one

  const [chosenPick, setPick] = useState<PeriodPick | null>(null)
  const pick = chosenPick ?? (year ? defaultPick(terms, today, calendar) : null)
  // "2083", not the year record's name (a school may name it "2083-academic-year").
  const yearLabel = year ? String(monthOf(year.startDate, calendar).year) : ''
  const periods = periodsOf(pick, months, terms, yearLabel)
  const labels = labelsOf(periods, calendar)
  const periodKind: PeriodKind = pick?.kind === 'months' ? 'month' : pick?.kind ?? 'term'

  const [preset, setPreset] = useState<DuePreset>('in30')
  const dueDate = dueDateOf(preset, today, calendar, periods)
  const [showEarlier, setShowEarlier] = useState(true)
  const [notes, setNotes] = useState('')
  const invoiceSettings = { academicYear: year?.name ?? '', dueDate, notes, includeBalanceBroughtForward: showEarlier }

  const feesQuery = useFeeStructures(schoolId)
  const catalog = useMemo(() => {
    const fees = Array.isArray(feesQuery.data) ? feesQuery.data : []
    return year ? collapseFees(fees.filter((f) => isBillableFee(f, { id: year.yearId, name: year.name })), dueDate) : []
  }, [feesQuery.data, year, dueDate])

  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [discounts, setDiscounts] = useState<Record<string, { amount: string; reason: string }>>({})
  const [oneOffs, setOneOffs] = useState<CustomLine[]>([])
  const choices = { ticked, discounts, oneOffs }

  const oneSide = useBillOne({ schoolId, student: one, catalog, labels, periodKind, choices, settings: { ...invoiceSettings, today } })
  /** One child's invoices this year; for many students the bulk preview reports who is already billed. */
  const invoices = one ? oneSide.invoices : NO_INVOICES
  const manySide = useBillMany({ schoolId, who: who.resolved, catalog, labels, periodKind, choices, settings: invoiceSettings, enabled: !one && who.resolved.count > 0 })
  const side = one ? oneSide : manySide

  // The fees due for the period start ticked whenever who or the period changes.
  const scope = `${one?.studentId ?? who.resolved.studentIds.join(',') + [...who.resolved.byGrade.keys()].join(',')}|${labels.join(',')}`
  const tickedFor = useRef<string | null>(null)
  useEffect(() => {
    if (tickedFor.current === scope || side.loading || catalog.length === 0 || who.resolved.count === 0) return
    tickedFor.current = scope
    setTicked(new Set(side.rows.filter((r) => r.group === 'due' && !r.blocked && !looksLikeTest(r.row.fee.name)).map((r) => r.row.key)))
    setDiscounts({})
  }, [scope, side.loading, side.rows, catalog.length, who.resolved.count])

  const studentInvoices = invoices
  const onceFees = new Set(catalog.filter((r) => ONCE.includes(r.fee.frequency)).flatMap((r) => r.copyIds))
  const repeats = one ? repeatedFees(studentInvoices.map((i) => ({ ...i, lineItems: i.lineItems ?? [] })), onceFees) : []
  const drafts = one && labels[0] ? invoices.filter((i) => i.status === 'draft' && i.studentId === one.studentId && labels.includes(i.billingPeriod ?? '')) : NO_INVOICES

  const issue = useIssueInvoicesInChunks(schoolId)
  const [running, setRunning] = useState<{ issue: boolean } | null>(null)
  const [outcome, setOutcome] = useState<{ result: RunOutcome; issue: boolean } | null>(null)
  // A student's agreement already covers the term (409 AGREEMENT_ACTIVE): the
  // person may override with a reason, which retries the labels not made yet.
  const [conflict, setConflict] = useState<{ error: AgreementActiveError; issue: boolean; labels: string[]; made: RunOutcome['labels'] } | null>(null)
  const run = async (asIssue: boolean, override?: { reason: string }, only?: string[], before: RunOutcome['labels'] = []) => {
    setRunning({ issue: asIssue })
    let agreement: AgreementActiveError | null = null
    const todo = only ?? labels
    const result = await runBills(todo, asIssue && !one, {
      make: async (label) => {
        try {
          return await side.make(label, asIssue, override)
        } catch (err) {
          agreement = one && !override ? parseAgreementActive(err) : null
          throw err
        }
      },
      issue: async (ids) => issue.mutateAsync({ invoiceIds: ids }),
      describe: (err) => {
        if (extractApiErrorCode(err) === 'AGREEMENT_ALREADY_PRICED') return t('agreement.alreadyPricedError')
        const known = financeErrorMessage(err, t)
        if (known) return known
        const status = (err as { response?: { status?: number } })?.response?.status
        if (status === 403) return t('bill.done.refused')
        if (status === undefined && !(err instanceof Error && !(err as { isAxiosError?: boolean }).isAxiosError)) return t('bill.done.network')
        // A server's own words are never shown; our own messages for a job that failed are.
        if (status !== undefined || (err as { isAxiosError?: boolean }).isAxiosError) return t('bill.done.failed')
        return (err as Error)?.message || t('bill.done.failed')
      },
    })
    result.labels = [...before, ...result.labels]
    if (one && asIssue) result.issued = result.labels.reduce((n, l) => n + l.created, 0)
    setRunning(null)
    if (agreement && result.error) {
      setConflict({ error: agreement, issue: asIssue, labels: todo.slice(todo.indexOf(result.error.label)), made: result.labels })
      return
    }
    setConflict(null)
    setOutcome({ result, issue: asIssue })
  }
  // Only the drafts that did not issue are asked for again, so nobody is billed twice.
  const [issuingRest, setIssuingRest] = useState(false)
  const issueRest = async () => {
    if (!outcome || issuingRest || outcome.result.issueFailed.length === 0) return
    setIssuingRest(true)
    const ids = outcome.result.issueFailed
    try {
      const r = await issue.mutateAsync({ invoiceIds: ids })
      const left = r.failedIds
      setOutcome({ issue: true, result: { ...outcome.result, issued: outcome.result.issued + r.issued, issueFailed: left } })
    } catch {
      // Still not issued: the count and the button stay as they were.
    } finally {
      setIssuingRest(false)
    }
  }
  const overrideAgreement = (reason: string) => {
    if (conflict) void run(conflict.issue, { reason }, conflict.labels, conflict.made)
  }
  const reset = () => {
    setOutcome(null)
    who.setTokens([])
    setTicked(new Set())
    setDiscounts({})
    setOneOffs([])
    setNotes('')
    tickedFor.current = null
  }

  const toggle = (key: string, on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev)
      if (on) next.add(key)
      else next.delete(key)
      return next
    })
  const toggleMany = (keys: string[], on: boolean) =>
    setTicked((prev) => {
      const next = new Set(prev)
      for (const key of keys) {
        if (on) next.add(key)
        else next.delete(key)
      }
      return next
    })

  const blocked =
    who.resolved.count === 0
      ? t('bill.blocked.who')
      : labels.length === 0
        ? t('bill.blocked.period')
        : ticked.size === 0 && oneOffs.length === 0
          ? t('bill.blocked.fees')
          : who.loading || side.loading
            ? t('bill.blocked.loading')
            : side.checking
              ? t('bill.blocked.checking')
              : !one && manySide.failed
                ? t('bill.blocked.checkFailed')
                : !one && manySide.grades.length > 0 && manySide.grades.every((g) => g.invoices === 0)
                  ? t(oneOffs.length && ticked.size ? 'bill.blocked.nothingNewUntick' : 'bill.blocked.nothingNew', { label: labels.join(', ') })
                  : side.blocked

  /** Nothing is counted yet for the grades picked: an empty sum would read as nobody to bill. */
  const awaitingCheck = !one && !manySide.priced && (manySide.unanswered || who.loading || feesQuery.isLoading || yearsQuery.isLoading)

  return {
    calendar,
    today,
    todayMonth: monthOf(today, calendar),
    dueMonth: dueMonthOf(today, calendar, periods),
    year,
    yearLabel,
    yearsLoading: yearsQuery.isLoading,
    yearsFailed: yearsQuery.isError,
    readYears: () => void yearsQuery.refetch(),
    terms,
    months,
    invoices,
    who,
    one,
    pick,
    setPick,
    labels,
    periodKind,
    preset,
    setPreset,
    dueDate,
    showEarlier,
    setShowEarlier,
    notes,
    setNotes,
    catalog,
    choices,
    toggle,
    toggleMany,
    setDiscounts,
    setOneOffs,
    oneSide,
    manySide,
    awaitingCheck,
    side,
    repeats,
    drafts,
    blocked,
    run,
    running,
    conflict,
    closeConflict: () => setConflict(null),
    overrideAgreement,
    outcome,
    issueRest,
    issuingRest,
    reset,
    feesLoading: feesQuery.isLoading,
  }
}
