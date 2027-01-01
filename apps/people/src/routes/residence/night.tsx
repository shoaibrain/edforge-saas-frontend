/**
 * People › Residence › Night attendance (/people/residence/night-attendance).
 *
 * Tonight's safety roll by faces: each room's girls or boys, counted head by
 * head. Those out on a pass sit in their room already set. Save waits until
 * everyone still on the roll is In or Missing. With no connection the marks
 * stay on this device and are sent when it is back.
 */
import { useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { ABACContext, isSampleCapture, usePersonas } from '@edforge/abac'
import { useNightAttendance, useOwnAccount, usePasses, useResidences, useSaveNightAttendance } from '@edforge/api-client/hooks'
import { readApiError } from '@edforge/api-client/errors'
import { useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { EmptyState, ErrorState, LoadingState, NoAccess, PageHero, PageSchoolLine, Segmented, type AttendanceRollEntry } from '@edforge/ui'
import { RollCall } from '@edforge/ui/components/attendance/RollCall'
import { useActiveSchoolId } from '../../stores/app.store'
import { countNight, nightRooms, nightSaveBody, type NightMark, type NightRoom } from '../../lib/care-transport/night-attendance'
import { clockLabel, dayLabel, isOverdue } from '../../lib/care-transport/pass-words'
import { sheetLine } from '../../lib/care-transport/pass-words'
import { discardNight, unsentNight, useNightDraft } from './useNightDraft'

const online = {
  subscribe: (cb: () => void) => {
    window.addEventListener('online', cb)
    window.addEventListener('offline', cb)
    return () => {
      window.removeEventListener('online', cb)
      window.removeEventListener('offline', cb)
    }
  },
  get: () => navigator.onLine,
}

export default function NightAttendanceRoute() {
  const { t, i18n } = useTranslation('people')
  useFramePage()
  const schoolId = useActiveSchoolId()
  const today = useSchoolToday()
  const timeZone = useSchoolSettings()?.timezone
  const user = useContext(ABACContext)?.user
  const account = useOwnAccount(user?.id)
  const staffId = account.data?.staffId
  const residences = useResidences(schoolId)
  // A link from Today names the house and the night. The server decides who may open it.
  const asked = useSearch({ strict: false }) as { residence?: string; night?: string }

  // The server sends a warden their own houses and a leader every house, and refuses anyone else.
  const mine = useMemo(() => (residences.data ?? []).filter((r) => r.isActive), [residences.data])
  const [picked, setPicked] = useState<string | undefined>(asked.residence)
  const residence = mine.find((r) => r.residenceId === picked) ?? mine.find((r) => staffId && r.wardenStaffIds?.includes(staffId)) ?? mine[0]
  const title = t('night.title')
  // A count that never left this device comes before tonight's.
  const [, setCleared] = useState(0)
  const earlier = schoolId && residence ? unsentNight(`${schoolId}:${residence.residenceId}`, today) : undefined
  const linked = asked.night && asked.night <= today && (!asked.residence || residence?.residenceId === asked.residence) ? asked.night : undefined
  const night = linked ?? earlier ?? today

  if (residences.state === 'loading' || account.state === 'loading') return <Page title={title}><LoadingState label={t('night.loading')} size="page" /></Page>
  if (residences.state === 'off') return <Page title={title}><EmptyState title={t('night.off')} /></Page>
  if (residences.state === 'refused' || (residences.state === 'ready' && !residence)) {
    return <Page title={title}><NoAccess page={title} title={t('night.noAccess')} who={t('night.who')} /></Page>
  }
  if (!residence || !schoolId) return <Page title={title}><ErrorState title={t('night.error')} onRetry={() => void residences.refetch()} /></Page>

  const day = new Intl.DateTimeFormat(i18n.language, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${night}T00:00:00Z`))
  return (
    <Page title={title} sub={sheetLine(residence.name, day, isSampleCapture(() => user?.tenantId) ? t('night.opened', { time: '8:00 PM' }) : undefined)}>
      {mine.length > 1 && (
        <Segmented
          aria-label={t('night.residence')}
          value={residence.residenceId}
          onChange={setPicked}
          options={mine.map((r) => ({ value: r.residenceId, label: r.name }))}
        />
      )}
      {earlier && earlier === night && (
        <div role="status" className="flex flex-col items-start gap-1">
          <p className="m-0 font-semibold">{t('night.unsent', { day })}</p>
          <button
            type="button"
            className="ef-btn plain"
            onClick={() => {
              discardNight(`${schoolId}:${residence.residenceId}:${earlier}`)
              setCleared((n) => n + 1)
            }}
          >
            {t('night.discard')}
          </button>
        </div>
      )}
      <Sheet
        key={`${residence.residenceId}:${night}`}
        schoolId={schoolId}
        residenceId={residence.residenceId}
        name={residence.name}
        date={night}
        today={today}
        timeZone={timeZone}
        onSent={() => setCleared((n) => n + 1)}
      />
    </Page>
  )
}

function Page({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="flex w-full flex-col gap-4">
      {/* This page draws its own head, so the phone and tablet task bar does not name it again. */}
      <div data-page-head="flush" className="phone:-mb-3 phone:pt-2 lg:-mb-2">
        <PageHero
          variant="page"
          title={title}
          description={sub}
          descriptionBelow
          summary={
            <>
              <PageSchoolLine className="[&>button]:mt-3.75" />
              {sub && <p className="m-0 mt-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{sub}</p>}
            </>
          }
        />
      </div>
      {children}
    </div>
  )
}

function Sheet({ schoolId, residenceId, name, date, today, timeZone, onSent }: { schoolId: string; residenceId: string; name: string; date: string; today: string; timeZone?: string; onSent: () => void }) {
  const principal = usePersonas().includes('principal')
  const { t, i18n } = useTranslation('people')
  const key = { date, session: 'night' as const }
  const sheet = useNightAttendance(schoolId, residenceId, key)
  const passes = usePasses(schoolId)
  const save = useSaveNightAttendance(schoolId, residenceId, key)
  const connected = useSyncExternalStore(online.subscribe, online.get)
  const draft = useNightDraft(`${schoolId}:${residenceId}:${date}`)
  const [failed, setFailed] = useState<string>()

  const rooms: NightRoom[] = useMemo(
    () =>
      sheet.data
        ? nightRooms(sheet.data, passes.data).map((room) => ({
            ...room,
            seats: room.seats.map((s) => (s.awayUntil === undefined && draft.marks[s.studentId] ? { ...s, mark: draft.marks[s.studentId] } : s)),
          }))
        : [],
    [sheet.data, passes.data, draft.marks],
  )
  const count = countNight(rooms)
  // Saved as Missing and now counted In: the night keeps a line saying so.
  const backIn = useMemo(() => {
    const missed = new Set((sheet.data?.residents ?? []).filter((r) => r.mark === 'absent' && !r.leave).map((r) => r.studentId))
    return rooms.flatMap((r) => r.seats).filter((s) => s.mark === 'in' && missed.has(s.studentId))
  }, [sheet.data, rooms])
  const keptNotes = useMemo(() => (sheet.data?.residents ?? []).filter((r) => r.note && r.mark !== 'absent'), [sheet.data])

  const backNote = () => {
    const now = new Date()
    const at = clockLabel(now.toISOString(), i18n.language, timeZone)
    const inAt = date === today ? at : `${new Intl.DateTimeFormat(i18n.language, { weekday: 'short', ...(timeZone && { timeZone }) }).format(now)} ${at}`
    // Only the first save's time is kept, so a later save can't say when the mark was made.
    const takenAt = sheet.data?.version === 1 ? sheet.data.takenAt : undefined
    return takenAt ? t('night.backNote', { missedAt: clockLabel(takenAt, i18n.language, timeZone), inAt }) : t('night.backNoteNoTime', { inAt })
  }

  const roll: AttendanceRollEntry[] = useMemo(() => {
    const away = (until: string) => {
      if (!until) return t('night.out')
      if (isOverdue(until, Date.now())) return t('night.lateBack', { time: clockLabel(until, i18n.language, timeZone) })
      return t('night.outTill', { when: `${dayLabel(until, date, i18n.language, timeZone, t('night.tomorrow'))} ${clockLabel(until, i18n.language, timeZone)}`.trim() })
    }
    return rooms.flatMap((room) =>
      room.seats.map((s) => ({
        personId: s.studentId,
        name: s.name,
        firstName: s.name.split(' ')[0],
        attendanceEventCategoryDescriptor: s.mark === 'in' ? ('In Attendance' as const) : s.mark === 'missing' ? ('Unexcused Absence' as const) : null,
        ...(s.awayUntil !== undefined && { away: away(s.awayUntil) }),
      })),
    )
  }, [rooms, t, i18n.language, timeZone, date])

  const roomOf = useMemo(() => new Map(rooms.flatMap((r) => r.seats.map((s) => [s.studentId, t('night.room', { name: r.roomName })] as const))), [rooms, t])

  const send = async () => {
    if (!sheet.data) return
    setFailed(undefined)
    if (!navigator.onLine) return draft.queue()
    try {
      await save.mutateAsync(nightSaveBody(sheet.data.version, rooms, backIn.length ? { ids: new Set(backIn.map((s) => s.studentId)), note: backNote() } : undefined))
      draft.clear()
      // Once the kept copy is gone, an earlier night makes way for tonight.
      discardNight(`${schoolId}:${residenceId}:${date}`)
      onSent()
      // It says only what this save knows: someone else may still be missing, here or in another residence.
      if (backIn.length) toast.success(backIn.length === 1 ? t('night.recordedIn', { name: backIn[0].name }) : t('night.recordedInMany', { count: backIn.length }))
      else toast.success(count.missing ? t('night.savedMissing', { n: count.missing }) : t('night.savedAll'))
    } catch (error) {
      setFailed(readApiError(error).code === 'ROLL_CALL_CHANGED' ? t('night.changed') : t('night.saveFailed'))
    }
  }

  // A save asked for with no connection goes as soon as there is one.
  const done = !!sheet.data && sheet.data.version > 0 && Object.keys(draft.marks).length === 0 && count.toCount === 0
  // Until tonight's count is in, this is a task: no dock over the faces.
  useDockPlace(done ? null : { shape: 'task', kind: 'Residence' })
  const ready = connected && draft.queued && !!sheet.data && count.toCount === 0 && !save.isPending && !failed
  useEffect(() => {
    if (ready) void send()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per reconnect
  }, [ready])

  if (sheet.state === 'loading') return <LoadingState label={t('night.loading')} size="page" />
  if (sheet.state === 'off') return <EmptyState title={t('night.off')} />
  if (sheet.state === 'refused') return <NoAccess page={t('night.title')} title={t('night.noAccess')} who={t('night.who')} />
  if (!sheet.data) return <ErrorState title={t('night.error')} onRetry={() => void sheet.refetch()} />
  if (roll.length === 0) return <EmptyState title={t('night.empty')} />

  return (
    <>
      {keptNotes.map((r) => (
        <p key={r.studentId} className="m-0 text-phone-subhead leading-5.5" data-clarity-mask="true">
          <b>{r.studentName}</b> · {r.note}
        </p>
      ))}
      <RollCall
        kind="safety"
        callsNow={principal}
        roll={roll}
        label={name}
        groupOf={(e) => roomOf.get(e.personId)}
        compact
        groupColumns
        viewSwitch={false}
        hint={[t('night.counted'), count.away ? t('night.onPass', { n: count.away }) : null].filter(Boolean).join(' · ')}
        onMark={(change) => {
          setFailed(undefined)
          const mark: NightMark = change.attendanceEventCategoryDescriptor === null ? 'uncounted' : change.attendanceEventCategoryDescriptor === 'Unexcused Absence' ? 'missing' : 'in'
          draft.set(change.personId, mark)
        }}
        saveLabel={t('night.save')}
        onSave={() => void send()}
        saving={save.isPending}
        pending={!connected}
        saved={done}
        saveFail={failed ? { title: failed } : undefined}
      />
    </>
  )
}
