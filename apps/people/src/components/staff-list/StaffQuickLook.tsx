/**
 * One staff member at a glance, as on the canvas: who (job, subject, staff
 * ID) with call and email, today; classrooms, students and leave this year;
 * the four set-up steps as bars; what needs doing; Message, Open full profile
 * and the status change.
 */
import { shownEmail } from '@edforge/types'
import { useMemo, type ReactNode } from 'react'
import { Mail, Phone, RefreshCw, Send, User } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { Avatar, QuickLookPanel, cn } from '@edforge/ui'
import { isTaken, jobKey, staffCode, workingDaysOff, type PersonRow, type Readiness } from '../../lib/people'
import { useStaffLeaveRequests } from '../../hooks/useStaff'
import { useSchoolDays } from '../../hooks/usePeopleData'
import { useCurrentAcademicYear } from '../../hooks/useAcademicYear'
import { useStaffRights } from '../../hooks/useStaffRights'
import { useActiveSchoolId } from '../../stores/app.store'
import { ACTION_TONE, daysAgo, nextAction, type QuickAction } from './quick-action'
import { TodayChip } from '../people-ui/parts'
import { personPicture } from '@edforge/ui/avatar'
import { SOFT, tonal } from '../people-ui/tones'

const FACTS: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']
const ICON = 'grid h-8 w-8 place-items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] [&_svg]:h-4 [&_svg]:w-4'

