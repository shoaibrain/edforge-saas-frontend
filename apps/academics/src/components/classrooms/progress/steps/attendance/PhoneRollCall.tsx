/**
 * Take attendance on a phone (#717 spec §5.1, §10.4): a class teacher takes
 * the roll for 40 students in under 20 seconds with one thumb.
 *
 * - Everyone starts present on a day with nothing saved; Present is the quiet
 *   chip, so only the exceptions stand out.
 * - One tap per exception on a P / A / L control; Excused, Remote and a note
 *   live behind the row's ⋯ (a sheet; tapping the name opens it too).
 * - Absence reasons are asked once, at Save, in one sheet.
 * - One bulk save. The bar says what is true: not saved yet, saving, saved at
 *   9:42, or kept on this phone until the internet is back.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, CloudDownload, PenLine } from 'lucide-react'
import {
  Avatar,
  Button,
  ConfirmSheet,
  DateInput,
  GroupedList,
  InlineAlert,
  ListRow,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  MoreMenu,
  OfflineBanner,
  SearchBar,
  Sheet,
  StatusChoice,
  StickySaveBar,
  cn,
  focusRingInset,
  useHigToast,
  useSheetNavigation,
  type StatusChoiceOption, useTaskDone } from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { formatSchoolDate, formatSchoolTime, addIsoDays } from '@edforge/date-utils'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../lib/i18n'
import { classroomTitle } from '../../../../../lib/classroom-title'
import { filterRoll, rollRefusalText, sortRoll, type RollEntry, type RollStatus } from '../../../../../lib/progress-steps'
import { AbsenceReasonsSheet } from './AbsenceReasonsSheet'
import { ConflictNotice } from './ConflictNotice'
import { ClearSheet } from './ClearSheet'
import { StudentRollSheet } from './StudentRollSheet'
import { RollMoreButton, RollPill } from './RollMore'
import { ROLL_SEARCH_ABOVE, rollSummary } from './roll-more'
import type { RollCall, RollCallStudent } from './useRollCall'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Choice = 'present' | 'absent' | 'late'

const CHOICES: Choice[] = ['present', 'absent', 'late']
const TONE: Record<Choice, StatusChoiceOption<Choice>['tone']> = { present: 'neutral', absent: 'danger', late: 'warning' }
const META_TONE: Partial<Record<RollStatus, string>> = {
  absent: 'text-[rgb(var(--state-danger-fg))]',
  late: 'text-[rgb(var(--state-warning-fg))]',
  half_day: 'text-[rgb(var(--state-warning-fg))]',
  early_departure: 'text-[rgb(var(--state-warning-fg))]',
}
const DOT: Partial<Record<RollStatus, string>> = {
  absent: 'bg-[rgb(var(--state-danger-fg))]',
  late: 'bg-[rgb(var(--state-warning-fg))]',
  half_day: 'bg-[rgb(var(--state-warning-fg))]',
  early_departure: 'bg-[rgb(var(--state-warning-fg))]',
  excused: 'bg-[rgb(var(--tint))]',
  remote: 'bg-[rgb(var(--tint))]',
}

export interface PhoneRollCallProps {
  section: SectionResponseDto
  day: string
  today: string
  calendar: string
  canTake: boolean
  closed: boolean
  onBack: () => void
  onDay: (day: string) => void
  t: Translate
  roll: RollCall
  /** Leave asked for or approved that day, said beside the mark. */
  leaveOf?: (studentId: string) => string | undefined
}

function samePending(roll: RollCall): boolean {
  const pending = roll.offline.pending
  if (!pending || pending.length === 0) return false
  return pending.every((p) => {
    const e = roll.entries[p.studentId]
    return !!e && e.status === p.status && e.reason === (p.excuseReason ?? '') && e.note.trim() === (p.notes ?? '').trim()
  })
}

