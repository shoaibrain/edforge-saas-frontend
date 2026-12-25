/**
 * Change a staff member's employment status, as on the canvas: one step.
 * The person in the head; the status as chips in two groups (Stays on staff,
 * Leaves the school); the day and a reason side by side; and "What happens
 * on <day>" filled from the server's dry run as soon as a status and a day
 * are picked. The button names what happens ("Sunita resigns") and is red
 * when access is taken away. Opened with `initialStatus: 'active'` it is
 * Back to working (from suspended or long leave) or Rehire (from ended
 * employment). Refusals show in place; a status that changed underneath
 * reloads the record instead.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { StaffAvatar } from '../people-ui/StaffAvatar'
import { useSchoolDate } from '@edforge/date-utils'
import { DateInput, Field, Input, Modal, cn } from '@edforge/ui'
import { CalendarClock, CircleOff, LogOut, PauseCircle, RotateCcw, Sunset } from 'lucide-react'
import { ChoiceChip } from '../people-ui/choices'
import { Callout, WhatHappens, type EffectKind } from '../people-ui/kit'
import type { Tone } from '../people-ui/tones'
import type { EmploymentStatus, StaffResponseDto } from '@aibrains/shared-types'
import { staffKeys, usePreviewEmploymentStatus, useSchools, useUpdateEmploymentStatus } from '../../hooks'
import { isLifecycleResult, type EndEmploymentRequest } from '../../services/staff.service'
import { ENDED_EMPLOYMENT, allowedNextStatuses, isClassesUnknownError, openClassesFromRefusal, planLines, refusalAllowed, staffRefusal, statusLabel, takesAccess } from '../../lib/staff-lifecycle'
import { jobKey, teaches } from '../../lib/people'
import { useStaffRefusal } from './useStaffRefusal'
import { useLedOpenClasses } from '../../hooks/usePeopleData'
import { OpenClassesCallout, type OpenClassesPrompt } from './OpenClassesCallout'

const REASON_MAX = 255
const CLASSES_SHOWN = 5
const BTN = 'inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const OUTLINE = cn(BTN, 'border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]')

export interface EmploymentStatusDialogProps {
  staff: Pick<StaffResponseDto, 'staffId' | 'firstName' | 'lastSurname' | 'employmentStatus'> & Partial<Pick<StaffResponseDto, 'role' | 'title' | 'hireDate' | 'terminationDate' | 'photoUrl'>>
  onClose: () => void
  /** Preselect a status: 'active' opens as Back to working or Rehire. */
  initialStatus?: EmploymentStatus
}

const STATUS_CHIP: Record<EmploymentStatus, { group: 'stay' | 'go'; tone: Tone; icon: ReactNode }> = {
  active: { group: 'stay', tone: 'success', icon: <RotateCcw /> },
  on_leave: { group: 'stay', tone: 'neutral', icon: <CalendarClock /> },
  suspended: { group: 'stay', tone: 'neutral', icon: <PauseCircle /> },
  resigned: { group: 'go', tone: 'neutral', icon: <LogOut /> },
  retired: { group: 'go', tone: 'neutral', icon: <Sunset /> },
  terminated: { group: 'go', tone: 'danger', icon: <CircleOff /> },
}

