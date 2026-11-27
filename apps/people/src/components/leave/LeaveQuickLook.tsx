/**
 * One leave request at a glance, as on the canvas: who (job, subject, staff
 * ID), the type and when it was asked; the dates large in the school's
 * calendar with the working days, the Gregorian dates and the day back; why,
 * in their words; who else is away and their classes on those days; leave
 * this year by type; then a note and the answer (Approve, Turn down with a
 * reason, or Cancel approved leave) and Open profile.
 */
import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTenantContext } from '@edforge/forms'
import { Avatar, QuickLookPanel, cn } from '@edforge/ui'
import { avatarUrl } from '@edforge/ui/avatar'
import { Field, Input, Textarea } from '@edforge/ui/forms'
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { covers, isHalfDay, isTaken, jobKey, leaveHue, leaveTypeKey, workingDaysOff, type LeaveRow, type PersonRow } from '../../lib/people'
import { useStaffLeaveRequests } from '../../hooks/useStaff'
import { daysAgo } from '../staff-list/quick-action'
import { useBackLabel } from '../people-ui/back'
import { Chip } from '../people-ui/parts'
import { Pending } from '../people-ui/kit'

const H3 = 'text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]'
const OUTLINE = 'inline-flex h-10 items-center rounded-xl border border-[rgb(var(--border-primary))] bg-[rgb(var(--background-secondary))] px-4 text-sm font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))] disabled:opacity-50'
const SOLID = 'inline-flex h-10 items-center gap-1.5 rounded-xl bg-[rgb(var(--action-primary-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] disabled:opacity-50'
const DANGER = 'inline-flex h-10 items-center rounded-xl bg-[rgb(var(--action-danger-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-danger-fg))] hover:brightness-95 disabled:opacity-50'

