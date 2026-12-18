/**
 * People › Staff › a person (/people/staff/$staffId?tab=), the approved staff
 * profile: one home for one person at every width, shaped by who is looking
 * (D-19). Everyone sees Overview and Work. Leaders, an organization admin and
 * the person also see the mobile, home and emergency contact, leave, records
 * and sign-in; a colleague is never told what is left out, and a typed
 * private tab opens the Overview. Whoever edits staff gets Edit details and
 * Record leave; an organization admin also changes status and gives a login.
 */
import { shownEmail } from '@edforge/types'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, MessageSquare, Pencil, Phone } from 'lucide-react'
import { academicYearLabel, localDigits, useSchoolDate } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import {
  Button,
  ErrorState,
  LoadingState,
  MobilePageFrame,
  MoreMenu,
  SideAction,
  Skeleton,
  SkeletonAvatar,
  SkeletonLine,
  SkeletonTitle,
  Tabs,
  buttonVariants,
  cn,
  focusRing,
  useIsPhone,
  type MoreMenuItem,
} from '@edforge/ui'
import { ArchiveStaffDialog, EmploymentStatusDialog, GiveLoginDialog, LeaveManagement, useChangeLoginEmailAction } from '../../components/staff'
import { canGiveLogin, primaryRepair } from '../../lib/staff-lifecycle'
import { useSchools } from '../../hooks/useSchools'
import { useCurrentAcademicYear, useStaffAssignments, useStaffDetail, useStaffLeaveRequests } from '../../hooks'
import { usePeopleRoster, useSchoolConfig, useSchoolDays, useStaffAttendance } from '../../hooks/usePeopleData'
import { useStaffRights } from '../../hooks/useStaffRights'
import { useActiveSchoolId } from '../../stores/app.store'
import { PRIVATE_TABS, SHOWN_GROUP, SHOWN_TABS, buildRegister, dayWordOf, personLeave, personRow, type ProfileSearch, type ProfileTab } from '../../lib/people'
import { usePush } from '../phone/push'
import { PhoneSignIn } from '../phone/PhoneSignIn'
import { OfflineFresh } from '../../components/people-ui/OfflineFresh'
import { DayWordCell } from '../../components/staff-list/staff-cells'
import { ProfileHead } from '../../components/profile/ProfileHead'
import { ProfileOverview } from '../../components/profile/ProfileOverview'
import { ProfileWork } from '../../components/profile/ProfileWork'
import { ProfileRecords } from '../../components/profile/ProfileRecords'
import { ProfileSignIn } from '../../components/profile/ProfileSignIn'
import { ScheduledChangeBanner } from '../../components/profile/ScheduledChangeBanner'
import { MissingPrimaryBanner } from '../../components/profile/MissingPrimaryBanner'
import { TabErrorBoundary } from '../../components/profile/TabErrorBoundary'

type Dialog = null | 'login' | 'status' | 'rehire' | 'archive'

function ProfileSkeleton() {
  return (
    <LoadingState size="page" className="px-6 py-6 phone:px-4">
      <div className="flex items-center gap-4">
        <SkeletonAvatar />
        <div className="flex flex-1 flex-col gap-2">
          <SkeletonTitle size="title-1" width="12rem" />
          <SkeletonLine widths={['8rem']} />
        </div>
      </div>
      <Skeleton className="mt-6 h-64 w-full rounded-2xl" />
    </LoadingState>
  )
}