const STATUS_ORDER: EmploymentStatus[] = ['active', 'on_leave', 'suspended', 'resigned', 'retired', 'terminated']
const KIND: Record<string, EffectKind> = { red: 'take', teal: 'keep', blue: 'keep' }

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

  const [status, setStatus] = useState<EmploymentStatus | null>(initialStatus ?? null)
  const [date, setDate] = useState(today)
  const [reason, setReason] = useState('')
  const [allowed, setAllowed] = useState(() => allowedNextStatuses(staff.employmentStatus))
  const [openClassesPrompt, setOpenClassesPrompt] = useState<OpenClassesPrompt | null>(null)
  const { fail, alert, clear } = useStaffRefusal({ staff, onReloaded: onClose })

  const name = staff.firstName
  const fullName = `${staff.firstName} ${staff.lastSurname}`
  const mode = modeOf(staff.employmentStatus, status)
  const opened = modeOf(staff.employmentStatus, initialStatus ?? null)
  const when = (day: string) => format(day, 'medium', { secondary: true })
  const plan = preview.data && preview.variables?.data.employmentStatus === status && preview.variables?.data.effectiveDate === date ? preview.data : undefined
  const busy = update.isPending
  const job = staff.role ? t(jobKey(staff.role), { defaultValue: staff.role }) : ''

  const requestFor = (effectiveDate: string, confirmOpenClasses?: boolean): EndEmploymentRequest => ({
    employmentStatus: status as EmploymentStatus,
    effectiveDate,
    ...(reason.trim() && { reason: reason.trim() }),
    ...(confirmOpenClasses ? { confirmOpenClasses: true } : {}),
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

  const leaving = status ? STATUS_CHIP[status].group === 'go' : false
  const dateError = leaving && staff.hireDate && date && date < staff.hireDate
    ? t('statusChange.endBeforeStart', { date: format(staff.hireDate, 'medium') })
    : undefined

  useEffect(() => {
    if (!status || !date || dateError) return
    clear()
    setOpenClassesPrompt(null)
    preview.mutate(
      { staffId: staff.staffId, data: { employmentStatus: status, effectiveDate: date } },
      { onError: (err) => { if (staffRefusal(err, t, name)) refuse(err) } },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the dry run follows the status and the day only
  }, [status, date, dateError])

  const apply = (confirmOpenClasses?: boolean) => {
    if (!plan || !status || dateError) return
    clear()
    setOpenClassesPrompt(null)
    update.mutate(
      { staffId: staff.staffId, data: requestFor(plan.effectiveDate, confirmOpenClasses) },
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
        onError: (err) => {
          const sections = openClassesFromRefusal(err)
          if (sections) {
            setOpenClassesPrompt({ kind: 'confirm', sections })
            return
          }
          if (isClassesUnknownError(err)) {
            setOpenClassesPrompt({ kind: 'unknown' })
            return
          }
          refuse(err)
        },
      },
    )
  }

  const close = () => {
    if (!busy) onClose()
  }

  const since = ENDED_EMPLOYMENT.has(staff.employmentStatus)
    ? staff.terminationDate ? t('statusChange.sinceLeft', { status: statusLabel(t, staff.employmentStatus).toLowerCase(), date: format(staff.terminationDate, 'medium') }) : statusLabel(t, staff.employmentStatus)
    : staff.employmentStatus === 'suspended'
      ? t('statusChange.sinceSuspended')
      : staff.hireDate ? t('statusChange.sinceWorking', { date: format(staff.hireDate, 'medium') }) : statusLabel(t, staff.employmentStatus)
  const sub = [job, staff.role && teaches(staff.role) ? staff.title : undefined, since].filter(Boolean).join(' · ')
  const danger = !!plan && takesAccess(plan)
  const lines = plan
    ? [
        ...planLines(plan, { t, schoolName: (id) => schoolMap.get(id), formatDate: when }).map((l) => ({ id: l.id, kind: KIND[l.tone] ?? ('warn' as EffectKind), text: l.detail ? <>{l.label} <span className="text-[rgb(var(--text-secondary))]">{l.detail}</span></> : l.label })),
        ...(leaving ? [{ id: 'keeps', kind: 'keep' as EffectKind, text: t('statusChange.keepsHistory') }] : []),
      ]
    : []
  // #1736: a teacher who stops working keeps their open classes until the school picks someone else; warn, never block.
  const stopsWorking = !!status && status !== 'active'
  const led = useLedOpenClasses(staff.staffId, stopsWorking && !!staff.role && teaches(staff.role))
  const classes = stopsWorking ? (led.data ?? []) : []
  const classList = classes.slice(0, CLASSES_SHOWN).map((c) => c.label).join(', ')
  const moreClasses = classes.length - CLASSES_SHOWN
  const note = leaving ? t('statusChange.rehireLater') : mode === 'rehire' ? t('statusChange.notSame') : undefined
  const label = plan?.scheduled ? t('lifecycle.schedule', { date: when(plan.effectiveDate) }) : status ? t(`statusChange.do.${mode === 'change' ? status : mode}`, { name }) : t('lifecycle.applyNow')

  return (
    <Modal
      open
      presentation="auto"
      size="xl"
      sheetHeight="auto"
      onClose={close}
      title={opened === 'change' ? t('lifecycle.title', { name: fullName }) : t(`statusChange.title.${opened}`, { name: fullName })}
      description={sub}
      icon={<StaffAvatar decorative name={fullName || '?'} size="lg" staffId={staff.staffId} photoUrl={staff.photoUrl} />}
      footer={
        <>
          {note && <span className="mr-auto min-w-0 flex-1 text-xs leading-4 text-[rgb(var(--text-tertiary))]">{note}</span>}
          <button type="button" className={OUTLINE} onClick={close}>{t('actions.cancel')}</button>
          <button
            type="button"
            disabled={!plan || busy || Boolean(dateError)}
            onClick={() => apply()}
            className={cn(BTN, danger ? 'bg-[rgb(var(--action-danger-bg))] text-[rgb(var(--action-danger-fg))] hover:brightness-95' : 'bg-[rgb(var(--tint))] text-[rgb(var(--on-tint))] hover:bg-[rgb(var(--tint-pressed))]')}
          >
            {label}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
      {alert}
      <OpenClassesCallout prompt={openClassesPrompt} name={name} schoolMap={schoolMap} busy={busy} onConfirm={() => apply(true)} onRetry={() => apply(false)} onCancel={close} />
      {opened !== 'change' && <p className="text-sm text-[rgb(var(--text-secondary))]">{t(`statusChange.describe.${opened}`, { name })}</p>}
      {opened === 'change' && (
        <div className="flex flex-col gap-3">
          {(['stay', 'go'] as const).map((group) => {
            const options = STATUS_ORDER.filter((st) => allowed.includes(st) && STATUS_CHIP[st].group === group)
            if (options.length === 0) return null
            return (
              <div key={group} className="flex flex-col gap-2">
                <span id={`lifecycle-${group}`} className="text-sm font-semibold text-[rgb(var(--text-secondary))]">{t(`statusChange.group.${group}`)}</span>
                <div role="radiogroup" aria-labelledby={`lifecycle-${group}`} className="flex flex-wrap gap-2">
                  {options.map((st) => (
                    <ChoiceChip key={st} on={status === st} ink={ENDED_EMPLOYMENT.has(st)} tone={STATUS_CHIP[st].tone} icon={STATUS_CHIP[st].icon} onClick={() => setStatus(st)}>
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t(leaving ? 'statusChange.lastDay' : mode === 'rehire' ? 'statusChange.from' : mode === 'change' ? 'lifecycle.fields.date' : 'statusChange.from')} required controlId="lifecycle-date" error={dateError}>
          <DateInput id="lifecycle-date" value={date} onChange={setDate} calendarSystem={calendar} today={today} />
        </Field>
        {mode === 'rehire' && job ? (
          <Field label={t('statusChange.job')} controlId="lifecycle-job">
            <Input id="lifecycle-job" value={t('statusChange.asBefore', { job })} readOnly />
          </Field>
        ) : (
          <Field label={t('lifecycle.fields.reason')} optionalText={t('addStaff.optional')} helperText={t('lifecycle.reasonHelp')} controlId="lifecycle-reason">
            <Input id="lifecycle-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={REASON_MAX} />
          </Field>
        )}
      </div>
      {status && date && !dateError && (
        <div className="min-h-44">
          {preview.isPending ? (
            <div role="status" aria-busy="true" aria-label={t('statusChange.working')} className="flex flex-col gap-2.5 rounded-xl bg-[rgb(var(--background-primary))] p-3.5">
              <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('statusChange.working')}</p>
              <div className="h-4 w-2/3 rounded bg-[rgb(var(--background-tertiary))]" />
              <div className="h-4 w-5/6 rounded bg-[rgb(var(--background-tertiary))]" />
              <div className="h-4 w-1/2 rounded bg-[rgb(var(--background-tertiary))]" />
            </div>
          ) : plan ? (
            <div className="flex flex-col gap-3">
              {stopsWorking && led.isError && (
                <Callout tone="warning">
                  {t('statusChange.classesUnread', { name })}{' '}
                  <button type="button" className="font-semibold underline" onClick={() => void led.refetch()}>{t('lifecycle.plan.retry')}</button>
                </Callout>
              )}
              {classes.length > 0 && (
                <Callout tone="warning">
                  {t('statusChange.leadsClasses', { name, count: classes.length, list: moreClasses > 0 ? t('statusChange.classesMore', { list: classList, count: moreClasses }) : classList })}
                </Callout>
              )}
              <WhatHappens title={t('statusChange.whatOn', { date: format(plan.effectiveDate, 'monthDay') })} lines={lines.length ? lines : [{ id: 'none', kind: 'keep', text: t('lifecycle.plan.empty') }]} />
              {plan.scheduled && <Callout tone="neutral">{plan.effectiveDate === today ? t('lifecycle.plan.serverDayBehind') : t('lifecycle.plan.scheduled', { date: when(plan.effectiveDate) })}</Callout>}
            </div>
          ) : preview.isError && !alert ? (
            <Callout tone="danger">
              {t('lifecycle.plan.failed')}{' '}
              <button type="button" className="font-semibold underline" onClick={() => preview.mutate({ staffId: staff.staffId, data: { employmentStatus: status, effectiveDate: date } })}>{t('lifecycle.plan.retry')}</button>
            </Callout>
          ) : null}
        </div>
      )}
      </div>
    </Modal>
  )
}
