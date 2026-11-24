/**
 * Take attendance — a Progress page step (?mode=attendance&date=). One row
 * per student with Present, Absent, Tardy, Excused and Remote as a real radio
 * group. Today takes the roll; a past day corrects it; a day the school
 * calendar marks as not a school day reads only. Rows another classroom has
 * already marked as attending (daily presence) take only Tardy or Excused.
 * Unmarking a saved row clears its mark on the server, after a confirm. A
 * closed classroom's register reads only.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, ArrowLeft, CalendarOff, ChevronLeft, ChevronRight, LayoutGrid, List, Lock, Search, WifiOff } from 'lucide-react'
import { Button, DateInput, Input, Select, cn } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { UserAvatar } from '../../../common/UserAvatar'
import { useSectionRoster } from '../../../../hooks/useSections'
import { useAttendancePolicy, useCalendarDate, usePresenceLocks } from '../../../../hooks/useAttendance'
import { useClearSectionAttendance, useRecordBulkSectionAttendance, useSectionAttendanceRecords } from '../../../../hooks/useSectionAttendance'
import { useOfflineAttendance } from '../../../../hooks/useOfflineAttendance'
import { EXCUSE_TYPES } from '../../../attendance/roster/excuseTypes'
import { clearMarkRefusal } from '../../../../lib/grade-refusals'
import { longDate } from '../../../../lib/school-date'
import { addDays } from '../../../../lib/progress'
import {
  LOCK_ALLOWED,
  applyBulk,
  changedRecords,
  clearedOnServer,
  emptyEntry,
  entryChanged,
  entryFromServer,
  filterRoll,
  needsReason,
  rollConflicts,
  rollCounts,
  setStatus,
  sortRoll,
  type RollChip,
  type RollEntry,
  type RollServerRecord,
  type RollSort,
  type RollStatus,
  type RollStudent,
} from '../../../../lib/progress-steps'
import { ConfirmationDialog } from '../../../common/ConfirmationDialog'

type Translate = (key: string, values?: Record<string, unknown>) => string

const ENTRY: RollStatus[] = ['present', 'absent', 'late', 'excused', 'remote']
const KEY: Record<string, RollStatus> = { p: 'present', a: 'absent', t: 'late', e: 'excused', r: 'remote' }
const LETTER: Record<RollStatus, string> = { present: 'P', absent: 'A', late: 'T', excused: 'E', remote: 'R', half_day: 'H', early_departure: 'H' }
const ON: Record<RollStatus, string> = {
  present: 'bg-[rgb(var(--crayon-teal))] text-[rgb(var(--text-on-accent))]',
  absent: 'bg-[rgb(var(--crayon-red-ink))] text-[rgb(var(--text-on-accent))]',
  late: 'bg-[rgb(var(--crayon-gold-ink))] text-[rgb(var(--text-on-accent))]',
  excused: 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--text-on-accent))]',
  remote: 'bg-[rgb(var(--crayon-violet-ink))] text-[rgb(var(--text-on-accent))]',
  half_day: 'bg-[rgb(var(--crayon-gold-ink))] text-[rgb(var(--text-on-accent))]',
  early_departure: 'bg-[rgb(var(--crayon-gold-ink))] text-[rgb(var(--text-on-accent))]',
}

interface Lock {
  status: string
  where: string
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
}

export function TakeAttendanceStep({ section, schoolId, day, today, calendar, canTake, closed = false, onBack, onDay, t }: TakeAttendanceStepProps) {
  const sectionId = section.sectionId
  const roster = useSectionRoster({ sectionId, schoolId, enabled: !!schoolId })
  const records = useSectionAttendanceRecords({ sectionId, schoolId, date: day, enabled: !!schoolId })
  const calendarDay = useCalendarDate({ schoolId, date: day, enabled: !!schoolId })
  const policy = useAttendancePolicy(schoolId)
  const daily = policy.data?.effectiveMode === 'daily_presence'
  const locksQuery = usePresenceLocks(daily ? schoolId : undefined, daily ? day : undefined)
  const bulk = useRecordBulkSectionAttendance()
  const clear = useClearSectionAttendance()

  const holiday = calendarDay.data != null && !calendarDay.data.isInstructionalDay
  const holidayReason = calendarDay.data?.calendarEvents?.[0]?.description ?? ''
  const correcting = !holiday && day < today
  const readOnly = holiday || !canTake || closed

  const students = useMemo<RollStudent[]>(
    () => (roster.data?.students ?? []).map((s) => ({ studentId: s.studentId, name: s.studentName?.trim() || s.studentNumber || s.studentId, number: s.studentNumber ?? '' })),
    [roster.data],
  )
  const ids = useMemo(() => students.map((s) => s.studentId), [students])
  const server = useMemo(() => new Map<string, RollServerRecord>((records.data ?? []).map((r) => [r.studentId, r])), [records.data])
  const locked = useMemo(() => {
    const map = new Map<string, Lock>()
    for (const l of locksQuery.data?.locks ?? []) {
      if (l.lockedBySectionId !== sectionId) map.set(l.studentId, { status: l.status, where: l.lockedBySectionName ?? '' })
    }
    return map
  }, [locksQuery.data, sectionId])
  const lockedIds = useMemo(() => new Set(locked.keys()), [locked])

  const [entries, setEntries] = useState<Record<string, RollEntry>>({})
  const [loaded, setLoaded] = useState<Map<string, RollServerRecord> | null>(null)
  useEffect(() => {
    if (records.data && loaded === null) {
      const next: Record<string, RollEntry> = {}
      for (const r of records.data) next[r.studentId] = entryFromServer(r)
      setEntries(next)
      setLoaded(new Map(records.data.map((r) => [r.studentId, r])))
    }
  }, [records.data, loaded])

  const changedIds = useMemo(() => ids.filter((id) => entryChanged(entries[id] ?? emptyEntry(), server.get(id))), [ids, entries, server])
  const dirty = changedIds.length > 0
  useEffect(() => {
    if (!dirty && loaded !== null && records.data) setLoaded(new Map(records.data.map((r) => [r.studentId, r])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, records.data])
  const conflicts = useMemo(() => (loaded ? rollConflicts(loaded, server, changedIds) : []), [loaded, server, changedIds])

  const offline = useOfflineAttendance({
    schoolId,
    sectionId,
    date: day,
    onSave: async (recs) => {
      await bulk.mutateAsync({ date: day, schoolId, sectionId, records: recs as never })
    },
  })

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const [query, setQuery] = useState('')
  const [chip, setChip] = useState<RollChip>('all')
  const [sort, setSort] = useState<RollSort>('name')
  const [layout, setLayout] = useState<'list' | 'class'>('list')
  const [leaving, setLeaving] = useState<null | { to: 'back' } | { to: 'day'; day: string }>(null)
  const [clearing, setClearing] = useState<string[] | null>(null)
  const [clearBusy, setClearBusy] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)

  const shown = useMemo(() => sortRoll(filterRoll(students, entries, { search: query, chip }), entries, sort), [students, entries, query, chip, sort])
  const counts = useMemo(() => rollCounts(ids, entries), [ids, entries])
  const chipCounts = useMemo(
    () => ({
      all: students.length,
      unmarked: filterRoll(students, entries, { chip: 'unmarked' }).length,
      absentTardy: filterRoll(students, entries, { chip: 'absentTardy' }).length,
      note: filterRoll(students, entries, { chip: 'note' }).length,
    }),
    [students, entries],
  )
  const nameOf = (id: string) => students.find((s) => s.studentId === id)?.name ?? ''
  const firstNeedsReason = ids.find((id) => needsReason(entries[id] ?? emptyEntry()))

  const update = (id: string, fn: (e: RollEntry) => RollEntry) => setEntries((prev) => ({ ...prev, [id]: fn(prev[id] ?? emptyEntry()) }))
  const choose = (id: string, status: RollStatus | null) => {
    if (readOnly) return
    if (status && locked.has(id) && !LOCK_ALLOWED.includes(status)) return
    update(id, (e) => setStatus(e, status))
  }
  const bulkShown = (status: RollStatus | null) => setEntries((prev) => applyBulk(prev, shown.map((s) => s.studentId), status, lockedIds))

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
      choose(id, KEY[k])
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
      choose(id, next)
      requestAnimationFrame(() => focusRow(index))
    }
  }

  const saveMarks = () => {
    const recs = changedRecords(ids, entries, server)
    if (recs.length === 0) return
    offline.persistLocally(recs.map((r) => ({ studentId: r.studentId, status: r.status, notes: r.notes ?? '', excuseReason: r.excuseReason })) as never)
    void offline.save()
  }

  const save = () => {
    if (readOnly) return
    if (firstNeedsReason) {
      focusRow(shown.findIndex((s) => s.studentId === firstNeedsReason))
      return
    }
    const cleared = clearedOnServer(ids, entries, server)
    if (cleared.length > 0) {
      setClearing(cleared)
      return
    }
    saveMarks()
  }

  /** Clears the confirmed marks one by one, then saves the rest of the roll. */
  const clearAndSave = async (studentIds: string[]) => {
    setClearBusy(true)
    const failed: Array<{ name: string; text: string }> = []
    let cleared = 0
    for (const studentId of studentIds) {
      try {
        await clear.mutateAsync({ date: day, sectionId, studentId, schoolId })
        cleared += 1
      } catch (err) {
        const refused = clearMarkRefusal(err, t)
        if (refused.gone) cleared += 1
        else failed.push({ name: nameOf(studentId), text: refused.text })
      }
    }
    setClearBusy(false)
    setClearing(null)
    if (cleared > 0) toast.success(t('classrooms.progress.roll.cleared', { count: cleared }))
    if (failed.length > 0) {
      toast.error(t('classrooms.progress.roll.clearFailed', { count: failed.length, names: failed.map((f) => f.name).join(', ') }), { description: failed[0].text })
    }
    saveMarks()
  }

  const go = (target: { to: 'back' } | { to: 'day'; day: string }) => {
    if (dirty && offline.saveStatus !== 'saving') {
      setLeaving(target)
      return
    }
    if (target.to === 'back') onBack()
    else onDay(target.day)
  }

  const useTheirs = () =>
    setEntries((prev) => {
      const next = { ...prev }
      for (const id of conflicts) next[id] = entryFromServer(server.get(id))
      return next
    })

  const title = correcting ? t('classrooms.progress.roll.correctTitle', { date: longDate(day, calendar) }) : t('classrooms.progress.takeAttendance')
  // A past day already on file is corrected; a day never taken is simply taken.
  const saveLabel = correcting && server.size > 0 && changedIds.length > 0
    ? t('classrooms.progress.roll.saveCorrections', { count: changedIds.length })
    : t('classrooms.progress.roll.save')
  const lockedShown = shown.filter((s) => locked.has(s.studentId))

  return (
    <div className="flex flex-col gap-5">
      <div>
        <button type="button" onClick={() => go({ to: 'back' })} className="inline-flex items-center gap-1 text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.progress.backToProgress')}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl font-semibold text-[rgb(var(--text-primary))]">{title}</h2>
        <span className="flex-1" />
        <div className="flex items-center gap-1.5" role="group" aria-label={t('classrooms.progress.roll.dayLabel')}>
          <Button variant="ghost" size="sm" aria-label={t('classrooms.progress.roll.previousDay')} onClick={() => go({ to: 'day', day: addDays(day, -1) })}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <DateInput compact label={t('classrooms.progress.roll.day')} value={day} max={today} today={today} calendarSystem={calendar} onChange={(d) => d && d <= today && go({ to: 'day', day: d })} className="w-64" />
          <Button variant="ghost" size="sm" aria-label={t('classrooms.progress.roll.nextDay')} disabled={day >= today} onClick={() => go({ to: 'day', day: addDays(day, 1) })}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          {day !== today && (
            <Button variant="outline" size="sm" onClick={() => go({ to: 'day', day: today })}>{t('classrooms.progress.roll.today')}</Button>
          )}
        </div>
      </div>

      {holiday && (
        <div className="flex items-start gap-3 rounded-xl bg-[rgb(var(--crayon-blue-soft))] px-4 py-3 text-sm text-[rgb(var(--crayon-blue-ink))]">
          <CalendarOff className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          <span><b className="font-semibold">{t('classrooms.progress.roll.holidayTitle')}</b> {holidayReason || t('classrooms.progress.roll.holidayBody')}</span>
        </div>
      )}
      {(closed || !canTake) && !holiday && (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">
          {closed ? t('classrooms.progress.roll.closedReadOnly') : t('classrooms.progress.roll.readOnly')}
        </p>
      )}
      {lockedShown.length > 0 && !readOnly && (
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
          <span className="min-w-0 flex-1">{t('classrooms.progress.roll.conflict', { count: conflicts.length, names: conflicts.map(nameOf).join(', ') })}</span>
          <Button variant="outline" size="sm" onClick={useTheirs}>{t('classrooms.progress.roll.useTheirs')}</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('classrooms.people.searchPlaceholder')}
          aria-label={t('classrooms.people.searchLabel')}
          prefix={<Search className="h-4 w-4" aria-hidden="true" />}
          className="w-64"
        />
        <div role="group" aria-label={t('classrooms.progress.roll.filterLabel')} className="flex flex-wrap gap-1.5">
          {(['all', 'unmarked', 'absentTardy', 'note'] as RollChip[]).map((c) => (
            <button key={c} type="button" aria-pressed={chip === c} onClick={() => setChip(c)} className={chipCls(chip === c)}>
              {t(`classrooms.progress.roll.chip.${c}`)} <b className="font-semibold tabular-nums">{chipCounts[c]}</b>
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <Select
          value={sort}
          onChange={(v) => v && setSort(v as RollSort)}
          options={(['name', 'number', 'unmarked'] as RollSort[]).map((value) => ({ value, label: t(`classrooms.progress.roll.sort.${value}`) }))}
          aria-label={t('classrooms.progress.roll.sortLabel')}
          className="w-52"
        />
        <div role="group" aria-label={t('classrooms.people.viewLabel')} className="inline-flex gap-0.5 rounded-xl bg-[rgb(var(--background-tertiary))] p-1">
          <button type="button" aria-pressed={layout === 'class'} onClick={() => setLayout('class')} className={segCls(layout === 'class')}>
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.people.classView')}
          </button>
          <button type="button" aria-pressed={layout === 'list'} onClick={() => setLayout('list')} className={segCls(layout === 'list')}>
            <List className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.people.listView')}
          </button>
        </div>
      </div>

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[rgb(var(--text-secondary))]">{t('classrooms.progress.roll.markShown', { count: shown.length })}</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-[rgb(var(--border-primary))]">
            {([['present', 'bulkPresent'], ['absent', 'bulkAbsent'], [null, 'bulkClear']] as Array<[RollStatus | null, string]>).map(([s, key], i) => (
              <button
                key={key}
                type="button"
                onClick={() => bulkShown(s)}
                className={cn('h-9 px-3 font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', i > 0 && 'border-l border-[rgb(var(--border-primary))]')}
              >
                {t(`classrooms.progress.roll.${key}`)}
              </button>
            ))}
          </div>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.roll.keys')}</span>
        </div>
      )}

      {roster.isLoading || records.isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-[rgb(var(--background-tertiary))]" />)}
        </div>
      ) : students.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.progress.noStudents')}</p>
      ) : shown.length === 0 ? (
        <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.people.noMatch')}</p>
      ) : (
        <div ref={listRef} className={layout === 'class' ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3' : 'overflow-hidden rounded-xl border border-[rgb(var(--border-primary)/0.3)]'}>
          {shown.map((s, index) => (
            <RollRow
              key={s.studentId}
              student={s}
              entry={entries[s.studentId] ?? emptyEntry()}
              lock={locked.get(s.studentId) ?? null}
              changed={correcting && changedIds.includes(s.studentId)}
              layout={layout}
              readOnly={readOnly}
              onChoose={(status) => choose(s.studentId, status)}
              onReason={(reason) => update(s.studentId, (e) => ({ ...e, reason }))}
              onNote={(note) => update(s.studentId, (e) => ({ ...e, note }))}
              onKeyDown={(e) => onRowKey(e, index, s.studentId)}
              t={t}
            />
          ))}
        </div>
      )}

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-5 py-3 shadow-lg">
        <span className="text-sm tabular-nums text-[rgb(var(--text-primary))]">
          {t('classrooms.progress.roll.counts', { present: counts.present, absent: counts.absent, tardy: counts.tardy, excused: counts.excused, unmarked: counts.unmarked })}
        </span>
        <span className="flex-1" />
        <SaveState status={offline.saveStatus} online={offline.isOnline} dirty={dirty} t={t} />
        {firstNeedsReason && !readOnly && (
          <button type="button" onClick={() => focusRow(shown.findIndex((s) => s.studentId === firstNeedsReason))} className="text-sm font-semibold text-[rgb(var(--state-danger-fg))] hover:underline">
            {t('classrooms.progress.roll.needReasonCount', { count: counts.needReason })}
          </button>
        )}
        <Button variant="ghost" onClick={() => go({ to: 'back' })}>{t('classrooms.actions.cancel')}</Button>
        <Button onClick={save} disabled={readOnly || !dirty || offline.saveStatus === 'saving'} isLoading={offline.saveStatus === 'saving'}>
          {saveLabel}
        </Button>
      </div>

      <ConfirmationDialog
        open={!!leaving}
        onClose={() => setLeaving(null)}
        onConfirm={() => {
          const target = leaving
          setLeaving(null)
          if (target?.to === 'back') onBack()
          else if (target?.to === 'day') onDay(target.day)
        }}
        title={t('classrooms.progress.roll.leaveTitle')}
        description={t('classrooms.progress.roll.leaveBody', { count: changedIds.length })}
        confirmText={t('classrooms.progress.roll.leave')}
        cancelText={t('classrooms.progress.roll.stay')}
        variant="destructive"
      />
      <ConfirmationDialog
        open={!!clearing}
        onClose={() => !clearBusy && setClearing(null)}
        onConfirm={async () => {
          if (clearing) await clearAndSave(clearing)
        }}
        title={t('classrooms.progress.roll.clearTitle', { count: clearing?.length ?? 0 })}
        description={t('classrooms.progress.roll.clearBody', { names: (clearing ?? []).map(nameOf).join(', '), date: longDate(day, calendar) })}
        confirmText={t('classrooms.progress.roll.clearGo')}
        cancelText={t('classrooms.progress.roll.clearKeep')}
        variant="destructive"
        isLoading={clearBusy}
      />
    </div>
  )
}

