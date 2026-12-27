/**
 * People › Residence › A room, one level down from Rooms and beds
 * (/people/residence/rooms?residence=…&room=…).
 *
 * One room read like a contact card: a free bed first, then who sleeps here,
 * the night and the room. The residence head and the organization admin give
 * beds; a principal reads the same rows with no job; everyone else gets
 * nothing.
 */
import { useContext, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { BedDouble } from 'lucide-react'
import { ABACContext, isSampleCapture, useIsTenantAdmin, usePersonas } from '@edforge/abac'
import { useNightAttendance, useOwnAccount, usePasses, useResidenceRooms, useResidences, useResidencies } from '@edforge/api-client/hooks'
import { useAllStaff } from '../../hooks/useAllStaff'
import { useSchoolDate, useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useDockOwnsSearch, useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Avatar, EmptyState, ErrorState, LoadingState, NoAccess, PageHero, RecordColumns, RecordGroup, RecordRow } from '@edforge/ui'
import { useActiveSchoolId } from '../../stores/app.store'
import { rtAccess, serverTakesIt } from '../../lib/care-transport/access'
import { firstFreeBed, gradeSpan, roomPlan, suitsWho, type Room } from '../../lib/care-transport/rooms'
import { GiveBedSheet } from './GiveBedSheet'
import { useHeadTakes } from './useHeadTakes'
import { useRoll } from './useRoll'

export default function RoomView({ residenceId, roomId }: { residenceId: string; roomId: string }) {
  const { t } = useTranslation('people')
  useFramePage()
  const schoolId = useActiveSchoolId()
  const user = useContext(ABACContext)?.user
  const account = useOwnAccount(user?.id)
  const staffId = account.data?.staffId
  const admin = useIsTenantAdmin()
  const headTakes = useHeadTakes()
  const residences = useResidences(schoolId)
  const residence = residences.data?.find((r) => r.residenceId === residenceId && r.isActive)
  const headed = !!staffId && !!residence?.wardenStaffIds?.includes(staffId)
  const personas = usePersonas({ warden: headed })
  const access = rtAccess('rooms/room', personas)
  const occupancy = useResidenceRooms(schoolId, residence && access !== 'none' ? residenceId : undefined)
  const stays = useResidencies(schoolId, { residenceId }, { canRead: access !== 'none' })

  const page = (body: React.ReactNode, title = t('rooms.title')) => (
    <div className="flex w-full flex-col gap-4">
      <PageHero variant="page" title={title} />
      {body}
    </div>
  )
  if (residences.state === 'loading' || account.state === 'loading') return page(<LoadingState label={t('rooms.loading')} size="page" />)
  if (residences.state === 'off') return page(<EmptyState title={t('rooms.off')} />)
  if (residences.state === 'refused' || (residences.state === 'ready' && (!residence || access === 'none'))) {
    return page(<NoAccess page={t('rooms.title')} title={t('rooms.noAccess')} who={t('rooms.who')} />)
  }
  if (residences.state !== 'ready' || !residence || !schoolId) return page(<ErrorState title={t('rooms.error')} onRetry={() => void residences.refetch()} />)
  if (occupancy.state === 'loading') return page(<LoadingState label={t('rooms.loading')} size="page" />)
  if (occupancy.state !== 'ready' || !occupancy.data) return page(<ErrorState title={t('rooms.error')} onRetry={() => void occupancy.refetch()} />)

  const rooms = roomPlan(occupancy.data, stays.data ?? [])
  const room = rooms.find((r) => r.roomId === roomId)
  if (!room) return page(<EmptyState title={t('rooms.noRooms')} />)

  return (
    <RoomRecord
      schoolId={schoolId}
      residence={residence}
      room={room}
      taken={new Set(rooms.flatMap((r) => r.beds.flatMap((b) => (b.studentId ? [b.studentId] : []))))}
      canGive={access === 'act' && (admin || headed)}
      startsStays={serverTakesIt(admin, personas, headTakes)}
      sample={isSampleCapture(() => user?.tenantId)}
    />
  )
}

interface RoomRecordProps {
  schoolId: string
  residence: { residenceId: string; name: string; wardenStaffIds?: readonly string[] }
  room: Room
  taken: ReadonlySet<string>
  canGive: boolean
  startsStays: boolean
  /** The capture of the sample school, which draws what no read answers yet. */
  sample: boolean
}

/** The day before a `YYYY-MM-DD` day. */
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)

