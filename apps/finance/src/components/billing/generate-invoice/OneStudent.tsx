/**
 * Generate invoices — One student. What to charge on the left (the student,
 * then the fees for their grade); the invoice's settings, totals and the
 * action on the right. Generating lands on the new invoice.
 */

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { Link, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, ArrowRight, FileText, Loader2, Search, Users } from 'lucide-react'
import { Avatar, Button } from '@edforge/ui'
import { useTranslation } from '@edforge/i18n'
import {
  useAcademicYears,
  useFeeStructures,
  useGenerateInvoice,
  useSearchStudents,
  useStudentPayables,
} from '@edforge/finance-services'
import type { FeeStructure } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { amountInWords } from '../../../utils/amount-in-words'
import { daysPastDue } from '../../../routes/billing/payments/payment-allocation'
import { extractApiMessage, extractValidationErrors } from '../../../lib/api-validation-errors'
import { parseAgreementActive, type AgreementActiveError } from '../../../lib/agreement-errors'
import { AgreementActiveDialog } from '../AgreementActiveDialog'
import { StudentSearchInput, type SelectedStudent } from '../StudentSearchInput'
import { ChargesTable } from './ChargesTable'
import { InvoiceSettingsFields } from './InvoiceSettingsFields'
import { feeApplies, isBillableFee } from './compute'
import { buildSingleDto, singleInvoiceTotals } from './generate-dto'
import { CARD, CARD_HEAD, CARD_TITLE } from './styles'
import { defaultAcademicYear, defaultSettings, type CustomLine, type InvoiceSettings, type SelectedFeesMap } from './types'
import { gradeLabelOf, usableAcademicYears } from './labels'

interface OneStudentProps {
  schoolId: string
  /** From `?studentId=&studentName=`: the student to open on. */
  initialStudent?: { studentId: string; studentName?: string }
  onSwitchToBatch: () => void
}

const START_STEPS = [
  ['generateInvoices.start.step1Title', 'generateInvoices.start.step1Body'],
  ['generateInvoices.start.step2Title', 'generateInvoices.start.step2Body'],
  ['generateInvoices.start.step3Title', 'generateInvoices.start.step3Body'],
] as const

