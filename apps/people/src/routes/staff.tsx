/**
 * People › Staff (/people/staff), design 2.0.1 people-staff-staff: one shared
 * DataTable on every width, its sheet chosen by who is looking (`staffSheet`).
 * Leaders (admin, principal, vice principal) get the Today card on top (who
 * isn't in), the day's presets (All = In today + Away + Not marked), ticks,
 * and exact times; the admin also gets Can't sign in. Everyone else gets the
 * directory: a green ring and a plain Active word, never a time, a date,
 * attendance or a login state (D-19, R-64). No one sees who is online as a
 * count (PC-6). A row opens its quick look beside the grid (`?sel=`); a phone
 * pushes the profile. Search, preset (`show`), department (`dept`), sort and
 * the open row live in the address (validateStaffSearch).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import type { StaffAttendanceEntryDto } from '@aibrains/shared-types'
import { Download, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { retrySave, useWaitingSaves, type WaitingSave } from '@edforge/api-client/save-queue'
import { figureValue, useSchoolTimetable, useStaffToday } from '@edforge/api-client/hooks'
import { useTranslation } from '@edforge/i18n'
import { addIsoDays, formatSchoolTime, localDigits, periodClockLabel, useSchoolSettings } from '@edforge/date-utils'
import { useAcadFlag, useIsSchoolLead, useIsTenantAdmin } from '@edforge/abac'
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FilterPill,
  InlineAlert,
  MobilePageFrame,
  PageActions,
  PageHero,
  PresetRow,
  TableBeside,
  cn,
  focusRing,
  listQueryKey,
  useHigToast,
  useIsPhone,
  useMediaQuery,
  useOnlineStatus,
  useListSelection,
  usePageActions,
  useTableUrlState,
  useTableView,
  type ListSearch,
  type ListStateKind,
} from '@edforge/ui'
import { useDockPlace } from '@edforge/config/dock-place'
import { useActiveSchoolId } from '../stores/app.store'
import { useMarkStaffAttendance, usePeopleRoster, useSchoolClosedDays, useSchoolConfig, useSchoolDays, useStaffAttendance, useStaffCantSignIn } from '../hooks/usePeopleData'
import { usePresenceSummary } from '../hooks/usePresenceSummary'
import { invalidatePeople } from '../hooks/useStaff'
import { useStaffRights } from '../hooks/useStaffRights'
import { staffService } from '../services/staff.service'
import {
  CANT_SIGN_IN_PRESET,
  NOT_IN_PRESET,
  activeWordOf,
  awayKindOf,
  backOf,
  buildRegister,
  byLeaveAsked,
  classLabelOf,
  clockIn,
  dayCounts,
  dayPlaceOf,
  dayWordOf,
  departmentsOf,
  inDepartment,
  inPreset,
  jobKey,
  jobWords,
  lastSeenOf,
  leaveToday,
  matchesSearch,
  minutesOf,
  presetCounts,
  staffCoverOf,
  todayRows,
  wallTime,
  type DayPlace,
  type DayWord,
  type LastSeen,
  type PersonRow,
  type StaffPreset,
  type StaffSearch,
} from '../lib/people'
import { canGiveLogin } from '../lib/staff-lifecycle'
import { MARK_IN_KIND, keepMarkIn } from '../lib/mark-in-queue'
import { isAttendanceConflict } from '../hooks/useSaveStaffDay'
import { staffSheet } from '../components/staff-list/staff-sheet'
import { StaffQuickLook } from '../components/staff-list/StaffQuickLook'
import { TodayCard } from '../components/staff-list/TodayCard'
import { MarkInButton } from '../components/staff-list/staff-cells'
import { useAwayWords } from '../components/staff-list/away-words'
import { TileButton } from '../components/people-ui/kit'
import { GiveLoginDialog } from '../components/staff'
import { OfflineFresh } from '../components/people-ui/OfflineFresh'
import { usePush } from './phone/push'

const mailto = (emails: readonly string[]) => (emails.length === 1 ? `mailto:${emails[0]}` : `mailto:?bcc=${emails.join(',')}`)

/** The frame's `.tlink` inside a line of words. */
const LINK = cn('rounded text-sm font-medium leading-[inherit] text-tint no-underline hover:underline', focusRing)
/** DataTable draws only the rows in view from this many (FS-2); the line under the table says so. */
const ROWS_DRAWN_FROM = 60

