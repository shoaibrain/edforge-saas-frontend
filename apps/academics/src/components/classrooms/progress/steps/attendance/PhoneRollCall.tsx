/**
 * Take attendance on a phone (#717 spec §5.1, §10.4): a class teacher takes
 * the roll for 40 students in under 20 seconds with one thumb.
 *
 * - Everyone starts present on a day with nothing saved; Present is the quiet
 *   chip, so only the exceptions stand out.
 * - One tap per exception on a P / A / L control; the rarer statuses, the
 *   reason and a note live in the student's sheet (tap the name).
 * - Absence reasons are asked once, at Save, in one sheet.
 * - One bulk save. The bar says what is true: not saved yet, saving, saved at
 *   9:42, or kept on this phone until the internet is back.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, CloudDownload, Lock } from 'lucide-react'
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
  type StatusChoiceOption,
} from '@edforge/ui'
import { formatSchoolDate, formatSchoolTime, addIsoDays } from '@edforge/date-utils'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useAcademicsI18n } from '../../../../../lib/i18n'
import { classroomTitle } from '../../../../../lib/add-students'
import { LOCK_ALLOWED, type RollEntry, type RollStatus } from '../../../../../lib/progress-steps'
import { AbsenceReasonsSheet } from './AbsenceReasonsSheet'
import { ClearSheet } from './ClearSheet'
import { StudentRollSheet } from './StudentRollSheet'
import type { RollCall, RollCallStudent } from './useRollCall'

type Translate = (key: string, values?: Record<string, unknown>) => string
type Choice = 'present' | 'absent' | 'late'

/** Search appears only when scrolling the roll would take longer than typing. */
const SEARCH_FROM = 25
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
}

function byRoll(a: RollCallStudent, b: RollCallStudent): number {
  if (a.roll && b.roll) return a.roll.localeCompare(b.roll, undefined, { numeric: true }) || a.name.localeCompare(b.name)
  if (a.roll || b.roll) return a.roll ? -1 : 1
  return a.name.localeCompare(b.name)
}

function samePending(roll: RollCall): boolean {
  const pending = roll.offline.pending
  if (!pending || pending.length === 0) return false
  return pending.every((p) => {
    const e = roll.entries[p.studentId]
    return !!e && e.status === p.status && e.reason === (p.excuseReason ?? '') && e.note.trim() === (p.notes ?? '').trim()
  })
}

