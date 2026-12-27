/**
 * A student's own room (design: people/residence/student-room, `/home?view=my-room`).
 * The student reads only their own room, roommates' first names and their own
 * passes. Who is on duty, tonight's times and "I feel unwell" have no read
 * yet, so only the sample school draws them.
 */
import { Children, useState, type ReactNode } from 'react'
import { DoorOpen, HeartPulse, House } from 'lucide-react'
import { isSampleCapture } from '@edforge/abac'
import type { FamilyResidentialPass, StudentRoom } from '@edforge/api-client/hooks'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDateRange } from '@edforge/date-utils'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, MobilePageFrame, OfflineBanner, OverviewSection, RecordGroup, RecordRow, Skeleton, useIsPhone, useOnlineStatus } from '@edforge/ui'
import { PortalRoleProvider } from '../../../lib/portal-role'
import { useStudentIdentity } from '../../../hooks/useStudentIdentity'
import { useAuthStore } from '../../../stores/auth.store'
import { PageTitle } from '../PageTitle'
import { AskHomeSheet } from './AskHomeSheet'
import { useMyRoom } from './useMyRoom'
import { roomLabel } from '../../../lib/room-label'

const TILE = 'grid h-8 w-8 flex-none place-items-center rounded-lg bg-background-tertiary text-text-secondary [&>svg]:h-5 [&>svg]:w-5'
const SOFT_CARD = 'rounded-2xl bg-background-secondary shadow-[inset_0_0_0_1px_rgb(var(--separator))]'

type Room = NonNullable<StudentRoom['room']>

const ROW = 'border-0! bg-background-secondary! [&>svg:last-child]:h-5 [&>svg:last-child]:w-5'

function Rows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <RecordGroup aria-label={label} className="mb-0">
      {/* The kit's group: its rows are its children, with no line between them as the design draws it. */}
      <div className="ef-group overflow-hidden rounded-xl">
        {Children.toArray(children).map((row, i) => <div key={i}>{row}</div>)}
      </div>
    </RecordGroup>
  )
}

/** The frame's page margins. A phone's page frame draws its own, so only wider screens ask. */
function FrameMargins() {
  useFramePage()
  return null
}

function Beds({ room, me, sample }: { room: Room; me: string; sample: boolean }) {
  const { t } = useTranslation('portal')
  const beds = [
    { bed: room.bed, name: me, label: t('myRoom.you'), mine: true },
    ...room.roommates.map((r) => ({ bed: r.bed, name: r.firstName, label: r.firstName, mine: false })),
  ].sort((a, b) => a.bed.localeCompare(b.bed, undefined, { numeric: true }))
  // The read doesn't say how many beds a room has, so only the sample school's fourth is drawn free.
  const free = sample ? ['1', '2', '3', '4'].filter((n) => !beds.some((b) => b.bed === n)) : []
  return (
    <div className={`mb-8 grid grid-cols-4 gap-1.5 p-3 ${SOFT_CARD}`}>
      {beds.map((b) => (
        <div key={b.bed} className={`flex min-h-23 min-w-0 flex-col items-center gap-0.5 rounded-lg px-1 pb-1.5 pt-1.5 text-center phone:min-h-22 ${b.mine ? 'bg-tint-soft' : ''}`}>
          <span aria-hidden="true" className="mb-1 h-1.5 w-6 rounded-full bg-text-primary/14" />
          <Avatar name={b.name} size="sm" />
          <b className={`max-w-full truncate text-phone-footnote font-semibold leading-[1.15] ${b.mine ? 'text-tint-ink' : ''}`}>{b.label}</b>
          <span className="text-xs leading-[1.25] text-text-secondary">{t('myRoom.bed', { bed: b.bed })}</span>
        </div>
      ))}
      {free.map((n) => (
        <div key={n} className="flex flex-col items-center gap-0.5 px-1 pb-1.5 pt-1.5 text-center text-xs leading-[1.25] text-text-secondary">
          <span aria-hidden="true" className="mb-1 h-1.5 w-6 rounded-full bg-text-primary/14" />
          {t('myRoom.free', { bed: n })}
        </div>
      ))}
    </div>
  )
}