function SaveState({ status, online, dirty, t }: { status: string; online: boolean; dirty: boolean; t: Translate }) {
  if (!online || status === 'offline') {
    return <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--state-warning-fg))]"><WifiOff className="h-4 w-4" aria-hidden="true" />{t('classrooms.progress.roll.offline')}</span>
  }
  const key = status === 'saving' ? 'saving' : status === 'error' ? 'failed' : dirty ? 'unsaved' : status === 'saved' ? 'saved' : null
  if (!key) return null
  return (
    <span role="status" className={cn('text-sm font-semibold', key === 'failed' ? 'text-[rgb(var(--state-danger-fg))]' : key === 'unsaved' ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--crayon-teal-ink))]')}>
      {t(`classrooms.progress.roll.state.${key}`)}
    </span>
  )
}

function RollRow({
  student,
  entry,
  lock,
  changed,
  layout,
  readOnly,
  onChoose,
  onReason,
  onNote,
  onKeyDown,
  t,
}: {
  student: RollStudent
  entry: RollEntry
  lock: Lock | null
  changed: boolean
  layout: 'list' | 'class'
  readOnly: boolean
  onChoose: (s: RollStatus | null) => void
  onReason: (r: string) => void
  onNote: (n: string) => void
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void
  t: Translate
}) {
  const [noteOpen, setNoteOpen] = useState(!!entry.note)
  const showReason = entry.status === 'absent' || entry.status === 'excused'
  const missingReason = needsReason(entry)
  const statuses = entry.status && !ENTRY.includes(entry.status) ? [...ENTRY, entry.status] : ENTRY
  return (
    <div
      data-roll-row
      onKeyDown={onKeyDown}
      className={cn(
        'flex flex-wrap items-center gap-3 px-4 py-3',
        layout === 'list' ? 'border-t border-[rgb(var(--border-secondary))] first:border-t-0' : 'rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]',
        changed && 'bg-[rgb(var(--crayon-violet-soft)/0.4)]',
      )}
    >
      <span className="flex min-w-0 flex-1 basis-56 items-center gap-3">
        <UserAvatar userId={student.studentId} userName={student.name} size="sm" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{student.name}</span>
          <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{student.number}</span>
        </span>
        {lock && (
          <span className="inline-flex h-6 flex-none items-center gap-1 rounded-full bg-[rgb(var(--state-info-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-info-fg))]" title={t('classrooms.progress.roll.lockTitle', { where: lock.where })}>
            <Lock className="h-3 w-3" aria-hidden="true" />{t('classrooms.progress.roll.locked')}
          </span>
        )}
        {changed && <span className="inline-flex h-6 flex-none items-center rounded-full bg-[rgb(var(--crayon-violet-soft))] px-2 text-xs font-semibold text-[rgb(var(--crayon-violet-ink))]">{t('classrooms.progress.roll.changed')}</span>}
        {missingReason && <span className="inline-flex h-6 flex-none items-center rounded-full bg-[rgb(var(--state-danger-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('classrooms.progress.roll.needsReason')}</span>}
      </span>
      <div role="radiogroup" aria-label={t('classrooms.progress.roll.rowLabel', { name: student.name })} className="flex gap-1">
        {statuses.map((s) => {
          const on = entry.status === s
          const blocked = readOnly || (!!lock && !LOCK_ALLOWED.includes(s))
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={t(`classrooms.progress.register.${s === 'late' ? 'tardy' : s === 'half_day' || s === 'early_departure' ? 'halfDay' : s}`)}
              tabIndex={on || (!entry.status && s === 'present') ? 0 : -1}
              disabled={blocked && !on}
              onClick={() => onChoose(on ? null : s)}
              className={cn(
                'grid h-9 w-9 place-items-center rounded-lg text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-not-allowed disabled:opacity-35',
                on ? ON[s] : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
              )}
            >
              {LETTER[s]}
            </button>
          )
        })}
      </div>
      {(showReason || noteOpen || !readOnly) && (
        <div data-roll-detail className={cn('flex flex-wrap items-center gap-2', layout === 'class' && 'basis-full')}>
          {showReason && (
            <Select
              value={entry.reason || null}
              onChange={(v) => onReason(v ?? '')}
              options={EXCUSE_TYPES.map((o) => ({ value: o.value, label: t(`classrooms.progress.roll.reason.${o.value}`) }))}
              placeholder={t('classrooms.progress.roll.chooseReason')}
              aria-label={t('classrooms.progress.roll.reasonFor', { name: student.name })}
              disabled={readOnly}
              className="w-48"
            />
          )}
          {noteOpen ? (
            <Input
              value={entry.note}
              onChange={(e) => onNote(e.target.value)}
              placeholder={t('classrooms.progress.roll.notePlaceholder')}
              aria-label={t('classrooms.progress.roll.noteFor', { name: student.name })}
              disabled={readOnly}
              size="sm"
              className="w-56"
              maxLength={500}
            />
          ) : (
            !readOnly && (
              <button type="button" onClick={() => setNoteOpen(true)} className="text-xs font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">
                {t('classrooms.progress.roll.addNote')}
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}

function chipCls(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm',
    on
      ? 'border-[rgb(var(--crayon-violet))] bg-[rgb(var(--crayon-violet-soft))] font-semibold text-[rgb(var(--crayon-violet-ink))]'
      : 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] font-medium text-[rgb(var(--text-secondary))] hover:bg-[rgb(var(--background-tertiary))]',
  )
}

function segCls(on: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm',
    on ? 'bg-[rgb(var(--background-secondary))] font-semibold text-[rgb(var(--text-primary))] shadow-sm' : 'font-medium text-[rgb(var(--text-secondary))]',
  )
}