export function PhoneRollCall({ section, day, today, calendar, canTake, closed, onBack, onDay, t, roll, leaveOf }: PhoneRollCallProps) {
  const { formatNumber, i18n } = useAcademicsI18n()
  const language = i18n.language
  const toast = useHigToast()
  const { students, entries, locked, readOnly, correcting, holiday, holidayReason, changedIds, lostIds, dirty, conflicts, counts, offline } = roll

  const [query, setQuery] = useState('')
  const [askIds, setAskIds] = useState<string[] | null>(null)
  // Whether the Save that opened the reasons sheet was "Save mine".
  const [askedMine, setAskedMine] = useState(false)
  const [studentId, setStudentId] = useState<string | null>(null)
  const [dayOpen, setDayOpen] = useState(false)
  const [leaving, setLeaving] = useState<null | { to: 'back' } | { to: 'day'; day: string }>(null)
  const [editingPending, setEditingPending] = useState(false)
  const [changing, setChanging] = useState(false)

  // The desktop's roll order and search (W2-C2): roll first, then name; name, roll or student ID.
  const sorted = useMemo(() => sortRoll(students, entries, 'roll'), [students, entries])
  const shown = useMemo(() => filterRoll(sorted, entries, { search: query }), [sorted, entries, query])

  const n = (value: number) => formatNumber(value)
  const summary = rollSummary(counts, t, n)

  const saving = offline.saveStatus === 'saving'
  const keptOnPhone = samePending(roll) && (!offline.isOnline || offline.saveStatus === 'offline')
  const showPendingCard = keptOnPhone && !editingPending
  // Saved (P-5 board 4): the day is on file and nothing changed; rows read as pills until Change.
  const saved = !readOnly && !roll.loading && roll.server.size > 0 && !dirty && !changing && !keptOnPhone

  // A save that went through gets one quiet confirmation.
  const lastStatus = useRef(offline.saveStatus)
  useEffect(() => {
    if (lastStatus.current === 'saving' && offline.saveStatus === 'saved') {
      toast({ message: t('attendance.phone.savedToast') })
      setChanging(false)
    }
    lastStatus.current = offline.saveStatus
  }, [offline.saveStatus, toast, t])

  const time = (at: number | null) => (at ? formatSchoolTime(new Date(at), { language }) : '')
  const status = (() => {
    if (keptOnPhone) return { text: t('attendance.phone.state.kept'), tone: 'warning' as const }
    if (saving) return { text: t('attendance.phone.state.saving'), tone: 'neutral' as const }
    if (offline.refusal) return { text: rollRefusalText(offline.refusal, t), tone: 'danger' as const }
    if (offline.saveStatus === 'unanswered') return { text: t('classrooms.progress.roll.state.unanswered'), tone: 'warning' as const }
    if (offline.saveStatus === 'error') return { text: t('attendance.phone.state.failed'), tone: 'danger' as const }
    if (!offline.isOnline && dirty) return { text: t('attendance.phone.state.offline'), tone: 'warning' as const }
    if (dirty) return { text: t('attendance.phone.state.notSaved'), tone: 'warning' as const }
    if (offline.savedAt) return { text: t('attendance.phone.state.savedAt', { time: time(offline.savedAt) }), tone: 'success' as const }
    if (roll.server.size > 0) return { text: t('attendance.phone.state.saved'), tone: 'success' as const }
    return null
  })()

  const saveLabel = correcting && roll.server.size > 0 && changedIds.length > 0
    ? t('classrooms.progress.roll.saveCorrections', { count: changedIds.length })
    : changedIds.length > 0 && !(correcting && roll.server.size === 0)
      ? t('attendance.phone.saveN', { count: changedIds.length, value: n(changedIds.length) })
      : t('classrooms.progress.roll.save')

  const save = (keepMine = false) => {
    if (keptOnPhone) {
      void offline.save()
      return
    }
    setEditingPending(false)
    setAskedMine(keepMine)
    const unexplained = changedIds.filter((id) => entries[id]?.status === 'absent' && !entries[id].reason)
    if (unexplained.length > 0 && roll.complete && roll.rulesReady) {
      setAskIds([...unexplained, ...roll.needReasonIds])
      return
    }
    if (roll.requestSave(keepMine) === 'needsReason') setAskIds(roll.needReasonIds)
  }

  const go = (target: { to: 'back' } | { to: 'day'; day: string }) => {
    if (lostIds.length > 0 && !saving && !keptOnPhone) {
      setLeaving(target)
      return
    }
    if (target.to === 'back') onBack()
    else onDay(target.day)
  }

  // Back takes the day sheet's history entry off as it closes, which undid the new day's address:
  // when the choice goes straight to that day, the address takes the entry over instead.
  const pickDay = (next: string, leaveSheet: () => void) => {
    if (lostIds.length > 0 && !saving && !keptOnPhone) setDayOpen(false)
    else leaveSheet()
    go({ to: 'day', day: next })
  }

  const goRef = useRef(go)
  goRef.current = go
  const leave = useCallback(() => goRef.current({ to: 'back' }), [])

  const markAll = (statusTo: RollStatus | null, message: string) => {
    if (!roll.complete) return
    const before = roll.bulkSet(roll.ids, statusTo)
    setChanging(true)
    toast({ message, onUndo: () => roll.restore(before) })
  }

  const dateText = formatSchoolDate(day, 'weekday', { calendar, language })
  const isToday = day === today

  const options = (): StatusChoiceOption<Choice>[] => {
    return CHOICES.map((c) => ({
      value: c,
      short: t(`attendance.status.${c}.short`),
      label: t(`attendance.status.${c}.label`),
      tone: TONE[c],
    }))
  }

  const meta = (s: RollCallStudent, e: RollEntry) => {
    const lock = locked.get(s.studentId)
    const parts: string[] = []
    if (s.roll) parts.push(t('attendance.phone.roll', { roll: s.roll }))
    if (lock) parts.push(t('attendance.phone.lockedMeta', { where: lock.where || t('classrooms.progress.roll.anotherClassroom'), status: t(`attendance.status.${lock.status}.label`).toLowerCase() }))
    if (e.status && e.status !== 'present') {
      parts.push(t(`attendance.status.${e.status}.label`))
      if (e.reason) parts.push(t(`classrooms.progress.roll.reason.${e.reason}`))
    }
    if (correcting && roll.server.size > 0 && changedIds.includes(s.studentId)) parts.push(t('classrooms.progress.roll.changed'))
    const leave = leaveOf?.(s.studentId)
    if (leave) parts.push(leave)
    if (saved) return parts.length === 0 ? undefined : <span className={cn(e.status ? META_TONE[e.status] : undefined)}>{parts.join(' · ')}</span>
    // While marking, always one line, even an empty one: a row that grows puts the next tap on another child.
    return <span className={cn('block truncate', e.status ? META_TONE[e.status] : undefined)}>{parts.join(' · ') || '\u00a0'}</span>
  }

  const banners = (
    <>
      {holiday && <InlineAlert variant="info" title={t('classrooms.progress.roll.holidayTitle')}>{holidayReason || t('classrooms.progress.roll.holidayBody')}</InlineAlert>}
      {(closed || !canTake) && !holiday && <InlineAlert variant="info">{closed ? t('classrooms.progress.roll.closedReadOnly') : t('classrooms.progress.roll.readOnly')}</InlineAlert>}
      {conflicts.length > 0 && (
        <InlineAlert variant="warning">
          <ConflictNotice roll={roll} onSaveMine={() => save(true)} t={t} />
        </InlineAlert>
      )}
    </>
  )

  const exceptions = sorted.filter((s) => entries[s.studentId]?.status && entries[s.studentId].status !== 'present')

  return (
    <>
      <OfflineBanner />
      {/* Saved: the task is over, so the way out reads as back, not Cancel. */}
      {saved && <TaskOver title={t('classrooms.progress.roll.titleOf', { name: classroomTitle(section) })} label={classroomTitle(section)} onBack={leave} />}
      <MobilePageFrame
        title={t('classrooms.progress.roll.titleOf', { name: classroomTitle(section) })}
        chrome="pushed"
        hideTabBar
        back={{ label: classroomTitle(section), onPress: leave }}
        accessory={
          students.length > ROLL_SEARCH_ABOVE && !showPendingCard ? (
            <SearchBar value={query} onChange={setQuery} placeholder={t('p5.roll.search', { value: n(students.length) })} debounceMs={0} minChars={1} />
          ) : undefined
        }
        state={roll.failed ? 'error' : 'ready'}
        errorTitle={t('classrooms.progress.roll.unavailable')}
        onRetry={roll.retry}
        bottomBar={
          readOnly || saved ? undefined : (
            <StickySaveBar
              summary={summary}
              status={status?.text}
              statusTone={status?.tone}
              primary={{
                label: keptOnPhone ? t('attendance.phone.pending.sendNow') : saveLabel,
                onPress: () => save(),
                disabled: saving || !roll.complete || !roll.rulesReady || (!keptOnPhone && (!dirty || conflicts.length > 0)),
                busy: saving,
                busyLabel: t('attendance.phone.state.saving'),
              }}
            />
          )
        }
      >
        <div className="-mt-2 flex items-center gap-2">
          <span className="flex min-w-0 flex-1 flex-col items-start text-[rgb(var(--text-secondary))]">
            <button
              type="button"
              onClick={() => setDayOpen(true)}
              aria-label={t('attendance.phone.day.change', { date: dateText })}
              className={cn('-mx-1 inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1 text-base font-medium text-[rgb(var(--tint))]', focusRingInset)}
            >
              {isToday ? t('attendance.phone.day.today', { date: dateText }) : dateText}
              <ChevronDown aria-hidden="true" className="h-4 w-4" />
            </button>
            {students.length > 0 && <span className="text-sm">{t('p5.classroom.students', { count: students.length, value: n(students.length) })}</span>}
          </span>
          {!readOnly && !saved && (
            <MoreMenu
              label={t('attendance.phone.more.label')}
              items={[
                { label: t('attendance.phone.more.allPresent'), onSelect: () => markAll('present', t('attendance.phone.more.allPresentDone')) },
                { label: t('attendance.phone.more.clearAll'), danger: true, onSelect: () => markAll(null, t('attendance.phone.more.clearedAll')) },
              ]}
            />
          )}
        </div>
        {banners}

        {showPendingCard ? (
          <>
            <section className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--background-secondary))] p-4" aria-labelledby="roll-pending-title">
              <CloudDownload className="h-5 w-5 text-[rgb(var(--state-warning-fg))]" aria-hidden="true" />
              <h2 id="roll-pending-title" className="m-0 text-xl font-bold leading-snug text-[rgb(var(--text-primary))]">{t('attendance.phone.pending.title')}</h2>
              <p className="m-0 text-base leading-relaxed text-[rgb(var(--text-secondary))]">{t('attendance.phone.pending.body', { summary })}</p>
              <p className="m-0 text-sm text-[rgb(var(--text-tertiary))]">
                {offline.lastAttemptAt ? t('attendance.phone.pending.retryAt', { time: time(offline.lastAttemptAt) }) : t('attendance.phone.pending.retry')}
              </p>
              <Button variant="ghost" className="self-start px-0" onClick={() => setEditingPending(true)}>{t('attendance.phone.pending.change')}</Button>
            </section>
            {exceptions.length > 0 && (
              <GroupedList header={t('attendance.phone.pending.notHere')}>
                {exceptions.map((s) => {
                  const e = entries[s.studentId]
                  const tone = e.status === 'absent' ? 'danger' : e.status === 'excused' || e.status === 'remote' ? 'info' : 'warning'
                  const label = [t(`attendance.status.${e.status}.label`), e.reason ? t(`classrooms.progress.roll.reason.${e.reason}`) : ''].filter(Boolean).join(' · ')
                  return <ListRow key={s.studentId} title={s.name} leading={<Avatar decorative name={s.name} src={personPicture('student', s.studentId)} size="md" className="ring-0" />} status={{ tone, label }} />
                })}
              </GroupedList>
            )}
          </>
        ) : (
          <>
            {saved ? (
              <div className="-mt-2 flex flex-col gap-1">
                <p role="status" className="m-0 text-base font-semibold text-[rgb(var(--text-primary))]">{status?.text}</p>
                <p className="m-0 text-sm leading-snug tabular-nums text-[rgb(var(--text-secondary))]">{summary}</p>
                <Button variant="ghost" size="sm" className="self-end" aria-label={t('p5.roll.changeLabel')} onClick={() => setChanging(true)}>
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  {t('p5.roll.change')}
                </Button>
              </div>
            ) : (
              !readOnly && students.length > 0 && (
                <p className="-mt-2 m-0 text-sm leading-snug text-[rgb(var(--text-secondary))]">
                  {roll.defaulting ? (
                    <>
                      <b className="block font-semibold text-[rgb(var(--text-primary))]">{t('p5.roll.hint.lead')}</b>
                      {t('p5.roll.hint.rest')}
                    </>
                  ) : roll.server.size > 0 ? t('attendance.phone.hint.saved') : t('attendance.phone.hint.mark')}
                </p>
              )
            )}
            <MobileCardList
              items={shown}
              getKey={(s) => s.studentId}
              state={roll.loading ? 'loading' : students.length === 0 || shown.length === 0 ? 'empty' : 'ready'}
              empty={{ title: students.length === 0 ? t('classrooms.progress.noStudents') : t('p5.roll.noMatch') }}
              aria-label={t('attendance.phone.listLabel')}
              renderRow={(s) => {
                const e = entries[s.studentId]
                const value = e.status && (CHOICES as string[]).includes(e.status) ? (e.status as Choice) : null
                return (
                  <MobileCardRow
                    className="relative"
                    leading={<RollAvatar studentId={s.studentId} name={s.name} status={e.status} />}
                    title={
                      <button
                        type="button"
                        onClick={() => setStudentId(s.studentId)}
                        className={cn('block max-w-full whitespace-normal break-words border-0 bg-transparent p-0 text-left font-semibold text-inherit after:absolute after:inset-y-0 after:start-0 after:end-48 after:content-[""]', focusRingInset)}
                      >
                        {s.name}
                      </button>
                    }
                    meta={meta(s, e)}
                    control={saved ? <RollPill status={e.status} t={t} /> : undefined}
                    // As the row's trailing part the marks drop under the name on a narrow phone instead of squeezing it.
                    trailing={
                      saved ? undefined : (
                        <span className="relative flex items-center justify-end gap-1">
                          <StatusChoice
                            value={value}
                            onChange={(c) => roll.choose(s.studentId, c)}
                            options={options()}
                            disabled={readOnly}
                            aria-label={t('classrooms.progress.roll.rowLabel', { name: s.name })}
                          />
                          <RollMoreButton name={s.name} status={e.status} expanded={studentId === s.studentId} onPress={() => setStudentId(s.studentId)} t={t} />
                        </span>
                      )
                    }
                  />
                )
              }}
            />
          </>
        )}
      </MobilePageFrame>

      <AbsenceReasonsSheet
        ids={askIds}
        onClose={() => setAskIds(null)}
        roll={roll}
        summary={summary}
        saveLabel={saveLabel}
        conflict={conflicts.length > 0 && !askedMine ? <ConflictNotice roll={roll} onSaveMine={() => setAskedMine(true)} t={t} /> : null}
        onSave={() => {
          setAskIds(null)
          roll.requestSave(askedMine)
        }}
        t={t}
      />
      <StudentRollSheet studentId={studentId} onClose={() => setStudentId(null)} roll={roll} t={t} />
      <Sheet open={dayOpen} onClose={() => setDayOpen(false)} closeOnBack title={t('attendance.phone.day.title')} padded={false}>
        <SheetLeave>
          {(leaveSheet) => (
            <div className="flex flex-col gap-4 pb-3 pt-3">
              <GroupedList variant="plain">
                {[today, addIsoDays(today, -1)].map((d, i) => (
                  <ListRow
                    key={d}
                    title={i === 0 ? t('classrooms.progress.roll.today') : t('attendance.phone.day.yesterday')}
                    value={formatSchoolDate(d, 'monthDay', { calendar, language })}
                    accessory="check"
                    selected={day === d}
                    onPress={() => {
                      if (d === day) setDayOpen(false)
                      else pickDay(d, leaveSheet)
                    }}
                  />
                ))}
              </GroupedList>
              <div className="px-4">
                <DateInput
                  label={t('attendance.phone.day.other')}
                  value={day}
                  max={today}
                  today={today}
                  calendarSystem={calendar}
                  onChange={(d) => {
                    if (!d || d > today || d === day) return
                    pickDay(d, leaveSheet)
                  }}
                />
              </div>
            </div>
          )}
        </SheetLeave>
      </Sheet>
      <ConfirmSheet
        open={!!leaving}
        title={t('classrooms.progress.roll.leaveTitle')}
        body={t('attendance.phone.leaveBody', { date: dateText })}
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
    </>
  )
}

/** Inside a sheet: hands its content the close that leaves the history entry to a navigation. */
function TaskOver({ title, label, onBack }: { title: string; label: string; onBack: () => void }) {
  useTaskDone(title, { label, onPress: onBack })
  return null
}

function SheetLeave({ children }: { children: (leaveSheet: () => void) => ReactNode }) {
  return <>{children(useSheetNavigation().closeForNavigation)}</>
}

/** Initials (no pictures in lists: the bandwidth rule) with a dot for an exception. */
function RollAvatar({ studentId, name, status }: { studentId: string; name: string; status: RollStatus | null }) {
  const dot = status ? DOT[status] : undefined
  return (
    <span className="relative block">
      <Avatar decorative name={name} src={personPicture('student', studentId)} size="md" className="ring-0" />
      {dot && <span aria-hidden="true" className={cn('absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-[rgb(var(--background-secondary))]', dot)} />}
    </span>
  )
}
