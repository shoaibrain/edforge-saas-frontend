/**
 * AddStudentsWorkspace — the People tab's add mode (?mode=add), in place of
 * the old selector modal. Left: who can join, and why the rest can't, as the
 * server answers it. Right: this classroom after the change, with the Enroll
 * button.
 *
 * Enrolling is one batch request; students who couldn't join stay ticked with
 * the server's reason. A student in another classroom of the course can be
 * moved here in one step.
 */
import { rosterRefusal, rosterRefusalOf } from '../../../lib/roster-errors'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { AlertTriangle, ArrowRightLeft, ChevronLeft, Search, X } from 'lucide-react'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { getSchoolContext } from '@edforge/config/school-context-channel'
import { Button, Checkbox, ErrorState, Input, cn } from '@edforge/ui'
import { useAcademicsI18n } from '../../../lib/i18n'
import { useEnrollSectionStudents, useMoveSectionStudent } from '../../../hooks/useSections'
import { classroomTitle, matchesSearch, pickAll, seatsLeft, type Candidate } from '../../../lib/add-students'
import { longDate } from '../../../lib/school-date'
import { ConfirmationDialog } from '../../common/ConfirmationDialog'
import { UserAvatar } from '../../common/UserAvatar'
import { GradeChip, gradeLabel, type Translate } from './PeopleViews'
import { useAddStudentsData } from './useAddStudentsData'
import { schoolToday } from '@edforge/date-utils'

function GroupHead({ id, label, count, tone, children }: { id: string; label: string; count: number; tone: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-3 pb-1 pt-3">
      <h3 id={id} className={cn('text-xs font-semibold uppercase tracking-wide', tone)}>{label}</h3>
      <span className="text-xs font-semibold tabular-nums text-[rgb(var(--text-tertiary))]">· {count}</span>
      <span className="flex-1" />
      {children}
    </div>
  )
}

function Who({ c, sub, subId }: { c: Candidate; sub?: string; subId?: string }) {
  return (
    <>
      <UserAvatar userId={c.studentId} userName={c.name} size="md" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{c.name}</span>
        {sub ? (
          <span id={subId} className="text-xs text-[rgb(var(--text-secondary))]">{sub}</span>
        ) : (
          <span className="truncate font-mono text-xs text-[rgb(var(--text-tertiary))]">{c.number}</span>
        )}
      </span>
    </>
  )
}

function reasonText(c: Candidate, t: Translate, periodName: (id?: string) => string): string {
  const p = c.place
  switch (c.reason) {
    case 'sameCourse':
      return p?.teacherName
        ? t('classrooms.people.add.inSameCourseTeacher', { classroom: p.label, teacher: p.teacherName })
        : t('classrooms.people.add.inSameCourse', { classroom: p?.label ?? '' })
    case 'busy': {
      const period = periodName(p?.periodId)
      return period
        ? t('classrooms.people.add.busyAt', { classroom: p?.label ?? '', period })
        : t('classrooms.people.add.busySameTime', { classroom: p?.label ?? '' })
    }
    default:
      return t(`classrooms.people.add.status.${c.reason ?? 'inactive'}`)
  }
}

function Failure({ text }: { text?: string }) {
  return text ? <span className="block text-xs font-medium text-[rgb(var(--state-danger-fg))]">{text}</span> : null
}

