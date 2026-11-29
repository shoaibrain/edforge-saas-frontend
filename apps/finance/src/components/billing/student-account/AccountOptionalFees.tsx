/**
 * The opt-in fees a student is assigned to (#701): a bus route, hostel, meals
 * or a club, with Add, Change and End for the people who edit billing. Bills
 * include an assigned fee for the dates its assignment covers.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { Button, Select } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import type { FeeStructure } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatSchoolDate } from '@edforge/date-utils'
import { useBulkFeeAssignments, useEndFeeAssignment, useFeeStructures, useStudentFeeAssignments } from '@edforge/finance-services'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { schoolDateOptions } from '../../../utils/format-date'
import { perBill } from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'

type Pending = { kind: 'add' } | { kind: 'change'; feeId: string } | { kind: 'end'; feeId: string } | null

export function AccountOptionalFees({ schoolId, studentId, settings, format }: {
  schoolId: string
  studentId: string
  settings: ResolvedSettings
  format: (amount: number) => string
}) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`studentAccount.aside.optionalFees.${key}`, o)
  const today = useSchoolToday()
  const canEdit = usePermission('edit', 'billing', schoolId)
  const query = useStudentFeeAssignments(schoolId, studentId)
  const fees = useFeeStructures(schoolId).data ?? []
  const bulk = useBulkFeeAssignments(schoolId)
  const end = useEndFeeAssignment(schoolId)
  const [pending, setPending] = useState<Pending>(null)
  const [choice, setChoice] = useState<string | null>(null)
  const dates = schoolDateOptions(settings, i18n.language)
  const busy = bulk.isPending || end.isPending

  const optIn = fees.filter((f) => f.isActive && f.assignmentMode === 'opt_in')
  const byId = new Map(fees.map((f) => [f.id, f]))
  const assigned = (query.data ?? []).filter((a) => a.status === 'active')
  const assignedIds = new Set(assigned.map((a) => a.feeStructureId))

  const label = (f: FeeStructure) => `${f.name} · ${format(perBill(f))}${t(`studentAccount.aside.optionalFees.per.${f.frequency}`)}`
  const refused = (err: unknown) => toast.error(financeErrorMessage(err, t) ?? k('failed'))
  const close = () => {
    setPending(null)
    setChoice(null)
  }

  const assign = async (feeId: string) => {
    await bulk.mutateAsync({ feeStructureId: feeId, dto: { studentIds: [studentId], action: 'assign', effectiveFrom: today } })
  }

  const confirm = async () => {
    if (!pending) return
    try {
      if (pending.kind === 'end') {
        await end.mutateAsync({ feeStructureId: pending.feeId, studentId })
        toast.success(k('ended'))
      } else if (choice) {
        // A change ends the current assignment today and starts the new one today.
        if (pending.kind === 'change') await end.mutateAsync({ feeStructureId: pending.feeId, studentId })
        await assign(choice)
        toast.success(k(pending.kind === 'change' ? 'changed' : 'added'))
      }
      close()
    } catch (err) {
      refused(err)
    }
  }

  const options = (exclude: ReadonlySet<string>, feeType?: string) =>
    optIn.filter((f) => !exclude.has(f.id) && (!feeType || f.feeType === feeType)).map((f) => ({ value: f.id, label: label(f) }))

  if (!query.isLoading && assigned.length === 0 && optIn.length === 0) return null

  return (
    <section aria-label={k('title')} className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-primary))]">
      <div className="flex items-center gap-2 border-b border-[rgb(var(--border-primary))] px-4 py-3">
        <h2 className="flex-1 text-sm font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h2>
        {canEdit && optIn.length > assigned.length && !pending && (
          <button type="button" className="text-xs font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={() => setPending({ kind: 'add' })}>
            {k('add')}
          </button>
        )}
      </div>
      {query.isLoading ? (
        <p role="status" className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{k('loading')}</p>
      ) : query.isError ? (
        <p role="alert" className="px-4 py-3 text-sm text-[rgb(var(--state-danger-fg))]">{k('loadFailed')}</p>
      ) : (
        <ul>
          {assigned.length === 0 && <li className="px-4 py-3 text-sm text-[rgb(var(--text-tertiary))]">{k('none')}</li>}
          {assigned.map((a) => {
            const fee = byId.get(a.feeStructureId)
            const others = fee ? options(assignedIds, fee.feeType) : []
            return (
              <li key={a.feeStructureId} className="flex flex-col gap-1 border-t border-[rgb(var(--border-primary))] px-4 py-2.5 text-sm first:border-t-0">
                <span className="font-semibold text-[rgb(var(--text-primary))]">{fee ? label(fee) : k('unknownFee')}</span>
                <span className="text-[rgb(var(--text-tertiary))]">
                  {k('since', { date: formatSchoolDate(a.effectiveFrom, 'medium', dates) })}
                  {a.effectiveTo ? ` · ${k('until', { date: formatSchoolDate(a.effectiveTo, 'medium', dates) })}` : ''}
                </span>
                {canEdit && !pending && (
                  <span className="flex gap-3">
                    {others.length > 0 && (
                      <button type="button" className="text-xs font-semibold text-[rgb(var(--crayon-teal-ink))] hover:underline" onClick={() => setPending({ kind: 'change', feeId: a.feeStructureId })}>
                        {k('change')}
                      </button>
                    )}
                    <button type="button" className="text-xs font-semibold text-[rgb(var(--state-danger-fg))] hover:underline" onClick={() => setPending({ kind: 'end', feeId: a.feeStructureId })}>
                      {k('end')}
                    </button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {pending && (
        <div className="flex flex-col gap-2 border-t border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 py-3 text-sm">
          {pending.kind === 'end' ? (
            <p className="text-[rgb(var(--text-primary))]">{k('endConfirm', { fee: byId.get(pending.feeId)?.name ?? k('unknownFee') })}</p>
          ) : (
            <Select
              aria-label={k(pending.kind === 'change' ? 'changeTo' : 'addWhich')}
              placeholder={k(pending.kind === 'change' ? 'changeTo' : 'addWhich')}
              options={pending.kind === 'change' ? options(assignedIds, byId.get(pending.feeId)?.feeType) : options(assignedIds)}
              value={choice ?? undefined}
              onChange={(v) => setChoice(v ?? null)}
            />
          )}
          {pending.kind !== 'end' && <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('fromToday')}</p>}
          <span className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" disabled={busy} onClick={close}>{k('cancel')}</Button>
            <Button size="sm" variant={pending.kind === 'end' ? 'outline' : 'primary'} disabled={busy || (pending.kind !== 'end' && !choice)} onClick={() => void confirm()}>
              {k(pending.kind === 'end' ? 'endYes' : pending.kind === 'change' ? 'changeYes' : 'addYes')}
            </Button>
          </span>
        </div>
      )}
    </section>
  )
}
