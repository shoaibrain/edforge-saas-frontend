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
 *
 * `?day=` reads an earlier school day. A saved day opens as the saved page and
 * can be changed, and a saved mark cleared, which leaves the student not
 * marked. A closed classroom is read only.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Navigate, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useFeature } from '@edforge/api-client/features'
import { useTimetable } from '@edforge/api-client/hooks'
import { listLeaveQueue, studentLeaveKeys } from '@edforge/api-client/school-life'
import { usePermission, useAcadFlag } from '@edforge/abac'
import { useDockPlace, useFramePage } from '@edforge/config/dock-place'
import { publishPhoneChrome } from '@edforge/config/phone-chrome'
import { Lock, PenLine, RefreshCw, UserCheck, Users, WifiOff, X } from 'lucide-react'
import { readApiError } from '@edforge/api-client/errors'
import { schoolDayOf, periodClockLabel, useSchoolSettings, useSchoolToday } from '@edforge/date-utils'
import { Button, EmptyState, LoadingState, Modal, NoAccess, ErrorState, PageHero, cn, useIsPhone, useMediaQuery, useShellTaskBarShown, useTaskFrame, PageSchoolLine, type AttendanceMarkChange, InlineAlert } from '@edforge/ui'
import { RollCall } from '@edforge/ui/components/attendance/RollCall'
import { useSection } from '../../../hooks/useSections'
import { useStaffNames } from '../../../hooks/useStaff'
import { DayPicker } from './DayPicker'
import { HealthAlertLine, useHealthAlerts } from './health-alerts'
import { useDayWords } from './day-words'
import { ABSENT_REASONS, LATE_REASONS, ReasonSheet, type ReasonAnswer } from './ReasonSheet'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useAcademicsI18n } from '../../../lib/i18n'
import { classroomTitle, publishClassroomCrumb } from '../../../lib/classroom-title'
import {
  checkInClock,
  checkInInstant,
  classCode,
  isDay,
  leaveGroups,
  lostMarks,
  onLeaveToday,
  rollEntries,
  statusOf,
  untilWords,
  type TakeAttendanceSearch,
} from '../../../lib/take-attendance'
import { backToClass } from '../../../lib/class-entry'
import { clearedOnServer } from '../../../lib/progress-steps'
import type { SectionWave1 } from '../../../types/wave1'
import { useSectionAttendanceRecords } from '../../../hooks/useSectionAttendance'
import { useRollCall } from '../../../components/classrooms/progress/steps/attendance/useRollCall'
import { ConflictNotice } from '../../../components/classrooms/progress/steps/attendance/ConflictNotice'
import type { SectionResponseDto } from '@aibrains/shared-types'

export function TakeAttendancePage() {
  const { sectionId } = useParams({ strict: false }) as { sectionId: string }
  const schoolId = useActiveSchoolId() ?? ''
  const canTake = usePermission('create', 'attendance')
  const { t } = useAcademicsI18n()
  const on = useAcadFlag('acadTakeAttendancePage')
  const section = useSection({ sectionId, schoolId, enabled: on })
  const title = section.data ? t('takeAttendance.title', { name: classroomTitle(section.data as SectionResponseDto) }) : t('takeAttendance.titleLoading')
  const today = useSchoolToday()
  const search = useSearch({ strict: false }) as TakeAttendanceSearch
  const touch = useTouchTask()
  const dates = useDayWords()

  // Switched off, the address answers with the attendance page everyone has today.
  if (!on) {
    return <Navigate to="/classrooms/$sectionId" params={{ sectionId }} search={{ tab: 'progress', mode: 'attendance' } as never} replace />
  }
  // Someone who takes no attendance still sees which class refused them, where they may read the class.
  if (!canTake) {
    const refused = section.data as SectionWave1 | undefined
    const name = refused && classroomTitle(refused as SectionResponseDto)
    const count = refused?.currentEnrollment
    return (
      <Frame
        title={title}
        sub={count ? t('takeAttendance.sub', { day: dates.head(today), count }) : dates.head(today)}
        code={name && classCode(name, t('takeAttendance.gradeWord'))}
        sectionId={sectionId}
      >
        <div data-no-trail="">
          <NoAccess title={t('takeAttendance.denyWhat')} who={name ? t('takeAttendance.denyWho', { name }) : t('takeAttendance.denyWhoAny')} />
        </div>
      </Frame>
    )
  }
  // Offline with nothing kept the read only waits: say so rather than load for ever.
  if (section.isError || (!section.data && section.fetchStatus === 'paused')) {
    return (
      <Frame title={title} sectionId={sectionId} retry={readApiError(section.error).status === 403 ? undefined : () => void section.refetch()}>
        {readApiError(section.error).status === 403 ? (
          <NoAccess title={t('takeAttendance.denyWhat')} who={t('takeAttendance.denyWhoAny')} />
        ) : (
          <ErrorState title={t('takeAttendance.error')} description={t('common:states.error.body')} onRetry={touch ? undefined : () => void section.refetch()} />
        )}
      </Frame>
    )
  }
  if (!section.data) {
    return (
      <Frame title={title} sectionId={sectionId}>
        <LoadingState label={t('takeAttendance.loading')} size="page" />
      </Frame>
    )
  }
  const data = section.data as SectionWave1
  const closedOn = data.status === 'closed' ? (schoolDayOf(data.endDate ?? data.closedAt) ?? undefined) : undefined
  const last = closedOn && closedOn < today ? closedOn : today
  // The router keeps the address's own words beside the parsed ones: a made-up day is refused here too.
  const day = search.day && isDay(search.day) && search.day < last ? search.day : last
  return <Roll key={day} section={data} schoolId={schoolId} day={day} today={today} last={last} closedOn={closedOn} />
}

