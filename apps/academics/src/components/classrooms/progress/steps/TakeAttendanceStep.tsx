/**
 * Take attendance — a Progress page step (?mode=attendance&date=), its own
 * task screen on every width (P-5 boards 2–5): "{day} · N students" above
 * "{classroom} attendance", everyone starts present, and one row per student
 * with Present, Absent and Late as a real radio group; Excused, Remote and a
 * note sit behind the row's ⋯ (R4-1). A saved day reads as status pills
 * until Change. Search shows only above 30 students. A past day corrects
 * the roll; a day the school calendar marks as not a school day reads only.
 * Rows another classroom has already marked as attending (daily presence)
 * take only Late or Excused. Unmarking a saved row clears its mark on the
 * server, after a confirm. A closed classroom's register reads only.
 *
 * Phones get their own screen (steps/attendance/PhoneRollCall) with the
 * same marks and states.
 */
import { addIsoDays, formatSchoolDate, formatSchoolTime } from '@edforge/date-utils'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, ArrowLeft, CalendarOff, ChevronLeft, ChevronRight, Info, Lock, PenLine } from 'lucide-react'
import { Button, ConfirmSheet, DateInput, MoreMenu, SearchBar, StickySaveBar, cn, useHigToast, useIsPhone, Avatar, Skeleton } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { ROLL_VISIBLE } from '../../../attendance/attendanceStatus'
import { longDate } from '../../../../lib/school-date'
import { classroomTitle } from '../../../../lib/classroom-title'
import { LOCK_ALLOWED, filterRoll, needsReason, rollRefusalText, sortRoll, type RollEntry, type RollStatus } from '../../../../lib/progress-steps'
import { useRollCall, type RollCall, type RollCallStudent, type RollLock } from './attendance/useRollCall'
import { PhoneRollCall } from './attendance/PhoneRollCall'
import { AbsenceReasonsSheet } from './attendance/AbsenceReasonsSheet'
import { ClearSheet } from './attendance/ClearSheet'
import { ConflictNotice } from './attendance/ConflictNotice'
import { RollMoreMenu, RollPill } from './attendance/RollMore'
import { ROLL_SEARCH_ABOVE, rollSummary } from './attendance/roll-more'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** On the row; Excused and Remote are behind ⋯ but keep their keys (E, R). */
const ENTRY: RollStatus[] = [...ROLL_VISIBLE]
const KEY: Record<string, RollStatus> = { p: 'present', a: 'absent', l: 'late', t: 'late', e: 'excused', r: 'remote' }
const ON: Record<RollStatus, string> = {
  present: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
  absent: 'bg-[rgb(var(--state-danger-fg))] text-[rgb(var(--background-secondary))]',
  late: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  excused: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  remote: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  half_day: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  early_departure: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
}

export interface TakeAttendanceStepProps {
  section: SectionResponseDto
  schoolId: string
  day: string
  today: string
  calendar: string
  canTake: boolean
  /** A closed classroom (acadSectionClosedLock on): the register reads only. */
  closed?: boolean
  onBack: () => void
  onDay: (day: string) => void
  t: Translate
  /** Leave asked for or approved that day, said beside the mark; it never changes one. */
  leaveOf?: (studentId: string) => string | undefined
}

export function TakeAttendanceStep(props: TakeAttendanceStepProps) {
  const { section, schoolId, day, today, canTake, closed = false, t } = props
  const isPhone = useIsPhone()
  // Everyone starts present on every width (P-5): one tap per exception.
  const roll = useRollCall({ section, schoolId, day, today, canTake, closed, defaultPresent: true, t })
  const Page = isPhone ? PhoneRollCall : DesktopRollCall
  return <Page {...props} closed={closed} roll={roll} />
}

