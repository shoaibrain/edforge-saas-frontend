/**
 * Take attendance: /academics/classrooms/$sectionId/attendance (place
 * `take-attendance`, layout Faces, locked screen academics-classes-rollcall).
 *
 * Everyone starts here, so a full class is one tap on Save. The faces kit
 * (RollCall) draws the seats, the Not here tray, the menu and the keys; this
 * page reads and saves through `useRollCall` and its offline queue (one
 * mutationId per Save, reused on every retry). Save goes Saving…, then the
 * saved page (`?saved=1`), which lists who is not here with Add reason.
 * Cancel asks only when marks would be lost. The section in the address is
 * the one the roll is taken for: a subject section's period roll never
 * writes the register section's day.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useFeature } from '@edforge/api-client/features'
import { listLeaveQueue, studentLeaveKeys } from '@edforge/api-client/school-life'
import { usePermission } from '@edforge/abac'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import {
  ConfirmSheet,
  ErrorState,
  InlineAlert,
  LoadingState,
  MobilePageFrame,
  NoAccess,
  PageHero,
  RollCall,
  useIsPhone,
  useTaskFrame,
  type AttendanceMarkChange,
} from '@edforge/ui'
import { useSection } from '../../hooks/useSections'
import { useActiveSchoolId } from '../../stores/app.store'
import { useAcademicsI18n } from '../../lib/i18n'
import { classroomTitle, publishClassroomCrumb } from '../../lib/classroom-title'
import {
  checkInClock,
  checkInInstant,
  classCode,
  leaveGroups,
  lostMarks,
  onLeaveToday,
  rollEntries,
  statusOf,
  untilWords,
  type TakeAttendanceSearch,
} from '../../lib/take-attendance'
import { useRollCall } from '../../components/classrooms/progress/steps/attendance/useRollCall'
import type { SectionResponseDto } from '@aibrains/shared-types'

export function TakeAttendancePage() {
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const schoolId = useActiveSchoolId() ?? ''
  const canTake = usePermission('create', 'attendance')
  const { t } = useAcademicsI18n()
  const section = useSection({ sectionId, schoolId, enabled: canTake })
  const title = section.data ? t('takeAttendance.title', { name: classroomTitle(section.data as SectionResponseDto) }) : t('takeAttendance.titleLoading')

  if (!canTake) {
    return <NoAccess page={title} title={t('takeAttendance.denyWhat')} who={t('takeAttendance.denyWho')} />
  }
  if (section.isError) {
    return (
      <Frame title={title}>
        <ErrorState title={t('takeAttendance.error')} onRetry={() => void section.refetch()} />
      </Frame>
    )
  }
  if (!section.data) {
    return (
      <Frame title={title}>
        <LoadingState label={t('takeAttendance.loading')} size="page" />
      </Frame>
    )
  }
  return <Roll section={section.data as SectionResponseDto} schoolId={schoolId} />
}

function Frame({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  useFramePage({ wide: true })
  return (
    <div className="w-full touch:mx-auto touch:max-w-190 phone:max-w-none md:[--attendance-bleed:2rem]">
      <PageHero variant="page" title={title} description={sub} descriptionBelow />
      <div className="mt-4">{children}</div>
    </div>
  )
}

function TaskPage({ children }: { children: React.ReactNode }) {
  useFramePage({ wide: true })
  return <div className="w-full pt-2 touch:pt-0 touch:mx-auto touch:max-w-190 phone:max-w-none md:[--attendance-bleed:2rem]">{children}</div>
}

function Roll({ section, schoolId }: { section: SectionResponseDto; schoolId: string }) {
  const { t, locale } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as TakeAttendanceSearch
  const saved = search.saved === 1
  const today = useSchoolToday()
  const timeZone = useSchoolSettings()?.timezone
  const isPhone = useIsPhone()
  const [arrivals, setArrivals] = useState<Record<string, string>>({})
  const checkInTimes = useMemo(() => {
    const out: Record<string, string> = {}
    for (const [id, at] of Object.entries(arrivals)) {
      const clock = checkInClock(at, timeZone)
      if (clock) out[id] = clock
    }
    return out
  }, [arrivals, timeZone])
  const roll = useRollCall({ section, schoolId, day: today, today, canTake: true, closed: false, defaultPresent: true, checkInTimes, t })
  const leaveOn = useFeature('acadStudentLeave')
  const leaveQuery = useQuery({
    queryKey: studentLeaveKeys.queue({ schoolId }),
    queryFn: () => listLeaveQueue({ schoolId }),
    enabled: leaveOn && !!schoolId,
    retry: false,
    staleTime: 60_000,
  })
  const [asking, setAsking] = useState(false)
  const [saving, setSaving] = useState(false)
  // FR-4: a save the server refused is said beside the button, which becomes Try again; offline keeps its banner.
  const [failed, setFailed] = useState(false)

  const name = classroomTitle(section)
  useEffect(() => publishClassroomCrumb(section.sectionId, name), [section.sectionId, name])

  // A late mark saved earlier keeps the time the student came in.
  useEffect(() => {
    const saved: Record<string, string> = {}
    for (const [id, r] of roll.server) {
      const at = r.status === 'late' ? checkInInstant(today, r.checkInTime, timeZone) : null
      if (at) saved[id] = at
    }
    if (Object.keys(saved).length) setArrivals((prev) => ({ ...saved, ...prev }))
  }, [roll.server, today, timeZone])

  // Leave asked for or granted today takes the student off the seats, into one line under them.
  const leave = useMemo(
    () => onLeaveToday(leaveQuery.data?.items ?? [], today, new Set(roll.students.map((s) => s.studentId))),
    [leaveQuery.data, today, roll.students],
  )
  const leaveIds = useMemo(() => new Set(leave.map((l) => l.studentId)), [leave])
  const leaveLines = useMemo(() => {
    const names = new Map(roll.students.map((s) => [s.studentId, s.name]))
    const list = new Intl.ListFormat(locale, { type: 'conjunction' })
    return leaveGroups(leave).map((g) =>
      t(`takeAttendance.leave.${g.asked ? 'asked' : 'granted'}`, {
        kind: t(`takeAttendance.leave.kind.${g.category}`, { defaultValue: t('takeAttendance.leave.kind.other') }),
        until: untilWords(g.toDate, today, locale),
        names: list.format(g.ids.map((id) => names.get(id) ?? '')),
      }),
    )
  }, [leave, roll.students, locale, today, t])
  const code = classCode(name, t('takeAttendance.gradeWord'))
  const title = t('takeAttendance.title', { name })
  const sub = roll.students.length
    ? t('takeAttendance.sub', { day: formatSchoolDate(today, 'weekday', { calendar: 'gregorian' }), count: roll.students.length })
    : formatSchoolDate(today, 'weekday', { calendar: 'gregorian' })

  const back = useCallback(
    () => void navigate({ to: '/classrooms/$sectionId', params: { sectionId: section.sectionId } }),
    [navigate, section.sectionId],
  )
  const setSaved = useCallback(
    (on: boolean) =>
      void navigate({ to: '.', replace: true, search: ((prev: Record<string, unknown>) => ({ ...prev, saved: on ? 1 : undefined })) as never }),
    [navigate],
  )
  // Cancel asks only when marks would be lost, and names them (Academics 22, T-2).
  const lost = useMemo(() => lostMarks(roll.students, roll.changedIds, roll.entries, roll.server.size === 0), [roll.students, roll.changedIds, roll.entries, roll.server])
  const lostLine = useMemo(() => {
    const list = new Intl.ListFormat(locale, { type: 'conjunction' })
    return list.format(lost.map((m) => t(`takeAttendance.marked.${m.status === 'late' ? 'late' : m.status === 'present' ? 'here' : 'absent'}`, { name: m.name })))
  }, [lost, locale, t])
  const cancel = useCallback(() => (lost.length > 0 ? setAsking(true) : back()), [lost.length, back])
  // On touch the roll call's foot carries Cancel as the dock's lead, so the title bar draws the title only.
  useDockPlace({ shape: 'task', kind: 'Section' })
  const taskBar = useTaskFrame({ title: t('takeAttendance.short', { code }), onCancel: cancel })

  const entries = useMemo(() => rollEntries(roll.students, roll.entries, arrivals, leaveIds), [roll.students, roll.entries, arrivals, leaveIds])

  const mark = useCallback(
    (change: AttendanceMarkChange) => {
      if (saved) setSaved(false)
      roll.choose(change.personId, statusOf(change.attendanceEventCategoryDescriptor))
      setArrivals((prev) => {
        const next = { ...prev }
        if (change.arrivalTime) next[change.personId] = change.arrivalTime
        else delete next[change.personId]
        return next
      })
    },
    [roll, saved, setSaved],
  )

  // Save goes Saving…, then the saved page; a save kept offline stays here, waiting (T-1).
  const status = roll.offline.saveStatus
  useEffect(() => {
    if (!saving) return
    if (status === 'saved' && !roll.dirty) {
      setSaving(false)
      setSaved(true)
    } else if (status === 'offline' || status === 'error') {
      setSaving(false)
      setFailed(status === 'error')
    }
  }, [saving, status, roll.dirty, setSaved])
  const save = useCallback(() => {
    if (!roll.complete || !roll.rulesReady || roll.readOnly) return
    if (roll.changedIds.length === 0) {
      setSaved(true)
      return
    }
    setFailed(false)
    setSaving(true)
    roll.saveMarks()
  }, [roll, setSaved])

  if (roll.loading) {
    return (
      <Frame title={title} sub={sub}>
        <LoadingState label={t('takeAttendance.loading')} size="page" />
      </Frame>
    )
  }
  if (roll.failed) {
    return (
      <Frame title={title} sub={sub}>
        <ErrorState title={t('takeAttendance.errorOf', { name })} onRetry={roll.retry} />
      </Frame>
    )
  }

  const offlineBanner = !roll.offline.isOnline && <InlineAlert variant="info" className="mb-4" title={t('takeAttendance.offline')} />
  // edforge#2200 Q90: the time families are told comes from the school; until the contract names it, the note leaves it out.
  const savedNote = t('takeAttendance.savedNote', { time: roll.offline.savedAt ? new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(roll.offline.savedAt) : '' })
  const body = (
    <>
      {offlineBanner}
      <RollCall
        kind="everyday"
        roll={entries}
        onMark={mark}
        label={name}
        saveLabel={t('takeAttendance.save')}
        onSave={save}
        saving={saving}
        pending={!!roll.offline.pending?.length && !roll.offline.isOnline}
        saved={saved}
        savedNote={savedNote}
        onCancel={saving ? undefined : cancel}
        viewerId={schoolId}
        timeZone={timeZone}
        leaveLine={leaveLines.length ? leaveLines.join(' · ') : undefined}
        saveFail={failed ? { title: t('takeAttendance.saveFail'), detail: t('takeAttendance.saveFailKept') } : undefined}
      />
      <ConfirmSheet
        open={asking}
        title={t('takeAttendance.cancelTitle')}
        body={t('takeAttendance.cancelBody', { marks: lostLine })}
        confirmLabel={t('takeAttendance.cancelGo')}
        cancelLabel={t('takeAttendance.cancelKeep')}
        tone="danger"
        presentation="alert"
        onConfirm={() => {
          setAsking(false)
          back()
        }}
        onCancel={() => setAsking(false)}
      />
    </>
  )

  if (saved && isPhone) {
    return (
      <MobilePageFrame chrome="pushed" title={title} hideTabBar back={{ label: name, onPress: back }}>
        <div>
          <p className="mb-4 mt-2 text-phone-subhead text-[rgb(var(--text-secondary))]">{sub}</p>
          {body}
        </div>
      </MobilePageFrame>
    )
  }
  return taskBar ? (
    <TaskPage>
      <p className="mb-4 mt-2 text-phone-footnote text-[rgb(var(--text-secondary))]">{sub}</p>
      {body}
    </TaskPage>
  ) : (
    <Frame title={title} sub={sub}>
      {body}
    </Frame>
  )
}
