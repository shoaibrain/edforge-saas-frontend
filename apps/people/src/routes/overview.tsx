/**
 * People overview (/people, P5, the approved `overview/people-overview`):
 * the sentence lead and its As of line, the staff room as faces seated by
 * department beside Away today and Waiting on you. On a phone it sits in the
 * root frame, one column; on its side, with no dock, the People places follow
 * as rows. Every figure comes from the roster People › Staff reads.
 *
 * The approved phone and iPad pages add Hostel and buses tiles; People has no
 * Residence or Transport pages yet, so the tiles wait for them.
 */
import { useNavigate } from '@tanstack/react-router'
import { UserPlus, Users } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useSchoolDate } from '@edforge/date-utils'
import { Button, EmptyState, ErrorState, FreshLine, GroupedList, InlineAlert, ListRow, MobilePageFrame, PageHero, cn, focusRing, useIsPhone, useIsPhonePortrait, usePageActions } from '@edforge/ui'
import { AwayToday, OverviewLead, StaffRoomWall, WaitingOnYou } from '../components/overview/StaffRoom'
import { usePeopleOverview, type PeopleOverview } from '../components/overview/usePeopleOverview'
import { usePush } from './phone/push'

function OverviewBody({ data }: { data: PeopleOverview }) {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const isPhone = useIsPhone()
  if (data.ready && data.rows.length === 0) {
    return (
      <EmptyState
        size="card"
        icon={<Users />}
        title={t('peopleOverview.first.title')}
        description={t('peopleOverview.first.body')}
        action={data.canAddStaff ? <Button onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</Button> : undefined}
      />
    )
  }
  const side = (
    <div className="flex min-w-0 flex-col gap-6">
      <AwayToday data={data} />
      <WaitingOnYou data={data} />
    </div>
  )
  return (
    <div data-page="people-overview-body" className="flex flex-col gap-5">
      {data.leaveMissing && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      {data.ready && (
        <div className="flex flex-col gap-1">
          <OverviewLead data={data} />
          <FreshLine asOf={data.asOf} />
        </div>
      )}
      {isPhone ? (
        <>
          <StaffRoomWall data={data} />
          {side}
        </>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-2 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <StaffRoomWall data={data} />
          {side}
        </div>
      )}
    </div>
  )
}

export function Overview() {
  const { t } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const isPhone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const data = usePeopleOverview()
  const { format } = useSchoolDate()

  // A tablet in the hand: once the title is under the head, the head carries Add staff (kit `.ih-act`). A phone's frame publishes its own.
  usePageActions(!isPhone && data.canAddStaff ? [{ label: t('staffList.add'), icon: UserPlus, onPress: () => void navigate({ to: '/staff/new' }) }] : null)

  if (!data.schoolId) return null

  if (isPhone) {
    return (
      <MobilePageFrame
        title={t('peopleOverview.title')}
        chrome="root"
        barActions={data.canAddStaff ? [{ label: t('staffList.add'), short: t('peopleOverview.phone.add'), icon: UserPlus, onPress: () => void navigate({ to: '/staff/new' }) }] : undefined}
        state={data.error ? 'error' : 'ready'} onRetry={data.refetch} errorTitle={t('peopleOverview.error')}>
        <OverviewBody data={data} />
        {/* On its side a phone has no dock: the People places as rows. */}
        {!portrait && data.rows.length > 0 && (
          <GroupedList aria-label={t('peopleOverview.phone.sections')} className="mt-4">
            <ListRow title={t('staffList.title')} {...push({ to: '/staff', search: {} })} />
            {data.isLead && <ListRow title={t('leaveBoard.title')} {...push({ to: '/leave', search: {} })} />}
            {data.attendanceOn && <ListRow title={t('peopleOverview.phone.staffAttendance')} {...push({ to: '/attendance', search: {} })} />}
          </GroupedList>
        )}
      </MobilePageFrame>
    )
  }

  return (
    <div data-page="people-overview" className="flex flex-col gap-4 p-4 lg:p-5">
      <PageHero
        variant="page"
        title={t('peopleOverview.title')}
        description={format(data.today, 'weekday')}
        menu={
          data.canAddStaff ? (
            <a
              href="/people/staff/new"
              onClick={(e) => {
                e.preventDefault()
                void navigate({ to: '/staff/new' })
              }}
              className={cn('inline-flex h-10 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-[rgb(var(--tint))] no-underline', focusRing)}
            >
              <UserPlus className="h-4.5 w-4.5" aria-hidden="true" />
              {t('staffList.add')}
            </a>
          ) : undefined
        }
      />
      {data.error ? (
        <ErrorState size="page" title={t('peopleOverview.error')} onRetry={data.refetch} />
      ) : (
        <OverviewBody data={data} />
      )}
    </div>
  )
}
