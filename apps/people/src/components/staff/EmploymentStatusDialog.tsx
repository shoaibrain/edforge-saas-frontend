/**
 * Change a staff member's employment status: choose the status and the date,
 * see what the change does (the server's dry run), then apply it now or, for a
 * later date, schedule it. Refusals show in place; a status that changed
 * underneath reloads the record instead.
 */

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, DateInput, Field, Input, Modal, ModalFooter, PreviewApply, Select, Textarea } from '@edforge/ui'
import type { EmploymentStatus, StaffResponseDto, UpdateEmploymentStatusDto } from '@aibrains/shared-types'
import { staffKeys, usePreviewEmploymentStatus, useSchools, useUpdateEmploymentStatus } from '../../hooks'
import { isLifecycleResult } from '../../services/staff.service'
import { allowedNextStatuses, planLines, refusalAllowed, staffRefusal, statusLabel, takesAccess } from '../../lib/staff-lifecycle'
import { useStaffRefusal } from './useStaffRefusal'

const REASON_MAX = 255
const NOTES_MAX = 1000

export interface EmploymentStatusDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'employmentStatus'>
  onClose: () => void
}

export function EmploymentStatusDialog({ staff, onClose }: EmploymentStatusDialogProps) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const { today, calendar, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const preview = usePreviewEmploymentStatus()
  const update = useUpdateEmploymentStatus()

  const [step, setStep] = useState<'choose' | 'preview'>('choose')
  const [status, setStatus] = useState<EmploymentStatus | null>(null)
  const [date, setDate] = useState(today)
  const [dateMissing, setDateMissing] = useState(false)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [allowed, setAllowed] = useState(() => allowedNextStatuses(staff.employmentStatus))
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })

  const name = staff.firstName
  const fullName = `${staff.firstName} ${staff.lastSurname}`
  const when = (day: string) => format(day, 'medium', { secondary: true })
  const plan = step === 'preview' ? preview.data : undefined
  const busy = update.isPending
  // The server's day is UTC's (B25): ahead of UTC, a change dated the school's today comes back scheduled.
  const warnings = !plan?.scheduled
    ? []
    : plan.effectiveDate === today
      ? [t('lifecycle.plan.serverDayBehind')]
      : [t('lifecycle.plan.scheduled', { date: when(plan.effectiveDate) })]

  const requestFor = (effectiveDate: string): UpdateEmploymentStatusDto => ({
    employmentStatus: status as EmploymentStatus,
    effectiveDate,
    ...(reason.trim() && { reason: reason.trim() }),
    ...(notes.trim() && { notes: notes.trim() }),
  })

  /** The server's own list of allowed statuses replaces ours, and the record reloads. */
  const refuse = (err: unknown) => {
    const next = refusalAllowed(err)
    if (next) {
      setAllowed(next)
      if (status && !next.includes(status)) setStatus(null)
      void queryClient.invalidateQueries({ queryKey: staffKeys.detail(staff.staffId) })
    }
    fail(err)
  }

  const runPreview = (effectiveDate: string) => {
    if (!status) return
    clear()
    setStep('preview')
    preview.mutate(
      { staffId: staff.staffId, data: requestFor(effectiveDate) },
      {
        onError: (err) => {
          if (!staffRefusal(err, t, name)) return
          setStep('choose')
          refuse(err)
        },
      },
    )
  }

  const apply = () => {
    if (!plan || !status) return
    clear()
    update.mutate(
      { staffId: staff.staffId, data: requestFor(plan.effectiveDate) },
      {
        onSuccess: (result) => {
          const values = { name: fullName, status: statusLabel(t, status) }
          if (isLifecycleResult(result) && result.outcome === 'scheduled') {
            toast.success(t('lifecycle.done.scheduled', { ...values, date: when(result.plan.effectiveDate) }))
          } else {
            toast.success(t('lifecycle.done.applied', values))
          }
          onClose()
        },
        onError: refuse,
      },
    )
  }

  const close = () => {
    if (!busy) onClose()
  }

  return (
    <Modal
      open
      onClose={close}
      title={t('lifecycle.title', { name: fullName })}
      description={t('lifecycle.current', { name, status: statusLabel(t, staff.employmentStatus) })}
      size="lg"
    >
      {step === 'choose' ? (
        <>
          <div className="flex flex-col gap-4">
            {alert}
            <Select
              label={t('lifecycle.fields.status')}
              required
              value={status}
              onChange={(v) => setStatus(v as EmploymentStatus | null)}
              placeholder={t('lifecycle.pickStatus')}
              emptyMessage={t('lifecycle.noStatus')}
              options={allowed.map((s) => ({ value: s, label: statusLabel(t, s) }))}
            />
            <Field label={t('lifecycle.fields.date')} required controlId="lifecycle-date" error={dateMissing ? t('lifecycle.pickDate') : undefined}>
              <DateInput
                id="lifecycle-date"
                value={date}
                onChange={(day) => {
                  setDate(day)
                  setDateMissing(false)
                }}
                calendarSystem={calendar}
                today={today}
              />
            </Field>
            <Field label={t('lifecycle.fields.reason')} helperText={t('lifecycle.reasonHelp')}>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} />
            </Field>
            <Field label={t('lifecycle.fields.notes')}>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={NOTES_MAX} />
            </Field>
          </div>
          <ModalFooter>
            <Button variant="outline" onClick={onClose}>{t('actions.cancel')}</Button>
            <Button onClick={() => (date ? runPreview(date) : setDateMissing(true))} disabled={!status}>{t('lifecycle.preview')}</Button>
          </ModalFooter>
        </>
      ) : (
        <PreviewApply
          title={t('lifecycle.plan.title')}
          summary={status && t('lifecycle.plan.summary', { from: statusLabel(t, staff.employmentStatus), to: statusLabel(t, status), date: when(plan?.effectiveDate ?? date) })}
          state={preview.isPending ? 'loading' : plan ? 'ready' : 'failed'}
          loadingLabel={t('lifecycle.plan.loading')}
          failed={{ message: t('lifecycle.plan.failed'), retryLabel: t('lifecycle.plan.retry'), onRetry: () => runPreview(date) }}
          lines={plan ? planLines(plan, { t, schoolName: (id) => schoolMap.get(id), formatDate: when }) : []}
          empty={t('lifecycle.plan.empty')}
          warnings={warnings}
          refusal={alert}
          confirm={
            plan && takesAccess(plan)
              ? { label: plan.scheduled ? t('lifecycle.confirmOn', { name, date: when(plan.effectiveDate) }) : t('lifecycle.confirmNow', { name }) }
              : undefined
          }
          back={{ label: t('lifecycle.back'), onClick: () => setStep('choose') }}
          secondary={
            plan?.scheduled && date !== today
              ? {
                  label: t('lifecycle.applyToday'),
                  onClick: () => {
                    setDate(today)
                    runPreview(today)
                  },
                }
              : undefined
          }
          primary={{
            label: plan?.scheduled ? t('lifecycle.schedule', { date: when(plan.effectiveDate) }) : t('lifecycle.applyNow'),
            onClick: apply,
            danger: plan ? takesAccess(plan) : false,
            busy,
          }}
        />
      )}
    </Modal>
  )
}