function Asks({ passes, onAsk }: { passes: FamilyResidentialPass[]; onAsk: () => void }) {
  const { t } = useTranslation('portal')
  const online = useOnlineStatus()
  const user = useAuthStore((s) => s.user)
  const sample = isSampleCapture(() => user?.tenantId)
  const open = passes.find((p) => p.status === 'requested' || p.status === 'approved' || p.status === 'out')
  const rejected = !open && passes[0]?.status === 'rejected' ? passes[0] : undefined
  const saidNo = rejected?.familyAgreement === 'declined'
  const tile = <span aria-hidden="true" className={TILE}><DoorOpen /></span>
  const passRow = (p: FamilyResidentialPass) => (
    <RecordRow
      className={ROW}
      key={p.leaveId}
      lead={tile}
      title={`${p.reason}, ${formatSchoolDateRange(p.expectedOut, p.expectedReturn, 'monthDay')}`}
      sub={p.status === 'requested' ? t(p.familyAgreement === 'waiting' ? 'myRoom.waitingFamily' : p.familyAgreement === 'agreed' ? 'myRoom.parentAgreed' : 'myRoom.waitingHead') : p.familyAgreement === 'declined' ? t('myRoom.parentSaidNo') : undefined}
      value={p.familyAgreement === 'declined' ? undefined : t(p.status === 'requested' ? (p.familyAgreement === 'agreed' ? 'myRoom.agreed' : 'myRoom.asked') : `myRoom.${p.status}`)}
    />
  )
  return (
    <OverviewSection title={t('myRoom.ask')}>
      <Rows label={t('myRoom.ask')}>
        {rejected && passRow(rejected)}
        {open ? passRow(open) : (
          // The sample school's student has one parent listed, her mother; the read names no relationship.
          <RecordRow className={ROW} lead={tile} title={t('myRoom.goHome')} sub={t(saidNo ? 'myRoom.askAgain' : sample ? 'myRoom.goHomeSubSample' : 'myRoom.goHomeSub')} onPress={online ? onAsk : undefined} />
        )}
        {sample && <RecordRow className={ROW} lead={<span aria-hidden="true" className={TILE}><HeartPulse /></span>} title={t('myRoom.unwell')} sub={t('myRoom.unwellSub', { name: 'Diane Sherman' })} onPress={() => undefined} />}
      </Rows>
    </OverviewSection>
  )
}

function Tonight() {
  const { t } = useTranslation('portal')
  const times = [['6:30 PM', 'Dinner', 'Chicken pot pie, green beans, fruit'], ['7:00 PM', 'Study hour', 'Common room'], ['8:00 PM', 'Attendance', 'In your room'], ['9:30 PM', 'Lights out', '']]
  return (
    <OverviewSection title={t('myRoom.tonight')}>
      <Rows label={t('myRoom.tonight')}>
        <RecordRow className={ROW} lead={<Avatar name="Diane Sherman" size="md" />} title={t('myRoom.onDuty', { name: 'Diane Sherman' })} sub={`${t('myRoom.onDutySub')} · room next to G-12`} />
        {times.map(([time, what, more]) => (
          <RecordRow className={ROW} key={time} lead={<span className="w-18 flex-none text-sm leading-[1.55] tabular-nums text-text-primary">{time}</span>} title={<span className="text-phone-subhead">{what}</span>} sub={more || undefined} />
        ))}
      </Rows>
    </OverviewSection>
  )
}

function MyRoom({ schoolId }: { schoolId: string }) {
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
  const phone = useIsPhone()
  const title = room ? roomLabel(room.roomName, (r) => t('myRoom.room', { room: r })) : t('myRoom.title')
  // The floor has no read, so only the sample school's line names it.
  const line = room && (sample ? `${room.residenceName} · ground floor, next to the residence head` : room.residenceName)

  const page = (
    <>
      <PageTitle title={title} line={line} />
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
          <h2 className={
            /* allow-arbitrary-spacing: the room's lead line, kit.css .room-lead (26/32, 22/28 on a phone) */
            'ef-display mb-5.5 mt-1 text-[26px] font-[650] leading-8 tracking-[-0.01em] phone:text-[22px] phone:leading-7'
          }>{room.roommates.length ? t('myRoom.lead', { bed: room.bed, names }) : t('myRoom.leadAlone', { bed: room.bed })}</h2>
          <div className={sample ? 'grid gap-x-6 lg:grid-cols-2' : ''}>
            <div>
              <Beds room={room} me={me} sample={sample} />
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
  // On a phone the frame's header names the screen, which /home would otherwise call Today.
  return phone ? <MobilePageFrame chrome="root" title={title} className="bg-transparent!"><div className="-mt-3">{page}</div></MobilePageFrame> : <><FrameMargins />{page}</>
}

export function StudentRoomPage({ schoolId }: { schoolId: string }) {
  return (
    <PortalRoleProvider value="Student">
      <MyRoom schoolId={schoolId} />
    </PortalRoleProvider>
  )
}