export function PhoneRollCall({ section, day, today, calendar, canTake, closed, onBack, onDay, t, roll }: PhoneRollCallProps) {
  const { formatNumber, i18n } = useAcademicsI18n()
  const language = i18n.language
  const toast = useHigToast()
  const { students, entries, locked, readOnly, correcting, holiday, holidayReason, changedIds, dirty, conflicts, counts, offline } = roll

  const [query, setQuery] = useState('')
  const [reasonsOpen, setReasonsOpen] = useState(false)
  const [studentId, setStudentId] = useState<string | null>(null)
  const [dayOpen, setDayOpen] = useState(false)
  const [leaving, setLeaving] = useState<null | { to: 'back' } | { to: 'day'; day: string }>(null)
  const [editingPending, setEditingPending] = useState(false)

  const sorted = useMemo(() => [...students].sort(byRoll), [students])
  const q = query.trim().toLowerCase()
  const shown = useMemo(
    () => (q ? sorted.filter((s) => s.name.toLowerCase().includes(q) || (s.roll ?? '').toLowerCase().includes(q) || s.number.toLowerCase().includes(q)) : sorted),
    [sorted, q],
  )

  const n = (value: number) => formatNumber(value)
  const summary = [
    t('attendance.phone.count.present', { count: counts.present, value: n(counts.present) }),
    t('attendance.phone.count.absent', { count: counts.absent, value: n(counts.absent) }),
    t('attendance.phone.count.late', { count: counts.tardy, value: n(counts.tardy) }),
    ...(counts.excused + counts.other > 0 ? [t('attendance.phone.count.other', { count: counts.excused + counts.other, value: n(counts.excused + counts.other) })] : []),
    ...(counts.unmarked > 0 ? [t('attendance.phone.count.unmarked', { count: counts.unmarked, value: n(counts.unmarked) })] : []),
    ...(counts.elsewhere > 0 ? [t('attendance.phone.count.elsewhere', { count: counts.elsewhere, value: n(counts.elsewhere) })] : []),
  ].join(' · ')

  const saving = offline.saveStatus === 'saving'
  const keptOnPhone = samePending(roll) && (!offline.isOnline || offline.saveStatus === 'offline')
  const showPendingCard = keptOnPhone && !editingPending

  // A save that went through gets one quiet confirmation.
  const lastStatus = useRef(offline.saveStatus)
  useEffect(() => {
    if (lastStatus.current === 'saving' && offline.saveStatus === 'saved') toast({ message: t('attendance.phone.savedToast') })
    lastStatus.current = offline.saveStatus
  }, [offline.saveStatus, toast, t])

  const time = (at: number | null) => (at ? formatSchoolTime(new Date(at), { language }) : '')
  const status = (() => {
    if (keptOnPhone) return { text: t('attendance.phone.state.kept'), tone: 'warning' as const }
    if (saving) return { text: t('attendance.phone.state.saving'), tone: 'neutral' as const }
    if (offline.saveStatus === 'error') return { text: t('attendance.phone.state.failed'), tone: 'danger' as const }
    if (!offline.isOnline && dirty) return { text: t('attendance.phone.state.offline'), tone: 'warning' as const }
    if (dirty) return { text: t('attendance.phone.state.notSaved'), tone: 'warning' as const }
    if (offline.savedAt) return { text: t('attendance.phone.state.savedAt', { time: time(offline.savedAt) }), tone: 'success' as const }
    if (roll.server.size > 0) return { text: t('attendance.phone.state.saved'), tone: 'success' as const }
    return null
  })()

  const saveLabel = correcting && roll.server.size > 0 && changedIds.length > 0
    ? t('classrooms.progress.roll.saveCorrections', { count: changedIds.length })
    : changedIds.length > 0
      ? t('attendance.phone.saveN', { count: changedIds.length, value: n(changedIds.length) })
      : t('classrooms.progress.roll.save')

  const save = () => {
    if (keptOnPhone) {
      void offline.save()
      return
    }
    setEditingPending(false)
    if (roll.requestSave() === 'needsReason') setReasonsOpen(true)
  }

  const go = (target: { to: 'back' } | { to: 'day'; day: string }) => {
    if (dirty && !saving && !keptOnPhone) {
      setLeaving(target)
      return
    }
    if (target.to === 'back') onBack()
    else onDay(target.day)
  }

  const markAll = (statusTo: RollStatus | null, message: string) => {
    const before = roll.bulkSet(roll.ids, statusTo)
    toast({ message, onUndo: () => roll.restore(before) })
  }

  const dateText = formatSchoolDate(day, 'weekday', { calendar, language })
  const isToday = day === today

  const options = (s: RollCallStudent): StatusChoiceOption<Choice>[] => {
    const lock = locked.get(s.studentId)
    const reason = lock ? t('attendance.phone.lockedReason', { where: lock.where || t('classrooms.progress.roll.anotherClassroom') }) : undefined
    return CHOICES.map((c) => ({
      value: c,
      short: t(`attendance.status.${c}.short`),
      label: t(`attendance.status.${c}.label`),
      tone: TONE[c],
      disabled: !!lock && !LOCK_ALLOWED.includes(c),
      disabledReason: lock && !LOCK_ALLOWED.includes(c) ? reason : undefined,
    }))
  }

  const meta = (s: RollCallStudent, e: RollEntry) => {
    const lock = locked.get(s.studentId)
    const parts: string[] = []
    if (s.roll) parts.push(t('attendance.phone.roll', { roll: s.roll }))
    if (lock && e.status === null) {
      parts.push(t('attendance.phone.lockedMeta', { where: lock.where || t('classrooms.progress.roll.anotherClassroom'), status: t(`attendance.status.${lock.status}.label`).toLowerCase() }))
    } else if (e.status && e.status !== 'present') {
      parts.push(t(`attendance.status.${e.status}.label`))
      if (e.reason) parts.push(t(`classrooms.progress.roll.reason.${e.reason}`))
    }
    if (correcting && changedIds.includes(s.studentId)) parts.push(t('classrooms.progress.roll.changed'))
    if (parts.length === 0) return undefined
    return <span className={cn(e.status ? META_TONE[e.status] : undefined)}>{parts.join(' · ')}</span>
  }

  const banners = (
    <>
      {holiday && <InlineAlert variant="info" title={t('classrooms.progress.roll.holidayTitle')}>{holidayReason || t('classrooms.progress.roll.holidayBody')}</InlineAlert>}
      {(closed || !canTake) && !holiday && <InlineAlert variant="info">{closed ? t('classrooms.progress.roll.closedReadOnly') : t('classrooms.progress.roll.readOnly')}</InlineAlert>}
      {conflicts.length > 0 && (
        <InlineAlert variant="warning">
          <span className="flex flex-col items-start gap-2">
            {t('classrooms.progress.roll.conflict', { count: conflicts.length, names: conflicts.map(roll.nameOf).join(', ') })}
            <Button variant="outline" size="sm" onClick={roll.useTheirs}>{t('classrooms.progress.roll.useTheirs')}</Button>
          </span>
        </InlineAlert>
      )}
    </>
  )

  const exceptions = sorted.filter((s) => entries[s.studentId]?.status && entries[s.studentId].status !== 'present')

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        title={t('attendance.phone.title')}
        chrome="pushed"
        hideTabBar
        back={{ label: classroomTitle(section), onPress: () => go({ to: 'back' }) }}
        subtitle={
          <button
            type="button"
            onClick={() => setDayOpen(true)}
            aria-label={t('attendance.phone.day.change', { date: dateText })}
            className={cn('-mx-1 inline-flex min-h-11 items-center gap-1 rounded-lg border-0 bg-transparent px-1 text-base font-medium text-[rgb(var(--tint))]', focusRingInset)}
          >
            {isToday ? t('attendance.phone.day.today', { date: dateText }) : dateText}
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          </button>
        }
        trailing={
          readOnly ? undefined : (
            <MoreMenu
              label={t('attendance.phone.more.label')}
              items={[
                { label: t('attendance.phone.more.allPresent'), onSelect: () => markAll('present', t('attendance.phone.more.allPresentDone')) },
                { label: t('attendance.phone.more.clearAll'), danger: true, onSelect: () => markAll(null, t('attendance.phone.more.clearedAll')) },
              ]}
            />
          )
        }
        accessory={
          students.length > SEARCH_FROM && !showPendingCard ? (
            <SearchBar value={query} onChange={setQuery} placeholder={t('attendance.phone.search')} debounceMs={0} minChars={1} />
          ) : undefined
        }
        state={roll.failed ? 'error' : 'ready'}
        onRetry={roll.retry}
        bottomBar={
          readOnly ? undefined : (
            <StickySaveBar
              summary={summary}
              status={status?.text}
              statusTone={status?.tone}
              primary={{
                label: keptOnPhone ? t('attendance.phone.pending.sendNow') : saveLabel,
                onPress: save,
                disabled: saving || roll.loading || !roll.rulesReady || (!dirty && !keptOnPhone),
                busy: saving,
                busyLabel: t('attendance.phone.state.saving'),
              }}
            />
          )
        }
      >
        {banners}

        {showPendingCard ? (
          <>
            <section className="flex flex-col gap-3 rounded-xl bg-[rgb(var(--background-secondary))] p-4" aria-labelledby="roll-pending-title">
              <span aria-hidden="true" className="grid h-11 w-11 place-items-center rounded-full bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]">
                <CloudDownload className="h-5 w-5" />
              </span>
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
                  return <ListRow key={s.studentId} title={s.name} leading={<Avatar name={s.name} size="md" className="ring-0" />} status={{ tone, label }} />
                })}
              </GroupedList>
            )}
          </>
        ) : (
          <>
            {!readOnly && students.length > 0 && (
              <p className="-mt-2 m-0 text-sm leading-snug text-[rgb(var(--text-secondary))]">
                {roll.defaulting ? t('attendance.phone.hint.default') : roll.server.size > 0 ? t('attendance.phone.hint.saved') : t('attendance.phone.hint.mark')}
              </p>
            )}
            <MobileCardList
              items={shown}
              getKey={(s) => s.studentId}
              state={roll.loading ? 'loading' : students.length === 0 || shown.length === 0 ? 'empty' : 'ready'}
              empty={{ title: students.length === 0 ? t('classrooms.progress.noStudents') : t('classrooms.people.noMatch') }}
              aria-label={t('attendance.phone.listLabel')}
              renderRow={(s) => {
                const e = entries[s.studentId]
                const value = e.status && (CHOICES as string[]).includes(e.status) ? (e.status as Choice) : null
                return (
                  <MobileCardRow
                    className="relative"
                    leading={<RollAvatar name={s.name} status={e.status} />}
                    title={
                      <button
                        type="button"
                        onClick={() => setStudentId(s.studentId)}
                        className={cn('border-0 bg-transparent p-0 text-left font-semibold text-inherit after:absolute after:inset-y-0 after:start-0 after:end-36 after:content-[""]', focusRingInset)}
                      >
                        {s.name}
                      </button>
                    }
                    meta={meta(s, e)}
                    control={
                      locked.has(s.studentId) && e.status === null ? (
                        <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[rgb(var(--background-tertiary))] px-3 text-base font-semibold text-[rgb(var(--text-secondary))]">
                          <Lock className="h-4 w-4" aria-hidden="true" />
                          {t('attendance.phone.marked')}
                        </span>
                      ) : (
                      <StatusChoice
                        className="relative"
                        value={value}
                        onChange={(c) => roll.choose(s.studentId, c)}
                        options={options(s)}
                        disabled={readOnly}
                        aria-label={t('classrooms.progress.roll.rowLabel', { name: s.name })}
                      />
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
        open={reasonsOpen}
        onClose={() => setReasonsOpen(false)}
        roll={roll}
        summary={summary}
        saveLabel={saveLabel}
        onSave={() => {
          setReasonsOpen(false)
          roll.requestSave()
        }}
        t={t}
      />
      <StudentRollSheet studentId={studentId} onClose={() => setStudentId(null)} roll={roll} t={t} />
      <Sheet open={dayOpen} onClose={() => setDayOpen(false)} closeOnBack title={t('attendance.phone.day.title')} padded={false}>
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
                  setDayOpen(false)
                  if (d !== day) go({ to: 'day', day: d })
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
                setDayOpen(false)
                go({ to: 'day', day: d })
              }}
            />
          </div>
        </div>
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

/** Initials (no pictures in lists: the bandwidth rule) with a dot for an exception. */
function RollAvatar({ name, status }: { name: string; status: RollStatus | null }) {
  const dot = status ? DOT[status] : undefined
  return (
    <span className="relative block">
      <Avatar name={name} size="md" className="ring-0" />
      {dot && <span aria-hidden="true" className={cn('absolute -bottom-0.5 -end-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-[rgb(var(--background-secondary))]', dot)} />}
    </span>
  )
}
