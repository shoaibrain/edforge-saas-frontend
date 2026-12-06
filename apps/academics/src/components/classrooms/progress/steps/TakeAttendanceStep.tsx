/**
 * Take attendance — a Progress page step (?mode=attendance&date=). One row
 * per student with Present, Absent, Late, Excused and Remote as a real radio
 * group. Today takes the roll; a past day corrects it; a day the school
 * calendar marks as not a school day reads only. Rows another classroom has
 * already marked as attending (daily presence) take only Late or Excused.
 * Unmarking a saved row clears its mark on the server, after a confirm. A
 * closed classroom's register reads only.
 *
 * Phones get their own screen (steps/attendance/PhoneRollCall): everyone
 * starts present, one tap per exception, one reasons sheet at save.
 */
import { addIsoDays } from '@edforge/date-utils'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AlertTriangle, ArrowLeft, CalendarOff, ChevronLeft, ChevronRight, LayoutGrid, List, Lock, Search, WifiOff } from 'lucide-react'
import { Button, ConfirmSheet, DateInput, FilterTabs, Input, SegmentedControl, Select, cn, useIsPhone } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { UserAvatar } from '../../../common/UserAvatar'
import { EXCUSE_TYPES } from '../../../attendance/roster/excuseTypes'
import { longDate } from '../../../../lib/school-date'
import { classroomTitle } from '../../../../lib/classroom-title'
import { LOCK_ALLOWED, filterRoll, needsReason, sortRoll, type RollChip, type RollEntry, type RollSort, type RollStatus, type RollStudent } from '../../../../lib/progress-steps'
import { useRollCall, type RollCall, type RollLock } from './attendance/useRollCall'
import { PhoneRollCall } from './attendance/PhoneRollCall'
import { ClearSheet } from './attendance/ClearSheet'

type Translate = (key: string, values?: Record<string, unknown>) => string

const ENTRY: RollStatus[] = ['present', 'absent', 'late', 'excused', 'remote']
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
}

export function TakeAttendanceStep(props: TakeAttendanceStepProps) {
  const { section, schoolId, day, today, canTake, closed = false, t } = props
  const isPhone = useIsPhone()
  const roll = useRollCall({ section, schoolId, day, today, canTake, closed, defaultPresent: isPhone, t })
  return isPhone ? <PhoneRollCall {...props} closed={closed} roll={roll} /> : <DesktopRollCall {...props} closed={closed} roll={roll} />
}