export function LeaveQuickLook({ row, others, canDecide, busy, onClose, returnFocus, onApprove, onTurnDown, onCancel, onOpenPerson, person, today, schoolDays, yearStart, startTurningDown = false }: {
  row: LeaveRow
  /** Approved leave of other people that overlaps this request. */
  others: readonly LeaveRequestResponseDto[]
  canDecide: boolean
  busy: boolean
  onClose: () => void
  returnFocus: () => void
  onApprove: (note: string) => void
  onTurnDown: (reason: string) => void
  onCancel: (reason: string) => void
  onOpenPerson: () => void
  person?: PersonRow
  today: string
  schoolDays: readonly number[]
  yearStart?: string
  /** Opened from a row's Turn down: start at the reason. */
  startTurningDown?: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const { format, formatRange, calendar } = useSchoolDate()
  const archetype = useTenantContext().archetype ?? null
  const back = useBackLabel()
  const [mode, setMode] = useState<'view' | 'turnDown' | 'cancel'>(startTurningDown && row.state === 'wait' ? 'turnDown' : 'view')
  const [text, setText] = useState('')
  const l = row.leave
  const n = (v: number) => localDigits(v, i18n.language)
  const type = (k: string) => t(leaveTypeKey(k, archetype))
  const first = person?.staff.firstName ?? l.staffName.split(' ')[0]
  const bs = calendar === 'bikram_sambat'
  const mine = useStaffLeaveRequests(l.staffId).data
  const year = useMemo(() => {
    const from = yearStart ?? `${today.slice(0, 4)}-01-01`
    const by = new Map<string, number>()
    for (const x of mine ?? []) {
      if (!isTaken(x.status) || x.endDate < from || x.startDate > today) continue
      by.set(x.leaveType, (by.get(x.leaveType) ?? 0) + workingDaysOff(x, schoolDays, from, today))
    }
    return [...by].filter(([, d]) => d > 0)
  }, [mine, yearStart, today, schoolDays])
  const range = (o?: { calendar: 'gregorian' }) => (l.startDate === l.endDate ? format(l.startDate, 'monthDay', o) : formatRange(l.startDate, l.endDate, 'monthDay', o))
  const job = person ? [t(jobKey(person.staff.role), { defaultValue: person.staff.role }), person.staff.title].filter(Boolean).join(' · ') : ''
  const rooms = person?.teaching.classrooms.length ?? 0

  return (
    <QuickLookPanel
      label={t('leaveBoard.look.label')}
      onClose={onClose}
      closeLabel={t('staffLook.close')}
      returnFocus={returnFocus}
      top={
        <span className="flex min-w-0 items-start gap-3.5">
          <Avatar name={l.staffName || '?'} src={avatarUrl('staff', l.staffId)} size="xl" />
          <span className="flex min-w-0 flex-col gap-1.5 pt-1">
            <b className="truncate text-lg font-bold leading-6 text-[rgb(var(--text-primary))]">{l.staffName}</b>
            {person && (
              <span className="text-xs text-[rgb(var(--text-secondary))]">
                {job}
                {person.staff.staffUniqueId && <> · <b className="whitespace-nowrap font-mono font-semibold text-[rgb(var(--text-primary))]">{person.staff.staffUniqueId}</b></>}
              </span>
            )}
            <span className="flex flex-wrap items-center gap-1.5">
              <Chip hue={leaveHue(l.leaveType)}>{isHalfDay(l.durationType) ? t('today.halfDay', { what: type(l.leaveType) }) : type(l.leaveType)}</Chip>
              {row.state === 'wait' ? (
                <Chip hue="muted" className="bg-transparent shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">{l.createdAt ? t('leaveBoard.look.waitingAsked', { when: daysAgo(t, l.createdAt, today, i18n.language) }) : t('leaveBoard.state.wait')}</Chip>
              ) : (
                <Chip hue="muted" className="bg-transparent shadow-[inset_0_0_0_1px_rgb(var(--border-primary))]">{t(`leaveBoard.state.${row.state}`)}</Chip>
              )}
            </span>
          </span>
        </span>
      }
      footer={
        <div className="-mx-5 -mb-4 flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] px-5 py-4">
          {canDecide && (row.state === 'wait' || mode !== 'view') && (
            mode === 'view' ? (
              <Field label={t('leaveBoard.look.noteTo', { name: first })} optionalText={t('addStaff.optional')} controlId="leave-note">
                <Input id="leave-note" value={text} maxLength={500} placeholder={t('leaveBoard.look.notePh')} onChange={(e) => setText(e.target.value)} />
              </Field>
            ) : (
              <Field label={mode === 'turnDown' ? t('leaveBoard.look.reason') : t('leaveBoard.look.cancelReason')} required controlId="leave-note">
                <Textarea id="leave-note" rows={2} autoFocus value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
              </Field>
            )
          )}
          <span className="flex flex-wrap items-center gap-2">
            {canDecide && mode === 'view' && row.state === 'wait' && (
              <>
                <button type="button" className={SOLID} disabled={busy} onClick={() => onApprove(text.trim())}>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t('leaveBoard.do.approve')}
                </button>
                <button type="button" className={OUTLINE} onClick={() => setMode('turnDown')}>{t('leaveBoard.do.turnDown')}</button>
              </>
            )}
            {canDecide && mode === 'view' && (row.state === 'ok' || row.state === 'away') && (
              <button type="button" className={OUTLINE} onClick={() => setMode('cancel')}>{t('leaveBoard.do.cancel')}</button>
            )}
            {canDecide && mode !== 'view' && (
              <>
                <button type="button" className={DANGER} disabled={busy || !text.trim()} onClick={() => (mode === 'turnDown' ? onTurnDown(text.trim()) : onCancel(text.trim()))}>
                  {mode === 'turnDown' ? t('leaveBoard.do.turnDown') : t('leaveBoard.do.cancelConfirm')}
                </button>
                <button type="button" className={OUTLINE} onClick={() => { setMode('view'); setText('') }}>{t('leaveBoard.do.back')}</button>
              </>
            )}
            <button type="button" className="ml-auto text-sm font-semibold text-[rgb(var(--text-primary))] hover:underline" onClick={onOpenPerson}>{t('staffLook.openProfile')}</button>
          </span>
        </div>
      }
    >
      <section className="flex flex-col gap-1.5">
        <p className="flex flex-wrap items-baseline gap-x-2.5">
          <b className="text-2xl font-bold tracking-tight text-[rgb(var(--text-primary))]">{range()}</b>
          <span className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.table.days', { count: row.days, n: n(row.days) })}</span>
        </p>
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {bs && <>{range({ calendar: 'gregorian' })} · </>}
          {t('leaveBoard.look.back', { date: back(l.endDate) })}
        </p>
        {l.reason && <blockquote className="mt-1.5 rounded-xl bg-[rgb(var(--crayon-teal-soft)/0.45)] px-4 py-3 text-sm leading-5 text-[rgb(var(--text-primary))]">“{l.reason}”</blockquote>}
        {l.rejectionReason && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.turnedDown')}: {l.rejectionReason}</p>}
        {l.approvedByName && row.state !== 'wait' && <p className="text-xs text-[rgb(var(--text-tertiary))]">{t('leaveBoard.look.decidedBy')} {l.approvedByName}</p>}
      </section>

      <section className="-mx-5 flex flex-col gap-2 border-t border-[rgb(var(--border-secondary))] px-5 pt-4" aria-label={t('leaveBoard.look.onDays')}>
        <h3 className={H3}>{t('leaveBoard.look.onDays')}</h3>
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex items-start justify-between gap-3">
            <dt className="text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.alsoAway')}</dt>
            <dd className="text-right text-[rgb(var(--text-primary))]">
              {others.length === 0 ? t('leaveBoard.look.nobodyElse') : others.map((o) => (
                <span key={o.leaveId} className="block">
                  {o.staffName} <span className="text-xs text-[rgb(var(--text-tertiary))]">{covers(o, l.startDate) && covers(o, l.endDate) ? t('leaveBoard.look.allDays') : formatRange(o.startDate, o.endDate, 'monthDay')}</span>
                </span>
              ))}
            </dd>
          </div>
          {person && person.readiness.classrooms !== null && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.classes')}</dt>
              <dd className="text-[rgb(var(--text-primary))]">{rooms === 0 ? t('staffList.row.noClassroom') : t('leaveBoard.table.rooms', { count: rooms, n: n(rooms) })}</dd>
            </div>
          )}
          {rooms > 0 && (
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.cover')}</dt>
              <dd><Pending>{t('staffLook.needsBackend')}</Pending></dd>
            </div>
          )}
        </dl>
      </section>

      <section className="-mx-5 flex flex-col gap-2 border-t border-[rgb(var(--border-secondary))] px-5 pt-4" aria-label={t('leaveBoard.look.yearT')}>
        <h3 className={H3}>{t('leaveBoard.look.yearT')}</h3>
        {year.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.noneYear')}</p>
        ) : (
          <dl className="flex flex-col gap-1.5 text-sm">
            {year.map(([k, d]) => (
              <div key={k} className="flex justify-between gap-3">
                <dt className="text-[rgb(var(--text-secondary))]">{type(k)}</dt>
                <dd className={cn('font-semibold tabular-nums text-[rgb(var(--text-primary))]')}>{t('profile.summary.days', { count: d, n: n(d) })}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-[rgb(var(--text-secondary))]">{t('leaveBoard.look.policyLeft')} <Pending>{t('profile.needsPolicy')}</Pending></p>
      </section>
    </QuickLookPanel>
  )
}