function LineLink({ onPress, children }: { onPress: () => void; children: ReactNode }) {
  return (
    <a href="/people/staff" className={LINK} onClick={(e) => { e.preventDefault(); onPress() }}>
      {children}
    </a>
  )
}

export default function StaffPage() {
  const { t, i18n } = useTranslation('people')
  const navigate = useNavigate()
  const push = usePush()
  const qc = useQueryClient()
  const phone = useIsPhone()
  const showToast = useHigToast()
  const raw = useSearch({ strict: false }) as StaffSearch
  const schoolId = useActiveSchoolId()
  const admin = useIsTenantAdmin()
  const leader = useIsSchoolLead(schoolId)
  const { canAddStaff, canDecideLeave } = useStaffRights(schoolId)
  const timeZone = useSchoolSettings()?.timezone
  const connected = useOnlineStatus()
  const { rows: all, today, ready, error, refetch, truncated, leaveMissing, leaves, asOf, classroomsReady } = usePeopleRoster(schoolId, { leave: true, classrooms: true })
  const presence = usePresenceSummary()
  const config = useSchoolConfig(schoolId)
  const takesAttendance = leader && config.data?.features?.staffAttendance === true
  // The school day's start: no start time is kept per person.
  const startsAt = minutesOf(config.data?.startTime)
  const startsWords = startsAt === null ? undefined : wallTime(startsAt, i18n.language)
  const attendance = useStaffAttendance(schoolId, today, today, takesAttendance)
  const mark = useMarkStaffAttendance(schoolId ?? '')
  const schoolDays = useSchoolDays(schoolId)
  // Who has each class of the people who aren't in, from the whole school's timetable today.
  const timetable = useSchoolTimetable(schoolId, today, { canRead: leader })
  // On a day off nobody is "in" or "not in yet", unless a day was saved for it all the same. The weekly days off
  // are the school's own; a holiday is as the timetable read, already made here, says it.
  const shut = !schoolDays.includes(new Date(`${today}T00:00:00Z`).getUTCDay()) || timetable.data?.isSchoolDay === false
  const dayOff = leader && shut && !attendance.data?.days.some((d) => d.date === today)
  const attendanceOn = takesAttendance && !dayOff
  // With no attendance to go by, only the leave read says who is in; a read that failed says nothing.
  const dayUnknown = leader && !dayOff && (attendanceOn ? attendance.isError && !attendance.data : leaveMissing)
  const [giveLoginFor, setGiveLoginFor] = useState<PersonRow | null>(null)
  /** Mark in taps not yet read back from the server: the row moves at once (counts move in the same moment). */
  const [marked, setMarked] = useState<ReadonlyMap<string, StaffAttendanceEntryDto>>(new Map())
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set())
  /** Online marks the server refused or never answered: said beside their button (FR-4). */
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set())
  const [clashed, setClashed] = useState<ReadonlySet<string>>(new Set())
  const saves = useWaitingSaves()
  /** Marks kept on this device for today, by staff id: waiting, sending, refused or just sent (FR-2). */
  const kept = useMemo(() => {
    const out = new Map<string, WaitingSave>()
    for (const s of saves) if (s.kind === MARK_IN_KIND && s.subject?.schoolId === schoolId && s.subject?.date === today && s.subject.staffId) out.set(s.subject.staffId, s)
    return out
  }, [saves, schoolId, today])
  const sentKey = [...kept.values()].filter((s) => s.status === 'sent').map((s) => s.id).join()
  useEffect(() => {
    if (sentKey && schoolId) void qc.invalidateQueries({ queryKey: ['people', 'staff-attendance', schoolId] })
  }, [sentKey, schoolId, qc])
  const n = (v: number) => localDigits(v, i18n.language)
  const words = useAwayWords()

  const onStaff = useMemo(() => all.filter((r) => r.onStaff), [all])
  const savedDay = attendanceOn ? attendance.data?.days.find((d) => d.date === today) : undefined
  const day = useMemo(() => {
    if (!attendanceOn || (!savedDay && marked.size === 0)) return savedDay
    const entries = (savedDay?.entries ?? []).filter((e) => !marked.has(e.staffId))
    return { schoolId: schoolId ?? '', date: today, markedBy: '', markedAt: '', version: 0, ...savedDay, entries: [...entries, ...marked.values()] }
  }, [attendanceOn, savedDay, marked, schoolId, today])
  const lines = useMemo(() => new Map(buildRegister(onStaff, leaves, day, today).map((l) => [l.row.id, l])), [onStaff, leaves, day, today])
  const wordOf = useCallback((r: PersonRow): DayWord => dayWordOf(lines.get(r.id), attendanceOn), [lines, attendanceOn])
  const placeOf = useCallback((r: PersonRow): DayPlace => dayPlaceOf(r, wordOf(r), lines.get(r.id)), [wordOf, lines])

  const awayNow = useMemo(() => onStaff.filter((r) => placeOf(r) === 'away'), [onStaff, placeOf])
  const lastBack = useMemo(() => awayNow.reduce((m, r) => {
    const end = leaveToday(r, lines.get(r.id))?.endDate.slice(0, 10)
    return end && end > m ? end : m
  }, today), [awayNow, lines, today])
  const closed = useSchoolClosedDays(schoolId, addIsoDays(today, 1), addIsoDays(lastBack < addIsoDays(today, 90) ? lastBack : addIsoDays(today, 90), 14), leader && awayNow.length > 0)
  const isOpen = useCallback((d: string) => schoolDays.includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !closed.has(d), [schoolDays, closed])
  const awayOf = useCallback(
    (r: PersonRow) => {
      const leave = leaveToday(r, lines.get(r.id))
      return { away: awayKindOf(leave, wordOf(r)), back: backOf(leave, today, isOpen) }
    },
    [lines, wordOf, today, isOpen],
  )

  // Presence is read once a minute or so; "now" is the read's own time, so the words don't drift between rows.
  const now = presence.dataUpdatedAt || Date.now()
  // Offline the read is old: someone who was on then was on at that time, not on now.
  const seenOf = useCallback(
    (r: PersonRow): LastSeen => {
      const seen = lastSeenOf({ item: r.staff.userId ? presence.data?.[r.staff.userId] : undefined, row: r, now, timeZone })
      return !connected && seen.kind === 'now' ? { kind: 'wasOn', at: new Date(now).toISOString() } : seen
    },
    [presence.data, now, timeZone, connected],
  )
  const activeOf = useCallback(
    (r: PersonRow) => {
      const word = activeWordOf(r.staff.userId ? presence.data?.[r.staff.userId] : undefined, now, timeZone)
      return !connected && word === 'now' ? 'earlier' : word
    },
    [presence.data, now, timeZone, connected],
  )
  const jobOf = useCallback(
    (r: PersonRow) => {
      const role = t(jobKey(r.staff.role), { defaultValue: r.staff.role })
      return jobWords(role, r.staff.title, r.staff.role)
    },
    [t],
  )
  const byId = useMemo(() => new Map(onStaff.map((r) => [r.id, r])), [onStaff])
  const labels = useMemo(() => new Map(onStaff.flatMap((r) => r.teaching.classrooms.map((c) => [c.sectionId, classLabelOf(c)] as const))), [onStaff])
  const clock = clockIn(timeZone)
  // The first period stands for the start of the school day; without a timetable the marks alone decide.
  const starts = timetable.data?.periods?.flatMap((p) => p.startTime ?? []) ?? []
  const countNotIn = !!day?.entries.length && (starts.length === 0 || starts.some((s) => s <= clock))
  const coverOf = useCallback(
    (r: PersonRow) =>
      placeOf(r) === 'in'
        ? undefined
        : staffCoverOf(timetable.data, r.id, {
            labelOf: (p) => labels.get(p.sectionId) || p.sectionName,
            now: clock,
            isOut: (id) => {
              const x = byId.get(id)
              const place = x && placeOf(x)
              return place === 'away' || (countNotIn && place === 'unmarked')
            },
            nameOf: (id) => byId.get(id)?.name,
            hasClassrooms: classroomsReady ? r.teaching.classrooms.length > 0 : undefined,
          }),
    [placeOf, timetable.data, labels, clock, countNotIn, byId, classroomsReady],
  )
  const departments = useMemo(() => departmentsOf(onStaff), [onStaff])
  const loginable = useCallback((rows: readonly PersonRow[]) => rows.filter((r) => r.login === 'none' && canGiveLogin(r.staff)), [])

  const giveLogins = async (rows: PersonRow[]) => {
    let sent = 0
    const failed: string[] = []
    for (const r of rows) {
      try {
        await staffService.giveLogin(r.id)
        sent += 1
      } catch {
        failed.push(r.name)
      }
    }
    invalidatePeople(qc)
    if (sent) toast.success(t('staffList.bulk.sent', { count: sent }))
    if (failed.length) toast.error(t('staffList.bulk.failed', { count: failed.length, names: failed.join(', ') }))
    selection.clear()
  }

  const settle = (id: string, entry: StaffAttendanceEntryDto | null) =>
    setMarked((m) => {
      const next = new Map(m)
      if (entry) next.set(id, entry)
      else next.delete(id)
      return next
    })
  const toggle = (set: typeof setPending) => (id: string, on: boolean) =>
    set((p) => {
      const next = new Set(p)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const busy = toggle(setPending)
  const fail = toggle(setRefused)
  const clash = toggle(setClashed)

  /**
   * One tap records In at the current time (PUT replaces the day's entries, so the saved ones go up with it).
   * Offline it is kept on this device and sends when online (rule 5): the row stays Not marked until then.
   */
  const markIn = async (r: PersonRow) => {
    if (!schoolId || pending.has(r.id) || kept.has(r.id)) return
    const entry: StaffAttendanceEntryDto = { staffId: r.id, status: 'present', checkIn: clockIn(timeZone) }
    fail(r.id, false)
    clash(r.id, false)
    if (!connected) {
      keepMarkIn({ schoolId, date: today, entry }, r.name)
      return
    }
    const before = savedDay?.entries ?? []
    settle(r.id, entry)
    busy(r.id, true)
    try {
      const saved = await mark.mutateAsync({ date: today, entries: [...before.filter((e) => e.staffId !== r.id), entry], expectedVersion: savedDay?.version ?? 0 })
      showToast({
        message: t('staffDir.markedIn', { name: r.name, time: periodClockLabel(entry.checkIn!, i18n.language) }),
        // The day can't be put back to no entries at all (the PUT takes at least one), so the first mark of a day has no Undo.
        onUndo: before.length
          ? () => {
              settle(r.id, null)
              void mark.mutateAsync({ date: today, entries: before, expectedVersion: saved.version }).catch(() => {
                settle(r.id, entry)
                toast.error(t('staffDir.undoFailed', { name: r.name }))
              })
            }
          : undefined,
      })
    } catch (err) {
      settle(r.id, null)
      fail(r.id, true)
      // Someone else saved the day first: read it, so Try again adds to theirs.
      if (isAttendanceConflict(err)) {
        clash(r.id, true)
        void attendance.refetch()
      }
    } finally {
      busy(r.id, false)
    }
  }
  // Only once the day's register is read: the PUT replaces the whole day at its version.
  const canMark = leader && attendanceOn && attendance.isSuccess
  const markInCell = useCallback(
    (r: PersonRow, inRow?: boolean) =>
      placeOf(r) === 'unmarked' && !leaveToday(r, lines.get(r.id)) ? (
        <MarkInButton
          inRow={inRow}
          name={r.name}
          busy={pending.has(r.id)}
          kept={kept.get(r.id)}
          failed={refused.has(r.id) && (clashed.has(r.id) ? 'conflict' : true)}
          onPress={() => void markIn(r)}
          onRetry={kept.get(r.id)?.status === 'parked' ? () => void retrySave(kept.get(r.id)!.id) : undefined}
        />
      ) : null,
    // markIn reads the latest day through state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [placeOf, lines, connected, pending, refused, clashed, kept, savedDay, dayOff],
  )

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/staff', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const presets = useMemo<StaffPreset[]>(
    () => (leader ? [...(dayOff || dayUnknown ? [] : (['in'] as const)), ...(dayUnknown ? [] : (['leave'] as const)), ...(attendanceOn && !dayUnknown ? (['unmarked'] as const) : []), ...(admin ? ([CANT_SIGN_IN_PRESET] as const) : [])] : []),
    [leader, attendanceOn, admin, dayOff, dayUnknown],
  )
  /** The presets plus See all's everyone-who-isn't-in, which has no button of its own (rule 5b). */
  const filters = useMemo<StaffPreset[]>(() => (leader ? [...presets, ...(dayOff || dayUnknown ? [] : [NOT_IN_PRESET as StaffPreset])] : []), [leader, presets, dayOff, dayUnknown])
  const pressed = raw.show && filters.includes(raw.show as StaffPreset) ? (raw.show as StaffPreset) : undefined

  const sheet = useMemo(
    () =>
      staffSheet({
        t,
        leader,
        admin,
        attendanceOn,
        dayOff,
        dayUnknown,
        departments,
        keepDepartment: !!error,
        jobOf,
        wordOf,
        seenOf,
        activeOf,
        classesKnown: classroomsReady,
        giveOne: admin ? (r) => (r.login === 'none' && canGiveLogin(r.staff) ? () => setGiveLoginFor(r) : undefined) : undefined,
        loginable,
        onGiveLogins: (rows) => void giveLogins(rows),
        onMessage: (emails) => {
          window.location.href = mailto(emails)
        },
        preset: pressed,
        awayLine: (r) => {
          const a = awayOf(r)
          return words.line(a.away, a.back)
        },
        awayKind: (r) => words.kind(awayOf(r).away),
        backWords: (r) => {
          const b = awayOf(r).back
          return b ? words.back(b) : ''
        },
        coverOf,
        markIn: canMark ? markInCell : undefined,
      }),
    // giveLogins reads the selection through its ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, leader, admin, attendanceOn, dayUnknown, departments, error, jobOf, wordOf, seenOf, activeOf, classroomsReady, loginable, pressed, awayOf, words, coverOf, canMark, markInCell],
  )

  const url = useTableUrlState(raw as Record<string, unknown>, go, sheet)
  const preset = url.preset as StaffPreset | undefined
  const dept = url.filter('dept')
  const searched = useMemo(() => onStaff.filter((r) => matchesSearch(r, url.query.q, jobOf(r)) && (!dept || inDepartment(r, dept))), [onStaff, url.query.q, jobOf, dept])
  // A search narrows the rows, never the presets' counts: the design keeps the day's figures while it types.
  const listed = useMemo(() => presetCounts(dept ? onStaff.filter((r) => inDepartment(r, dept)) : onStaff, placeOf, filters), [onStaff, dept, placeOf, filters])
  // A list that could not be read still says how many there are, where the school's summary can.
  const figures = useStaffToday(schoolId, { canRead: leader && !!error })
  const summaryCantSignIn = useStaffCantSignIn(schoolId, leader && !!error)
  const held = useMemo(() => {
    if (!error) return undefined
    const [total, inNow, notIn, away] = [figures.onStaff, figures.in, figures.notIn, figures.away].map(figureValue)
    if (total === undefined) return undefined
    const known: Array<[string, number | undefined]> = [['', total], ['in', inNow], ['leave', away], ['unmarked', notIn !== undefined && away !== undefined ? notIn - away : undefined], [CANT_SIGN_IN_PRESET, summaryCantSignIn]]
    return Object.fromEntries(known.filter((e): e is [string, number] => e[1] !== undefined))
  }, [error, figures, summaryCantSignIn])
  const counts = held ?? listed
  const awayOrder = useCallback((rs: PersonRow[]) => byLeaveAsked(rs, (r) => leaveToday(r, lines.get(r.id)), leaves ?? []), [lines, leaves])
  const rows = useMemo(() => {
    if (!preset || !filters.includes(preset)) return searched
    const out = searched.filter((r) => inPreset(r, placeOf(r), preset))
    // Away lists people as the Today card does: in the order their leave was asked for.
    return preset === 'leave' ? awayOrder(out) : out
  }, [searched, preset, filters, placeOf, awayOrder])

  const selection = useListSelection({ pageIds: rows.map((r) => r.id), allIds: rows.map((r) => r.id), enabled: leader, resetKey: JSON.stringify(listQueryKey(url.query)) })
  const [view, keepView] = useTableView('people.staff', raw.view)

  const open = url.query.sel ? onStaff.find((r) => r.id === url.query.sel) : undefined
  const openProfile = (r: PersonRow) => void navigate({ to: '/staff/$staffId', params: { staffId: r.id }, search: {} })
  const closeOpen = () => {
    const id = url.query.sel
    url.select(undefined)
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus())
  }
  const addStaff = () => void navigate({ to: '/staff/new' })

  const empty = ready && onStaff.length === 0
  const state: ListStateKind | null = error ? 'error' : !ready ? 'loading' : empty ? 'empty' : rows.length === 0 ? 'filtered' : null
  // One filled button at a time: while the page asks for something (Try again, the empty state's Add staff), Add staff on top is quiet.
  const addKind = state === 'error' || state === 'empty' ? 'plain' : 'filled'
  const coverOn = useAcadFlag('peopleCover')
  // There is no staff import yet, so where the flag is on Import is drawn and does nothing.
  const importOn = useAcadFlag('peopleStaffImport') && canAddStaff
  // In the hand, Add staff and the search are the dock's job (DK-16); a desktop keeps Add staff in the head.
  const touch = useMediaQuery('(hover: none) and (pointer: coarse)')
  const inDock = phone || touch
  const presetName = (value: StaffPreset) =>
    value === NOT_IN_PRESET ? t('staffDir.count.notIn') : t(`staffDir.preset.${value === 'leave' ? 'away' : value === CANT_SIGN_IN_PRESET ? 'cantSignIn' : value}`)
  // On an iPad a card that asks (nobody yet, a failed read) keeps Add staff in the head, as drawn.
  const headAdds = !inDock || (!phone && addKind === 'plain')
  const [usedDockSearch, setUsedDockSearch] = useState(false)
  useDockPlace({
    shape: 'list',
    kind: 'Staff',
    searchLabel: empty ? undefined : t('staffDir.search'),
    asks: addKind === 'plain',
    // In the hand the list is searched from the dock (DK-13).
    find: empty
      ? undefined
      : {
          placeholder: t('staffDir.search'),
          value: url.query.q ?? '',
          onChange: (value) => {
            setUsedDockSearch(true)
            url.set({ q: value || undefined })
          },
          matches: ready ? rows.length : undefined,
          // Offered when the chosen preset hides every match, named by that preset.
          wider: preset ? { label: presetName(preset), onPress: () => url.setPreset(undefined) } : undefined,
        },
    jobs: canAddStaff && (phone || !headAdds) ? { [t('staffList.add')]: { onPress: addStaff, icon: UserPlus, enabled: connected } } : {},
  })
  // A search that came with the address keeps the page as drawn; one typed in the dock brings its matches up.
  const typed = inDock && usedDockSearch ? url.query.q : undefined
  useEffect(() => {
    if (typed) document.querySelector('[data-table-beside]')?.scrollIntoView?.({ block: 'start' })
  }, [typed])
  usePageActions(
    !inDock && canAddStaff && leader
      ? [
          ...(importOn ? [{ label: t('staffList.import'), short: t('staffList.import'), kind: 'plain' as const, icon: Download, enabled: connected, onPress: () => {} }] : []),
          { label: t('staffList.add'), short: t('staffList.phone.add'), kind: addKind, icon: UserPlus, enabled: connected, onPress: addStaff },
        ]
      : null,
  )

  if (!schoolId) return null

  const q = url.query.q
  const emptyCard = (
    <EmptyState
      icon={<Users />}
      title={t('staffDir.empty.title')}
      description={t(!canAddStaff ? 'staffDir.empty.bodyReadOnly' : importOn ? 'staffDir.empty.bodyImport' : 'staffDir.empty.body')}
      action={
        canAddStaff ? (
          <span className="flex flex-wrap justify-center gap-2">
            <Button variant="filled" size={inDock ? 'lg' : 'md'} className="[&_svg]:size-5" disabled={!connected} onClick={addStaff}>
              <UserPlus aria-hidden="true" />
              {t('staffList.add')}
            </Button>
            {importOn && (
              <Button variant="plain" size={inDock ? 'lg' : 'md'} className="[&_svg]:size-5" disabled={!connected}>
                <Download aria-hidden="true" />
                {t('staffDir.empty.import')}
              </Button>
            )}
          </span>
        ) : undefined
      }
    />
  )
  const stateView =
    state === 'error' ? (
      <ErrorState title={t('staffList.error')} onRetry={refetch} />
    ) : state === 'filtered' ? (
      <p aria-live="polite" className="m-0 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-sm leading-5.5 text-[rgb(var(--text-secondary))]">
        {q ? (
          <>
            {t('staffDir.filtered.match', { q })}
            <LineLink onPress={() => url.set({ q: undefined })}>
              {t('staffDir.filtered.clear')}
            </LineLink>
            .
          </>
        ) : (
          <>
            {t('staffDir.filtered.none')}
            <LineLink onPress={url.clear}>
              {t('staffDir.filtered.showAll')}
            </LineLink>
          </>
        )}
      </p>
    ) : undefined

  // A state the design does not draw: while a search is typed in the dock the Today card steps aside,
  // so the matches sit at the top, above the dock's search panel and the keyboard.
  const searching = !!typed
  const figuresAt = attendance.dataUpdatedAt || asOf
  const card =
    // Not before the day's marks are read: everyone would pass for not marked.
    leader && !dayUnknown && !(attendanceOn && attendance.isPending) && ready && !error && !empty && !preset && !searching ? (
      dayOff ? (
        <section aria-label={t('staffDir.card.label')} data-today-card="day-off" className="rounded-2xl md:-mt-2 bg-[rgb(var(--background-secondary))] px-4.5 py-3">
          <p className="m-0 text-phone-subhead font-medium leading-5 text-[rgb(var(--text-secondary))]">{t('staffDir.card.noSchool')}</p>
        </section>
      ) : (
      <TodayCard
        counts={dayCounts(onStaff, placeOf)}
        rows={todayRows(onStaff, placeOf, awayOf, awayOrder)}
        startsAt={startsWords}
        asOf={!connected && figuresAt ? formatSchoolTime(new Date(figuresAt), { timeZone, language: i18n.language }) : undefined}
        coverOf={coverOf}
        findCover={coverOn}
        countNotIn={countNotIn}
        // A step of its own in history, so Back returns to All.
        onSeeAll={() => void navigate({ to: '/staff', search: ((prev: Record<string, unknown>) => ({ ...prev, show: countNotIn ? NOT_IN_PRESET : 'leave' })) as never })}
      />
      )
    ) : null
  // With no rows to head (a failed read, no match) the frame keeps Department and the presets in the open on a phone.
  const openBar = phone && (state === 'error' || state === 'filtered')
  const deptFilter = sheet.filters?.find((f) => f.key === 'dept')
  const top = (
    <>
      <OfflineFresh asOf={asOf} note={t('staffDir.offlineKept')} className={phone ? 'm-0 -mb-2' : '-mb-1'} />
      {card}
      {openBar && (
        <div className="-mx-4 mt-2 flex items-center gap-4 overflow-x-auto px-4 [scrollbar-width:none]">
          {deptFilter && <FilterPill filter={deptFilter} value={dept} onChange={(v) => url.setFilter('dept', v)} />}
          {sheet.presets && (
            <PresetRow
              label={t('staffList.title')}
              value={url.preset ?? ''}
              onChange={(v) => url.setPreset(v || undefined)}
              items={[
                { value: '', label: sheet.presets.all, count: ready || held ? counts[''] : undefined },
                ...[...sheet.presets.choices, ...(sheet.presets.alert ? [sheet.presets.alert] : [])].map((c) => ({ ...c, count: ready || held ? counts[c.value] : undefined })),
              ]}
              className="mx-0 flex-none overflow-visible px-0"
            />
          )}
        </div>
      )}
      {leaveMissing && leader && !error && <InlineAlert variant="info">{t('staffList.leaveMissing')}</InlineAlert>}
      {truncated && <InlineAlert variant="warning">{t('staffList.truncated')}</InlineAlert>}
    </>
  )
  // The frame says what a chosen preset is showing, with the way back to everyone.
  const lineKey = preset === 'in' ? 'in' : preset === 'leave' ? 'away' : preset === 'unmarked' ? 'unmarked' : preset === CANT_SIGN_IN_PRESET ? 'cantSignIn' : preset === NOT_IN_PRESET ? 'notIn' : null
  const line =
    lineKey && !state ? (
      <>
        {t(`staffDir.line.${lineKey}`, { count: rows.length, n: n(rows.length), of: n(counts[''] ?? onStaff.length) })}
        {lineKey === 'unmarked' && startsWords && ` ${t('staffDir.line.starts', { time: startsWords })}`}
        {' · '}
        <LineLink onPress={() => url.setPreset(undefined)}>
          {t('staffDir.line.showAll')}
        </LineLink>
      </>
    ) : undefined
  const total = held?.[''] ?? onStaff.length
  const people = ready || held ? t('staffDir.people', { count: total, n: n(total) }) : undefined
  const table = (
    <TableBeside
      kind="quick"
      className={cn('scroll-mt-14', phone && card && '-mt-1', openBar && '[&_[data-table-toolbar]]:hidden')}
      side={
        open && !phone ? (
          <div className={cn(line && 'pt-6.5')}>
          <StaffQuickLook
            key={open.id}
            row={open}
            today={today}
            leader={leader ? { word: dayOff || dayUnknown ? undefined : wordOf(open), seen: seenOf(open), markIn: canMark ? markInCell(open) : undefined, ...(preset === 'leave' && placeOf(open) === 'away' && { away: words.line(awayOf(open).away, awayOf(open).back), cover: coverOf(open) }) } : undefined}
            active={leader ? undefined : activeOf(open)}
            classesKnown={classroomsReady}
            onClose={closeOpen}
            onOpen={() => openProfile(open)}
            onRecordLeave={canDecideLeave && leader ? () => void navigate({ to: '/leave', search: { rec: true, who: open.id } }) : undefined}
            offline={!connected}
          />
          </div>
        ) : undefined
      }
    >
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={leader && (ready || held) ? counts : undefined}
        total={total}
        selection={leader ? selection : undefined}
        openId={open?.id}
        onOpen={(r) => (!r ? closeOpen() : phone ? push({ to: '/staff/$staffId', params: { staffId: r.id }, search: {} }).onPress() : url.toggle(r.id))}
        view={view}
        onView={(v) => {
          keepView(v)
          go({ view: undefined })
        }}
        onRetry={() => void refetch()}
        state={state}
        stateView={stateView}
        note={line}
        foot={!phone && rows.length >= ROWS_DRAWN_FROM ? t('staffDir.rowsAsYouScroll', { count: rows.length, n: n(rows.length) }) : undefined}
      />
    </TableBeside>
  )
  const giveDialog = giveLoginFor && <GiveLoginDialog staff={giveLoginFor.staff} row={giveLoginFor} onClose={() => setGiveLoginFor(null)} />

  if (phone) {
    return (
      // The shell's page is already this colour.
      <MobilePageFrame
        title={t('staffList.title')}
        chrome="root"
        className="bg-transparent"
      >
        {people && <p className="-mt-3 -mb-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{people}</p>}
        {empty ? emptyCard : (
          <>
            {top}
            {table}
          </>
        )}
        {giveDialog}
      </MobilePageFrame>
    )
  }

  return (
    <div className="flex flex-col gap-4 px-8 pb-24 touch:px-6">
      <PageHero
        variant="page"
        title={t('staffList.title')}
        description={people}
        descriptionBelow
        menu={
          canAddStaff && (headAdds || importOn) && (
            <PageActions
              primary={
                <>
                  {importOn && <TileButton icon={<Download />} disabled={!connected}>{t('staffList.import')}</TileButton>}
                  {headAdds && <TileButton solid={addKind === 'filled'} tinted={addKind === 'plain'} icon={<UserPlus />} onClick={addStaff} disabled={!connected}>{t('staffList.add')}</TileButton>}
                </>
              }
            />
          )
        }
      />
      {empty ? emptyCard : (
        <>
          {top}
          {table}
        </>
      )}
      {giveDialog}
    </div>
  )
}
