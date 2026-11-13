/**
 * Record Manual Payment Page
 *
 * Admin page for recording cash, bank transfer, or cheque payments.
 * Select a student (or their family) → see everything owed: each open invoice
 * and what is left of a previous balance → type the amount received, which
 * fills the rows oldest first → method, date, record. One payment can clear
 * all of it. On success the page opens the new receipt.
 * Route: /finance/payments/record
 */

import { useState, useCallback, useMemo, useEffect, useRef, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Button, SegmentedControl } from '@edforge/ui'
import { AlertTriangle, ArrowRight, FileText, Info, Loader2 } from 'lucide-react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useAppStore } from '../../../stores/app.store'
import {
  useRecordManualPayment,
  useStudentPayables,
  useStudentFamily,
  useFamilyOpenInvoices,
  useInvoice,
} from '@edforge/finance-services'
import type { RecordManualPaymentDto } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { amountInWords } from '../../../utils/amount-in-words'
import type { SelectedStudent } from '../../../components/billing/StudentSearchInput'
import {
  OwedSummaryBand,
  OwedTable,
  PayerStrip,
  PaymentPanel,
  RecordPaymentButton,
  RecordPaymentStart,
  type AllocationInvoice,
  type AllocationPreviousBalance,
  type ManualMethod,
  type PaymentStatusTone,
  type QuickFill,
} from '../../../components/billing/record-payment'
import {
  extractValidationErrors,
  extractApiMessage,
  extractApiErrorCode,
  type ApiValidationError,
} from '../../../lib/api-validation-errors'
import { paidDateRefusal } from '../../../lib/finance-error-messages'
import {
  allocateEverything,
  allocateOverdue,
  allocatedTotal,
  buildManualPaymentTargets,
  spreadAmount,
  summarizeOwed,
  validatePaymentAllocation,
} from './payment-allocation'
import { amountInputValue, parseAmountInput, roundMoney, sanitizeAmountInput } from '../../../utils/amount'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { isFuturePaidDate, utcDayStart } from '../../../utils/school-date'

type PaymentMode = 'single' | 'family'

// Mirrors recordManualPaymentSchema: amount .positive().max(10_000_000),
// referenceNumber .max(100), notes .max(500).
const MAX_PAYMENT_AMOUNT = 10_000_000
const MAX_REFERENCE_LENGTH = 100
const MAX_NOTES_LENGTH = 500

/** The amount-received field's text for a set of row amounts. */
function receivedFor(allocations: Record<string, string>): string {
  const total = allocatedTotal(allocations)
  return amountInputValue(total)
}

/**
 * Server codes that mean the figures on screen are out of date: another
 * payment landed, or a previous balance was revised, since they were loaded.
 */