function DesktopRollCall({ section, day, today, calendar, canTake, closed, onBack, onDay, t, roll, leaveOf }: TakeAttendanceStepProps & { closed: boolean; roll: RollCall }) {
  const { students, entries, locked, lockedIds, readOnly, correcting, holiday, holidayReason, changedIds, lostIds, dirty, conflicts, counts, offline } = roll
  const { formatNumber, i18n } = useAcademicsI18n()
  const language = i18n.language
  const toast = useHigToast()
  const [query, setQuery] = useState('')
  const [changing, setChanging] = useState(false)
  const [leaving, setLeaving] = useState<null | { to: 'back' } | { to: 'day'; day: string }>(null)
  const listRef = useRef<HTMLDivElement>(null)

  // The roll's own order (roll, then name), as on the phone.
  const sorted = useMemo(() => sortRoll(students, entries, 'roll'), [students, entries])
  const searchable = students.length > ROLL_SEARCH_ABOVE
  const shown = useMemo(() => (searchable ? filterRoll(sorted, entries, { search: query }) : sorted), [searchable, sorted, entries, query])
  // The large group board (P-5 board 5, S11-04): two balanced columns filled top-down by roll
  // (1…⌈n/2⌉ on the left), so the eye runs down one column, then the next. Search narrows both;
  // the counts stay whole-class and a hidden row keeps its mark.
  const columns = useMemo(() => {
    const half = Math.ceil(shown.length / 2)
    return shown.length > 1 ? [shown.slice(0, half), shown.slice(half)] : [shown]
  }, [shown])
  const firstNeedsReason = roll.needReasonIds[0]
  const n = (value: number) => formatNumber(value)
  const summary = rollSummary(counts, t, n)

  // Saved (P-5 board 4): every student is on file, nothing changed, and the last save did not fail.
  const saved = !readOnly && !roll.loading && students.length > 0 && roll.server.size >= students.length && !dirty && !changing && offline.saveStatus !== 'error' && offline.saveStatus !== 'unanswered'
  const lastStatus = useRef(offline.saveStatus)
  useEffect(() => {
    if (lastStatus.current === 'saving' && offline.saveStatus === 'saved') setChanging(false)
    lastStatus.current = offline.saveStatus
  }, [offline.saveStatus])

  const focusRow = (index: number) => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-roll-row]')
    if (!rows || rows.length === 0) return
    const row = rows[Math.max(0, Math.min(rows.length - 1, index))]
    ;(row.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]') ?? row.querySelector<HTMLElement>('[role="radio"]'))?.focus()
  }

  const onRowKey = (e: KeyboardEvent<HTMLDivElement>, index: number, id: string) => {
    if ((e.target as HTMLElement).closest('[data-roll-detail]')) return
    const k = e.key.toLowerCase()
    if (KEY[k] && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault()
      roll.choose(id, KEY[k])
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      focusRow(index + (e.key === 'ArrowDown' ? 1 : -1))
      return
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      const allowed = locked.has(id) ? ENTRY.filter((s) => LOCK_ALLOWED.includes(s)) : ENTRY
      const cur = entries[id]?.status ?? null
      const at = cur ? allowed.indexOf(cur) : -1
      const right = e.key === 'ArrowRight'
      const next = at < 0 ? allowed[right ? 0 : allowed.length - 1] : allowed[(at + (right ? 1 : -1) + allowed.length) % allowed.length]
      roll.choose(id, next)
      requestAnimationFrame(() => focusRow(index))
    }
  }

  // The reasons sheet: opened from a row's chip, or by Save when an excuse has none yet.
  const [askIds, setAskIds] = useState<string[] | null>(null)
  const [askedMine, setAskedMine] = useState(false)
  const [fromRow, setFromRow] = useState(false)
  const save = (keepMine = false) => {
    setAskedMine(keepMine)
    if (roll.requestSave(keepMine) !== 'needsReason') return
    setFromRow(false)
    setAskIds(roll.needReasonIds)
  }

  const go = (target: { to: 'back' } | { to: 'day'; day: string }) => {
    if (lostIds.length > 0 && offline.saveStatus !== 'saving') {
      setLeaving(target)
      return
    }
    if (target.to === 'back') onBack()
    else onDay(target.day)
  }

  const markAll = (statusTo: RollStatus | null, message: string) => {
    if (!roll.complete) return
    const before = roll.bulkSet(roll.ids, statusTo)
    setChanging(true)
    toast({ message, onUndo: () => roll.restore(before) })
  }

  const name = classroomTitle(section)
  const title = correcting ? t('classrooms.progress.roll.correctTitle', { date: longDate(day, calendar) }) : t('classrooms.progress.roll.titleOf', { name })
  const eyebrow = [formatSchoolDate(day, 'weekday', { calendar, language }), ...(students.length > 0 ? [t('p5.classroom.students', { count: students.length, value: n(students.length) })] : [])].join(' · ')
  // A past day already on file is corrected; a day never taken is simply taken.
  const saveLabel = correcting && roll.server.size > 0 && changedIds.length > 0
    ? t('classrooms.progress.roll.saveCorrections', { count: changedIds.length })
    : t('classrooms.progress.roll.save')
  const lockedShown = shown.filter((s) => locked.has(s.studentId))
  const saveState = offline.refusal ? { text: rollRefusalText(offline.refusal, t), tone: 'danger' as const } : saveStateOf(offline.saveStatus, offline.isOnline, dirty, roll.server.size > 0, t)
  const savedAt = offline.savedAt ? t('attendance.phone.state.savedAt', { time: formatSchoolTime(new Date(offline.savedAt), { language }) }) : t('attendance.phone.state.saved')

  return (
    <div className="flex flex-col gap-4">
      <div>
        <button type="button" onClick={() => go({ to: 'back' })} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {name}
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="m-0 text-sm font-medium text-[rgb(var(--text-secondary))]">{eyebrow}</p>
          <h1 className="m-0 text-2xl font-bold text-[rgb(var(--text-primary))]">{title}</h1>
        </div>
        <div className="flex items-center gap-1.5" role="group" aria-label={t('classrooms.progress.roll.dayLabel')}>
          <Button variant="ghost" size="sm" aria-label={t('classrooms.progress.roll.previousDay')} onClick={() => go({ to: 'day', day: addIsoDays(day, -1) })}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <DateInput compact label={t('classrooms.progress.roll.day')} value={day} max={today} today={today} calendarSystem={calendar} onChange={(d) => d && d <= today && go({ to: 'day', day: d })} className="w-56" />
          <Button variant="ghost" size="sm" aria-label={t('classrooms.progress.roll.nextDay')} disabled={day >= today} onClick={() => go({ to: 'day', day: addIsoDays(day, 1) })}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          {day !== today && (
            <Button variant="outline" size="sm" onClick={() => go({ to: 'day', day: today })}>{t('classrooms.progress.roll.today')}</Button>
          )}
          {!readOnly && !saved && !roll.failed && !roll.loading && (
            <MoreMenu
              label={t('attendance.phone.more.label')}
              items={[
                { label: t('attendance.phone.more.allPresent'), onSelect: () => markAll('present', t('attendance.phone.more.allPresentDone')) },
                { label: t('attendance.phone.more.clearAll'), danger: true, onSelect: () => markAll(null, t('attendance.phone.more.clearedAll')) },
              ]}
            />
          )}
        </div>
      </div>

      {saved ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span role="status" className="font-semibold text-[rgb(var(--text-primary))]">{savedAt}</span>
          <span className="tabular-nums text-[rgb(var(--text-secondary))]">· {summary}</span>
          <span className="flex-1" />
          <Button variant="ghost" size="sm" aria-label={t('p5.roll.changeLabel')} onClick={() => setChanging(true)}>
            <PenLine className="h-4 w-4" aria-hidden="true" />
            {t('p5.roll.change')}
          </Button>
        </div>
      ) : (
        !readOnly && students.length > 0 && (
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
            {offline.saveStatus === 'unanswered' ? (
              <span role="alert" className="font-semibold text-[rgb(var(--state-warning-fg))]">{t('classrooms.progress.roll.state.unanswered')}</span>
            ) : offline.saveStatus === 'error' ? (
              <span role="alert" className="font-semibold text-[rgb(var(--state-danger-fg))]">{t('classrooms.progress.roll.state.failed')}</span>
            ) : roll.server.size > 0 ? (
              t('attendance.phone.hint.saved')
            ) : day < today ? (
              <span className="font-medium text-[rgb(var(--state-warning-fg))]">{t('p5.roll.pastUnrecorded')}</span>
            ) : (
              <>
                <b className="font-semibold text-[rgb(var(--text-primary))]">{t('p5.roll.hint.lead')}</b> {t('p5.roll.hint.rest')}
              </>
            )}
            <span className="ms-2 hidden text-xs text-[rgb(var(--text-tertiary))] lg:inline">{t('p5.roll.keys')}</span>
          </p>
        )
      )}

      {holiday && (
        <div className="flex items-start gap-3 rounded-xl bg-[rgb(var(--tint-soft))] px-4 py-3 text-sm text-[rgb(var(--tint-ink))]">
          <CalendarOff className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          <span><b className="font-semibold">{t('classrooms.progress.roll.holidayTitle')}</b> {holidayReason || t('classrooms.progress.roll.holidayBody')}</span>
        </div>
      )}
      {(closed || !canTake) && !holiday && (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
          {closed ? t('classrooms.progress.roll.closedReadOnly') : t('classrooms.progress.roll.readOnly')}
        </p>
      )}
      {lockedShown.length > 0 && !readOnly && !saved && (
        <div className="flex items-start gap-3 rounded-xl bg-[rgb(var(--state-info-bg))] px-4 py-3 text-sm text-[rgb(var(--state-info-fg))]">
          <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          <span>
            {lockedShown.length === 1
              ? t('classrooms.progress.roll.lockOne', { name: lockedShown[0].name, where: locked.get(lockedShown[0].studentId)?.where || t('classrooms.progress.roll.anotherClassroom') })
              : t('classrooms.progress.roll.lockMany', { count: lockedShown.length })}
          </span>
        </div>
      )}
      {conflicts.length > 0 && (
        <div className="flex flex-wrap items-start gap-3 rounded-xl bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          <ConflictNotice roll={roll} onSaveMine={() => save(true)} t={t} />
        </div>
      )}

      {searchable && (
        <SearchBar value={query} onChange={setQuery} placeholder={t('p5.roll.search', { value: n(students.length) })} debounceMs={0} minChars={1} className="max-w-sm" />
      )}

      {roll.loading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
        </div>
      ) : roll.failed ? (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">
          <p className="m-0">{t('classrooms.progress.roll.unavailable')}</p>
          <Button variant="secondary" size="sm" onClick={roll.retry}>{t('error.retry')}</Button>
        </div>
      ) : students.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.noStudents')}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('p5.roll.noMatch')}</p>
      ) : (
        <div ref={listRef} className={cn('grid items-start gap-3', columns.length > 1 && 'grid-cols-[repeat(auto-fit,minmax(min(100%,30rem),1fr))]')}>
          {columns.map((column, c) => (
            <div key={c} data-roll-column className="overflow-hidden rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
              {column.map((s) => {
                const index = c === 0 ? column.indexOf(s) : columns[0].length + column.indexOf(s)
                return (
                  <RollRow
                    key={s.studentId}
                    student={s}
                    leave={leaveOf?.(s.studentId)}
                    entry={entries[s.studentId]}
                    lock={locked.get(s.studentId) ?? null}
                    locked={lockedIds.has(s.studentId)}
                    changed={correcting && roll.server.size > 0 && changedIds.includes(s.studentId)}
                    saved={saved}
                    readOnly={readOnly}
                    onChoose={(status) => roll.choose(s.studentId, status)}
                    onAskReason={() => { setFromRow(true); setAskIds([s.studentId]) }}
                    onNote={(note) => roll.update(s.studentId, (e) => ({ ...e, note }))}
                    onKeyDown={(e) => onRowKey(e, index, s.studentId)}
                    t={t}
                  />
                )
              })}
            </div>
          ))}
        </div>
      )}

      {!saved && (
        // The system's save bar (W3-H, S11-05): counts and state, then Save.
        <StickySaveBar
          className="[&>div:first-child]:flex-col [&>div:first-child]:items-start [&>div:last-child]:flex-none"
          summary={<span className="tabular-nums">{summary}</span>}
          status={saveState?.text}
          statusTone={saveState?.tone}
          secondary={firstNeedsReason && !readOnly ? { label: t('classrooms.progress.roll.needReasonCount', { count: counts.needReason }), onPress: () => { setFromRow(false); setAskIds(roll.needReasonIds) } } : undefined}
          primary={{
            label: saveLabel,
            onPress: () => save(),
            disabled: readOnly || !dirty || conflicts.length > 0 || !roll.rulesReady || !roll.complete || offline.saveStatus === 'saving',
            busy: offline.saveStatus === 'saving',
            busyLabel: t('classrooms.progress.roll.state.saving'),
          }}
        />
      )}

      <AbsenceReasonsSheet
        ids={askIds}
        onClose={() => setAskIds(null)}
        roll={roll}
        summary={summary}
        saveLabel={saveLabel}
        doneLabel={fromRow ? t('attendance.phone.student.done') : undefined}
        conflict={conflicts.length > 0 && !askedMine ? <ConflictNotice roll={roll} onSaveMine={() => setAskedMine(true)} t={t} /> : null}
        onSave={() => {
          setAskIds(null)
          roll.requestSave(askedMine)
        }}
        t={t}
      />

      <ConfirmSheet
        open={!!leaving}
        title={t('classrooms.progress.roll.leaveTitle')}
        body={t('classrooms.progress.roll.leaveBody', { count: lostIds.length })}
        confirmLabel={t('classrooms.progress.roll.leave')}
        cancelLabel={t('classrooms.progress.roll.stay')}
        tone="danger"
        onCancel={() => setLeaving(null)}
        onConfirm={() => {
          const target = leaving
          setLeaving(null)
          if (target?.to === 'back') onBack()
          else if (target?.to === 'day') onDay(target.day)
        }}
      />
      <ClearSheet roll={roll} day={day} calendar={calendar} t={t} />
    </div>
  )
}