export function StaffQuickLook({ row, today, onClose, returnFocus, onOpen, onAction, onChangeStatus, canManage, leaveMissing }: {
  row: PersonRow
  today: string
  onClose: () => void
  returnFocus: () => void
  onOpen: () => void
  onAction: (action: QuickAction) => void
  onChangeStatus?: () => void
  /** TenantAdmin: may act on the person. */
  canManage: boolean
  /** The school's leave could not be read: leave figures show as unknown, not zero. */
  leaveMissing?: boolean
}) {
  const { t, i18n } = useTranslation('people')
  const { format } = useSchoolDate()
  const n = (v: number) => localDigits(v, i18n.language)
  const schoolId = row.staff.primarySchoolId
  const schoolDays = useSchoolDays(schoolId)
  const year = useCurrentAcademicYear(schoolId).data
  // Personal phone and leave are confidential: the school's leads, an admin and the person themselves (16 Dec).
  const confidential = useStaffRights(useActiveSchoolId()).seesConfidential(row.staff)
  const leaveQuery = useStaffLeaveRequests(confidential ? row.id : undefined)
  const leave = leaveQuery.data
  const leaveFailed = leaveMissing || leaveQuery.isError
  const leaveDays = useMemo(() => {
    if (leaveFailed || !leave || !year?.startDate) return null
    const from = year.startDate.slice(0, 10)
    const to = (year.endDate ?? today).slice(0, 10)
    return leave.filter((l) => isTaken(l.status)).reduce((sum, l) => sum + workingDaysOff(l, schoolDays, from, to), 0)
  }, [leaveFailed, leave, year?.startDate, year?.endDate, schoolDays, today])
  const action = canManage ? nextAction(row) : undefined
  const facts = FACTS.filter((k) => row.readiness[k] !== null)
  const job = t(jobKey(row.staff.role), { defaultValue: row.staff.role })
  const todos: Array<{ id: string; text: ReactNode; act?: ReactNode }> = []
  if (action) {
    const invited = action === 'resendLogin' && row.account?.lastInvitedAt
    todos.push({
      id: action,
      text: invited ? t('staffLook.invitedAgo', { when: daysAgo(t, row.account?.lastInvitedAt, today, i18n.language) }) : t(`staffLook.todo.${action}`, { name: row.staff.firstName }),
      act: <button type="button" className={tonal(ACTION_TONE[action])} onClick={() => onAction(action)}>{t(`staffLook.do.${action}`)}</button>,
    })
  }
  if ((row.today.kind === 'leave' || row.today.kind === 'long') && row.teaching.classrooms.length > 0) {
    todos.push({ id: 'cover', text: t('staffLook.cover', { name: row.staff.firstName }) })
  }
  if (row.waiting) todos.push({ id: 'waiting', text: t('staffLook.waiting', { dates: format(row.waiting.startDate, 'monthDay') }) })

  return (
    <QuickLookPanel
      label={t('staffLook.label')}
      onClose={onClose}
      closeLabel={t('staffLook.close')}
      returnFocus={returnFocus}
      status={
        <span className="flex items-center gap-1.5">
          {confidential && row.staff.phone && (
            <a href={`tel:${row.staff.phone.replace(/\s+/g, '')}`} className={cn(ICON, SOFT.neutral)} aria-label={t('staffLook.call', { name: row.name })}>
              <Phone aria-hidden="true" />
            </a>
          )}
          {shownEmail(row.staff.email) && (
            <a href={`mailto:${shownEmail(row.staff.email)}`} className={cn(ICON, SOFT.neutral)} aria-label={t('staffLook.email', { name: row.name })}>
              <Mail aria-hidden="true" />
            </a>
          )}
        </span>
      }
      top={
        <span className="flex min-w-0 items-start gap-3.5">
          <Avatar decorative name={row.name || '?'} size="xl" src={personPicture('staff', row.id)} />
          <span className="flex min-w-0 flex-col gap-1.5 pt-1">
            <b className="truncate text-lg font-bold leading-6 text-[rgb(var(--text-primary))]">{row.name}</b>
            <span className="text-xs text-[rgb(var(--text-secondary))]">
              {[job, row.staff.title].filter(Boolean).join(' · ')}
              {staffCode(row.staff) && <> · <b className="whitespace-nowrap font-mono font-semibold text-[rgb(var(--text-primary))]">{staffCode(row.staff)}</b></>}
            </span>
            {row.today.kind !== 'working' && <span><TodayChip today={row.today} joined /></span>}
          </span>
        </span>
      }
      footer={
        <div className="-mx-5 -mb-4 flex items-center gap-2 border-t border-[rgb(var(--border-secondary))] px-5 py-3">
          {shownEmail(row.staff.email) && (
            <a href={`mailto:${shownEmail(row.staff.email)}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[rgb(var(--action-primary-bg))] px-3.5 text-sm font-semibold text-[rgb(var(--action-primary-fg))] hover:bg-[rgb(var(--action-primary-bg-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
              <Send className="h-4 w-4" aria-hidden="true" />
              {t('staffLook.message')}
            </a>
          )}
          <button type="button" className={cn(tonal('action'), 'h-9')} onClick={onOpen}>
            <User className="h-4 w-4" aria-hidden="true" />
            {t('staffLook.openProfile')}
          </button>
          {canManage && onChangeStatus && (
            <button type="button" className={cn(ICON, SOFT.danger, 'ml-auto')} onClick={onChangeStatus} aria-label={t('staffLook.statusIcon')} title={t('staffLook.statusIcon')}>
              <RefreshCw aria-hidden="true" />
            </button>
          )}
        </div>
      }
    >
      <div className={cn('grid gap-2', confidential ? 'grid-cols-3' : 'grid-cols-2')}>
        <Stat value={row.readiness.classrooms === null && row.teaching.classrooms.length === 0 ? '—' : n(row.teaching.classrooms.length)} label={t('staffLook.classroomsLow')} />
        <Stat value={row.teaching.students ? n(row.teaching.students) : '—'} label={t('staffLook.students')} />
        {confidential && <Stat value={leaveDays === null ? '—' : t('staffLook.days', { count: leaveDays, n: n(leaveDays) })} label={t('staffLook.leaveYear')} />}
      </div>

      {row.readyOf > 0 && (
        <ul className={cn('grid gap-1.5', facts.length === 4 ? 'grid-cols-4' : 'grid-cols-3')} aria-label={t('staffLook.setUpCount', { ready: n(row.ready), of: n(row.readyOf) })}>
          {facts.map((k) => {
            const done = row.readiness[k]
            return (
              <li key={k} className="flex flex-col gap-1.5">
                <i className={cn('block h-1.5 rounded-full', done ? 'bg-[rgb(var(--state-success-border))]' : 'shadow-[inset_0_0_0_1.5px_rgb(var(--state-warning-border))]')} aria-hidden="true" />
                <span className={cn('text-center text-xs', done ? 'text-[rgb(var(--text-secondary))]' : 'font-bold text-[rgb(var(--state-warning-fg))]')}>
                  {t(`ready.fact.${k}`)}
                  <span className="sr-only"> {done ? t('ready.done') : t('ready.missing')}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {todos.map((d) => (
        <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl bg-[rgb(var(--state-warning-bg)/0.7)] py-2.5 pl-3 pr-2 text-sm leading-5 text-[rgb(var(--text-primary))]">
          <span className="min-w-0">{d.text}</span>
          {d.act}
        </div>
      ))}
    </QuickLookPanel>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-[rgb(var(--background-primary))] px-3 py-2.5">
      <b className="truncate text-xl font-bold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">{value}</b>
      <span className="text-xs leading-4 text-[rgb(var(--text-tertiary))]">{label}</span>
    </div>
  )
}
