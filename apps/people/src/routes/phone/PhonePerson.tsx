/**
 * P3 One person on a phone (/people/staff/$staffId, #717 plan §4 B1): back to
 * Staff, More, the status line, Call / Message / Record leave, "Set up · N of
 * M", and Records rows that push today's tabs (`?tab=`) as focused screens
 * with "‹ {name}". No tab strip.
 */
import { shownEmail } from '@edforge/types'
import { useState, type MouseEvent, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { CalendarPlus, Check, MessageSquare, Phone } from 'lucide-react'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useTranslation } from '@edforge/i18n'
import { localDigits, useSchoolDate } from '@edforge/date-utils'
import { StaffAvatar } from '../../components/people-ui/StaffAvatar'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import { GroupedList, ListRow, MobilePageFrame, MoreMenu, cn, focusRing, type MoreMenuItem } from '@edforge/ui'
import { useStaffLeaveRequests } from '../../hooks'
import { useSchoolDays } from '../../hooks/usePeopleData'
import { useStaffRights } from '../../hooks/useStaffRights'
import { calendarKindOf, isTaken, jobKey, monthLabel, schoolMonthOf, workingDaysOff, type PersonRow, type ProfileTab, type Readiness } from '../../lib/people'
import { canGiveLogin } from '../../lib/staff-lifecycle'
import { ArchiveStaffDialog, EmploymentStatusDialog, GiveLoginDialog } from '../../components/staff'
import { usePerson, useStatusLine } from './person'
import { usePush } from './push'
import { ScheduledChangeBanner } from '../../components/profile/ScheduledChangeBanner'
import { SOFT } from '../../components/people-ui/tones'

const READY_ORDER: Array<keyof Readiness> = ['record', 'job', 'login', 'classrooms']
const RECORDS: ProfileTab[] = ['work', 'leave', 'records', 'access', 'history']
const ACTION = cn('flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl bg-[rgb(var(--background-secondary))] px-2 text-center text-sm font-semibold text-[rgb(var(--tint))] no-underline', focusRing)