/** Close the task: back to the classroom it was opened from, never leaving the task behind it. */
function useLeave(sectionId: string) {
  const navigate = useNavigate()
  return useCallback(() => {
    if (!backToClass(sectionId)) void navigate({ to: '/classrooms/$sectionId', params: { sectionId }, replace: true })
  }, [navigate, sectionId])
}

/** The page around a state with no roll. On touch it is still the task: its short title, the day, and Cancel at the foot. */
/** On a phone or a touch screen the state's one button sits at the foot, beside Cancel. */
function useTouchTask() {
  const phone = useIsPhone()
  const coarse = useMediaQuery('(hover: none) and (pointer: coarse)')
  return phone || coarse
}

function Frame({ title, sub, code, sectionId, retry, children }: { title: string; sub?: string; code?: string; sectionId: string; retry?: () => void; children: React.ReactNode }) {
  useFramePage()
  const { t } = useAcademicsI18n()
  const phone = useIsPhone()
  const taskBar = useShellTaskBarShown()
  const touch = useTouchTask()
  const cancel = useLeave(sectionId)
  return (
    <div className="mx-auto w-full touch:max-w-190 md:[--attendance-bleed:2rem]">
      {touch && <TaskChrome title={code ? t('takeAttendance.short', { code }) : title} onCancel={cancel} />}
      {touch && taskBar ? (
        <p className="mb-4 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]">{sub}</p>
      ) : (
        <PageHero variant="page" title={title} description={sub} descriptionBelow />
      )}
      <div className="mt-4">{children}</div>
      {touch && (
        <>
          <div aria-hidden="true" className="ef-savebar-room" />
          {/* A sibling of the page on touch, as the roll's own task dock is. */}
          {createPortal(
            <div className="ef-savebar" data-device={phone ? 'phone' : 'ipad'}>
              <button type="button" className="circ ef-glass-clear-control" onClick={cancel} aria-label={phone ? t('takeAttendance.cancel') : undefined}>
                <X aria-hidden="true" />
                <span className="nm">{t('takeAttendance.cancel')}</span>
              </button>
              {retry && (
                <button type="button" className="ef-btn filled" onClick={retry}>
                  <RefreshCw aria-hidden="true" className="h-5 w-5" />
                  {t('common:states.tryAgain')}
                </button>
              )}
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  )
}

/** A quiet line above the roll, as the frame draws its neutral banner. */
function Notice({ icon, children, live = false, className = '' }: { icon: React.ReactNode; children: React.ReactNode; live?: boolean; className?: string }) {
  return (
    <div role={live ? 'status' : undefined} className={`${className} m-0 mb-4 flex items-start gap-3 rounded-[var(--radius-md)] bg-[rgb(var(--background-tertiary))] px-3.5 py-3 text-sm leading-5 text-[rgb(var(--text-primary))] [&>svg]:mt-px [&>svg]:text-[rgb(var(--text-secondary))] [&>svg]:h-4.5 [&>svg]:w-4.5 [&>svg]:flex-none`}>
      {icon}
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  )
}

/** The calendar day before `day` ("2027-02-10"). */
function dayBefore(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/** A v2 task (DK-16): on touch the title bar shows the title alone and the roll's foot carries Cancel. */
function TaskChrome({ title, onCancel }: { title: string; onCancel: () => void }) {
  useDockPlace({ shape: 'task', kind: 'Section' })
  useTaskFrame({ title, onCancel })
  return null
}

/** The saved page is pushed (2.0.2): on phone and iPad the dock is Back to the class and the Change attendance pill. */
function SavedChrome({ title, name, onBack, onChange, label }: { title: string; name: string; onBack: () => void; onChange?: () => void; label: string }) {
  useEffect(() => {
    // A pushed page with its way back: the shell draws Back and the action in the dock.
    const handle = publishPhoneChrome({ chrome: 'pushed', title, hideTabBar: false, pageBack: { label: name, onPress: onBack }, ...(onChange && { secondaryAction: { label, icon: PenLine, onPress: onChange } }) })
    return () => handle.release()
  }, [title, name, onBack, onChange, label])
  return null
}

interface RollProps {
  section: SectionWave1
  schoolId: string
  day: string
  today: string
  /** The last day the picker offers. */
  last: string
  closedOn?: string
}

function Roll({ section, schoolId, day, today, last, closedOn }: RollProps) {
  const { t, locale } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as TakeAttendanceSearch
  const touch = useTouchTask()
  const past = day < today
  const closed = section.status === 'closed'
  const canEdit = usePermission('edit', 'attendance')
  const timeZone = useSchoolSettings()?.timezone
  const dates = useDayWords()
  const [arrivals, setArrivals] = useState<Record<string, string>>({})
  const checkInTimes = useMemo(() => {
    const out: Record<string, string> = {}
    for (const [id, at] of Object.entries(arrivals)) {
      const clock = checkInClock(at, timeZone)
      if (clock) out[id] = clock
    }
    return out
  }, [arrivals, timeZone])
  const roll = useRollCall({ section, schoolId, day, today, canTake: true, closed, defaultPresent: !past, checkInTimes, quiet: true, t })
  // A closed classroom, or a day with no school, is only read: it is always the saved page.
  const readOnly = roll.readOnly
  // Never the saved page over a mark the server does not have: one still waiting, refused or only tapped.
  const saved = readOnly || (search.saved === 1 && !roll.dirty && !roll.offline.pending?.length)
  const leaveOn = useFeature('acadStudentLeave')
  const leaveQuery = useQuery({
    queryKey: studentLeaveKeys.queue({ schoolId }),
    queryFn: () => listLeaveQueue({ schoolId }),
    enabled: leaveOn && !!schoolId,
    retry: false,
    staleTime: 60_000,
  })
  const [asking, setAsking] = useState(false)
  // Reopened from the saved page: the roll says which save it changes (T-4).
  const [reopened, setReopened] = useState(false)
  // "Absent yesterday" is read before marking (T-5): the day before this one, as the school's calendar numbers it.
  const before = useMemo(() => dayBefore(day), [day])
  const yesterday = useSectionAttendanceRecords({ sectionId: section.sectionId, schoolId, date: before, enabled: !!schoolId })
  const absentBefore = useMemo(() => new Set((yesterday.data ?? []).filter((r) => r.status === 'absent').map((r) => r.studentId)), [yesterday.data])
  const [saving, setSaving] = useState(false)
  // FR-4: a save the server refused is said beside the button, which becomes Try again; offline keeps its banner.
  const [failed, setFailed] = useState<false | 'error' | 'unanswered'>(false)

  const name = classroomTitle(section)
  useEffect(() => publishClassroomCrumb(section.sectionId, name), [section.sectionId, name])

  // A late mark saved earlier keeps the time the student came in.
  useEffect(() => {
    const saved: Record<string, string> = {}
    for (const [id, r] of roll.server) {
      const at = r.status === 'late' ? checkInInstant(day, r.checkInTime, timeZone) : null
      if (at) saved[id] = at
    }
    if (Object.keys(saved).length) setArrivals((prev) => ({ ...saved, ...prev }))
  }, [roll.server, day, timeZone])

  // Leave is said under the seats and never changes a mark: the student stays on the roll.
  const leave = useMemo(
    () => onLeaveToday(leaveQuery.data?.items ?? [], day, new Set(roll.students.map((s) => s.studentId))),
    [leaveQuery.data, day, roll.students],
  )
  const grantedIds = useMemo(() => new Set(leave.filter((l) => l.status === 'approved').map((l) => l.studentId)), [leave])
  const leaveLines = useMemo(() => {
    const names = new Map(roll.students.map((s) => [s.studentId, s.name]))
    const list = new Intl.ListFormat(locale, { type: 'conjunction' })
    return leaveGroups(leave).map((g) =>
      t(`takeAttendance.leave.${g.asked ? 'asked' : 'granted'}`, {
        kind: t(`takeAttendance.leave.kind.${g.category}`, { defaultValue: t('takeAttendance.leave.kind.other') }),
        until: untilWords(g.toDate, day, locale, dates.bs),
        names: list.format(g.ids.map((id) => names.get(id) ?? '')),
      }),
    )
  }, [leave, roll.students, locale, day, t, dates.bs])
  const code = classCode(name, t('takeAttendance.gradeWord'))
  const title = t('takeAttendance.title', { name })
  // A subject class's roll is for one period: name it, not the day.
  const timetable = useTimetable(schoolId, { sectionId: section.sectionId }, section.keepsDailyRegister === false ? day : '')
  const period = timetable.data?.periods.find((p) => p.sectionId === section.sectionId)
  const room = section.locationRoomNumber || section.roomNumber || period?.room
  const sub = period && roll.students.length
    ? [
        section.courseName,
        period.periodName,
        period.startTime && periodClockLabel(period.startTime, locale),
        room && (/^\D/.test(room) ? room : t('takeAttendance.room', { room })),
        t('takeAttendance.students', { count: roll.students.length }),
      ].filter(Boolean).join(' · ')
    : roll.students.length
      ? t('takeAttendance.sub', { day: dates.head(day), count: roll.students.length })
      : dates.head(day)

  const back = useLeave(section.sectionId)
  const moveIn = useCallback(() => void navigate({ to: '/students' }), [navigate])
  const setSaved = useCallback(
    (on: boolean) =>
      void navigate({ to: '.', replace: true, search: ((prev: Record<string, unknown>) => ({ ...prev, saved: on ? 1 : undefined })) as never }),
    [navigate],
  )
  const chooseDay = useCallback(
    (next: string) => void navigate({ to: '.', replace: true, search: ((prev: Record<string, unknown>) => ({ ...prev, day: next === today ? undefined : next, saved: 1 })) as never }),
    [navigate, today],
  )
  // A chosen day with nothing saved is there to be taken, not read; a roll already marked for
  // everyone is opened as saved, so no entry point offers to take it a second time.
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current || roll.loading || roll.failed || !roll.rulesReady) return
    opened.current = true
    // A day that is only read is the saved page, and the address has to say so: the shell reads
    // the address, and on a phone an unsaved roll is a task, with no dock and so no way back.
    if (readOnly) {
      if (search.saved !== 1) setSaved(true)
      return
    }
    if (roll.offline.pending?.length || roll.dirty && roll.lostIds.length > 0) return
    const marked = roll.server.size > 0 && roll.ids.every((id) => roll.server.has(id) || roll.lockedIds.has(id))
    if (search.saved === 1 && roll.server.size === 0) setSaved(false)
    else if (search.saved !== 1 && marked) setSaved(true)
  }, [roll, readOnly, search.saved, setSaved])
  // Changing what is saved: a mark can be cleared, and the page says which save it changes.
  const changing = !saved && roll.server.size > 0 && (reopened || past)
  // A day that has passed with nothing saved: nobody is taken to have been here, and Save waits for a mark.
  const blank = past && roll.server.size === 0
  const clearable = useMemo(
    () => new Set(canEdit ? [...roll.server.keys()].filter((id) => roll.entries[id]?.status) : []),
    [canEdit, roll.server, roll.entries],
  )
  const [clearAsk, setClearAsk] = useState<string | null>(null)
  // Cancel asks only when marks would be lost, and names them (Academics 22, T-2).
  const lost = useMemo(() => lostMarks(roll.students, roll.changedIds, roll.entries, !past && roll.server.size === 0), [roll.students, roll.changedIds, roll.entries, roll.server, past])
  const lostLine = useMemo(() => {
    const list = new Intl.ListFormat(locale, { type: 'conjunction' })
    return list.format(lost.map((m) => t(`takeAttendance.marked.${m.status === 'late' ? 'late' : m.status === 'present' ? 'here' : 'absent'}`, { name: m.name })))
  }, [lost, locale, t])
  // While the roll is saving there is nothing to leave: Cancel waits, on the page and in the task bar.
  const cancel = useCallback(() => {
    if (saving) return
    if (lost.length > 0) setAsking(true)
    else back()
  }, [saving, lost.length, back])
  useFramePage()
  const phone = useIsPhone()
  const coarse = useMediaQuery('(hover: none) and (pointer: coarse)')
  const ipad = !phone && coarse
  const desktop = !phone && !coarse
  const taskBar = useShellTaskBarShown() && !saved
  const canMoveIn = usePermission('create', 'students', schoolId)
  const reopen = useCallback(() => {
    setReopened(true)
    setSaved(false)
  }, [setSaved])

  // Once saved, a row carries its reason: "Sick · excused" (T-3).
  const reasonLine = useCallback(
    (id: string): string | undefined => {
      const e = roll.entries[id]
      if (!e?.reason) return undefined
      const word = t(`takeAttendance.reason.${e.reason}`, { defaultValue: e.reason })
      if (e.status === 'excused') return `${word} · ${t('takeAttendance.reason.excusedWord')}`
      if (e.status === 'absent') return `${word} · ${t('takeAttendance.reason.notExcusedWord')}`
      return word
    },
    [roll.entries, t],
  )
  const alerts = useHealthAlerts(schoolId)
  const entries = useMemo(
    () =>
      rollEntries(roll.students, roll.entries, arrivals).map((e) => ({
        ...e,
        reason: reasonLine(e.personId),
        note: alerts.byStudent.has(e.personId)
          ? t('takeAttendance.alerts.seat')
          : grantedIds.has(e.personId) ? t('takeAttendance.leave.seat')
          : !past && absentBefore.has(e.personId) ? t('takeAttendance.absentYesterday') : undefined,
      })),
    [roll.students, roll.entries, arrivals, grantedIds, reasonLine, past, absentBefore, alerts.byStudent, t],
  )

  // Add reason: the answer goes on the student's mark and saves at once, the saved page stays.
  const [why, setWhy] = useState<string | null>(null)
  const [reasonSave, setReasonSave] = useState(false)
  const whyEntry = why ? roll.entries[why] : undefined
  const whyLate = whyEntry?.status === 'late'
  const whyInitial = useMemo<ReasonAnswer>(
    // The sheet opens on its first reason and Excused, as drawn; a mark with a reason opens on its own.
    () => ({
      reason: whyEntry?.reason || (whyLate ? LATE_REASONS : ABSENT_REASONS)[0],
      excused: whyEntry?.reason ? whyEntry.status === 'excused' : true,
      note: whyEntry?.note ?? '',
    }),
    [whyEntry, whyLate],
  )
  const saveReason = useCallback(
    (a: ReasonAnswer) => {
      if (!why) return
      roll.update(why, (e) => ({ ...e, reason: a.reason, note: a.note, status: e.status === 'late' ? e.status : a.excused ? 'excused' : 'absent' }))
      setReasonSave(true)
      setWhy(null)
    },
    [why, roll],
  )

  const mark = useCallback(
    (change: AttendanceMarkChange) => {
      if (saved) setSaved(false)
      roll.choose(change.personId, statusOf(change.attendanceEventCategoryDescriptor))
      setArrivals((prev) => {
        const next = { ...prev }
        // On a day that has passed, the time now is not when they came in: only a saved time is kept.
        if (change.arrivalTime && !past) next[change.personId] = change.arrivalTime
        else if (!change.arrivalTime) delete next[change.personId]
        return next
      })
    },
    [roll, saved, setSaved, past],
  )

  // Save goes Saving…, then the saved page; a save kept offline stays here, waiting (T-1).
  const status = roll.offline.saveStatus
  // While marks are being cleared, the status is still the last attempt's: it says nothing about this one.
  const [clearingSave, setClearingSave] = useState(false)
  useEffect(() => {
    if (!saving || clearingSave) return
    if (status === 'saved' && !roll.dirty) {
      setSaving(false)
      setHeld(false)
      setSaved(true)
    } else if (status === 'offline' || status === 'error' || status === 'unanswered') {
      setSaving(false)
      setFailed(status === 'offline' ? false : status)
    }
  }, [saving, clearingSave, status, roll.dirty, setSaved])
  // A save kept on this device (no signal, a reload, a refusal) that has now gone out shows the saved
  // page too, so nobody has to guess whether the marks arrived.
  const [held, setHeld] = useState(false)
  const kept = !!roll.offline.pending?.length
  useEffect(() => {
    if (!saving && (kept || failed)) setHeld(true)
  }, [saving, kept, failed])
  useEffect(() => {
    if (!held || kept || status !== 'saved' || roll.dirty) return
    setHeld(false)
    setFailed(false)
    setSaved(true)
  }, [held, kept, status, roll.dirty, setSaved])
  const save = useCallback((keepMine = false) => {
    if (!roll.complete || !roll.rulesReady || roll.readOnly) return
    // Over someone else's mark only when the teacher says so, with theirs in front of them.
    if (roll.conflicts.length > 0 && !keepMine) return
    if (roll.changedIds.length === 0) {
      setSaved(true)
      return
    }
    setFailed(false)
    setSaving(true)
    const cleared = clearedOnServer(roll.ids, roll.entries, roll.server)
    if (cleared.length === 0) {
      roll.saveMarks()
      return
    }
    // Clearing is not queued for later: without a connection the save is refused and the marks are kept.
    if (!roll.offline.isOnline) {
      setSaving(false)
      setFailed('error')
      return
    }
    const onlyClears = roll.changedIds.every((id) => cleared.includes(id))
    setClearingSave(true)
    void roll.clearAndSave(cleared).then((refused) => {
      setClearingSave(false)
      if (refused > 0) {
        setSaving(false)
        setFailed('error')
      } else if (onlyClears) {
        setSaving(false)
        setSaved(true)
      }
    })
  }, [roll, setSaved])

  // A reason saves as any mark does: Saving…, then the saved page, or what went wrong.
  useEffect(() => {
    if (!reasonSave || roll.changedIds.length === 0) return
    setReasonSave(false)
    save()
  }, [reasonSave, roll.changedIds, save])

  const latest = useMemo(
    () =>
      Array.from(roll.server.values()).reduce<{ at: number; by?: string }>((max, r) => {
        const x = r as { updatedAt?: string; updatedBy?: string }
        const at = Date.parse(x.updatedAt ?? '') || 0
        return at > max.at ? { at, by: x.updatedBy } : max
      }, { at: 0 }),
    [roll.server],
  )
  const staffName = useStaffNames(schoolId, '', past, [latest.by])

  if (roll.loading) {
    return (
      <Frame title={title} sub={sub} code={code} sectionId={section.sectionId}>
        <LoadingState label={t('takeAttendance.loading')} size="page" />
      </Frame>
    )
  }
  if (roll.failed) {
    return (
      <Frame title={title} sub={sub} code={code} sectionId={section.sectionId} retry={roll.forbidden ? undefined : roll.retry}>
        {roll.forbidden ? (
          <NoAccess title={t('takeAttendance.denyWhat')} who={t('takeAttendance.denyWho', { name })} />
        ) : (
          <ErrorState title={t('takeAttendance.errorOf', { name })} description={t('common:states.error.body')} onRetry={touch ? undefined : roll.retry} />
        )}
      </Frame>
    )
  }

  // edforge#2200 Q90: the time families are told comes from the school; until the contract names it, the note leaves it out.
  // This device's own save, else the latest time a mark was written on the server.
  const savedAt = (past ? 0 : roll.offline.savedAt) || latest.at
  const timeOf = (at: number) => new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(at)
  const absentNames = roll.students.filter((x) => absentBefore.has(x.studentId)).map((x) => x.name)
  const absentLine = absentNames.length ? t('takeAttendance.absentYesterdayLine', { names: new Intl.ListFormat(locale, { type: 'conjunction' }).format(absentNames) }) : undefined
  // Saved on a later day than the one it is for, the line says which.
  const savedWhen = savedAt
    ? new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(savedAt)) === day
      ? timeOf(savedAt)
      : `${dates.short(new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(savedAt)))}, ${timeOf(savedAt)}`
    : ''
  const savedBy = staffName(latest.by)
  const savedNote = readOnly
    ? undefined
    : past
      ? // Saved here and now, the line says families hear nothing new; opened later, it says who saved the day.
        roll.offline.savedAt
        ? t('takeAttendance.savedPast', { time: timeOf(roll.offline.savedAt) })
        : savedWhen
        ? t(savedBy ? 'takeAttendance.savedBy' : 'takeAttendance.savedDay', { name: savedBy, time: savedWhen })
        : undefined
      : savedAt
        ? t('takeAttendance.savedNote', { time: timeOf(savedAt) })
        : t('takeAttendance.savedNoteNoTime')
  const changeNote = !changing
    ? undefined
    : past
      ? t('takeAttendance.changingDay', { day: dates.head(day) })
      : savedAt
        ? t('takeAttendance.changing', { time: timeOf(savedAt) })
        : undefined
  // Someone saved as absent who has come in since: the line says why they now show as late.
  const cameIn = changeNote && !past
    ? entries.flatMap((e) => {
        const at = arrivals[e.personId]
        return at && roll.server.get(e.personId)?.status === 'absent' && roll.entries[e.personId]?.status === 'late'
          ? [t('takeAttendance.cameInNote', { name: e.name, time: timeOf(Date.parse(at)) })]
          : []
      })
    : []
  const alertLines = entries.flatMap((e) => {
    const alert = alerts.byStudent.get(e.personId)
    return alert ? [{ id: e.personId, name: e.name, alert }] : []
  })
  const notes = [
    !past && absentLine,
    (alerts.state !== 'ready' || alertLines.length > 0) && <HealthAlertLine key="alerts" state={alerts.state} lines={alertLines} onRetry={alerts.retry} />,
  ].filter(Boolean)
  const clearName = roll.students.find((x) => x.studentId === clearAsk)?.name ?? ''
  const empty = roll.students.length === 0
  const body = empty ? (
    <EmptyState
      icon={<UserCheck />}
      title={t('takeAttendance.empty.title', { name })}
      description={t(canMoveIn ? 'takeAttendance.empty.lead' : 'takeAttendance.empty.teacher', { code })}
      action={canMoveIn && desktop ? <Button variant="filled" onClick={moveIn}><Users aria-hidden="true" className="!h-5 !w-5" />{t('takeAttendance.empty.move')}</Button> : undefined}
    />
  ) : (
    <>
      {saved && (
        <div className="flex flex-col">
          <DayPicker
            schoolId={schoolId}
            day={day}
            today={today}
            last={last}
            note={closed && closedOn ? t('takeAttendance.day.upToClosed', { day: dates.monthDay(closedOn) }) : t('takeAttendance.day.upToToday')}
            onChoose={chooseDay}
          />
        </div>
      )}
      {readOnly && (
        <Notice icon={<Lock />}>
          {closed && closedOn && roll.server.size === 0
            ? t('takeAttendance.closedBlank', { day: dates.full(closedOn) })
            : closed
            ? closedOn
              ? t('takeAttendance.closedOn', { day: dates.full(closedOn) })
              : t('takeAttendance.closed')
            : t('takeAttendance.noSchool')}
        </Notice>
      )}
      {!roll.offline.isOnline && !saved && !kept && <Notice live icon={<WifiOff />} className="offline-line">{t('takeAttendance.offline')}</Notice>}
      {roll.conflicts.length > 0 && (
        <InlineAlert variant="warning">
          <ConflictNotice roll={roll} onSaveMine={() => save(true)} t={t} />
        </InlineAlert>
      )}
      <RollCall
        kind="everyday"
        roll={entries}
        onMark={mark}
        label={name}
        saveLabel={t(changing ? 'takeAttendance.saveChanges' : 'takeAttendance.save')}
        changeNote={changeNote && [changeNote, ...cameIn].join(' ')}
        notes={notes.length ? notes : undefined}
        hint={blank ? t('takeAttendance.hintBlank') : changing && canEdit ? t(desktop ? 'takeAttendance.hintClearDesktop' : 'takeAttendance.hintClearTouch') : undefined}
        saveBlocked={(blank && roll.changedIds.length === 0) || roll.conflicts.length > 0}
        // A first tap here records Here, so the tray does not ask for the missing.
        trayHint={!blank}
        showNotMarked
        readOnly={readOnly}
        onClear={changing && canEdit ? setClearAsk : undefined}
        clearable={clearable}
        cameInAction={!past}
        still={readOnly || (saved && past)}
        savedTitle={readOnly ? t('takeAttendance.notHere') : undefined}
        onSave={() => save()}
        saving={saving}
        pending={!!roll.offline.pending?.length && !roll.offline.isOnline}
        saved={saved}
        savedNote={savedNote}
        onAddReason={saved && !readOnly ? setWhy : undefined}
        onCancel={cancel}
        viewerId={schoolId}
        timeZone={timeZone}
        leaveLine={leaveLines.length ? leaveLines.join(' · ') : undefined}
        saveFail={failed ? { title: t(failed === 'unanswered' ? 'classrooms.progress.roll.state.unanswered' : 'takeAttendance.saveFail'), detail: t('takeAttendance.saveFailKept') } : undefined}
      />
      <ReasonSheet
        open={!!why}
        name={roll.students.find((x) => x.studentId === why)?.name ?? ''}
        late={whyLate}
        mark={whyLate ? t('takeAttendance.reason.lateMark', { time: why && arrivals[why] ? new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(arrivals[why])) : '' }) : t('takeAttendance.reason.absentMark')}
        initial={whyInitial}
        sheet={!desktop}
        onSave={saveReason}
        onClose={() => setWhy(null)}
      />
      <Modal
        open={!!clearAsk}
        onClose={() => setClearAsk(null)}
        title={t('takeAttendance.clearTitle', { name: clearName })}
        description={t(past ? 'takeAttendance.clearBodyPast' : 'takeAttendance.clearBody', { day: dates.long(day) })}
        presentation={desktop ? 'dialog' : 'sheet'}
        size="md"
        showCloseButton={false}
        question
        className="[&_.border-b]:border-b-0 [&_h2]:ef-display"
      >
        <div className="mt-1 flex justify-end gap-2">
          <Button
            variant="danger-text"
            onClick={() => {
              if (clearAsk) roll.choose(clearAsk, null)
              setClearAsk(null)
            }}
          >
            {t('takeAttendance.clearGo')}
          </Button>
          <Button variant="gray" autoFocus onClick={() => setClearAsk(null)}>
            {t('takeAttendance.clearKeep')}
          </Button>
        </div>
      </Modal>
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={t('takeAttendance.cancelTitle')}
        description={t(blank ? 'takeAttendance.cancelBodyPast' : 'takeAttendance.cancelBody', { marks: lostLine })}
        presentation={desktop ? 'dialog' : 'sheet'}
        size="md"
        showCloseButton={false}
        question
        // The frame draws no rule under the title.
        className="[&_.border-b]:border-b-0 [&_h2]:ef-display"
      >
        <div className="mt-1 flex justify-end gap-2">
          <Button
            variant="danger-text"
            onClick={() => {
              setAsking(false)
              back()
            }}
          >
            {t('takeAttendance.cancelGo')}
          </Button>
          <Button variant="gray" autoFocus onClick={() => setAsking(false)}>
            {t('takeAttendance.cancelKeep')}
          </Button>
        </div>
      </Modal>
    </>
  )

  const head = (
    <p
      className={
        taskBar
          ? 'mb-4 mt-2 text-phone-footnote leading-4.5 text-[rgb(var(--text-secondary))]'
          : phone
            ? 'mb-4 mt-3.5 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]'
            : cn('mt-1 text-sm leading-5 text-[rgb(var(--text-secondary))]', ipad ? 'mb-4' : 'mb-0')
      }
    >
      {sub}
    </p>
  )
  // The task column is 760 wide on touch screens; on the iPad saved page only the head runs the pane's width.
  return (
    <div className={cn('mx-auto w-full md:[--attendance-bleed:2rem]', !(saved && ipad) && 'touch:max-w-190', !taskBar && (saved && ipad ? 'pt-12' : 'pt-2'))}>
      {saved ? (
        <SavedChrome title={title} name={name} onBack={back} onChange={readOnly ? undefined : reopen} label={t('takeAttendance.change')} />
      ) : (
        <TaskChrome title={t('takeAttendance.short', { code })} onCancel={cancel} />
      )}
      {taskBar ? (
        head
      ) : (
        <div className={cn('flex items-end gap-4', desktop && 'mb-5')}>
          <div className="min-w-0 flex-1">
            <h1 className={cn('ef-display m-0 font-[650] text-[rgb(var(--text-primary))]', saved && ipad ? 'text-2xl leading-7.5' : 'text-3xl leading-9')}>{title}</h1>
            {saved && <PageSchoolLine className={phone ? '[&>button]:mt-2.75' : undefined} />}
            {head}
          </div>
          {saved && desktop && !readOnly && (
            <Button variant="plain" className="flex-none" onClick={reopen}>
              <PenLine aria-hidden="true" />
              {t('takeAttendance.change')}
            </Button>
          )}
        </div>
      )}
      {saved && ipad ? <div className="mx-auto max-w-190">{body}</div> : body}
      {empty && !desktop && (
        // The task's way out stays on an empty roll: the foot keeps its Cancel lead.
        <>
          <div aria-hidden="true" className="ef-savebar-room" />
          {/* A sibling of the page on touch, as the roll's own task dock is. */}
          {createPortal(
            <div className="ef-savebar" data-device={phone ? 'phone' : 'ipad'}>
              <button type="button" className="circ ef-glass-clear-control" onClick={cancel} aria-label={phone ? t('takeAttendance.cancel') : undefined}>
                <X aria-hidden="true" />
                <span className="nm">{t('takeAttendance.cancel')}</span>
              </button>
              {canMoveIn && (
                <button type="button" className="ef-btn filled" onClick={moveIn}>
                  <Users aria-hidden="true" className="h-5 w-5" />
                  {t('takeAttendance.empty.move')}
                </button>
              )}
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  )
}