function RoomRecord({ schoolId, residence, room, taken, canGive, startsStays, sample }: RoomRecordProps) {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const today = useSchoolToday()
  const date = useSchoolDate()
  const timeZone = useSchoolSettings()?.timezone
  const students = useRoll(schoolId)
  const sheet = useNightAttendance(schoolId, residence.residenceId, { date: dayBefore(today), session: 'night' })
  const passes = usePasses(schoolId, {})
  const staff = useAllStaff(schoolId)
  const inDock = useDockOwnsSearch()
  const [giving, setGiving] = useState(false)

  const sleepers = room.beds.filter((b) => b.studentId)
  const free = firstFreeBed(room)
  const give = canGive && startsStays && free ? () => setGiving(true) : undefined
  const back = () => void navigate({ href: '/people/residence/rooms' })
  useDockPlace({
    shape: 'record',
    kind: 'Room and bed',
    state: free ? 'bed-free' : 'default',
    values: free ? { bed: free.bed } : undefined,
    jobs: give ? { 'Give bed {bed}': { onPress: give, icon: BedDouble } } : {},
    back: { label: t('room.back'), onPress: back },
  })

  const span = gradeSpan(room)
  const who = suitsWho(room)
  const inRoom = new Set(sleepers.map((b) => b.studentId as string))
  const marks = (sheet.data?.residents ?? []).filter((r) => inRoom.has(r.studentId) && r.mark)
  const present = marks.filter((r) => r.mark === 'present' || r.mark === 'late').length
  const night = !sleepers.length
    ? t('room.firstNight')
    : !marks.length
      ? t('room.notTaken')
      : present < marks.length
        ? t('room.someIn', { in: present, count: marks.length })
        : sheet.data?.takenAt
          ? t('room.allInAt', { count: marks.length, time: new Intl.DateTimeFormat(i18n.language, { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(sheet.data.takenAt)) })
          : t('room.allIn', { count: marks.length })
  const away = (passes.data ?? []).filter((p) => p.status === 'out' && inRoom.has(p.studentId))
  const head = staff.rows.find((s) => residence.wardenStaffIds?.includes(s.staffId))
  const headName = head ? `${head.firstName} ${head.lastSurname}` : ''

  const gradeOf = (studentId: string) => {
    const s = students.get(studentId)
    return s?.currentGradeLevel ? t('rooms.grade', { grade: [s.currentGradeLevel, s.classSection].filter(Boolean).join(' ') }) : ''
  }
  const bedLine = (b: Room['beds'][number]) => {
    const grade = gradeOf(b.studentId as string)
    const line = grade ? t('room.bedGrade', { n: b.bed, grade }) : t('room.bed', { n: b.bed })
    return b.state === 'leaving' && b.endsOn ? `${line} · ${t('rooms.leaves', { month: new Intl.DateTimeFormat(i18n.language, { month: 'long', timeZone: 'UTC' }).format(new Date(`${b.endsOn}T00:00:00Z`)) })}` : line
  }

  const start = (
    <>
      {give && free && (
        <RecordGroup heading={t('room.attention')} tone="now">
          <RecordRow
            title={t('room.freeBed', { n: free.bed })}
            sub={[
              span ? t(span[0] === span[1] ? `rooms.suits.${who}One` : `rooms.suits.${who}Many`, { from: span[0], to: span[1] }) + '.' : '',
              // No read answers who is waiting for a bed.
              sample ? t('room.waiting', { names: 'Scarlett Lopez and Isabella Jones' }) : '',
            ].filter(Boolean).join(' ')}
            subTone="warn"
            onPress={give}
          />
        </RecordGroup>
      )}
      <RecordGroup heading={t('room.sleepers')}>
        {!sleepers.length && <RecordRow title={t('room.noOne')} sub={t('room.noOneSub', { count: room.beds.length })} />}
        {sleepers.map((b) => (
          <RecordRow
            key={b.bed}
            lead={<Avatar decorative name={b.studentName} size="md" />}
            title={<span data-clarity-mask="true">{b.studentName}</span>}
            sub={bedLine(b)}
            href={`/academics/students/${b.studentId}`}
            onPress={() => void navigate({ href: `/academics/students/${b.studentId}` })}
          />
        ))}
        {!give &&
          sleepers.length > 0 &&
          room.beds.filter((b) => !b.studentId).map((b) => (
            <RecordRow
              key={b.bed}
              title={t('room.bed', { n: b.bed })}
              sub={b.state === 'out-of-use' ? (room.outOfUse?.reason ? t('rooms.outOfUseFor', { reason: room.outOfUse.reason }) : t('rooms.outOfUse')) : t('room.freeTonight')}
            />
          ))}
      </RecordGroup>
    </>
  )
  const end = (
    <>
      <RecordGroup heading={t('room.nights')}>
        <RecordRow
          title={t('room.night')}
          sub={sheet.state === 'ready' || !sleepers.length ? night : undefined}
          onPress={canGive && sleepers.length ? () => void navigate({ href: '/people/residence/night-attendance' }) : undefined}
        />
        {sleepers.length > 0 && passes.state === 'ready' && (
          <RecordRow
            title={t('room.pass')}
            sub={away.length ? away.map((p) => `${p.studentName}, ${date.format(p.expectedReturn.slice(0, 10), 'monthDay')}`).join(' · ') : t('room.noPass')}
          />
        )}
      </RecordGroup>
      <RecordGroup heading={t('room.theRoom')} tone="quiet">
        {head && (
          <RecordRow
            title={t('room.head')}
            sub={headName}
            href={`/people/staff/${head.staffId}`}
            onPress={() => void navigate({ href: `/people/staff/${head.staffId}` })}
          />
        )}
        {/* No read answers a room's repairs or what is in it. */}
        {sample && <RecordRow title={t('room.repairs')} sub={t('room.repairsSample')} />}
        {sample && <RecordRow title={t('room.inside')} sub={t('room.insideSample')} />}
      </RecordGroup>
    </>
  )

  const about = [residence.name, span ? t(span[0] === span[1] ? 'room.gradeOne' : 'room.gradeMany', { from: span[0], to: span[1] }) : ''].filter(Boolean).join(' · ')
  return (
    <div className="flex w-full flex-col gap-4">
      {/* The way back is the dock's on touch and the frame's breadcrumb on a desktop. */}
      <PageHero
        variant="page"
        title={room.name}
        description={about}
        descriptionBelow
        summary={about}
        primary={give && free && !inDock ? { label: t('room.give', { n: free.bed }), icon: <BedDouble aria-hidden="true" />, onClick: give } : undefined}
      />
      <RecordColumns start={start} end={end} />
      {giving && free && <GiveBedSheet schoolId={schoolId} residenceId={residence.residenceId} room={room} bed={free.bed} taken={taken} onClose={() => setGiving(false)} />}
    </div>
  )
}
