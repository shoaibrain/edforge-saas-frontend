/**
 * Billing one student: what the server says about each fee for them
 * (billable-fees), their account and invoices (payables), the server's dry
 * run of the invoice for the first picked label, and making one invoice per
 * label. The child's invoices this year come from payables, never from the
 * school's year of invoices (S4-07).
 */
import { useMemo, useRef } from 'react'
import { useTranslation } from '@edforge/i18n'
import { useGenerateInvoice, useInvoicePreview, useStudentBillableFees, useStudentPayables, type BillableFee } from '@edforge/finance-services'
import { feeGroup, isLate, normalisePeriodKey, type PeriodKind } from '../../../lib/finance'
import { keepsIdempotencyKey } from '../../../lib/api-validation-errors'
import { serverVerdict, type CatalogFee } from '../generate-invoice/catalog'
import { feeApplies } from '../generate-invoice/compute'
import { buildSingleDto, singleInvoiceTotals } from '../generate-invoice/generate-dto'
import type { CustomLine, InvoiceSettings } from '../generate-invoice/types'
import { useDebouncedValue } from '../generate-invoice/use-debounced'
import type { Invoice } from '@edforge/types'
import type { PaperLine } from './BillPreview'
import type { BillChoices, BillSide, MakeOptions, SideRow } from './bill-side'