function DesktopRollCall({ section, day, today, calendar, canTake, closed, onBack, onDay, t, roll }: TakeAttendanceStepProps & { closed: boolean; roll: RollCall }) {
  const { students, entries, locked, lockedIds, readOnly, correcting, holiday, holidayReason, changedIds, dirty, conflicts, counts, offline, nameOf } = roll
  const [query, setQuery] = useState('')
  const [chip, setChip] = useState<RollChip>('all')
  const [sort, setSort] = useState<RollSort>('name')
  const [layout, setLayout] = useState<'list' | 'class'>('list')
  const [leaving, setLeaving] = useState<null | { to: 'back' } | { to: 'day'; day: string }>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const shown = useMemo(() => sortRoll(filterRoll(students, entries, { search: query, chip }), entries, sort), [students, entries, query, chip, sort])
  // Roll order is offered once the classroom numbers its rolls (the phone's order, W2-C2).
  const sortOptions: RollSort[] = students.some((s) => s.roll) ? ['name', 'roll', 'number', 'unmarked'] : ['name', 'number', 'unmarked']
  const chipCounts = useMemo(
    () => ({
      all: students.length,
      unmarked: filterRoll(students, entries, { chip: 'unmarked' }).length,
      absentTardy: filterRoll(students, entries, { chip: 'absentTardy' }).length,
      note: filterRoll(students, entries, { chip: 'note' }).length,
    }),
    [students, entries],
  )
  const firstNeedsReason = roll.needReasonIds[0]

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

  const save = () => {
    if (roll.requestSave() === 'needsReason' && firstNeedsReason) focusRow(shown.findIndex((s) => s.studentId === firstNeedsReason))
  }

  const go = (target: { to: 'back' } | { to: 'day'; day: string }) => {
    if (dirty && offline.saveStatus !== 'saving') {
      setLeaving(target)
      return
    }
    if (target.to === 'back') onBack()
    else onDay(target.day)
  }

  const title = correcting ? t('classrooms.progress.roll.correctTitle', { date: longDate(day, calendar) }) : t('classrooms.progress.roll.titleOf', { name: classroomTitle(section) })
  // A past day already on file is corrected; a day never taken is simply taken.
  const saveLabel = correcting && roll.server.size > 0 && changedIds.length > 0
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
          <Button variant="ghost" size="sm" aria-label={t('classrooms.progress.roll.previousDay')} onClick={() => go({ to: 'day', day: addIsoDays(day, -1) })}>
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <DateInput compact label={t('classrooms.progress.roll.day')} value={day} max={today} today={today} calendarSystem={calendar} onChange={(d) => d && d <= today && go({ to: 'day', day: d })} className="w-64" />
          <Button variant="ghost" size="sm" aria-label={t('classrooms.progress.roll.nextDay')} disabled={day >= today} onClick={() => go({ to: 'day', day: addIsoDays(day, 1) })}>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
          {day !== today && (
            <Button variant="outline" size="sm" onClick={() => go({ to: 'day', day: today })}>{t('classrooms.progress.roll.today')}</Button>
          )}
        </div>
      </div>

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
          <Button variant="outline" size="sm" onClick={roll.useTheirs}>{t('classrooms.progress.roll.useTheirs')}</Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('classrooms.progress.roll.search')}
          aria-label={t('classrooms.people.searchLabel')}
          prefix={<Search className="h-4 w-4" aria-hidden="true" />}
          className="w-64"
        />
        <FilterTabs
          aria-label={t('classrooms.progress.roll.filterLabel')}
          activeTab={chip}
          onTabChange={(key) => setChip(key as RollChip)}
          tabs={(['all', 'unmarked', 'absentTardy', 'note'] as RollChip[]).map((c) => ({ key: c, label: t(`classrooms.progress.roll.chip.${c}`), count: chipCounts[c] }))}
        />
        <span className="flex-1" />
        <Select
          value={sort}
          onChange={(v) => v && setSort(v as RollSort)}
          options={sortOptions.map((value) => ({ value, label: t(`classrooms.progress.roll.sort.${value}`) }))}
          aria-label={t('classrooms.progress.roll.sortLabel')}
          className="w-52"
        />
        <SegmentedControl
          aria-label={t('classrooms.people.viewLabel')}
          value={layout}
          onChange={(v) => setLayout(v === 'class' ? 'class' : 'list')}
          tabs={[
            { id: 'class', label: <><LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.people.classView')}</> },
            { id: 'list', label: <><List className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.people.listView')}</> },
          ]}
        />
      </div>

      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-[rgb(var(--text-secondary))]">{t('classrooms.progress.roll.markShown', { count: shown.length })}</span>
          <div className="inline-flex overflow-hidden rounded-lg border border-[rgb(var(--border-primary))]">
            {([['present', 'bulkPresent'], ['absent', 'bulkAbsent'], [null, 'bulkClear']] as Array<[RollStatus | null, string]>).map(([s, key], i) => (
              <button
                key={key}
                type="button"
                onClick={() => roll.bulkSet(shown.map((x) => x.studentId), s)}
                className={cn('h-9 px-3 font-semibold text-[rgb(var(--text-primary))] hover:bg-[rgb(var(--background-tertiary))]', i > 0 && 'border-l border-[rgb(var(--border-primary))]')}
              >
                {t(`classrooms.progress.roll.${key}`)}
              </button>
            ))}
          </div>
          <span className="text-xs text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.roll.keys')}</span>
        </div>
      )}

      {roll.loading ? (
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
              entry={entries[s.studentId]}
              lock={locked.get(s.studentId) ?? null}
              locked={lockedIds.has(s.studentId)}
              changed={correcting && changedIds.includes(s.studentId)}
              layout={layout}
              readOnly={readOnly}
              onChoose={(status) => roll.choose(s.studentId, status)}
              onReason={(reason) => roll.update(s.studentId, (e) => ({ ...e, reason }))}
              onNote={(note) => roll.update(s.studentId, (e) => ({ ...e, note }))}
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
        <Button onClick={save} disabled={readOnly || !dirty || !roll.rulesReady || offline.saveStatus === 'saving'} isLoading={offline.saveStatus === 'saving'}>
          {saveLabel}
        </Button>
      </div>

      <ConfirmSheet
        open={!!leaving}
        title={t('classrooms.progress.roll.leaveTitle')}
        body={t('classrooms.progress.roll.leaveBody', { count: changedIds.length })}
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

function SaveState({ status, online, dirty, t }: { status: string; online: boolean; dirty: boolean; t: Translate }) {
  if (!online || status === 'offline') {
    return <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[rgb(var(--state-warning-fg))]"><WifiOff className="h-4 w-4" aria-hidden="true" />{t('classrooms.progress.roll.offline')}</span>
  }
  const key = status === 'saving' ? 'saving' : status === 'error' ? 'failed' : dirty ? 'unsaved' : status === 'saved' ? 'saved' : null
  if (!key) return null
  return (
    <span role="status" className={cn('text-sm font-semibold', key === 'failed' ? 'text-[rgb(var(--state-danger-fg))]' : key === 'unsaved' ? 'text-[rgb(var(--text-secondary))]' : 'text-[rgb(var(--state-success-fg))]')}>
      {t(`classrooms.progress.roll.state.${key}`)}
    </span>
  )
}

function RollRow({
  student,
  entry,
  lock,
  locked,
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
  lock: RollLock | null
  locked: boolean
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
      )}
    >
      <span className="flex min-w-0 flex-1 basis-56 items-center gap-3">
        <UserAvatar userName={student.name} size="sm" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{student.name}</span>
          <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{student.number}</span>
        </span>
        {lock && (
          <span className="inline-flex h-6 flex-none items-center gap-1 rounded-full bg-[rgb(var(--state-info-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-info-fg))]" title={t('classrooms.progress.roll.lockTitle', { where: lock.where })}>
            <Lock className="h-3 w-3" aria-hidden="true" />{t('classrooms.progress.roll.locked')}
          </span>
        )}
        {changed && <span className="inline-flex h-6 flex-none items-center rounded-full bg-[rgb(var(--tint-soft))] px-2 text-xs font-semibold text-[rgb(var(--tint-ink))]">{t('classrooms.progress.roll.changed')}</span>}
        {missingReason && <span className="inline-flex h-6 flex-none items-center rounded-full bg-[rgb(var(--state-danger-bg))] px-2 text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('classrooms.progress.roll.needsReason')}</span>}
      </span>
      <div role="radiogroup" aria-label={t('classrooms.progress.roll.rowLabel', { name: student.name })} className="flex gap-1">
        {statuses.map((s) => {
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
                'grid h-9 w-9 place-items-center rounded-lg text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:cursor-not-allowed disabled:opacity-35',
                on ? ON[s] : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))] hover:text-[rgb(var(--text-primary))]',
              )}
            >
              {t(`attendance.status.${s}.short`)}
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