export function PhonePerson({ staffId }: { staffId: string }) {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const { calendar } = useSchoolDate()
  const isAdmin = useIsTenantAdmin()
  const { schoolId, staff, row, roster, loading, error, refetch } = usePerson(staffId)
  const isLead = useIsSchoolLead(schoolId)
  const rights = useStaffRights(schoolId)
  // Personal phone, leave, records, sign-in and history are confidential: the school's leads, an admin and the person themselves (16 Dec).
  const confidential = rights.seesConfidential(staff)
  const schoolDays = useSchoolDays(schoolId)
  const ownLeave = useStaffLeaveRequests(confidential ? staffId : undefined).data
  const status = useStatusLine(row)
  const [dialog, setDialog] = useState<null | 'login' | 'status' | 'rehire' | 'archive'>(null)
  const n = (v: number) => localDigits(v, i18n.language)
  const ne = i18n.language?.startsWith('ne')
  const kind = calendarKindOf(calendar)

  const back = { label: t('staffList.title'), ...push({ to: '/staff', search: {} }) }
  if (loading || error || !staff || !row) {
    return (
      <MobilePageFrame title={t('profile.phone.person')} chrome="pushed" back={back} state={error || (!loading && !staff) ? 'error' : 'loading'} onRetry={refetch} errorTitle={t('detail.notFound.title')}>
        {null}
      </MobilePageFrame>
    )
  }

  const job = t(jobKey(staff.role), { defaultValue: staff.role })
  const since = staff.hireDate ? t('profile.phone.since', { when: monthLabel(schoolMonthOf(staff.hireDate.slice(0, 10), kind), ne ? 'ne' : 'en') }) : undefined
  const openTab = (tab: ProfileTab) => push({ to: '/staff/$staffId', params: { staffId }, search: { tab } })
  const edit = () => void navigate({ to: '/staff/$staffId/edit', params: { staffId }, search: {} })
  const yearStart = roster.yearStart ?? `${roster.today.slice(0, 4)}-01-01`
  const daysThisYear = (ownLeave ?? []).filter((l) => isTaken(l.status) && l.endDate.slice(0, 10) >= yearStart).reduce((sum, l) => sum + workingDaysOff(l, schoolDays, yearStart > l.startDate ? yearStart : l.startDate), 0)
  const rooms = row.teaching.classrooms
  const roomNames = [...new Set(rooms.map((c) => [c.gradeLevel, c.sectionIdentifier ?? c.sectionNumber].filter(Boolean).join(' ')))]
  const subjects = new Set(rooms.map((c) => c.courseName ?? c.courseCode).filter(Boolean)).size

  const factValue = (k: keyof Readiness): ReactNode => {
    switch (k) {
      case 'record':
        return row.readiness.record ? t('profile.phone.done') : t('profile.phone.toFinish')
      case 'job':
        return row.readiness.job ? job : t('profile.phone.noJobHere')
      case 'login':
        return <span className={row.login === 'active' ? undefined : 'text-[rgb(var(--state-warning-fg))]'}>{t(`profile.phone.login.${row.login}`)}</span>
      case 'classrooms':
        return rooms.length === 0
          ? t('profile.phone.noClassroom')
          : roomNames.length === 1
            ? t('profile.phone.oneRoom', { room: roomNames[0], count: subjects, n: n(subjects) })
            : t('profile.phone.rooms', { rooms: n(roomNames.length), count: subjects, n: n(subjects) })
    }
  }
  const factLink = (k: keyof Readiness) => (k === 'record' ? (rights.canEditStaff ? { onPress: edit } : {}) : k === 'login' ? openTab('access') : openTab('work'))
  const facts = READY_ORDER.filter((k) => row.readiness[k] !== null)

  const recordValue = (tab: ProfileTab): ReactNode => {
    if (tab === 'work' && row.teaching.periods !== null) return t('profile.phone.periods', { count: row.teaching.periods, n: n(row.teaching.periods) })
    if (tab === 'leave' && ownLeave) return t('profile.phone.daysThisYear', { count: daysThisYear, n: n(daysThisYear) })
    if (tab === 'access' && row.account?.roles.length) return row.account.roles.map((r) => t(`lifecycle.schoolRole.${r}`, { defaultValue: r })).join(', ')
    return undefined
  }

  const editItem: MoreMenuItem[] = rights.canEditStaff ? [{ label: t('profile.phone.editRecord'), onSelect: edit }] : []
  const menu: MoreMenuItem[] = !isAdmin
    ? editItem
    : [
        ...editItem,
        ...(canGiveLogin(staff) ? [{ label: t('staffLook.do.giveLogin'), onSelect: () => setDialog('login') }] : []),
        ...(row.today.kind === 'left' && !staff.archivedAt ? [{ label: t('statusChange.rehire'), onSelect: () => setDialog('rehire') }] : []),
        ...(row.today.kind === 'left'
          ? !staff.archivedAt ? [{ label: t('statusChange.archive'), onSelect: () => setDialog('archive'), danger: true }] : []
          : [{ label: t('staffLook.changeStatus'), onSelect: () => setDialog('status'), danger: true }]),
      ]

  const tel = confidential ? staff.phone?.replace(/\s+/g, '') : undefined
  const canRecord = rights.canDecideLeave && row.onStaff
  return (
    <MobilePageFrame
      title={row.name}
      chrome="pushed"
      leading={<StaffAvatar decorative name={row.name || '?'} size="xl" className="ring-0" staffId={row.id} photoUrl={row.staff.photoUrl} />}
      subtitle={
        <span className="flex flex-col items-start gap-1.5">
          <span>{[job, since].filter(Boolean).join(' · ')}</span>
          {status && (
            <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-sm font-semibold', SOFT[status.tone])}>
              {status.text}
            </span>
          )}
        </span>
      }
      back={back}
      trailing={menu.length ? <MoreMenu label={t('actions.more')} items={menu} /> : undefined}
    >
      {/* A status change dated ahead, as on a wider profile (#921 / #928). */}
      <ScheduledChangeBanner staff={staff} enabled={isAdmin} />
      {(tel || shownEmail(staff.email) || canRecord) && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
          {tel && (
            <a href={`tel:${tel}`} className={ACTION}>
              <Phone className="h-5 w-5" aria-hidden="true" />
              {t('profile.phone.call')}
            </a>
          )}
          {shownEmail(staff.email) && (
            <a href={`mailto:${shownEmail(staff.email)}`} className={ACTION}>
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
              {t('profile.phone.message')}
            </a>
          )}
          {canRecord && (
            <a {...linkProps(push({ to: '/leave', search: { rec: true, who: staffId } }))} className={ACTION}>
              <CalendarPlus className="h-5 w-5" aria-hidden="true" />
              {t('profile.record')}
            </a>
          )}
        </div>
      )}

      {isLead && (
        <GroupedList header={t('profile.phone.setUp', { ready: n(row.ready), of: n(row.readyOf) })}>
          {facts.map((k) => (
            <ListRow
              key={k}
              leading={
                <span
                  aria-hidden="true"
                  className={cn('grid h-7 w-7 place-items-center rounded-full text-sm font-bold', row.readiness[k] ? 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]' : 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]')}
                >
                  {row.readiness[k] ? <Check className="h-4 w-4" strokeWidth={3} /> : '!'}
                </span>
              }
              title={<>{t(`profile.phone.fact.${k}`)}<span className="sr-only">{row.readiness[k] ? ` · ${t('profile.phone.done')}` : ` · ${t('profile.phone.toFinish')}`}</span></>}
              value={factValue(k)}
              {...factLink(k)}
            />
          ))}
        </GroupedList>
      )}

      <GroupedList header={t('profile.phone.records')}>
        {RECORDS.filter((tab) => confidential || tab === 'work').map((tab) => (
          <ListRow key={tab} title={t(`profile.phone.tab.${tab}`)} value={recordValue(tab)} {...openTab(tab)} />
        ))}
      </GroupedList>

      <PersonDialogs staff={staff} row={row} dialog={dialog} onClose={() => setDialog(null)} onArchived={() => void navigate({ to: '/staff' })} onEndEmployment={() => setDialog('status')} />
    </MobilePageFrame>
  )
}

function linkProps(p: { href: string; onPress: () => void }) {
  return {
    href: p.href,
    onClick: (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      p.onPress()
    },
  }
}

function PersonDialogs({ staff, row, dialog, onClose, onArchived, onEndEmployment }: {
  staff: StaffResponseDto
  row: PersonRow
  dialog: null | 'login' | 'status' | 'rehire' | 'archive'
  onClose: () => void
  onArchived: () => void
  onEndEmployment: () => void
}) {
  if (dialog === 'login') return <GiveLoginDialog staff={staff} row={row} onClose={onClose} />
  if (dialog === 'status') return <EmploymentStatusDialog staff={staff} onClose={onClose} />
  if (dialog === 'rehire') return <EmploymentStatusDialog staff={staff} initialStatus="active" onClose={onClose} />
  if (dialog === 'archive') return <ArchiveStaffDialog staff={staff} lastLoginAt={row.account?.lastLoginAt} onClose={onClose} onArchived={onArchived} onEndEmployment={onEndEmployment} />
  return null
}
