/**
 * Record Manual Payment Page
 *
 * Admin page for recording cash, bank transfer, or cheque payments.
 * Select a student (or their family) → see everything owed: each open invoice
 * and what is left of a previous balance → enter what is being paid toward
 * each → fill payment details. One payment can clear all of it.
 * Route: /finance/billing/payments/record
 */

import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { Button, SegmentedControl } from '@edforge/ui'
import {
  Loader2,
  Banknote,
  CheckCircle2,
  RotateCcw,
  FileText,
  Info,
  AlertTriangle,
  Receipt,
} from 'lucide-react'
import { Link, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { UuidBadge } from '@edforge/archetype'
import { useAppStore } from '../../../stores/app.store'
import {
  useRecordManualPayment,
  useStudentPayables,
  useStudentFamily,
  useFamilyOpenInvoices,
} from '@edforge/finance-services'
import {
  formatGatewayLabel,
  type Payment,
  type RecordManualPaymentDto,
} from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { formatDate } from '../../../utils/format-date'
import { StudentSearchInput } from '../../../components/billing/StudentSearchInput'
import {
  PaymentAllocationList,
  type AllocationInvoice,
  type AllocationPreviousBalance,
} from '../../../components/billing/payments/PaymentAllocationList'
import {
  extractValidationErrors,
  extractApiMessage,
  extractApiErrorCode,
  type ApiValidationError,
} from '../../../lib/api-validation-errors'
import {
  allocateEverything,
  buildManualPaymentTargets,
  spreadAmount,
  validatePaymentAllocation,
} from './payment-allocation'

type PaymentMode = 'single' | 'family'

type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque'

// Mirrors recordManualPaymentSchema: amount .positive().max(10_000_000),
// referenceNumber .max(100), notes .max(500).
const MAX_PAYMENT_AMOUNT = 10_000_000
const MAX_REFERENCE_LENGTH = 100
const MAX_NOTES_LENGTH = 500

function todayISO(): string {
  return new Date().toISOString().split('T')[0]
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

type Translate = (key: string, options?: Record<string, unknown>) => string

function formatPaymentMethod(method: string, t: Translate): string {
  const key = method === 'bank_transfer' ? 'bankTransfer' : method
  return t(`gateway.${key}`, { defaultValue: formatGatewayLabel(method) })
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function RecordPaymentPage() {
  const { t } = useTranslation('payments')
  const schoolId = useAppStore((s) => s.activeSchoolId)
  const settings = useFinanceSettings()
  const { format: formatCurr } = useCurrency(settings)
  const searchParams = useSearch({ strict: false }) as {
    invoiceId?: string
    amount?: string
  }

  const [mode, setMode] = useState<PaymentMode>('single')
  const [selectedStudent, setSelectedStudent] = useState<{
    studentId: string
    studentName: string
  } | null>(null)
  // Set only by a deep link (`?invoiceId=`): pay that one invoice without
  // picking a student. Cleared as soon as a student is chosen.
  const [invoiceId, setInvoiceId] = useState(searchParams.invoiceId ?? '')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash')
  const [amount, setAmount] = useState(searchParams.amount ?? '')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [paidDate, setPaidDate] = useState(todayISO())
  const [notes, setNotes] = useState('')
  // Non-null = success screen; carries the created Payment for the summary.
  const [successPayment, setSuccessPayment] = useState<Payment | null>(null)
  // Backend 400 validation errors from the last failed submit, verbatim.
  const [submitErrors, setSubmitErrors] = useState<ApiValidationError[]>([])
  // Target key (invoiceId, or previousBalanceKey(studentId)) → raw amount input.
  const [allocations, setAllocations] = useState<Record<string, string>>({})
  // "Amount received" helper: spread over the rows oldest first.
  const [received, setReceived] = useState('')
  // One key per distinct request: a retry of the same payment reuses it, so
  // the server returns the first result instead of recording twice.
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null)

  const recordMutation = useRecordManualPayment(schoolId ?? '')

  const parsedAmount = parseFloat(amount) || 0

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

  // ── What can be paid, in either mode ─────────────────────────────────────
  const targetInvoices: AllocationInvoice[] = useMemo(() => {
    if (mode === 'family') return openInvoices
    return (studentPayables?.openInvoices ?? []).map((inv) => ({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      studentId: inv.studentId,
      studentName: selectedStudent?.studentName ?? inv.studentName,
      amountDue: inv.amountDue,
    }))
  }, [mode, openInvoices, studentPayables, selectedStudent])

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
        next[inv.invoiceId] = suggested != null && suggested > 0 ? String(suggested) : ''
      }
    }
    setAllocations(next)
    setReceived('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetSignature])

  const paymentTargets = useMemo(
    () => buildManualPaymentTargets(allocations, targetInvoices, targetPreviousBalances),
    [allocations, targetInvoices, targetPreviousBalances],
  )
  const targetCount = 'applications' in paymentTargets
    ? paymentTargets.applications.length
    : paymentTargets.amount > 0 ? 1 : 0

  // A deep link pays one known invoice by amount, with no student chosen.
  const isDeepLink = mode === 'single' && !selectedStudent && !!invoiceId.trim()
  const hasTargets = targetInvoices.length > 0 || targetPreviousBalances.length > 0

  // Unified "amount to be recorded": the typed amount for a deep link, the sum
  // of the rows otherwise. Drives Preview + Submit gating.
  const previewAmount = isDeepLink ? parsedAmount : paymentTargets.amount
  const canSubmit = isDeepLink
    ? parsedAmount > 0
    : (mode === 'single' ? !!selectedStudent : !!family) && paymentTargets.amount > 0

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

  const handleAllocationChange = useCallback((id: string, value: string) => {
    setAllocations((prev) => ({ ...prev, [id]: value }))
    setSubmitErrors([])
  }, [])

  const handleStudentChange = useCallback(
    (value: { studentId: string; studentName: string } | null) => {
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

  const handleSpread = () => {
    const total = parseFloat(received) || 0
    if (total <= 0) {
      toast.error(t('recordPayment.validAmountError'))
      return
    }
    const spread = spreadAmount(total, targetInvoices, targetPreviousBalances)
    setAllocations(spread.allocations)
    if (spread.unallocated > 0) {
      toast.warning(
        t('recordPayment.allocation.spreadLeftover', { amount: formatCurr(spread.unallocated) }),
      )
    }
  }

  const handleFillEverything = () => {
    setAllocations(allocateEverything(targetInvoices, targetPreviousBalances))
    setReceived('')
  }

  /**
   * Refuses a submit before it reaches the server. The reason stays on the
   * page beside the button: a toast alone can go unseen, and the form then
   * looks as if the click did nothing.
   */
  const refuseSubmit = (message: string) => {
    setSubmitErrors([{ path: '', message }])
    toast.error(message)
  }

  /** Records the payment; on failure keeps the server's explanation on screen. */
  const submitPayment = async (dto: RecordManualPaymentDto, fallbackMessage: string) => {
    setSubmitErrors([])
    try {
      const payment = await recordMutation.mutateAsync({
        ...dto,
        idempotencyKey: idempotencyKeyFor(dto),
      })
      idempotencyRef.current = null
      toast.success(t('recordPayment.recordSuccess'))
      setSuccessPayment(payment)
    } catch (err) {
      const validationErrors = extractValidationErrors(err)
      const apiMessage = extractApiMessage(err)
      const stale = STALE_FIGURES_CODES.has(extractApiErrorCode(err) ?? '')
      setSubmitErrors([
        ...(validationErrors.length > 0
          ? validationErrors
          : apiMessage
            ? [{ path: '', message: apiMessage }]
            : []),
        ...(stale ? [{ path: '', message: t('recordPayment.allocation.staleRefreshed') }] : []),
      ])
      if (stale) {
        // Reload what is owed; the rows re-seed from the fresh figures.
        if (mode === 'family') void refetchFamilyOpenInvoices()
        else void refetchPayables()
      }
      toast.error(validationErrors[0]?.message ?? apiMessage ?? fallbackMessage)
    }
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
      refuseSubmit(t('recordPayment.referenceRequired'))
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
      refuseSubmit(t('recordPayment.referenceRequired'))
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

  const handleRecordAnother = () => {
    setMode('single')
    setSelectedStudent(null)
    setInvoiceId('')
    setPaymentMethod('cash')
    setAmount('')
    setReferenceNumber('')
    setPaidDate(todayISO())
    setNotes('')
    setAllocations({})
    setReceived('')
    setSubmitErrors([])
    setSuccessPayment(null)
  }

  if (!schoolId) {
    return (
      <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">
        {t('recordPayment.selectSchool')}
      </div>
    )
  }

  // Success state
  if (successPayment) {
    return (
      <div className="p-6 max-w-lg mx-auto">
        <div className="text-center py-16 space-y-4">
          <CheckCircle2 className="w-16 h-16 mx-auto text-[rgb(var(--state-success-fg))]" />
          <h2 className="text-xl font-semibold text-[rgb(var(--text-primary))]">
            {t('recordPayment.successTitle')}
          </h2>
          <p className="text-sm text-[rgb(var(--text-secondary))]">
            {t('recordPayment.successDescription')}
          </p>
          <div className="space-y-1.5 text-sm">
            {successPayment.receiptNumber && (
              <div className="flex items-center justify-center gap-2 text-[rgb(var(--text-secondary))]">
                <span>{t('recordPayment.successReceiptNumber')}</span>
                <span className="font-mono font-medium text-[rgb(var(--text-primary))]">
                  {successPayment.receiptNumber}
                </span>
              </div>
            )}
            <div className="flex items-center justify-center gap-2 text-[rgb(var(--text-secondary))]">
              <span>{t('recordPayment.successPaymentId')}</span>
              <UuidBadge value={successPayment.id} />
            </div>
          </div>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <Button onClick={handleRecordAnother}>
              <RotateCcw className="w-4 h-4 mr-1.5" />
              {t('recordPayment.recordAnother')}
            </Button>
            <Link
              to="/payments/$paymentId/receipt"
              params={{ paymentId: successPayment.id }}
            >
              <Button variant="outline">
                <Receipt className="w-4 h-4 mr-1.5" />
                {t('recordPayment.viewReceipt')}
              </Button>
            </Link>
            {successPayment.invoiceId ? (
              <Link
                to="/invoices/$invoiceId"
                params={{ invoiceId: successPayment.invoiceId }}
              >
                <Button variant="outline">
                  <FileText className="w-4 h-4 mr-1.5" />
                  {t('recordPayment.viewInvoice')}
                </Button>
              </Link>
            ) : (
              <Link to="/invoices">
                <Button variant="outline">
                  <FileText className="w-4 h-4 mr-1.5" />
                  {t('recordPayment.goToInvoices')}
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-lg mx-auto">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-[rgb(var(--text-primary))]">
            {t('recordPayment.title')}
          </h1>
          <p className="text-sm text-[rgb(var(--text-secondary))] mt-0.5">
            {t('recordPayment.description')}
          </p>
        </div>

        {/* Form */}
        <div className="space-y-5">
          {/* Mode toggle: single invoice (default) vs family payment */}
          <div>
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

          {/* Step 1: Select Student */}
          <div>
            <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('recordPayment.studentRequired')}
            </label>
            <StudentSearchInput
              schoolId={schoolId}
              value={selectedStudent}
              onChange={handleStudentChange}
              placeholder={t('recordPayment.studentSearchPlaceholder')}
            />
          </div>

          {/* Step 2 (student mode): everything this student owes */}
          {mode === 'single' && selectedStudent && (
            <div>
              <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
                {t('recordPayment.allocation.header')}
              </label>
              {payablesLoading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] animate-spin" />
                  <span className="ml-2 text-sm text-[rgb(var(--text-tertiary))]">
                    {t('recordPayment.loadingInvoices')}
                  </span>
                </div>
              ) : payablesFailed ? (
                <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg border border-[rgb(var(--state-danger-border)/0.4)] bg-[rgb(var(--state-danger-bg)/0.10)]">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0 text-[rgb(var(--state-danger-fg))]" />
                  <div className="space-y-2">
                    <p className="text-sm text-[rgb(var(--state-danger-fg))]">
                      {t('recordPayment.allocation.loadFailed')}
                    </p>
                    <Button variant="outline" size="sm" onClick={() => void refetchPayables()}>
                      {t('recordPayment.allocation.retry')}
                    </Button>
                  </div>
                </div>
              ) : (
                <PaymentAllocationList
                  openInvoices={targetInvoices}
                  previousBalances={targetPreviousBalances}
                  allocations={allocations}
                  onChange={handleAllocationChange}
                  format={formatCurr}
                  emptyMessage={t('recordPayment.allocation.nothingOwed')}
                />
              )}
            </div>
          )}

          {/* Step 2 (family mode): resolve family → allocate across siblings */}
          {mode === 'family' && selectedStudent && (
            <div className="space-y-3">
              {familyLoading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] animate-spin" />
                  <span className="ml-2 text-sm text-[rgb(var(--text-tertiary))]">
                    {t('recordPayment.family.loadingFamily')}
                  </span>
                </div>
              ) : !family ? (
                <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg border border-[rgb(var(--border-primary))] bg-[rgb(var(--state-info-bg)/0.12)]">
                  <Info className="w-4 h-4 mt-0.5 flex-shrink-0 text-[rgb(var(--state-info-fg))]" />
                  <p className="text-sm text-[rgb(var(--text-secondary))]">
                    {t('recordPayment.family.noFamily')}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <div className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                      {family.name}
                    </div>
                    <div className="text-xs text-[rgb(var(--text-secondary))]">
                      {t('recordPayment.family.primaryContact', {
                        name: family.primaryContact.name,
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
                      {t('recordPayment.family.allocateHeader')}
                    </label>
                    {openInvoicesLoading ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="w-4 h-4 text-[rgb(var(--action-secondary-fg))] animate-spin" />
                        <span className="ml-2 text-sm text-[rgb(var(--text-tertiary))]">
                          {t('recordPayment.loadingInvoices')}
                        </span>
                      </div>
                    ) : (
                      <PaymentAllocationList
                        openInvoices={targetInvoices}
                        previousBalances={targetPreviousBalances}
                        suggestedAllocation={suggestedAllocation}
                        allocations={allocations}
                        onChange={handleAllocationChange}
                        format={formatCurr}
                        emptyMessage={t('recordPayment.allocation.familyNothingOwed')}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Payment Method */}
          <div>
            <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-2">
              {t('recordPayment.paymentMethodRequired')}
            </label>
            <div className="flex gap-3">
              {([
                { value: 'cash' as const, label: t('gateway.cash') },
                { value: 'bank_transfer' as const, label: t('gateway.bankTransfer') },
                { value: 'cheque' as const, label: t('gateway.cheque') },
              ]).map((method) => (
                <label
                  key={method.value}
                  className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium cursor-pointer transition-colors ${
                    paymentMethod === method.value
                      ? 'border-[rgb(var(--border-focus))] bg-[rgb(var(--state-info-bg)/0.18)] text-[rgb(var(--state-info-fg))]   border-[rgb(var(--border-focus))]'
                      : 'border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-secondary))]'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value={method.value}
                    checked={paymentMethod === method.value}
                    onChange={() => setPaymentMethod(method.value)}
                    className="sr-only"
                  />
                  {method.label}
                </label>
              ))}
            </div>
          </div>

          {/* Amount received: spreads over the rows above, oldest first */}
          {!isDeepLink && hasTargets && (
            <div>
              <label
                htmlFor="amount-received"
                className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1"
              >
                {t('recordPayment.allocation.amountReceived', { currency: settings.currency })}
              </label>
              <div className="flex gap-2">
                <input
                  id="amount-received"
                  type="number"
                  inputMode="decimal"
                  value={received}
                  onChange={(e) => setReceived(e.target.value)}
                  placeholder="0.00"
                  min="0"
                  max={MAX_PAYMENT_AMOUNT}
                  step="0.01"
                  className="min-w-0 flex-1 px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
                />
                <Button variant="outline" onClick={handleSpread}>
                  {t('recordPayment.allocation.spread')}
                </Button>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-xs text-[rgb(var(--text-tertiary))]">
                  {t('recordPayment.allocation.amountReceivedHint')}
                </p>
                <button
                  type="button"
                  onClick={handleFillEverything}
                  className="text-xs font-medium text-[rgb(var(--action-secondary-fg))] hover:underline flex-shrink-0"
                >
                  {t('recordPayment.allocation.fillEverything')}
                </button>
              </div>
            </div>
          )}

          {/* Amount (deep link to one invoice: typed directly) */}
          {isDeepLink && (
            <div>
              <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
                {t('recordPayment.amountRequired', { currency: settings.currency })}
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                min="0"
                max={MAX_PAYMENT_AMOUNT}
                step="0.01"
                className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
              />
            </div>
          )}

          {/* Reference Number (for bank_transfer and cheque) */}
          {(paymentMethod === 'bank_transfer' || paymentMethod === 'cheque') && (
            <div>
              <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
                {t('recordPayment.referenceRequiredLabel')}
              </label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                maxLength={MAX_REFERENCE_LENGTH}
                placeholder={
                  paymentMethod === 'bank_transfer'
                    ? t('recordPayment.bankReferencePlaceholder')
                    : t('recordPayment.chequeReferencePlaceholder')
                }
                className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
              />
            </div>
          )}

          {/* Date Paid */}
          <div>
            <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('recordPayment.datePaid')}
            </label>
            <input
              type="date"
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-medium text-[rgb(var(--text-secondary))] mb-1">
              {t('invoices.notes')}
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              maxLength={MAX_NOTES_LENGTH}
              placeholder={t('recordPayment.notesPlaceholder')}
              className="w-full px-3 py-2 text-sm border border-[rgb(var(--border-primary))] rounded-lg bg-[rgb(var(--background-primary))] text-[rgb(var(--text-primary))] resize-none focus:outline-none focus:ring-2 focus:ring-[rgb(var(--border-focus)/0.35)]"
            />
          </div>
        </div>

        {/* Preview */}
        {previewAmount > 0 && (
          <div className="bg-[rgb(var(--background-secondary))] rounded-lg p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[rgb(var(--text-primary))]">
              {t('recordPayment.preview')}
            </h3>
            <div className="space-y-1.5">
              {isDeepLink ? (
                <div className="flex justify-between text-sm text-[rgb(var(--text-secondary))]">
                  <span>{t('invoices.invoiceNumber')}</span>
                  <span className="font-medium text-[rgb(var(--text-primary))] max-w-[60%] truncate text-right">
                    {invoiceId}
                  </span>
                </div>
              ) : (
                <div className="flex justify-between text-sm text-[rgb(var(--text-secondary))]">
                  <span>{t('recordPayment.allocation.previewLabel')}</span>
                  <span className="font-medium text-[rgb(var(--text-primary))] max-w-[60%] truncate text-right">
                    {t('recordPayment.allocation.previewTargets', {
                      count: targetCount,
                      name: (mode === 'family' ? family?.name : selectedStudent?.studentName) ?? '--',
                    })}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm text-[rgb(var(--text-secondary))]">
                <span>{t('recordPayment.method')}</span>
                <span className="font-medium text-[rgb(var(--text-primary))]">
                  {formatPaymentMethod(paymentMethod, t)}
                </span>
              </div>
              {referenceNumber && (
                <div className="flex justify-between text-sm text-[rgb(var(--text-secondary))]">
                  <span>{t('recordPayment.reference')}</span>
                  <span className="font-medium text-[rgb(var(--text-primary))]">
                    {referenceNumber}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm text-[rgb(var(--text-secondary))]">
                <span>{t('paymentsList.date')}</span>
                <span className="font-medium text-[rgb(var(--text-primary))]">
                  {paidDate ? formatDate(paidDate, settings) : '--'}
                </span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-[rgb(var(--text-primary))] border-t border-[rgb(var(--border-primary))] pt-2 mt-2">
                <span>{t('lineItems.amount')}</span>
                <span>{formatCurr(previewAmount)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Backend validation errors from the last failed submit (verbatim) */}
        {submitErrors.length > 0 && (
          <div className="rounded-lg border border-[rgb(var(--state-danger-border)/0.4)] bg-[rgb(var(--state-danger-bg)/0.10)] p-3">
            <div className="flex items-center gap-2 text-sm font-medium text-[rgb(var(--state-danger-fg))] mb-1.5">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              {t('recordPayment.validationErrorsTitle')}
            </div>
            <ul className="space-y-1 pl-6 list-disc text-sm text-[rgb(var(--state-danger-fg))]">
              {submitErrors.map((error, i) => (
                <li key={`${error.path}-${i}`}>{error.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Submit */}
        <Button
          onClick={handleSubmit}
          disabled={recordMutation.isPending || !canSubmit}
          className="w-full"
        >
          {recordMutation.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin mr-1.5" />
          ) : (
            <Banknote className="w-4 h-4 mr-1.5" />
          )}
          {t('recordPayment.title')}
        </Button>
      </div>
    </div>
  )
}