const STALE_FIGURES_CODES = new Set([
  'PAYMENT_APPLICATION_EXCEEDS_DUE',
  'PAYMENT_EXCEEDS_ALLOCATABLE',
  'CONCURRENT_UPDATE',
])

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function RecordPaymentPage() {
  const { t, i18n } = useTranslation('payments')
  const navigate = useNavigate()
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format: formatCurr } = useCurrency(settings)
  const searchParams = useSearch({ strict: false }) as {
    invoiceId?: string
    amount?: string
    studentId?: string
    studentName?: string
  }

  const [mode, setMode] = useState<PaymentMode>('single')
  // `?studentId=` (from an invoice's payment drawer) opens on that student.
  const [selectedStudent, setSelectedStudent] = useState<SelectedStudent | null>(() =>
    searchParams.studentId
      ? { studentId: searchParams.studentId, studentName: searchParams.studentName ?? '' }
      : null,
  )
  // Set only by a deep link (`?invoiceId=`): pay that one invoice without
  // picking a student. Cleared as soon as a student is chosen.
  const [invoiceId, setInvoiceId] = useState(searchParams.invoiceId ?? '')
  const [paymentMethod, setPaymentMethod] = useState<ManualMethod>('cash')
  // A deep link's ?amount= is typed text from a URL: it passes the same sanitiser as the field.
  const [amount, setAmount] = useState(() => sanitizeAmountInput(String(searchParams.amount ?? '')))
  const [referenceNumber, setReferenceNumber] = useState('')
  // Set by a refusal for a missing reference: marks and focuses the field.
  const [referenceInvalid, setReferenceInvalid] = useState(false)
  const schoolToday = useSchoolToday()
  const [paidDate, setPaidDate] = useState(schoolToday)
  const paidDateTouched = useRef(false)
  const [notes, setNotes] = useState('')
  // Backend 400 validation errors from the last failed submit, verbatim.
  const [submitErrors, setSubmitErrors] = useState<ApiValidationError[]>([])
  // Target key (invoiceId, or previousBalanceKey(studentId)) → raw amount input.
  const [allocations, setAllocations] = useState<Record<string, string>>({})
  // "Amount received": typing it fills the rows oldest first; editing a row
  // sets it to the rows' sum.
  const [received, setReceived] = useState('')
  // One key per distinct request: a retry of the same payment reuses it, so
  // the server returns the first result instead of recording twice.
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)
  // An untouched date follows the school's day, except while a request is
  // held for retry: a retry across midnight must send the same body.
  useEffect(() => {
    if (!paidDateTouched.current && !idempotencyRef.current) setPaidDate(schoolToday)
  }, [schoolToday])
  // Days late are counted from the school's day, not the device's.
  const now = useMemo(() => utcDayStart(schoolToday), [schoolToday])

  const recordMutation = useRecordManualPayment(schoolId ?? '')

  const parsedAmount = parseAmountInput(amount)

  // ── Family mode data ─────────────────────────────────────────────────────
  const familyStudentId = mode === 'family' ? selectedStudent?.studentId ?? null : null
  const { data: studentFamily, isLoading: familyLoading } = useStudentFamily(
    schoolId ?? '',
    familyStudentId,
  )
  const family = studentFamily?.family ?? null
  const {
    data: familyOpenInvoices,
    isLoading: openInvoicesLoading,
    refetch: refetchFamilyOpenInvoices,
  } = useFamilyOpenInvoices(schoolId ?? '', mode === 'family' ? family?.id ?? null : null)

  const openInvoices = useMemo(
    () => familyOpenInvoices?.openInvoices ?? [],
    [familyOpenInvoices],
  )
  const suggestedAllocation = useMemo(
    () => familyOpenInvoices?.suggestedAllocation ?? [],
    [familyOpenInvoices],
  )

  // ── Student mode data ────────────────────────────────────────────────────
  const payablesStudentId = mode === 'single' ? selectedStudent?.studentId ?? null : null
  const {
    data: studentPayables,
    isLoading: payablesLoading,
    isError: payablesFailed,
    refetch: refetchPayables,
  } = useStudentPayables(schoolId ?? '', payablesStudentId)

  // ── Deep link: the one invoice being paid ────────────────────────────────
  const isDeepLink = mode === 'single' && !selectedStudent && !!invoiceId.trim()
  const { data: linkedInvoice } = useInvoice(schoolId ?? '', isDeepLink ? invoiceId : '')

  // ── What can be paid, in either mode ─────────────────────────────────────
  const targetInvoices: AllocationInvoice[] = useMemo(() => {
    if (mode === 'family') {
      return openInvoices.map((inv) => ({
        invoiceId: inv.invoiceId,
        invoiceNumber: inv.invoiceNumber,
        studentId: inv.studentId,
        studentName: inv.studentName,
        amountDue: inv.amountDue,
        dueDate: inv.dueDate,
        gradeLevel: inv.gradeLevel,
      }))
    }
    return (studentPayables?.openInvoices ?? []).map((inv) => {
      const items = inv.lineItems ?? []
      return {
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        studentId: inv.studentId,
        studentName: selectedStudent?.studentName ?? inv.studentName,
        amountDue: inv.amountDue,
        dueDate: inv.dueDate,
        description:
          items.length === 0
            ? undefined
            : items.length === 1
              ? items[0].description
              : t('recordPayment.table.moreItems', {
                  first: items[0].description,
                  count: items.length - 1,
                }),
      }
    })
  }, [mode, openInvoices, studentPayables, selectedStudent, t])

  const targetPreviousBalances: AllocationPreviousBalance[] = useMemo(() => {
    if (mode === 'family') {
      return (familyOpenInvoices?.students ?? [])
        .filter((s) => (s.previousBalanceRemaining ?? 0) > 0)
        .map((s) => ({
          studentId: s.studentId,
          studentName: s.studentName,
          remaining: s.previousBalanceRemaining ?? 0,
        }))
    }
    const remaining = studentPayables?.previousBalanceRemaining ?? 0
    return selectedStudent && remaining > 0
      ? [{ studentId: selectedStudent.studentId, studentName: selectedStudent.studentName, remaining }]
      : []
  }, [mode, familyOpenInvoices, studentPayables, selectedStudent])

  // Prefill the rows with everything owed once the figures resolve; in family
  // mode the invoices take the server's suggestion. Keyed on a signature of
  // the figures, so it re-seeds when they change (a new student or family, or
  // a refresh after a stale submit) and never on a keystroke.
  const targetSignature = useMemo(
    () =>
      [
        mode,
        ...targetInvoices.map((inv) => `${inv.invoiceId}:${inv.amountDue}`),
        ...targetPreviousBalances.map((p) => `previous:${p.studentId}:${p.remaining}`),
        ...suggestedAllocation.map((s) => `suggested:${s.invoiceId}:${s.amount}`),
      ].join('|'),
    [mode, targetInvoices, targetPreviousBalances, suggestedAllocation],
  )
  useEffect(() => {
    const next = allocateEverything(targetInvoices, targetPreviousBalances)
    if (mode === 'family') {
      const suggestedById = new Map(suggestedAllocation.map((s) => [s.invoiceId, s.amount]))
      for (const inv of targetInvoices) {
        const suggested = suggestedById.get(inv.invoiceId)
        next[inv.invoiceId] = suggested != null ? amountInputValue(suggested) : ''
      }
    }
    setAllocations(next)
    setReceived(receivedFor(next))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetSignature])

  const paymentTargets = useMemo(
    () => buildManualPaymentTargets(allocations, targetInvoices, targetPreviousBalances),
    [allocations, targetInvoices, targetPreviousBalances],
  )
  const targetCount = 'applications' in paymentTargets
    ? paymentTargets.applications.length
    : paymentTargets.amount > 0 ? 1 : 0

  const summary = useMemo(
    () => summarizeOwed(targetInvoices, targetPreviousBalances, allocations, now),
    [targetInvoices, targetPreviousBalances, allocations, now],
  )

  const hasTargets = targetInvoices.length > 0 || targetPreviousBalances.length > 0
  const figuresReady = mode === 'family'
    ? !!family && !familyLoading && !openInvoicesLoading
    : !!selectedStudent && !payablesLoading && !payablesFailed

  // Unified "amount to be recorded": the typed amount for a deep link, the sum
  // of the rows otherwise. Drives the button and submit gating.
  const previewAmount = isDeepLink ? parsedAmount : paymentTargets.amount
  const paidDateInFuture = isFuturePaidDate(paidDate, schoolToday)
  const paidDateMissing = paidDate.trim() === ''
  const canSubmit = !paidDateInFuture && !paidDateMissing && (isDeepLink
    ? parsedAmount > 0
    : (mode === 'single' ? !!selectedStudent : !!family) && paymentTargets.amount > 0)

  const idempotencyKeyFor = (dto: RecordManualPaymentDto): string => {
    const signature = JSON.stringify(dto)
    if (idempotencyRef.current?.signature !== signature) {
      idempotencyRef.current = { signature, key: crypto.randomUUID() }
    }
    return idempotencyRef.current.key
  }

  const resetSelection = useCallback(() => {
    setSelectedStudent(null)
    setInvoiceId('')
    setAmount('')
    setAllocations({})
    setReceived('')
    setSubmitErrors([])
  }, [])

  const handleModeChange = useCallback(
    (next: string) => {
      const nextMode = next === 'family' ? 'family' : 'single'
      setMode(nextMode)
      resetSelection()
    },
    [resetSelection],
  )

  const applyAllocations = (next: Record<string, string>) => {
    setAllocations(next)
    setReceived(receivedFor(next))
    setSubmitErrors([])
  }

  const handleAllocationChange = (id: string, value: string) => {
    applyAllocations({ ...allocations, [id]: sanitizeAmountInput(value, allocations[id] ?? '') })
  }

  const handleReceivedChange = (value: string) => {
    const next = sanitizeAmountInput(value, received)
    setReceived(next)
    setAllocations(
      spreadAmount(parseAmountInput(next), targetInvoices, targetPreviousBalances).allocations,
    )
    setSubmitErrors([])
  }

  const handleDeepLinkAmountChange = (value: string) => {
    setAmount((previous) => sanitizeAmountInput(value, previous))
  }

  const handleStudentChange = useCallback(
    (value: SelectedStudent | null) => {
      setSelectedStudent(value)
      // Reset invoice/allocation selection when student changes
      setInvoiceId('')
      setAmount('')
      setAllocations({})
      setReceived('')
      setSubmitErrors([])
    },
    [],
  )

  /**
   * Refuses a submit before it reaches the server. The reason stays on the
   * page beside the button: a toast alone can go unseen, and the form then
   * looks as if the click did nothing.
   */
  const refuseSubmit = (message: string) => {
    setSubmitErrors([{ path: '', message }])
    toast.error(message)
  }

  /** Records the payment, then opens its receipt; on failure keeps the server's explanation on screen. */
  const submitPayment = async (dto: RecordManualPaymentDto, fallbackMessage: string) => {
    setSubmitErrors([])
    try {
      const payment = await recordMutation.mutateAsync({
        ...dto,
        idempotencyKey: idempotencyKeyFor(dto),
      })
      idempotencyRef.current = null
      toast.success(t('recordPayment.recordSuccess'))
      void navigate({
        to: '/payments/$paymentId/receipt',
        params: { paymentId: payment.id },
        search: { recorded: true, invoiceId: payment.invoiceId ?? undefined },
      })
    } catch (err) {
      const validationErrors = extractValidationErrors(err)
      const apiMessage = paidDateRefusal(err, t) ?? extractApiMessage(err)
      const code = extractApiErrorCode(err) ?? ''
      const stale = STALE_FIGURES_CODES.has(code)
      // The retry key belongs to a payment that was voided since. Drop it so
      // pressing Record again records a new payment.
      const voidedKey = code === 'PAYMENT_IDEMPOTENCY_KEY_VOIDED'
      if (voidedKey) idempotencyRef.current = null
      setSubmitErrors([
        ...(validationErrors.length > 0
          ? validationErrors
          : apiMessage
            ? [{ path: '', message: apiMessage }]
            : []),
        ...(stale ? [{ path: '', message: t('recordPayment.allocation.staleRefreshed') }] : []),
        ...(voidedKey ? [{ path: '', message: t('recordPayment.allocation.voidedKeyRetry') }] : []),
      ])
      if (stale) {
        // Reload what is owed; the rows re-seed from the fresh figures.
        if (mode === 'family') void refetchFamilyOpenInvoices()
        else void refetchPayables()
      }
      toast.error(validationErrors[0]?.message ?? apiMessage ?? fallbackMessage)
    }
  }

  /** Refuses a submit for a missing cheque number / bank reference, naming the field. */
  const refuseReference = () => {
    setReferenceInvalid(true)
    refuseSubmit(
      t(
        paymentMethod === 'cheque'
          ? 'recordPayment.panel.referenceRequiredCheque'
          : 'recordPayment.panel.referenceRequiredBank',
      ),
    )
  }

  const referenceMissing =
    (paymentMethod === 'bank_transfer' || paymentMethod === 'cheque') && !referenceNumber.trim()

  const handleDeepLinkSubmit = async () => {
    if (parsedAmount <= 0) {
      refuseSubmit(t('recordPayment.validAmountError'))
      return
    }
    if (parsedAmount > MAX_PAYMENT_AMOUNT) {
      refuseSubmit(
        t('recordPayment.amountTooLarge', {
          max: formatCurr(MAX_PAYMENT_AMOUNT),
        }),
      )
      return
    }
    if (referenceMissing) {
      refuseReference()
      return
    }
    // `currency` is intentionally omitted: the backend always inherits it
    // from the invoice and rejects any mismatch (PAYMENT_CURRENCY_MISMATCH).
    await submitPayment(
      {
        invoiceId: invoiceId.trim(),
        gateway: paymentMethod,
        amount: parsedAmount,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        paidDate: paidDate || undefined,
      },
      t('recordPayment.recordFailed'),
    )
  }

  const handleAllocationSubmit = async () => {
    if (mode === 'family' && !family) {
      refuseSubmit(t('recordPayment.family.noFamilyError'))
      return
    }
    const validation = validatePaymentAllocation(
      allocations,
      targetInvoices,
      targetPreviousBalances,
      { allowSingleInvoice: mode === 'single' },
    )
    if (!validation.valid) {
      const messages = [...new Set(validation.errors)].map((key) => t(key))
      setSubmitErrors(messages.map((message) => ({ path: '', message })))
      toast.error(messages[0])
      return
    }
    if (paymentTargets.amount > MAX_PAYMENT_AMOUNT) {
      refuseSubmit(
        t('recordPayment.amountTooLarge', {
          max: formatCurr(MAX_PAYMENT_AMOUNT),
        }),
      )
      return
    }
    if (referenceMissing) {
      refuseReference()
      return
    }
    // `currency` omitted: inherited from the invoices, or from the school
    // when only a previous balance is paid.
    await submitPayment(
      {
        ...paymentTargets,
        ...(mode === 'family' && family ? { familyId: family.id } : {}),
        gateway: paymentMethod,
        referenceNumber: referenceNumber.trim() || undefined,
        notes: notes.trim() || undefined,
        paidDate: paidDate || undefined,
      },
      t(mode === 'family' ? 'recordPayment.family.recordFailed' : 'recordPayment.recordFailed'),
    )
  }

  const handleSubmit = () =>
    isDeepLink ? handleDeepLinkSubmit() : handleAllocationSubmit()

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('recordPayment.selectSchool')}
      </div>
    )
  }

  // ── What the payment panel says ──────────────────────────────────────────
  const excess = roundMoney(parseAmountInput(received) - summary.paying)
  let status: { tone: PaymentStatusTone; text: string } | null = null
  if (!isDeepLink && figuresReady && hasTargets) {
    if (summary.overAllocated) {
      status = { tone: 'over', text: t('recordPayment.panel.statusOverRow') }
    } else if (excess > 0) {
      status = { tone: 'over', text: t('recordPayment.panel.statusExcess', { amount: formatCurr(excess) }) }
    } else if (summary.paying <= 0) {
      status = { tone: 'empty', text: t('recordPayment.panel.statusEmpty') }
    } else if (summary.leftAfter <= 0) {
      status = { tone: 'ok', text: t('recordPayment.panel.statusClearsAll') }
    } else {
      status = {
        tone: 'part',
        text: t(
          summary.partCount > 0 ? 'recordPayment.panel.statusPartialWithPart' : 'recordPayment.panel.statusPartial',
          {
            cleared: summary.clearedCount,
            total: summary.rowCount,
            part: summary.partCount,
            amount: formatCurr(summary.leftAfter),
          },
        ),
      }
    }
  }

  const quickFills: QuickFill[] = []
  if (!isDeepLink && figuresReady && hasTargets) {
    quickFills.push({
      label: t('recordPayment.panel.fillAll'),
      amount: summary.totalOwed,
      onSelect: () => applyAllocations(allocateEverything(targetInvoices, targetPreviousBalances)),
    })
    if (summary.overdueTotal > 0 && summary.overdueTotal < summary.totalOwed) {
      quickFills.push({
        label: t('recordPayment.panel.fillOverdue'),
        amount: summary.overdueTotal,
        onSelect: () => applyAllocations(allocateOverdue(targetInvoices, targetPreviousBalances, now)),
      })
    }
  }
  if (isDeepLink && linkedInvoice && linkedInvoice.amountDue > 0) {
    quickFills.push({
      label: t('recordPayment.panel.fillDue'),
      amount: linkedInvoice.amountDue,
      onSelect: () => setAmount(amountInputValue(linkedInvoice.amountDue)),
    })
  }

  const payerName = mode === 'family' ? family?.name : selectedStudent?.studentName
  const applyingTo = isDeepLink
    ? linkedInvoice?.invoiceNumber ?? null
    : targetCount > 0 && payerName
      ? t('recordPayment.panel.applyingItems', { count: targetCount, name: payerName })
      : null

  const buttonLabel =
    previewAmount > 0
      ? t('recordPayment.panel.recordAmount', { amount: formatCurr(previewAmount) })
      : t('recordPayment.title')
  const submitButton = (
    <RecordPaymentButton
      label={buttonLabel}
      disabled={!canSubmit}
      pending={recordMutation.isPending}
      onClick={() => void handleSubmit()}
    />
  )

  const panel = (
    <PaymentPanel
      currency={settings.currency}
      format={formatCurr}
      amountLabel={t('recordPayment.panel.amountReceived')}
      amountValue={isDeepLink ? amount : received}
      onAmountChange={isDeepLink ? handleDeepLinkAmountChange : handleReceivedChange}
      amountHint={
        isDeepLink
          ? linkedInvoice ? t('recordPayment.panel.owed', { amount: formatCurr(linkedInvoice.amountDue) }) : undefined
          : figuresReady && hasTargets
            ? t('recordPayment.panel.owed', { amount: formatCurr(summary.totalOwed) })
            : undefined
      }
      quickFills={quickFills}
      onClear={!isDeepLink && figuresReady && hasTargets ? () => applyAllocations(spreadAmount(0, targetInvoices, targetPreviousBalances).allocations) : undefined}
      status={status}
      method={paymentMethod}
      onMethodChange={(method) => {
        setPaymentMethod(method)
        setReferenceInvalid(false)
      }}
      reference={referenceNumber}
      onReferenceChange={(value) => {
        setReferenceNumber(value)
        setReferenceInvalid(false)
      }}
      referenceInvalid={referenceInvalid}
      maxReferenceLength={MAX_REFERENCE_LENGTH}
      paidDate={paidDate}
      paidDateError={
        paidDateMissing
          ? t('recordPayment.paidDateRequired')
          : paidDateInFuture
            ? t('recordPayment.paidDateFuture')
            : undefined
      }
      maxPaidDate={schoolToday}
      onPaidDateChange={(value: string) => {
        paidDateTouched.current = true
        setPaidDate(value)
      }}
      calendarSystem={settings.calendarSystem}
      notes={notes}
      onNotesChange={setNotes}
      maxNotesLength={MAX_NOTES_LENGTH}
      applyingTo={applyingTo}
      amountInWords={previewAmount > 0 ? amountInWords(previewAmount, i18n.language === 'ne' ? 'ne' : 'en') : null}
      submitErrors={submitErrors}
      submit={submitButton}
    />
  )

  const loading = (label: string) => (
    <div className="flex items-center justify-center rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))] py-10">
      <Loader2 className="h-4 w-4 animate-spin text-[rgb(var(--action-secondary-fg))]" />
      <span className="ml-2 text-sm text-[rgb(var(--text-tertiary))]">{label}</span>
    </div>
  )

  const owedTable = (
    <OwedTable
      invoices={targetInvoices}
      previousBalances={targetPreviousBalances}
      allocations={allocations}
      onChange={handleAllocationChange}
      summary={summary}
      format={formatCurr}
      settings={settings}
      grouped={mode === 'family'}
      emptyMessage={t(
        mode === 'family'
          ? 'recordPayment.allocation.familyNothingOwed'
          : 'recordPayment.allocation.nothingOwed',
      )}
      now={now}
    />
  )

  let leftColumn: ReactNode
  if (isDeepLink) {
    leftColumn = (
      <section className="rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
        <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
          <FileText className="h-4 w-4 text-[rgb(var(--text-tertiary))]" />
          <h2 className="text-sm font-semibold text-[rgb(var(--text-primary))]">
            {t('recordPayment.deepLink.title')}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-4">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-base font-semibold text-[rgb(var(--text-primary))]">
              {linkedInvoice?.invoiceNumber ?? invoiceId}
            </p>
            {linkedInvoice && (
              <p className="mt-0.5 text-sm text-[rgb(var(--text-tertiary))]">
                {linkedInvoice.studentName}
                {linkedInvoice.dueDate &&
                  ` · ${t('recordPayment.deepLink.due', { date: formatDate(linkedInvoice.dueDate, settings) })}`}
              </p>
            )}
          </div>
          {linkedInvoice && (
            <p className="text-right">
              <span className="block text-xs text-[rgb(var(--text-tertiary))]">{t('recordPayment.table.owed')}</span>
              <span className="font-mono text-base font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                {formatCurr(linkedInvoice.amountDue)}
              </span>
            </p>
          )}
          <Link
            to="/invoices/$invoiceId"
            params={{ invoiceId }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[rgb(var(--state-success-fg))] hover:underline"
          >
            {t('recordPayment.deepLink.open')}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>
    )
  } else if (mode === 'single') {
    leftColumn = payablesLoading
      ? loading(t('recordPayment.loadingInvoices'))
      : payablesFailed
        ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-[rgb(var(--state-danger-border)/0.4)] bg-[rgb(var(--state-danger-bg)/0.10)] px-4 py-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[rgb(var(--state-danger-fg))]" />
            <div className="space-y-2">
              <p className="text-sm text-[rgb(var(--state-danger-fg))]">{t('recordPayment.allocation.loadFailed')}</p>
              <Button variant="outline" size="sm" onClick={() => void refetchPayables()}>
                {t('recordPayment.allocation.retry')}
              </Button>
            </div>
          </div>
        )
        : owedTable
  } else {
    leftColumn = familyLoading
      ? loading(t('recordPayment.family.loadingFamily'))
      : !family
        ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--state-info-bg)/0.12)] px-4 py-3">
            <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-[rgb(var(--state-info-fg))]" />
            <p className="text-sm text-[rgb(var(--text-secondary))]">{t('recordPayment.family.noFamily')}</p>
          </div>
        )
        : openInvoicesLoading
          ? loading(t('recordPayment.loadingInvoices'))
          : owedTable
  }

  const started = isDeepLink || !!selectedStudent

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">{t('recordPayment.title')}</h1>
          <p className="mt-0.5 text-sm text-[rgb(var(--text-secondary))]">{t('recordPayment.description')}</p>
        </div>
        <SegmentedControl
          aria-label={t('recordPayment.family.modeAria')}
          value={mode}
          onChange={handleModeChange}
          tabs={[
            { id: 'single', label: t('recordPayment.family.modeSingle') },
            { id: 'family', label: t('recordPayment.family.modeFamily') },
          ]}
        />
      </div>

      {!started ? (
        <RecordPaymentStart schoolId={schoolId} family={mode === 'family'} onPick={handleStudentChange} />
      ) : (
        <>
          {selectedStudent && (
            <PayerStrip
              // A `?studentId=` link may come without a name: take it from their invoices.
              student={
                selectedStudent.studentName
                  ? selectedStudent
                  : { ...selectedStudent, studentName: studentPayables?.openInvoices[0]?.studentName ?? '' }
              }
              family={mode === 'family' ? family : null}
              familyStudents={mode === 'family' ? familyOpenInvoices?.students : undefined}
              onChange={() => handleStudentChange(null)}
            />
          )}

          {!isDeepLink && figuresReady && hasTargets && (
            <OwedSummaryBand summary={summary} family={mode === 'family'} format={formatCurr} />
          )}

          {/* Two columns once the table fits beside the panel; stacked below. */}
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22.5rem]">
            <div className="min-w-0 space-y-4">{leftColumn}</div>
            <aside className="min-w-0 xl:sticky xl:top-4">{panel}</aside>
          </div>
        </>
      )}
    </div>
  )
}