export function AddStudentsWorkspace({ section, schoolId, onDone }: { section: SectionResponseDto; schoolId: string; onDone: () => void }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const { candidates, courseGrades, hereCount, periodName, classroomName, isLoading, isError, refetch } = useAddStudentsData(section, schoolId)
  const enrollMany = useEnrollSectionStudents()
  const move = useMoveSectionStudent()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [failures, setFailures] = useState<Record<string, string>>({})
  const [partial, setPartial] = useState<{ joined: number; failed: number } | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const [moving, setMoving] = useState<Candidate | null>(null)
  const busy = enrollMany.isPending
  const regional = getSchoolContext().resolvedSettings
  const calendar = regional?.calendarSystem ?? 'gregorian'
  const today = schoolToday(regional?.timezone)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const grades = courseGrades.map((g) => gradeLabel(g, t)).join(', ')
  const shown = useMemo(() => candidates.filter((c) => matchesSearch(c, query)), [candidates, query])
  const ready = shown.filter((c) => c.group === 'ready')
  const check = shown.filter((c) => c.group === 'check')
  const cant = shown.filter((c) => c.group === 'cant')
  const max = section.maxEnrollment || 0
  const free = seatsLeft(max, hereCount)
  const full = picked.size >= free
  const pickedList = candidates.filter((c) => picked.has(c.studentId))
  const all = pickAll(ready.map((c) => c.studentId), picked, free)
  const title = classroomTitle({ sectionName: section.sectionName, sectionNumber: section.sectionNumber, courseName: section.courseName })

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size < free) next.add(id)
      return next
    })

  const refusalContext = { classroomName }

  const enroll = async () => {
    setPartial(null)
    setRefused(null)
    let results
    try {
      results = await enrollMany.mutateAsync({ sectionId: section.sectionId, schoolId, studentIds: pickedList.map((c) => c.studentId) })
    } catch (err) {
      // The classroom itself refused (closed, deleted, out of scope): nobody joined.
      setRefused(rosterRefusal(err, t, section.maxEnrollment, refusalContext).message)
      return
    }
    const failed: Record<string, string> = {}
    let joined = 0
    for (const r of results) {
      const refusal = r.status === 'refused' ? rosterRefusalOf(r, t, { ...refusalContext, seats: section.maxEnrollment }) : null
      if (!refusal || refusal.alreadyIn) joined += 1
      else failed[r.studentId] = refusal.message
    }
    const failedCount = Object.keys(failed).length
    if (failedCount === 0) {
      toast.success(t('classrooms.people.add.joined', { count: joined }))
      onDone()
      return
    }
    setFailures(failed)
    setPicked(new Set(Object.keys(failed)))
    setPartial({ joined, failed: failedCount })
  }

  const moveHere = async (c: Candidate) => {
    setMoving(null)
    if (!c.place) return
    try {
      await move.mutateAsync({ fromSectionId: c.place.sectionId, studentId: c.studentId, schoolId, body: { toSectionId: section.sectionId } })
      toast.success(t('classrooms.people.add.moved', { name: c.name, from: c.place.label || t('classrooms.people.add.otherClassroom') }))
    } catch (err) {
      setFailures((prev) => ({ ...prev, [c.studentId]: rosterRefusal(err, t, section.maxEnrollment, refusalContext).message }))
    }
  }

  const here = max ? Math.min(100, (hereCount / max) * 100) : 0
  const joining = max ? Math.min(100 - here, (picked.size / max) * 100) : 0

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={onDone}
          className="inline-flex w-fit items-center gap-1 rounded-md text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {t('classrooms.people.add.back')}
        </button>
        <h2 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-[rgb(var(--text-primary))] !outline-none">
          {t('classrooms.people.add.title')}
        </h2>
        <p className="text-sm text-[rgb(var(--text-secondary))]">
          {grades ? t('classrooms.people.add.subtitle', { grades }) : t('classrooms.people.add.subtitleAny')}
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-1">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={grades ? t('classrooms.people.add.searchPlaceholder', { grades }) : t('classrooms.people.searchPlaceholder')}
            aria-label={t('classrooms.people.searchLabel')}
            prefix={<Search className="h-4 w-4" aria-hidden="true" />}
            className="w-full max-w-md"
          />

          {isLoading ? (
            <div className="mt-3 flex flex-col gap-2" aria-busy="true">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-14 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" />
              ))}
            </div>
          ) : isError ? (
            <ErrorState
              size="inline"
              title={t('classrooms.people.add.loadFailed')}
              description={t('classrooms.people.add.loadFailedBody')}
              action={
                <Button variant="outline" size="sm" onClick={refetch}>
                  {t('classrooms.people.add.retry')}
                </Button>
              }
            />
          ) : (
            <>
              <section aria-labelledby="add-ready">
                <GroupHead id="add-ready" label={t('classrooms.people.add.canJoin')} count={ready.length} tone="text-[rgb(var(--crayon-teal-ink))]">
                  {ready.length > 0 && free > 0 && (
                    <Button variant="ghost" size="sm" onClick={() => setPicked(all.next)}>
                      {all.mode === 'clear'
                        ? t('classrooms.people.add.clearAll')
                        : all.mode === 'first'
                          ? t('classrooms.people.add.selectFirst', { count: all.count })
                          : t('classrooms.people.add.selectAll', { count: all.count })}
                    </Button>
                  )}
                </GroupHead>
                {full && Number.isFinite(free) && (
                  <p className="mx-3 mb-1 flex flex-wrap items-center gap-x-2 rounded-lg bg-[rgb(var(--state-warning-bg))] px-3 py-2 text-sm text-[rgb(var(--state-warning-fg))]">
                    {t('classrooms.people.add.fullLine')}
                    <button
                      type="button"
                      onClick={() => navigate({ to: `/classrooms/${section.sectionId}/edit` })}
                      className="font-semibold underline-offset-2 hover:underline"
                    >
                      {t('classrooms.people.add.editClassroom')}
                    </button>
                  </p>
                )}
                {ready.length === 0 ? (
                  <p className="px-3 py-3 text-sm text-[rgb(var(--text-tertiary))]">
                    {query ? t('classrooms.people.add.noMatch') : grades ? t('classrooms.people.add.noneReady', { grades }) : t('classrooms.people.add.noneReadyAny')}
                  </p>
                ) : (
                  <ul className="flex flex-col">
                    {ready.map((c) => {
                      const on = picked.has(c.studentId)
                      const blocked = !on && full
                      const note = failures[c.studentId] ?? (blocked ? t('classrooms.people.add.full') : '')
                      const noteId = `add-note-${c.studentId}`
                      return (
                        <li key={c.studentId}>
                          <label
                            className={cn(
                              'flex items-center gap-3 rounded-xl px-3 py-2.5',
                              blocked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-[rgb(var(--background-primary))]',
                              on && 'bg-[rgb(var(--crayon-teal-soft)/0.45)]',
                            )}
                          >
                            <Checkbox
                              size="sm"
                              checked={on}
                              disabled={blocked || busy}
                              onChange={() => toggle(c.studentId)}
                              aria-label={t('classrooms.people.selectStudent', { name: c.name, number: c.number })}
                              aria-describedby={note ? noteId : undefined}
                            />
                            <Who c={c} />
                            <GradeChip grade={c.grade} t={t} />
                            <span
                              id={noteId}
                              className={cn(
                                'w-40 text-right text-xs',
                                failures[c.studentId] ? 'font-medium text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-tertiary))]',
                              )}
                            >
                              {note}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              {check.length > 0 && (
                <section aria-labelledby="add-check">
                  <GroupHead id="add-check" label={t('classrooms.people.add.checkFirst')} count={check.length} tone="text-[rgb(var(--crayon-orange-ink))]" />
                  <ul className="flex flex-col">
                    {check.map((c) => (
                      <li key={c.studentId} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                        <span className="w-4 flex-none" aria-hidden="true" />
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                          <Who c={c} sub={reasonText(c, t, periodName)} subId={`add-why-${c.studentId}`} />
                        </span>
                        <span className="flex flex-col items-end gap-0.5">
                          <GradeChip grade={c.grade} t={t} />
                          <Failure text={failures[c.studentId]} />
                        </span>
                        {c.reason === 'sameCourse' && c.place ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setMoving(c)}
                            isLoading={move.isPending && move.variables?.studentId === c.studentId}
                            disabled={move.isPending}
                            aria-label={t('classrooms.people.add.moveHereFor', { name: c.name })}
                            aria-describedby={`add-why-${c.studentId}`}
                          >
                            <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('classrooms.people.add.moveHere')}
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate({ to: `/students/${c.studentId}` })}
                            aria-label={t('classrooms.people.add.seeClassroomsFor', { name: c.name })}
                          >
                            {t('classrooms.people.add.seeClassrooms')}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {cant.length > 0 && (
                <section aria-labelledby="add-cant">
                  <GroupHead id="add-cant" label={t('classrooms.people.add.cantJoin')} count={cant.length} tone="text-[rgb(var(--text-secondary))]" />
                  <ul className="flex flex-col">
                    {cant.map((c) => (
                      <li key={c.studentId} className="flex items-center gap-3 rounded-xl px-3 py-2.5 opacity-80">
                        <span className="w-4 flex-none" aria-hidden="true" />
                        <Who c={c} sub={reasonText(c, t, periodName)} />
                        <GradeChip grade={c.grade} t={t} />
                        {c.reason === 'notEnrolled' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate({ to: `/students/${c.studentId}` })}
                            aria-label={t('classrooms.people.add.openProfileFor', { name: c.name })}
                          >
                            {t('classrooms.people.add.openProfile')}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {grades && (
                <p className="px-3 pt-3 text-sm text-[rgb(var(--text-secondary))]">
                  {t('classrooms.people.add.notFinding', { grades })}{' '}
                  <button type="button" onClick={() => navigate({ to: '/students' })} className="font-semibold text-[rgb(var(--action-secondary-fg))] underline-offset-2 hover:underline">
                    {t('classrooms.people.add.searchAll')}
                  </button>
                </p>
              )}
            </>
          )}
        </div>

        <aside
          aria-labelledby="add-after"
          className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] shadow-lg xl:sticky xl:top-4"
        >
          <div className="flex flex-col gap-3 border-b border-[rgb(var(--border-secondary))] px-5 py-5">
            <h3 id="add-after" className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
              {t('classrooms.people.add.after', { name: title })}
            </h3>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{hereCount + picked.size}</span>
              <span className="text-sm text-[rgb(var(--text-secondary))]">
                {max ? t('classrooms.people.add.ofSeats', { max }) : t('classrooms.people.add.students')}
              </span>
            </div>
            {max > 0 && (
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" aria-hidden="true">
                <span className="h-full bg-[rgb(var(--crayon-violet))]" style={{ width: `${here}%` }} />
                <span className="h-full bg-[rgb(var(--crayon-teal))]" style={{ width: `${joining}%` }} />
              </div>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-sm bg-[rgb(var(--crayon-violet))]" aria-hidden="true" />
                {t('classrooms.people.add.hereNow', { count: hereCount })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-sm bg-[rgb(var(--crayon-teal))]" aria-hidden="true" />
                {t('classrooms.people.add.joiningCount', { count: picked.size })}
              </span>
              {Number.isFinite(free) && <span>{t('classrooms.people.add.seatsLeft', { count: Math.max(0, free - picked.size) })}</span>}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-b border-[rgb(var(--border-secondary))] px-5 py-4">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('classrooms.people.add.joining')}</h4>
              <span className="text-xs font-semibold tabular-nums text-[rgb(var(--text-tertiary))]">{picked.size}</span>
            </div>
            {pickedList.length === 0 ? (
              <p className="py-2 text-sm text-[rgb(var(--text-tertiary))]">{t('classrooms.people.add.tickHint')}</p>
            ) : (
              <ul className="flex flex-col gap-1.5" aria-live="polite">
                {pickedList.map((c) => (
                  <li key={c.studentId} className="flex items-center gap-2.5 text-sm">
                    <UserAvatar userId={c.studentId} userName={c.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <b className="font-semibold text-[rgb(var(--text-primary))]">{c.name}</b>{' '}
                      <span className="text-[rgb(var(--text-tertiary))]">· {gradeLabel(c.grade, t)}</span>
                      <Failure text={failures[c.studentId]} />
                    </span>
                    <button
                      type="button"
                      onClick={() => toggle(c.studentId)}
                      disabled={busy}
                      aria-label={t('classrooms.people.add.takeOff', { name: c.name })}
                      className="grid h-7 w-7 place-items-center rounded-md text-[rgb(var(--text-tertiary))] hover:bg-[rgb(var(--background-tertiary))] hover:text-[rgb(var(--text-primary))]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {refused && (
            <p role="alert" className="flex items-start gap-2.5 border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--state-danger-bg))] px-5 py-3 text-sm text-[rgb(var(--state-danger-fg))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <span>{refused}</span>
            </p>
          )}

          {partial && (
            <p role="status" className="flex items-start gap-2.5 border-b border-[rgb(var(--border-secondary))] bg-[rgb(var(--state-warning-bg))] px-5 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
              <span>{t('classrooms.people.add.partial', { joined: partial.joined, failed: partial.failed })}</span>
            </p>
          )}

          <div className="flex flex-col gap-2 bg-[rgb(var(--background-primary))] px-5 py-4">
            <Button onClick={enroll} disabled={picked.size === 0} isLoading={busy} className="w-full">
              {picked.size > 0 ? t('classrooms.people.add.addCount', { count: picked.size }) : t('classrooms.people.add.pickFirst')}
            </Button>
            <p className="text-xs text-[rgb(var(--text-tertiary))]">
              {t('classrooms.people.add.joinNote', { date: longDate(today, calendar) })}
            </p>
          </div>
        </aside>
      </div>

      <ConfirmationDialog
        open={moving !== null}
        onClose={() => setMoving(null)}
        onConfirm={() => (moving ? moveHere(moving) : undefined)}
        title={t('classrooms.people.add.moveTitle', { name: moving?.name ?? '' })}
        description={t('classrooms.people.add.moveBody', {
          name: moving?.name ?? '',
          from: moving?.place?.label || t('classrooms.people.add.otherClassroom'),
          date: longDate(today, calendar),
        })}
        confirmText={t('classrooms.people.add.moveHere')}
        cancelText={t('classrooms.people.add.moveCancel')}
      />
    </div>
  )
}
