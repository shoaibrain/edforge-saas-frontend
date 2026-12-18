/**
 * People overview (/people, S10-03, P-3 board 3; Round 4 C-07): the staff
 * room band (Can't sign in and Leave to decide first, then Working today or In
 * today and Logins), Who's in today as faces (not on a phone), Leave this week
 * and the teams under it, and
 * Set up: users, access and roles live in Settings. On a phone it sits in the
 * root frame; on its side, with no dock, the People places follow as rows.
 * Every figure comes from the roster People › Staff reads.
 */
import { useNavigate } from '@tanstack/react-router'
import { Plus, UserPlus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { BandAction, Button, EmptyState, GroupedList, InlineAlert, ListRow, MobilePageFrame, PageHero, useIsPhone, useIsPhonePortrait, usePageActions } from '@edforge/ui'
import { PeopleSetUp, StaffRoomBand, TeamsPanel, WeekLeavePanel, WhoIsInPanel } from '../components/overview/StaffRoom'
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
        title={t('peopleOverview.first.title')}
        description={t('peopleOverview.first.body')}
        action={data.canAddStaff ? <Button onClick={() => void navigate({ to: '/staff/new' })}>{t('staffList.add')}</Button> : undefined}
      />
    )
  }
  return (
    <div data-page="people-overview-body" className="flex flex-col gap-4">
      {data.leaveMissing && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      <StaffRoomBand data={data} />
      {/* A phone keeps to the figures and actions; the faces need the width. */}
      {!isPhone && <WhoIsInPanel data={data} />}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)]">
        <WeekLeavePanel data={data} />
        <TeamsPanel data={data} />
      </div>
      <PeopleSetUp data={data} />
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

  // A tablet in the hand: once the title is under the head, the head carries Add staff (kit `.ih-act`). A phone's frame publishes its own.
  usePageActions(!isPhone && data.canAddStaff ? [{ label: t('staffList.add'), icon: UserPlus, onPress: () => void navigate({ to: '/staff/new' }) }] : null)

  if (!data.schoolId) return null

  if (isPhone) {
    return (
      <MobilePageFrame
        title={t('peopleOverview.title')}
        chrome="root"
        barActions={data.canAddStaff ? [{ label: t('staffList.add'), short: t('peopleOverview.phone.add'), icon: UserPlus, onPress: () => void navigate({ to: '/staff/new' }) }] : undefined}
        state={data.error ? 'error' : 'ready'} onRetry={data.refetch} errorTitle={t('staffList.error')}>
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
        menu={
          data.canAddStaff ? (
            <BandAction tone="primary" icon={<Plus className="h-4 w-4" aria-hidden="true" />} href="/people/staff/new" onClick={() => void navigate({ to: '/staff/new' })}>
              {t('staffList.add')}
            </BandAction>
          ) : undefined
        }
      />
      {data.error ? (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {t('staffList.error')}
            <button type="button" className="font-semibold underline" onClick={data.refetch}>{t('staffList.retry')}</button>
          </span>
        </InlineAlert>
      ) : (
        <OverviewBody data={data} />
      )}
    </div>
  )
}