export function useBillOne(args: {
  schoolId: string
  student: { studentId: string; grade?: string } | null
  catalog: readonly CatalogFee[]
  labels: readonly string[]
  periodKind: PeriodKind
  choices: BillChoices
  settings: Omit<InvoiceSettings, 'billingPeriod'> & { today: string }
}): BillSide & { owes: number | null; lateCount: number | null; earlier: { amount: number; invoices: number } | null; gradeLevel?: string; invoices: Invoice[]; lastPaymentDate: string | null } {
  const { schoolId, student, catalog, labels, periodKind, choices, settings } = args
  const { t } = useTranslation('payments')
  const id = student?.studentId ?? null
  const payables = useStudentPayables(schoolId, id)
  /** The student's invoices this year: a fee already on one for the label is billed, draft or not. */
  const invoices = useMemo(() => (id ? (payables.data?.invoices ?? []).filter((i) => i.studentId === id && i.academicYear === settings.academicYear) : []), [id, payables.data, settings.academicYear])
  const billable = useStudentBillableFees(schoolId, id, { academicYear: settings.academicYear, billingPeriod: labels[0] })
  const generate = useGenerateInvoice(schoolId)
  const grade = billable.data?.gradeLevel ?? student?.grade ?? ''

  const labelKey = labels[0] ? normalisePeriodKey(labels[0]) : ''
  const onLabel = new Map<string, { invoiceId: string; invoiceNumber: string; status: string }>()
  for (const inv of invoices) {
    if (inv.status === 'cancelled' || normalisePeriodKey(inv.billingPeriod ?? '') !== labelKey) continue
    for (const line of inv.lineItems ?? []) if (line.feeStructureId) onLabel.set(line.feeStructureId, { invoiceId: inv.id, invoiceNumber: inv.invoiceNumber, status: inv.status })
  }
  const verdictOf = (row: CatalogFee): BillableFee => {
    const fromServer = billable.data ? serverVerdict(row, billable.data) : undefined
    // Without the server's answer an opt-in fee is never assumed to apply: only an assignment bills it.
    const base: BillableFee = fromServer ?? (row.fee.assignmentMode === 'opt_in'
      ? { feeStructureId: row.fee.id, applies: false, notApplicableReason: 'not_assigned', autoAppliedAtEnrollment: !!row.fee.autoApplyOnEnrollment }
      : { feeStructureId: row.fee.id, applies: feeApplies(row.fee, { currentGradeLevel: grade }), autoAppliedAtEnrollment: !!row.fee.autoApplyOnEnrollment })
    const already = row.copyIds.map((id) => onLabel.get(id)).find(Boolean)
    return base.billed || !already ? base : { ...base, billed: already }
  }

  const rows: SideRow[] = catalog.map((row) => {
    const v = verdictOf(row)
    const group = feeGroup(v, row.fee.frequency, periodKind)
    const reach =
      group === 'billed' && v.billed
        ? t('bill.fees.billedOn', { invoice: v.billed.invoiceNumber })
        : group === 'not_applicable'
          ? t(v.notApplicableReason === 'enrollment_type' ? 'bill.fees.notForEnrollment' : v.notApplicableReason === 'not_assigned' ? 'bill.fees.notAssigned' : 'bill.fees.notForGrade')
          : v.agreementCovered
            ? t('bill.fees.agreementCovered')
            : v.autoAppliedAtEnrollment
              ? t('bill.fees.atEnrollment')
              : undefined
    return { row, group, reach }
  })

  const ticked = catalog.filter((r) => choices.ticked.has(r.key))
  const feeIds = ticked.map((r) => r.fee.id)
  const discounts = Object.fromEntries(ticked.map((r) => [r.fee.id, choices.discounts[r.key]?.amount ?? '']))
  const reasons = Object.fromEntries(ticked.map((r) => [r.fee.id, choices.discounts[r.key]?.reason ?? '']))
  const fallbackName = t('bill.fees.oneOff')
  const dtoFor = (label: string, issue: boolean) =>
    student
      ? buildSingleDto({
          studentId: student.studentId,
          gradeLevel: grade || undefined,
          feeStructureIds: feeIds,
          discounts,
          discountReasons: reasons,
          customLines: choices.oneOffs as CustomLine[],
          settings: { ...settings, billingPeriod: label },
          issue,
          fallbackName,
        })
      : null
  const ready = !!student && labels.length > 0 && (feeIds.length > 0 || choices.oneOffs.length > 0) && !!settings.dueDate
  const dto = ready ? dtoFor(labels[0]!, false) : null
  const key = dto ? JSON.stringify(dto) : ''
  const settled = useDebouncedValue(key, 400)
  const preview = useInvoicePreview(schoolId, settled ? JSON.parse(settled) : null)
  const fresh = dto && preview.data && settled === key && !preview.isFetching ? preview.data : null
  const serverPreviews = preview.data !== null && !preview.isError

  const client = singleInvoiceTotals(ticked.map((r) => r.fee), discounts, choices.oneOffs as CustomLine[], fallbackName)
  const lines: PaperLine[] = fresh
    ? fresh.lines.filter((l) => !l.suppressed).map((l, i) => ({ key: `${i}-${l.name}`, name: l.name, amount: l.total, note: l.discount > 0 ? t('bill.preview.less', { amount: l.discount }) : undefined }))
    : [
        ...ticked.map((r) => ({ key: r.key, name: r.fee.name, amount: Math.max(0, Number(r.fee.amount) - Number(discounts[r.fee.id] || 0)) })),
        ...choices.oneOffs.map((o) => ({ key: o.id, name: o.name || fallbackName, amount: Number(o.amount) || 0 })),
      ]
  const blocker = fresh?.blockers[0]

  const open = payables.data?.openInvoices ?? []
  const owes = payables.data ? open.reduce((n, i) => n + i.amountDue, 0) + payables.data.previousBalanceRemaining : null

  const keys = useRef(new Map<string, string>())
  const keyFor = (signature: string) => {
    if (!keys.current.has(signature)) keys.current.set(signature, crypto.randomUUID())
    return keys.current.get(signature)!
  }

  const make = async (label: string, { issue, override }: MakeOptions) => {
    const body = dtoFor(label, issue)!
    const signature = JSON.stringify({ body, override })
    try {
      const created = await generate.mutateAsync(
        override ? { data: body, overrideAgreement: true, overrideReason: override.reason, idempotencyKey: keyFor(signature) } : { data: body, idempotencyKey: keyFor(signature) },
      )
      keys.current.delete(signature)
      return { created: 1, skipped: 0, failed: 0, invoiceIds: [created.id] }
    } catch (err) {
      if (!keepsIdempotencyKey(err)) keys.current.delete(signature)
      throw err
    }
  }

  return {
    rows,
    loading: !!student && (billable.isLoading || payables.isLoading),
    checking: !!dto && serverPreviews && !fresh,
    total: fresh ? fresh.total : client.total,
    lines,
    blocked: blocker ? (blocker.code === 'FEE_NOT_ASSIGNED' ? t('financeErrors.feeNotAssigned') : blocker.message) : null,
    make,
    owes,
    lateCount: payables.data ? open.filter((i) => isLate(i, settings.today)).length : null,
    earlier: owes !== null ? { amount: owes, invoices: open.length } : null,
    gradeLevel: grade || undefined,
    invoices,
    lastPaymentDate: payables.data?.account?.lastPaymentDate ?? null,
  }
}
