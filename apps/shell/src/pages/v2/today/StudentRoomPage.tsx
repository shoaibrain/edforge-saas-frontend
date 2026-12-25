/**
 * A student's own room (design: people/residence/student-room, `/home?view=my-room`).
 * The student reads only their own room, roommates' first names and their own
 * passes. Who is on duty, tonight's times and "I feel unwell" have no read
 * yet, so only the sample school draws them.
 */
import { useState } from 'react'
import { DoorOpen, HeartPulse, House } from 'lucide-react'
import { isSampleCapture } from '@edforge/abac'
import type { FamilyResidentialPass, StudentRoom } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDateRange } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, OfflineBanner, OverviewSection, Skeleton, useOnlineStatus, type OverviewRow } from '@edforge/ui'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { useAuthStore } from '../../../stores/auth.store'
import { PageTitle } from '../PageTitle'
import { AskHomeSheet } from './AskHomeSheet'
import { useMyRoom } from './useMyRoom'

const TILE = 'grid h-9 w-9 place-items-center rounded-lg bg-background-tertiary text-text-secondary [&>svg]:h-4.5 [&>svg]:w-4.5'

type Room = NonNullable<StudentRoom['room']>

function Beds({ room, me }: { room: Room; me: string }) {
  const { t } = useTranslation('portal')
  const beds = [
    { bed: room.bed, name: me, label: t('myRoom.you'), mine: true },
    ...room.roommates.map((r) => ({ bed: r.bed, name: r.firstName, label: r.firstName, mine: false })),
  ].sort((a, b) => a.bed.localeCompare(b.bed, undefined, { numeric: true }))
  return (
    <ul className="m-0 mb-5.5 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
      {beds.map((b) => (
        <li key={b.bed} className={`flex flex-col items-center gap-1.5 rounded-2xl border-[0.5px] bg-background-secondary px-2 py-3.5 ${b.mine ? 'border-tint' : 'border-separator'}`}>
          <Avatar name={b.name} size="lg" />
          <b className="text-sm">{b.label}</b>
          <span className="text-xs text-text-secondary">{t('myRoom.bed', { bed: b.bed })}</span>
        </li>
      ))}
    </ul>
  )
}

function Asks({ passes, onAsk }: { passes: FamilyResidentialPass[]; onAsk: () => void }) {
  const { t } = useTranslation('portal')
  const online = useOnlineStatus()
  const user = useAuthStore((s) => s.user)
  const sample = isSampleCapture(() => user?.tenantId)
  const open = passes.find((p) => p.status === 'requested' || p.status === 'approved' || p.status === 'out')
  const rejected = !open && passes[0]?.status === 'rejected' ? passes[0] : undefined
  const tile = <span aria-hidden="true" className={TILE}><DoorOpen /></span>
  const passRow = (p: FamilyResidentialPass): OverviewRow => ({
    key: p.leaveId,
    lead: tile,
    title: `${p.reason}, ${formatSchoolDateRange(p.expectedOut, p.expectedReturn, 'monthDay')}`,
    sub: p.status === 'requested' ? t(p.familyAgreement === 'waiting' ? 'myRoom.waitingFamily' : 'myRoom.waitingHead') : undefined,
    value: t(p.status === 'requested' ? 'myRoom.asked' : `myRoom.${p.status}`),
  })
  const rows: OverviewRow[] = [
    ...(rejected ? [passRow(rejected)] : []),
    open ? passRow(open) : { key: 'ask', lead: tile, title: t('myRoom.goHome'), sub: t('myRoom.goHomeSub'), onSelect: online ? onAsk : undefined },
    ...(sample ? [{ key: 'unwell', lead: <span aria-hidden="true" className={TILE}><HeartPulse /></span>, title: t('myRoom.unwell'), sub: t('myRoom.unwellSub', { name: 'Diane Sherman' }) }] : []),
  ]
  return <OverviewSection title={t('myRoom.ask')} rows={rows} />
}

function Tonight() {
  const { t } = useTranslation('portal')
  const times = [['6:30 PM', 'Dinner'], ['7:00 PM', 'Study hour'], ['8:00 PM', 'Attendance'], ['9:30 PM', 'Lights out']]
  return (
    <OverviewSection
      title={t('myRoom.tonight')}
      rows={[
        { key: 'duty', lead: <Avatar name="Diane Sherman" size="md" />, round: true, title: t('myRoom.onDuty', { name: 'Diane Sherman' }), sub: t('myRoom.onDutySub') },
        ...times.map(([time, what]) => ({ key: time!, lead: <span className="text-sm tabular-nums text-text-secondary">{time}</span>, title: what })),
      ]}
    />
  )
}

function MyRoom({ schoolId }: { schoolId: string }) {
  useFramePage()
  const { t } = useTranslation('portal')
  const identity = useStudentIdentity()
  const read = useMyRoom(schoolId, identity.studentId)
  const user = useAuthStore((s) => s.user)
  const sample = isSampleCapture(() => user?.tenantId)
  const [asking, setAsking] = useState(false)
  const [sent, setSent] = useState(false)

  const room = read.data?.room
  const me = identity.studentProfile?.firstName ?? ''
  const failed = !!identity.error || read.isError
  const loading = !failed && (identity.isLoading || (!!identity.studentId && read.isPending))
  const names = room ? new Intl.ListFormat('en-US', { type: 'conjunction' }).format(room.roommates.map((r) => r.firstName)) : ''

  return (
    <>
      <PageTitle title={room ? t('myRoom.room', { room: room.roomName }) : t('myRoom.title')} line={room?.residenceName} />
      <div data-page-offline="" className="contents"><OfflineBanner className="mb-5" /></div>
      {loading && (
        <div aria-busy="true">
          <p className="sr-only" role="status">{t('myRoom.loading')}</p>
          <Skeleton className="mb-4.5 h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      )}
      {failed && <ErrorState size="page" title={t('myRoom.error')} onRetry={() => void (identity.error ? identity.refetch() : read.refetch())} />}
      {!loading && !failed && !identity.studentId && <ErrorState size="page" title={t('noStudent.title')} description={t('noStudent.body')} />}
      {read.data && !room && <EmptyState icon={<House aria-hidden="true" />} title={t('myRoom.emptyTitle')} description={t('myRoom.emptyBody')} />}
      {room && (
        <>
          <h2 className="ef-display mb-4 mt-0 text-xl font-semibold">{room.roommates.length ? t('myRoom.lead', { bed: room.bed, names }) : t('myRoom.leadAlone', { bed: room.bed })}</h2>
          <div className={sample ? 'grid gap-x-6 lg:grid-cols-2' : ''}>
            <div>
              <Beds room={room} me={me} />
              <p role="status" className={sent ? 'mb-3 mt-0 text-sm text-text-secondary' : 'sr-only'}>{sent ? t('myRoom.sent') : ''}</p>
              <Asks passes={read.data!.passes} onAsk={() => { setSent(false); setAsking(true) }} />
            </div>
            {sample && <Tonight />}
          </div>
        </>
      )}
      {asking && identity.studentId && <AskHomeSheet schoolId={schoolId} studentId={identity.studentId} onClose={() => setAsking(false)} onSent={() => { setAsking(false); setSent(true) }} />}
    </>
  )
}

export function StudentRoomPage({ schoolId }: { schoolId: string }) {
  return (
    <PortalRoleProvider value="Student">
      <MyRoom schoolId={schoolId} />
    </PortalRoleProvider>
  )
}
