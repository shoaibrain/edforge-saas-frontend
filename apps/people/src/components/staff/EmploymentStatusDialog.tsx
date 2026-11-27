/**
 * Change a staff member's employment status: choose the status (chips in two
 * groups, Stays on staff and Leaves the school) and the date, see what the
 * change does (the server's dry run), then apply it now or, for a later date,
 * schedule it. Opened with `initialStatus: 'active'` it is Back to working
 * (from suspended or on leave) or Rehire (from ended employment). Refusals
 * show in place; a status that changed underneath reloads the record instead.
 */

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, DateInput, Field, Input, Modal, ModalFooter, PreviewApply, Textarea } from '@edforge/ui'
import { BriefcaseBusiness, CalendarClock, CircleOff, LogOut, PauseCircle, RotateCcw, Sunset } from 'lucide-react'
import type { ReactNode } from 'react'
import { ChoiceChip } from '../people-ui/choices'
import type { Hue } from '../people-ui/tones'
import type { EmploymentStatus, StaffResponseDto, UpdateEmploymentStatusDto } from '@aibrains/shared-types'
import { staffKeys, usePreviewEmploymentStatus, useSchools, useUpdateEmploymentStatus } from '../../hooks'
import { isLifecycleResult } from '../../services/staff.service'
import { ENDED_EMPLOYMENT, allowedNextStatuses, planLines, refusalAllowed, staffRefusal, statusLabel, takesAccess } from '../../lib/staff-lifecycle'
import { useStaffRefusal } from './useStaffRefusal'

const REASON_MAX = 255
const NOTES_MAX = 1000

export interface EmploymentStatusDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'employmentStatus'>
  onClose: () => void
  /** Preselect a status: 'active' opens as Back to working or Rehire. */
  initialStatus?: EmploymentStatus
}

const STATUS_CHIP: Record<EmploymentStatus, { group: 'stay' | 'go'; hue: Hue | 'muted'; icon: ReactNode }> = {
  active: { group: 'stay', hue: 'teal', icon: <RotateCcw /> },
  on_leave: { group: 'stay', hue: 'violet', icon: <CalendarClock /> },
  suspended: { group: 'stay', hue: 'muted', icon: <PauseCircle /> },
  resigned: { group: 'go', hue: 'blue', icon: <LogOut /> },
  retired: { group: 'go', hue: 'gold', icon: <Sunset /> },
  terminated: { group: 'go', hue: 'red', icon: <CircleOff /> },
}

const STATUS_ORDER: EmploymentStatus[] = ['active', 'on_leave', 'suspended', 'resigned', 'retired', 'terminated']

/** Back to working, Rehire, or a plain change. */
function modeOf(from: string, to: EmploymentStatus | null): 'back' | 'rehire' | 'change' {
  if (to !== 'active') return 'change'
  return ENDED_EMPLOYMENT.has(from) ? 'rehire' : 'back'
}

export function EmploymentStatusDialog({ staff, onClose, initialStatus }: EmploymentStatusDialogProps) {
  const { t } = useTranslation('people')
  const queryClient = useQueryClient()
  const { today, calendar, format } = useSchoolDate()
  const { schoolMap } = useSchools()
  const preview = usePreviewEmploymentStatus()
  const update = useUpdateEmploymentStatus()

  const [step, setStep] = useState<'choose' | 'preview'>('choose')
  const [status, setStatus] = useState<EmploymentStatus | null>(initialStatus ?? null)
  const [date, setDate] = useState(today)
  const [dateMissing, setDateMissing] = useState(false)
  const [reason, setReason] = useState('')
  const [notes, setNotes] = useState('')
  const [allowed, setAllowed] = useState(() => allowedNextStatuses(staff.employmentStatus))
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })

  const name = staff.firstName
  const fullName = `${staff.firstName} ${staff.lastSurname}`
  const mode = modeOf(staff.employmentStatus, status)
  const opened = modeOf(staff.employmentStatus, initialStatus ?? null)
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
      title={opened === 'change' ? t('lifecycle.title', { name: fullName }) : t(`statusChange.title.${opened}`, { name: fullName })}
      description={t('lifecycle.current', { name, status: statusLabel(t, staff.employmentStatus) })}
      size="lg"
    >
      {step === 'choose' ? (
        <>
          <div className="flex flex-col gap-4">
            {alert}
            {opened === 'change' && (
              <div className="flex flex-col gap-3">
                {(['stay', 'go'] as const).map((group) => {
                  const options = STATUS_ORDER.filter((st) => allowed.includes(st) && STATUS_CHIP[st].group === group)
                  if (options.length === 0) return null
                  return (
                    <div key={group} className="flex flex-col gap-2">
                      <span id={`lifecycle-${group}`} className="text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t(`statusChange.group.${group}`)}</span>
                      <div role="radiogroup" aria-labelledby={`lifecycle-${group}`} className="flex flex-wrap gap-2">
                        {options.map((st) => (
                          <ChoiceChip key={st} on={status === st} hue={STATUS_CHIP[st].hue} icon={STATUS_CHIP[st].icon} onClick={() => setStatus(st)}>
                            {t(`statusChange.chip.${st}`)}
                          </ChoiceChip>
                        ))}
                      </div>
                    </div>
                  )
                })}
                {allowed.length === 0 && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('lifecycle.noStatus')}</p>}
                {status && <p className="text-sm text-[rgb(var(--text-secondary))]">{t(`statusChange.describe.${status}`, { name })}</p>}
              </div>
            )}
            {opened !== 'change' && (
              <p className="flex items-start gap-2 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
                <BriefcaseBusiness className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {t(`statusChange.describe.${opened}`, { name })}
              </p>
            )}
            <Field label={t(mode === 'change' ? 'lifecycle.fields.date' : 'statusChange.from')} required controlId="lifecycle-date" error={dateMissing ? t('lifecycle.pickDate') : undefined}>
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
            label: plan?.scheduled ? t('lifecycle.schedule', { date: when(plan.effectiveDate) }) : status ? t(`statusChange.do.${mode === 'change' ? status : mode}`, { name }) : t('lifecycle.applyNow'),
            onClick: apply,
            danger: plan ? takesAccess(plan) : false,
            busy,
          }}
        />
      )}
    </Modal>
  )
}