function StaffProfile({ staffId, requested }: { staffId: string; requested: ProfileTab }) {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const phone = useIsPhone()
  const queryClient = useQueryClient()
  const { calendar } = useSchoolDate()
  const schoolId = useActiveSchoolId()
  const { schoolMap } = useSchools()
  const detail = useStaffDetail(staffId)
  const staff = detail.data
  const isAdmin = useIsTenantAdmin()
  const isLead = useIsSchoolLead(schoolId)
  const rights = useStaffRights(schoolId)
  // The confidential details are the school's leads', an organization admin's and the person's own (D-19).
  const full = rights.seesConfidential(staff)
  const tab: ProfileTab = full || !PRIVATE_TABS.includes(SHOWN_GROUP[requested]) ? requested : 'overview'
  const shown = SHOWN_GROUP[tab]
  const setTab = (next: string) => void navigate({ to: '/staff/$staffId', params: { staffId }, search: next === 'overview' ? {} : { tab: next as ProfileTab }, replace: true })
  const openEdit = () => void navigate({ to: '/staff/$staffId/edit', params: { staffId }, search: tab === 'overview' ? {} : { from: tab } })
  const [dialog, setDialog] = useState<Dialog>(null)

  const roster = usePeopleRoster(schoolId, { leave: true, classrooms: true, accounts: true })
  const today = roster.today
  const year = useCurrentAcademicYear(schoolId ?? undefined).data
  const schoolDays = useSchoolDays(schoolId)
  const ownLeave = useStaffLeaveRequests(full ? staffId : undefined)
  const leave = useMemo(() => personLeave(staffId, ownLeave.data, roster.leaves), [ownLeave.data, roster.leaves, staffId])
  const config = useSchoolConfig(schoolId)
  const attendanceOn = isLead && config.data?.features?.staffAttendance === true
  const attendance = useStaffAttendance(schoolId, today, today, attendanceOn)
  const assignments = useStaffAssignments(isAdmin ? staffId : undefined).data
  const changeEmail = useChangeLoginEmailAction(staff)

  const crumbName = staff ? [staff.firstName, staff.lastSurname].filter(Boolean).join(' ') : ''
  useEffect(() => {
    if (crumbName) window.dispatchEvent(new CustomEvent('edforge:crumb', { detail: { segment: staffId, label: crumbName } }))
  }, [staffId, crumbName])

  const back = { label: t('staffList.title'), ...push({ to: '/staff', search: {} }) }
  const failed = detail.isError && !staff
  if (!staff) {
    if (phone) {
      return (
        <MobilePageFrame title="" chrome="pushed" back={back} state={failed ? 'error' : 'loading'} onRetry={() => void detail.refetch()} errorTitle={t('profile.loadError')}>
          {null}
        </MobilePageFrame>
      )
    }
    return failed || !detail.isLoading ? <ErrorState size="page" title={t('profile.loadError')} onRetry={() => void detail.refetch()} className="m-6" /> : <ProfileSkeleton />
  }

  // On a phone, Sign-in is still its own pushed screen until the one sign-in panel (P10) replaces it.
  if (phone && shown === 'access') return <PhoneSignIn staffId={staffId} />

  const row = personRow(roster.rows, staff, { schoolId, today, leaves: leave })
  const left = row.today.kind === 'left'
  const self = full && !isLead
  const email = shownEmail(staff.email)
  const tel = full ? staff.phone?.replace(/[^\d+]/g, '') : undefined
  const edit = rights.canEditStaff
  const canRecord = rights.canDecideLeave && row.onStaff && !left
  const recordLeave = () => void navigate({ to: '/leave', search: { rec: true, who: staff.staffId } })
  const openGiveLogin = isAdmin && canGiveLogin(staff) ? () => setDialog('login') : undefined
  const repair = isAdmin && assignments ? primaryRepair(staff, assignments, today) : null
  const schoolName = schoolMap.get(schoolId ?? staff.primarySchoolId)
  const yearName = year ? localDigits(academicYearLabel(year, calendar), i18n.language) || undefined : undefined

  const day = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  const word = isLead ? dayWordOf(buildRegister([row], leave, day, today)[0], attendanceOn) : undefined
  const wordShown = word && !(word.kind === 'plain' && row.today.kind === 'working') ? <DayWordCell row={row} word={word} /> : undefined

  const menu: MoreMenuItem[] = [
    ...(edit && left ? [{ label: t('profile.edit'), onSelect: openEdit }] : []),
    ...(isAdmin
      ? [
          ...(openGiveLogin ? [{ label: t('staffLook.do.giveLogin'), onSelect: openGiveLogin }] : []),
          ...(changeEmail.open ? [{ label: t('changeEmail.action'), onSelect: changeEmail.open }] : []),
          ...(left && !staff.archivedAt ? [{ label: t('statusChange.rehire'), onSelect: () => setDialog('rehire') }] : []),
          ...(row.today.kind === 'suspended' ? [{ label: t('staffLook.do.backToWorking'), onSelect: () => setDialog('rehire') }] : []),
          ...(left ? (!staff.archivedAt ? [{ label: t('statusChange.archive'), onSelect: () => setDialog('archive'), danger: true }] : []) : [{ label: t('staffLook.changeStatus'), onSelect: () => setDialog('status'), danger: true }]),
        ]
      : []),
  ]
  const more = menu.length > 0 ? <MoreMenu label={t('profile.more')} items={menu} /> : null
  const editPrimary = edit && !left
  const icon = (node: ReactNode) => <span className="[&>svg]:h-4 [&>svg]:w-4" aria-hidden="true">{node}</span>

  const wideActions = (
    <>
      {canRecord && <SideAction icon={icon(<CalendarPlus />)} onPress={recordLeave}>{t('profile.record')}</SideAction>}
      {email && editPrimary && <SideAction icon={icon(<MessageSquare />)} href={`mailto:${email}`}>{t('profile.message')}</SideAction>}
      {more}
      {editPrimary ? (
        <Button onClick={openEdit}>
          <Pencil className="h-4 w-4" aria-hidden="true" />
          {t('profile.edit')}
        </Button>
      ) : (
        email && !self && (
          <a href={`mailto:${email}`} className={cn(buttonVariants({ variant: 'primary' }), 'no-underline')}>
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            {t('profile.message')}
          </a>
        )
      )}
    </>
  )
  const gray = cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'no-underline')
  const phoneRow = !self && (canRecord || email || tel) && (
    <div className="flex flex-wrap gap-2">
      {canRecord && (
        <button type="button" className={gray} onClick={recordLeave}>
          <CalendarPlus className="h-4 w-4" aria-hidden="true" />
          {t('profile.record')}
        </button>
      )}
      {email && (
        <a className={gray} href={`mailto:${email}`}>
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          {t('profile.message')}
        </a>
      )}
      {tel && (
        <a className={gray} href={`tel:${tel}`}>
          <Phone className="h-4 w-4" aria-hidden="true" />
          {t('profile.phone.call')}
        </a>
      )}
    </div>
  )

  const tabs = SHOWN_TABS.filter((id) => full || !PRIVATE_TABS.includes(id)).map((id) => ({ id, label: t(`profile.tabs.${id}`) }))
  const body = (
    <div className={cn('flex flex-col gap-5', !phone && 'p-6')}>
      <OfflineFresh asOf={detail.dataUpdatedAt || null} />
      <ProfileHead row={row} today={today} word={wordShown} actions={phone ? undefined : wideActions} />
      {phone && phoneRow}
      <ScheduledChangeBanner staff={staff} enabled={isAdmin} />
      {repair && <MissingPrimaryBanner staff={staff} repair={repair} schoolName={schoolMap.get(staff.primarySchoolId) ?? staff.primarySchoolName} />}
      <Tabs tabs={tabs} value={shown} onChange={setTab} aria-label={t('profile.tabs.label')} className="overflow-x-auto [&>*]:shrink-0 [&>*]:whitespace-nowrap phone:[&>*]:px-3" />
      <div role="tabpanel" aria-label={t(`profile.tabs.${shown}`)}>
        <TabErrorBoundary key={shown} onRetry={() => void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] === 'staff' && q.queryKey.includes(staffId) })}>
          {shown === 'overview' && (
            <ProfileOverview
              row={row}
              full={full}
              leave={ownLeave.data ? leave : undefined}
              leaveError={ownLeave.isError}
              year={{ from: year?.startDate?.slice(0, 10) ?? roster.yearStart ?? `${today.slice(0, 4)}-01-01`, to: year?.endDate?.slice(0, 10) ?? today }}
              today={today}
              schoolDays={schoolDays}
              schoolName={schoolName}
            />
          )}
          {shown === 'work' && <ProfileWork staffId={staffId} staffName={row.name} teaching={row.teaching} schoolId={schoolId} schoolMap={schoolMap} schoolDays={schoolDays} yearName={yearName} canManage={isAdmin} />}
          {shown === 'leave' && <LeaveManagement staffId={staffId} firstName={row.name.split(' ')[0]} canDecide={rights.canDecideLeave} yearStart={year?.startDate?.slice(0, 10)} yearName={yearName} schoolDays={schoolDays} />}
          {shown === 'records' && <ProfileRecords row={row} schoolName={schoolName} canEdit={edit} onGiveLogin={openGiveLogin} />}
          {shown === 'access' && (
            <ProfileSignIn staff={staff} name={row.name} schoolId={schoolId ?? staff.primarySchoolId} schoolName={schoolName} isLead={isLead} canAddRole={isAdmin && row.onStaff} onChangeEmail={changeEmail.open} onGiveLogin={openGiveLogin} />
          )}
        </TabErrorBoundary>
      </div>
      {changeEmail.dialog}
      {dialog === 'login' && <GiveLoginDialog staff={staff} row={row} onClose={() => setDialog(null)} />}
      {(dialog === 'status' || dialog === 'rehire') && <EmploymentStatusDialog staff={staff} initialStatus={dialog === 'rehire' ? 'active' : undefined} onClose={() => setDialog(null)} />}
      {dialog === 'archive' && (
        <ArchiveStaffDialog staff={staff} lastLoginAt={row.account?.lastLoginAt} onClose={() => setDialog(null)} onArchived={() => void navigate({ to: '/staff' })} onEndEmployment={() => setDialog('status')} />
      )}
    </div>
  )

  if (!phone) return body
  return (
    <MobilePageFrame
      title={row.name}
      chrome="pushed"
      titleDisplay="content"
      back={back}
      trailing={
        editPrimary ? (
          <span className="flex items-center gap-1">
            <button type="button" onClick={openEdit} aria-label={t('profile.edit')} className={cn('h-9 rounded-full px-3 text-base font-semibold text-[rgb(var(--tint-ink))]', focusRing)}>
              {t('profile.editShort')}
            </button>
            {more}
          </span>
        ) : (
          more ?? undefined
        )
      }
    >
      {body}
    </MobilePageFrame>
  )
}

export default function StaffDetailPage() {
  const { staffId } = useParams({ from: '/staff/$staffId' })
  const tab = (useSearch({ strict: false }) as ProfileSearch).tab ?? 'overview'
  return <StaffProfile staffId={staffId} requested={tab} />
}
