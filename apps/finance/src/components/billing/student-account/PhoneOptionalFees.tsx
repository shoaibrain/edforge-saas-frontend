/**
 * Opt-in fees on a phone (#717 spec §5.2): a bus zone, hostel, meals or a
 * club. One row per active assignment; tapping it offers Change and Stop.
 * "Add an optional fee" picks from the school's opt-in fees, then confirms in
 * plain words what the next bill will carry. Writes are the same as on the
 * larger screens: assign or end from today. The catalogue loads only when a
 * row needs its name or the picker opens; nothing to change is hidden from
 * people who may not edit billing.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { ConfirmSheet, GroupedList, ListRow, PickerSheet, Sheet } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import type { FeeStructure } from '@edforge/types'
import { formatSchoolDate } from '@edforge/date-utils'
import { useBulkFeeAssignments, useEndFeeAssignment, useFeeStructures, useStudentFeeAssignments } from '@edforge/finance-services'
import { useFinanceSettings } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { schoolDateOptions } from '../../../utils/format-date'
import { perBill } from '../../../lib/finance'
import { financeErrorMessage } from '../../../lib/finance-error-messages'
import { optionalFeeChoices } from './optional-fees'
import { ReadFailed } from '../../shared/ReadFailed'

type Picking = { kind: 'add' } | { kind: 'change'; fromFeeId: string }
type Confirming = { kind: 'add'; feeId: string } | { kind: 'change'; feeId: string; fromFeeId: string } | { kind: 'end'; feeId: string }

export function PhoneOptionalFees({ schoolId, studentId, money }: { schoolId: string; studentId: string; money: (n: number) => string }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`studentAccount.phone.fees.${key}`, o)
  const kOld = (key: string, o?: Record<string, unknown>) => t(`studentAccount.aside.optionalFees.${key}`, o)
  const settings = useFinanceSettings()
  const today = useSchoolToday()
  const canEdit = usePermission('edit', 'billing', schoolId)
  const query = useStudentFeeAssignments(schoolId, studentId)
  const assigned = (query.data ?? []).filter((a) => a.status === 'active')
  const [picking, setPicking] = useState<Picking | null>(null)
  const [actionsFor, setActionsFor] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<Confirming | null>(null)
  const feesRead = useFeeStructures(assigned.length > 0 || picking || confirming ? schoolId : '')
  const fees = feesRead.data ?? []
  const bulk = useBulkFeeAssignments(schoolId)
  const end = useEndFeeAssignment(schoolId)
  const busy = bulk.isPending || end.isPending
  const dates = schoolDateOptions(settings, i18n.language)

  const byId = new Map(fees.map((f) => [f.id, f]))
  const assignedIds = new Set(assigned.map((a) => a.feeStructureId))
  const nameOf = (feeId: string) => byId.get(feeId)?.name ?? kOld('unknownFee')
  const priceOf = (f: FeeStructure) => `${money(perBill(f))}${k(`per.${f.frequency}`)}`
  const choices = (p: Picking) =>
    optionalFeeChoices(fees, assignedIds, today, p.kind === 'change' ? p.fromFeeId : undefined).map((f) => ({ value: f.id, label: f.name, description: priceOf(f) }))

  if (query.isLoading || (!canEdit && assigned.length === 0)) return null

  const run = async () => {
    if (!confirming) return
    // A change that stopped the old fee leaves only the new one to add.
    let stopped = false
    const notAdded = () => {
      if (stopped) setConfirming({ kind: 'add', feeId: confirming.feeId })
      toast.error(kOld(stopped ? 'stoppedNotAdded' : 'notAdded'))
    }
    try {
      if (confirming.kind !== 'add') {
        await end.mutateAsync({ feeStructureId: confirming.kind === 'end' ? confirming.feeId : confirming.fromFeeId, studentId })
        stopped = confirming.kind === 'change'
      }
      if (confirming.kind !== 'end') {
        const res = await bulk.mutateAsync({ feeStructureId: confirming.feeId, dto: { studentIds: [studentId], action: 'assign', effectiveFrom: today } })
        // The bulk call resolves even when the server refused this student.
        if (res.failed.length > 0) return notAdded()
      }
      toast.success(kOld(confirming.kind === 'end' ? 'ended' : confirming.kind === 'change' ? 'changed' : 'added'))
      setConfirming(null)
    } catch (err) {
      if (stopped) return notAdded()
      toast.error(financeErrorMessage(err, t) ?? kOld('failed'))
    }
  }

  const confirmFee = confirming ? byId.get(confirming.feeId) : undefined
  const sheetFee = actionsFor ? byId.get(actionsFor) : undefined
  const canChange = actionsFor ? choices({ kind: 'change', fromFeeId: actionsFor }).length > 0 : false

  return (
    <>
      <ReadFailed reads={[feesRead]} title={t('loadFailed.fees')} />
      <GroupedList header={kOld('title')} footer={canEdit ? k('footer') : undefined}>
        {query.isError ? (
          <ListRow title={kOld('loadFailed')} />
        ) : (
          assigned.map((a) => {
            const fee = byId.get(a.feeStructureId)
            return (
              <ListRow
                key={a.feeStructureId}
                title={nameOf(a.feeStructureId)}
                subtitle={[fee ? priceOf(fee) : '', kOld('since', { date: formatSchoolDate(a.effectiveFrom, 'medium', dates) })].filter(Boolean).join(' · ')}
                onPress={canEdit ? () => setActionsFor(a.feeStructureId) : undefined}
              />
            )
          })
        )}
        {canEdit && <ListRow title={<span className="text-[rgb(var(--tint))]">{k('add')}</span>} onPress={() => setPicking({ kind: 'add' })} accessory="none" />}
      </GroupedList>

      <Sheet open={!!actionsFor} onClose={() => setActionsFor(null)} closeOnBack title={sheetFee?.name ?? kOld('unknownFee')} description={sheetFee ? priceOf(sheetFee) : undefined} padded={false}>
        <div className="px-4 pb-4">
          <GroupedList aria-label={sheetFee?.name ?? kOld('unknownFee')}>
            {canChange && (
              <ListRow
                title={k('change')}
                onPress={() => {
                  setPicking({ kind: 'change', fromFeeId: actionsFor! })
                  setActionsFor(null)
                }}
              />
            )}
            <ListRow
              title={k('stop')}
              destructive
              onPress={() => {
                setConfirming({ kind: 'end', feeId: actionsFor! })
                setActionsFor(null)
              }}
            />
          </GroupedList>
        </div>
      </Sheet>

      <PickerSheet
        open={!!picking}
        onClose={() => setPicking(null)}
        title={picking?.kind === 'change' ? k('changeTitle', { fee: nameOf(picking.fromFeeId) }) : k('add')}
        description={picking && choices(picking).length === 0 ? k('noneToAdd') : undefined}
        options={picking ? choices(picking) : []}
        value={null}
        onSelect={(feeId) => {
          if (!picking) return
          setConfirming(picking.kind === 'change' ? { kind: 'change', feeId, fromFeeId: picking.fromFeeId } : { kind: 'add', feeId })
          setPicking(null)
        }}
      />

      <ConfirmSheet
        open={!!confirming}
        tone={confirming?.kind === 'end' ? 'danger' : 'primary'}
        title={
          confirming?.kind === 'end'
            ? k('endTitle', { fee: nameOf(confirming.feeId) })
            : confirming?.kind === 'change'
              ? k('changeConfirm', { from: nameOf(confirming.fromFeeId), to: nameOf(confirming.feeId) })
              : k('addTitle', { fee: confirming ? nameOf(confirming.feeId) : '' })
        }
        body={confirming?.kind === 'end' ? k('endBody') : confirmFee ? k('addBody', { price: priceOf(confirmFee) }) : ''}
        confirmLabel={k(confirming?.kind === 'end' ? 'endYes' : confirming?.kind === 'change' ? 'changeYes' : 'addYes')}
        cancelLabel={kOld('cancel')}
        busy={busy}
        onConfirm={() => void run()}
        onCancel={() => setConfirming(null)}
      />
    </>
  )
}