/** What the save bar says: offline, saving, failed, not saved yet (kept on this device), or saved. */
function saveStateOf(status: string, online: boolean, dirty: boolean, taken: boolean, t: Translate): { text: string; tone: 'neutral' | 'warning' | 'success' | 'danger' } | null {
  if (!online || status === 'offline') return { text: t('classrooms.progress.roll.offline'), tone: 'warning' }
  if (status === 'saving') return { text: t('classrooms.progress.roll.state.saving'), tone: 'neutral' }
  if (status === 'unanswered') return { text: t('classrooms.progress.roll.state.unanswered'), tone: 'warning' }
  if (status === 'error') return { text: t('classrooms.progress.roll.state.failed'), tone: 'danger' }
  if (dirty) return { text: t(taken ? 'p5.roll.state.notSavedChange' : 'p5.roll.state.notSaved'), tone: 'neutral' }
  if (status === 'saved') return { text: t('classrooms.progress.roll.state.saved'), tone: 'success' }
  return null
}

function RollRow({
  student,
  leave,
  entry,
  lock,
  locked,
  changed,
  saved,
  readOnly,
  onChoose,
  onAskReason,
  onNote,
  onKeyDown,
  t,
}: {
  student: RollCallStudent
  leave: string | undefined
  entry: RollEntry
  lock: RollLock | null
  locked: boolean
  changed: boolean
  saved: boolean
  readOnly: boolean
  onChoose: (s: RollStatus | null) => void
  onAskReason: () => void
  onNote: (n: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void
  t: Translate
}) {
  const asksReason = entry.status === 'absent' || entry.status === 'excused'
  const missingReason = needsReason(entry)
  const who = student.roll ? t('attendance.phone.roll', { roll: student.roll }) : student.number
  const reasonText = entry.reason ? t(`classrooms.progress.roll.reason.${entry.reason}`) : ''
  return (
    <div
      data-roll-row
      onKeyDown={saved ? undefined : onKeyDown}
      className="flex items-center gap-2 border-t border-[rgb(var(--border-secondary))] px-3 py-2 first:border-t-0 lg:gap-3"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2.5">
        <Avatar personKind="student" personId={student.studentId} name={student.name} size="xs" />
        <span className="flex min-w-0 flex-col">
          <span className="break-words font-semibold text-[rgb(var(--text-primary))]">{student.name}</span>
          <span className="flex h-6 min-w-0 items-center gap-x-1.5 whitespace-nowrap text-xs text-[rgb(var(--text-tertiary))]">
            <span className="truncate">{[who, ...(saved && reasonText ? [reasonText] : [])].join(' · ')}</span>
            {leave && <span className="flex-none font-medium text-[rgb(var(--text-secondary))]">{leave}</span>}
            {asksReason && !saved && (
              // Never a box in the row: a row that grows puts the next tap on another child.
              <span data-roll-detail className="inline-flex min-w-0">
                <button
                  type="button"
                  onClick={onAskReason}
                  disabled={readOnly}
                  aria-label={t('classrooms.progress.roll.reasonFor', { name: student.name })}
                  className={cn(
                    'relative inline-flex h-6 min-w-0 items-center rounded-full px-2 text-xs font-semibold after:absolute after:inset-x-0 after:-inset-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                    missingReason ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
                  )}
                >
                  <span className="truncate">{reasonText || t(missingReason ? 'classrooms.progress.roll.needsReason' : 'classrooms.progress.roll.chooseReason')}</span>
                </button>
              </span>
            )}
            {lock && (
              <span className="inline-flex h-6 min-w-0 items-center gap-1 rounded-full bg-[rgb(var(--state-info-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-info-fg))]" title={t('classrooms.progress.roll.lockTitle', { where: lock.where })}>
                <Info className="h-3 w-3 flex-none" aria-hidden="true" /><span className="truncate">{t('classrooms.progress.roll.locked')}</span>
              </span>
            )}
            {changed && <span className="inline-flex h-6 flex-none items-center rounded-full bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('classrooms.progress.roll.changed')}</span>}
          </span>
        </span>
      </span>
      {saved ? (
        <RollPill status={entry.status} t={t} />
      ) : (
        <>
          <div role="radiogroup" aria-label={t('classrooms.progress.roll.rowLabel', { name: student.name })} className="flex gap-1">
            {ENTRY.map((s) => {
              const on = entry.status === s
              const blocked = readOnly || (locked && !LOCK_ALLOWED.includes(s))
              return (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={t(`attendance.status.${s}.label`)}
                  tabIndex={on || (!entry.status && s === 'present') ? 0 : -1}
                  disabled={blocked && !on}
                  onClick={() => onChoose(on ? null : s)}
                  className={cn(
                    'grid h-11 w-11 place-items-center rounded-lg text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-not-allowed disabled:opacity-35',
                    on ? ON[s] : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
                  )}
                >
                  {t(`attendance.status.${s}.short`)}
                </button>
              )
            })}
          </div>
          <RollMoreMenu name={student.name} roll={student.roll} entry={entry} locked={locked} readOnly={readOnly} onChoose={onChoose} onNote={onNote} t={t} />
        </>
      )}
    </div>
  )
}