export function OneStudent({ schoolId, initialStudent, onSwitchToBatch }: OneStudentProps) {
  const { t } = useTranslation('payments')
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const { format } = useCurrency(settings)

  const feesQuery = useFeeStructures(schoolId)
  const yearsQuery = useAcademicYears(schoolId)
  const generate = useGenerateInvoice(schoolId)
  const fees = useMemo(() => (Array.isArray(feesQuery.data) ? feesQuery.data : []), [feesQuery.data])
  const academicYears = useMemo(() => usableAcademicYears(yearsQuery.data), [yearsQuery.data])

  const [student, setStudent] = useState<SelectedStudent | null>(null)
  const [selected, setSelected] = useState<SelectedFeesMap>({})
  const [discounts, setDiscounts] = useState<Record<string, string>>({})
  const [customLines, setCustomLines] = useState<CustomLine[]>([])
  const [invoice, setInvoice] = useState<InvoiceSettings>(() => defaultSettings())
  const [showErrors, setShowErrors] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [pendingIssue, setPendingIssue] = useState<boolean | null>(null)
  // The agreement override retries with the button the operator pressed.
  const [lastIssue, setLastIssue] = useState(true)
  const [agreementConflict, setAgreementConflict] = useState<AgreementActiveError | null>(null)

  if (!invoice.academicYear && academicYears.length > 0) {
    setInvoice((s) => ({ ...s, academicYear: defaultAcademicYear(academicYears) }))
  }

  // `?studentId=` carries a name at most; the grade, which decides the fees,
  // comes from a search for that name matched on the id.
  const deepLinkName = !student && initialStudent?.studentName ? initialStudent.studentName : ''
  const { data: deepLinkMatches } = useSearchStudents(schoolId, deepLinkName)
  useEffect(() => {
    const match = deepLinkMatches?.find((s) => s.studentId === initialStudent?.studentId)
    if (match && !student) {
      setStudent({
        studentId: match.studentId,
        studentName: match.fullName,
        currentGradeLevel: match.currentGradeLevel,
        studentNumber: match.studentNumber,
      })
    }
  }, [deepLinkMatches, initialStudent?.studentId, student])

  const { data: payables } = useStudentPayables(schoolId, student?.studentId ?? null)

  const year = { id: academicYears.find((y) => y.name === invoice.academicYear)?.yearId, name: invoice.academicYear }
  const yearFees = fees.filter((fee) => isBillableFee(fee, year))
  const grade = student?.currentGradeLevel ?? ''
  const applies = (fee: FeeStructure) => feeApplies(fee, { currentGradeLevel: grade })
  const billedOn = (fee: FeeStructure) => {
    if (fee.frequency !== 'one_time') return undefined
    const hit = payables?.billedFees.find(
      (b) => b.feeStructureId === fee.id && b.academicYear === invoice.academicYear,
    )
    return hit ? { invoiceId: hit.invoiceId, invoiceNumber: hit.invoiceNumber } : undefined
  }

  // A fee chosen for one student or year must not ride along, unseen, after
  // the operator switches to another.
  const keepOnly = (keep: (fee: FeeStructure) => boolean) => {
    setSelected((prev) => {
      const next: SelectedFeesMap = {}
      for (const id of Object.keys(prev)) {
        const fee = fees.find((f) => f.id === id)
        if (fee && keep(fee)) next[id] = true
      }
      return next
    })
    setDiscounts((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => {
      const fee = fees.find((f) => f.id === id)
      return !!fee && keep(fee)
    })))
  }
  const changeStudent = (next: SelectedStudent | null) => {
    setStudent(next)
    setSubmitError(null)
    if (!next) {
      setSelected({})
      setDiscounts({})
      return
    }
    keepOnly((fee) => isBillableFee(fee, year) && feeApplies(fee, { currentGradeLevel: next.currentGradeLevel ?? '' }))
  }
  const changeInvoice = (next: InvoiceSettings) => {
    if (next.academicYear !== invoice.academicYear) {
      const nextYear = { id: academicYears.find((y) => y.name === next.academicYear)?.yearId, name: next.academicYear }
      keepOnly((fee) => isBillableFee(fee, nextYear) && applies(fee))
    }
    setInvoice(next)
  }
  const toggleFee = (id: string) =>
    setSelected((prev) => {
      const next = { ...prev }
      if (next[id]) delete next[id]
      else next[id] = true
      return next
    })

  const selectedFees = yearFees.filter((fee) => selected[fee.id])
  const fallbackName = t('generateInvoices.charges.oneOffFallback')
  const totals = singleInvoiceTotals(selectedFees, discounts, customLines, fallbackName)

  const owedNow =
    (payables?.openInvoices ?? []).reduce((sum, inv) => sum + inv.amountDue, 0)
    + (payables?.previousBalanceRemaining ?? 0)
  const overdueCount = (payables?.openInvoices ?? []).filter((inv) => daysPastDue(inv.dueDate) > 0).length

  const missing =
    selectedFees.length === 0
    || !invoice.billingPeriod.trim()
    || !invoice.dueDate
    || !invoice.academicYear
    || totals.overDiscounted.length > 0

  const submit = async (issue: boolean, overrideAgreement = false) => {
    if (!student) return
    if (missing) {
      setShowErrors(true)
      setSubmitError(selectedFees.length === 0 ? t('generateInvoices.charges.needFee') : null)
      return
    }
    setSubmitError(null)
    setPendingIssue(issue)
    setLastIssue(issue)
    const dto = buildSingleDto({
      studentId: student.studentId,
      feeStructureIds: selectedFees.map((fee) => fee.id),
      discounts,
      customLines,
      settings: invoice,
      issue,
      fallbackName,
    })
    try {
      const created = await generate.mutateAsync(overrideAgreement ? { data: dto, overrideAgreement: true } : { data: dto })
      setAgreementConflict(null)
      toast.success(
        overrideAgreement
          ? t('agreement.overrideSuccess')
          : t(issue ? 'generateInvoices.one.issuedToast' : 'generateInvoices.one.draftToast'),
      )
      navigate({
        to: '/invoices/$invoiceId',
        params: { invoiceId: created.id },
        search: { generated: issue ? 'issued' : 'draft' },
      })
    } catch (err) {
      if (!overrideAgreement) {
        const conflict = parseAgreementActive(err)
        if (conflict) {
          setAgreementConflict(conflict)
          return
        }
      }
      const message =
        extractValidationErrors(err)[0]?.message
        ?? extractApiMessage(err)
        ?? t(overrideAgreement ? 'agreement.overrideFailed' : 'generateInvoices.one.failed')
      setSubmitError(message)
      toast.error(message)
    } finally {
      setPendingIssue(null)
    }
  }

  if (!student) {
    return (
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] p-5">
            <h2 className="text-lg font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.start.who')}</h2>
            <p className="mb-4 mt-1 text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.start.whoHint')}</p>
            <StudentSearchInput
              schoolId={schoolId}
              value={null}
              onChange={changeStudent}
              placeholder={t('generateInvoices.start.searchPlaceholder')}
            />
          </section>
          <button
            type="button"
            onClick={onSwitchToBatch}
            className="flex w-full items-center gap-3.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-left hover:border-[rgb(var(--border-secondary))]"
          >
            <span className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]">
              <Users className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.start.batchTitle')}</span>
              <span className="mt-0.5 block text-sm text-[rgb(var(--text-tertiary))]">{t('generateInvoices.start.batchBody')}</span>
            </span>
            <span className="text-sm font-semibold text-[rgb(var(--state-success-fg))]">{t('generateInvoices.start.batchAction')}</span>
          </button>
        </div>

        <section className={CARD}>
          <div className={CARD_HEAD}>
            <FileText className="h-4 w-4" />
            <h2 className={CARD_TITLE}>{t('generateInvoices.start.panelTitle')}</h2>
          </div>
          <ol className="space-y-4 px-4 py-5">
            {START_STEPS.map(([title, body], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[rgb(var(--state-success-bg))] text-sm font-bold text-[rgb(var(--state-success-fg))]">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{t(title)}</span>
                  <span className="mt-0.5 block text-sm text-[rgb(var(--text-tertiary))]">{t(body)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    )
  }

  const gradeLabel = grade ? gradeLabelOf(grade, t) : t('generateInvoices.unknownGrade')
  const studentFirstName = student.studentName.split(' ')[0] || student.studentName
  const broughtForwardHint =
    owedNow > 0 && invoice.includeBalanceBroughtForward
      ? t('generateInvoices.settings.broughtForwardOwes', {
          name: studentFirstName,
          owed: format(owedNow),
          total: format(owedNow + totals.total),
        })
      : undefined

  return (
    <>
      <section
        aria-label={t('generateInvoices.student.region')}
        className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] px-4 py-3.5"
      >
        <Avatar name={student.studentName} size="md" className="flex-none" />
        <div className="min-w-48 flex-1">
          <p className="text-base font-semibold text-[rgb(var(--text-primary))]">{student.studentName}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-tertiary))]">
            <span>{gradeLabel}</span>
            {student.studentNumber && (
              <>
                <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
                <span className="font-mono text-xs">{student.studentNumber}</span>
              </>
            )}
            <span className="h-0.5 w-0.5 rounded-full bg-[rgb(var(--text-disabled))]" aria-hidden="true" />
            <Link to="/accounts" className="inline-flex items-center gap-1 font-medium text-[rgb(var(--state-success-fg))] hover:underline">
              {t('generateInvoices.student.viewAccount')}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </p>
        </div>
        {payables && (
          <div className="flex items-center gap-4">
            <span className="text-right">
              <span className="block text-2xs font-semibold uppercase tracking-wider text-[rgb(var(--text-tertiary))]">
                {t('generateInvoices.student.owesNow')}
              </span>
              <span className="block font-mono text-base font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                {format(owedNow)}
              </span>
            </span>
            {overdueCount > 0 ? (
              <span className="rounded-full bg-[rgb(var(--state-danger-bg))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--state-danger-fg))]">
                {t('generateInvoices.student.overdue', { count: overdueCount })}
              </span>
            ) : owedNow === 0 ? (
              <span className="rounded-full bg-[rgb(var(--state-success-bg))] px-2 py-0.5 text-xs font-medium text-[rgb(var(--state-success-fg))]">
                {t('generateInvoices.student.nothingOwed')}
              </span>
            ) : null}
          </div>
        )}
        <Button variant="outline" size="sm" onClick={() => changeStudent(null)}>
          <Search className="mr-1.5 h-3.5 w-3.5" />
          {t('generateInvoices.student.change')}
        </Button>
      </section>

      {!grade && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-[rgb(var(--state-warning-border)/0.4)] bg-[rgb(var(--state-warning-bg)/0.5)] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />
          {t('generateInvoices.student.gradeUnknown')}
        </p>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
        <div className="min-w-0 space-y-4">
          {feesQuery.isLoading ? (
            <p className="flex items-center gap-2 py-8 text-sm text-[rgb(var(--text-tertiary))]">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t('generateInvoices.loading')}
            </p>
          ) : yearFees.length === 0 ? (
            <p className="rounded-xl border border-[rgb(var(--border-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
              {t('generateInvoices.charges.noFees', { year: invoice.academicYear })}
            </p>
          ) : (
            <ChargesTable
              variant="one"
              fees={yearFees}
              subtitle={
                grade
                  ? t('generateInvoices.charges.forGrade', { grade: gradeLabel, year: invoice.academicYear })
                  : t('generateInvoices.charges.forYear', { year: invoice.academicYear })
              }
              selected={selected}
              onToggle={toggleFee}
              applies={applies}
              gradeLabel={gradeLabel}
              billedOn={billedOn}
              discounts={discounts}
              onDiscountChange={(id, value) => setDiscounts((prev) => ({ ...prev, [id]: value }))}
              overDiscounted={totals.overDiscounted}
              customLines={customLines}
              onCustomLinesChange={setCustomLines}
              format={format}
            />
          )}
        </div>

        <aside aria-label={t('generateInvoices.one.panelRegion')} className="min-w-0 xl:sticky xl:top-4">
          <section className={CARD}>
            <div className={CARD_HEAD}>
              <FileText className="h-4 w-4" />
              <h2 className={CARD_TITLE}>{t('generateInvoices.one.panelRegion')}</h2>
            </div>
            <div className="p-4">
              <InvoiceSettingsFields
                variant="one"
                value={invoice}
                onChange={changeInvoice}
                academicYears={academicYears}
                settings={settings}
                broughtForwardHint={broughtForwardHint}
                showErrors={showErrors}
              />
            </div>
            <div className="space-y-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 pb-4 pt-3.5 text-sm">
              <Line label={t('generateInvoices.one.feesLine', { count: totals.feeCount })} value={format(totals.feesSubtotal)} />
              {totals.oneOffCount > 0 && (
                <Line label={t('generateInvoices.one.oneOffLine', { count: totals.oneOffCount })} value={format(totals.oneOffSubtotal)} />
              )}
              {totals.discountTotal > 0 && (
                <Line label={t('generateInvoices.one.discounts')} value={`− ${format(totals.discountTotal)}`} />
              )}
              {totals.taxTotal > 0 && <Line label={t('generateInvoices.one.tax')} value={format(totals.taxTotal)} />}
              <div className="flex items-baseline justify-between gap-3 border-t border-[rgb(var(--border-primary))] pt-2">
                <span className="font-semibold text-[rgb(var(--text-primary))]">{t('generateInvoices.one.total')}</span>
                <span className="font-mono text-xl font-bold tabular-nums text-[rgb(var(--text-primary))]">
                  {format(totals.total)}
                </span>
              </div>
              {totals.total > 0 && (
                <p className="text-xs text-[rgb(var(--text-tertiary))]">{amountInWords(totals.total)}</p>
              )}
              {submitError && (
                <p role="alert" className="rounded-lg bg-[rgb(var(--state-danger-bg))] px-3 py-2 text-xs text-[rgb(var(--state-danger-fg))]">
                  {submitError}
                </p>
              )}
              <Button
                className="mt-1.5 h-12 w-full text-base"
                onClick={() => submit(true)}
                disabled={generate.isPending}
              >
                {pendingIssue === true && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {pendingIssue === true
                  ? t('generateInvoices.one.working')
                  : totals.total > 0
                    ? t('generateInvoices.one.issue', { amount: format(totals.total) })
                    : t('generateInvoices.one.issueShort')}
              </Button>
              <Button variant="outline" className="w-full" onClick={() => submit(false)} disabled={generate.isPending}>
                {pendingIssue === false && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('generateInvoices.one.draft')}
              </Button>
              <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('generateInvoices.one.issueHelp')}</p>
            </div>
          </section>
        </aside>
      </div>

      <AnimatePresence>
        {agreementConflict && (
          <AgreementActiveDialog
            schoolId={schoolId}
            agreementId={agreementConflict.agreementId}
            existingInvoiceId={agreementConflict.existingInvoiceId}
            coveredFeeTypes={agreementConflict.coveredFeeTypes ?? []}
            onOverride={() => submit(lastIssue, true)}
            isOverriding={generate.isPending}
            onClose={() => setAgreementConflict(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-[rgb(var(--text-secondary))]">
      <span>{label}</span>
      <span className="font-mono tabular-nums">{value}</span>
    </div>
  )
}
