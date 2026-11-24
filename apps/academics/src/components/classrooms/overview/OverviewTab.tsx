/**
 * OverviewTab — the classroom's Overview (/classrooms/:id): what to do in this
 * classroom today, what's coming up, the class at a glance and the latest
 * classwork. Every number comes from the same helpers as the Progress and
 * Classwork tabs, so they match; each block points to the tab that does it.
 */
import { useNavigate } from '@tanstack/react-router'
import { AlertTriangle, ChevronRight, ClipboardCheck, PenLine, Plus } from 'lucide-react'
import { useResourcePermissions, usePermission } from '@edforge/abac'
import { Button, cn } from '@edforge/ui'
import type { SectionResponseDto } from '@aibrains/shared-types'
import { useActiveSchoolId } from '../../../stores/app.store'
import { useClassroomStaffWrite } from '../../../hooks/useClassroomStaffWrite'
import { useAcademicsI18n } from '../../../lib/i18n'
import { adDate, longDate } from '../../../lib/school-date'
import { addDays } from '../../../lib/progress'
import { TILE, dueState, streamLook, type StreamItem } from '../../../lib/classwork'
import { useProgressData } from '../progress/useProgressData'
import { useClassworkData } from '../classwork/useClassworkData'
import { TypeIcon } from '../classwork/ClassworkTab'

const CARD = 'rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]'

export function OverviewTab({ section }: { section: SectionResponseDto }) {
  const { t } = useAcademicsI18n()
  const navigate = useNavigate()
  const schoolId = useActiveSchoolId() || section.schoolId
  const sched = useResourcePermissions('scheduling')
  const grades = useResourcePermissions('grades')
  const canTake = usePermission('create', 'attendance')
  const isOnStaff = useClassroomStaffWrite()
  const onStaff = isOnStaff({ teacherId: section.primaryTeacherId, coTeacherIds: section.coTeacherIds ?? [] })
  const progress = useProgressData(section, schoolId, undefined)
  const classwork = useClassworkData(section, schoolId)
  const go = (search: Record<string, unknown>) => navigate({ search: search as never })

  const today = progress.today
  const calendar = progress.calendarSystem
  const todayDay = progress.registerDays.find((d) => d.isToday) ?? null
  const marks = progress.marks
  const people = progress.people
  const room = section.locationRoomNumber || section.roomNumber
  const look = streamLook(classwork.items, classwork.progress, today)

  const todos: Array<{ key: string; tone: 'blue' | 'orange' | 'gold'; icon: typeof ClipboardCheck; title: string; detail: string; action: string; onClick: () => void; primary?: boolean }> = []
  if (todayDay && !todayDay.taken && canTake) {
    todos.push({ key: 'att', tone: 'blue', icon: ClipboardCheck, title: t('classrooms.ov.todo.attendance'), detail: t('classrooms.ov.todo.attendanceDetail', { count: progress.roster.length }), action: t('classrooms.progress.takeAttendance'), onClick: () => go({ tab: 'progress', mode: 'attendance' }), primary: true })
  }
  if (marks.blanks > 0 && (grades.create || onStaff) && !marks.allFinal) {
    todos.push({ key: 'marks', tone: 'orange', icon: PenLine, title: t('classrooms.ov.todo.blanks', { count: marks.blanks }), detail: t('classrooms.ov.todo.blanksDetail', { count: marks.blankStudents }), action: t('classrooms.ov.todo.showBlanks'), onClick: () => go({ tab: 'progress', focus: 'blank', term: progress.termId ?? undefined }) })
  }
  if (people.summary.outsideGrades > 0) {
    todos.push({ key: 'grade', tone: 'gold', icon: AlertTriangle, title: t('classrooms.people.outsideTitle', { count: people.summary.outsideGrades, course: section.courseName ?? '' }), detail: t('classrooms.ov.todo.outsideDetail'), action: t('classrooms.ov.todo.reviewPeople'), onClick: () => go({ tab: 'people', focus: 'grade', roster: 'list' }) })
  }

  const horizon = addDays(today, 14)
  const nextDue = [...classwork.items]
    .filter((i) => i.status !== 'draft' && i.dueDate && i.dueDate.slice(0, 10) >= today && i.dueDate.slice(0, 10) <= horizon)
    .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
    .slice(0, 3)
  const gradesDue = progress.term?.gradesDueDate ?? null
  const recent = [...classwork.items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4)
  const graded = classwork.items.filter((i) => classwork.progress.get(i.itemId)?.linked).length

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="ov-today" className={cn(CARD, 'grid grid-cols-1 overflow-hidden lg:grid-cols-5')}>
        <div className="flex flex-col gap-4 p-6 lg:col-span-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="ov-today" className="text-xl font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.ov.today')}</h2>
              <span className="text-sm text-[rgb(var(--text-secondary))]">
                {longDate(today, calendar)}{calendar === 'bikram_sambat' ? ` · ${adDate(today)}` : ''}
              </span>
            </div>
            <span className="text-sm text-[rgb(var(--text-tertiary))]">
              {[section.periodName || t('classrooms.ov.noPeriod'), room ? t('classrooms.ov.room', { room }) : t('classrooms.ov.noRoom')].join(' · ')}
              {sched.edit && (
                <>
                  {' · '}
                  <button type="button" onClick={() => navigate({ to: `/classrooms/${section.sectionId}/edit` })} className="font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">{t('classrooms.ov.editClassroom')}</button>
                </>
              )}
            </span>
          </div>
          {todayDay === null && !progress.daysLoading && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.ov.notSchoolDay')}</p>}
          {todos.length === 0 ? (
            <p className="rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3 text-sm text-[rgb(var(--text-secondary))]">{progress.daysLoading || progress.gradesLoading ? '…' : t('classrooms.ov.allClear')}</p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {todos.map((todo) => (
                <li key={todo.key} className="flex flex-wrap items-center gap-3 rounded-xl bg-[rgb(var(--background-primary))] px-4 py-3">
                  <span className={cn('grid h-9 w-9 flex-none place-items-center rounded-lg', TONE[todo.tone])} aria-hidden="true"><todo.icon className="h-4.5 w-4.5" /></span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="font-semibold text-[rgb(var(--text-primary))]">{todo.title}</b>
                    <span className="text-sm text-[rgb(var(--text-secondary))]">{todo.detail}</span>
                  </span>
                  <Button size="sm" variant={todo.primary ? 'primary' : 'outline'} onClick={todo.onClick}>{todo.action}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex flex-col gap-3 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))] p-6 lg:col-span-2 lg:border-l lg:border-t-0">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{t('classrooms.ov.comingUp')}</h3>
          <ul className="flex flex-col">
            {gradesDue && (
              <Upcoming
                day={gradesDue}
                calendar={calendar}
                title={t('classrooms.ov.gradesDue', { term: progress.term?.name ?? '' })}
                detail={marks.allFinal ? t('classrooms.progress.marks.finalized') : t('classrooms.ov.notFinalized')}
                onClick={grades.edit ? () => go({ tab: 'progress', mode: 'finalize' }) : undefined}
              />
            )}
            {nextDue.map((i) => (
              <Upcoming key={i.itemId} day={i.dueDate!} calendar={calendar} title={i.title} detail={t(`classrooms.cw.type.${i.type}`)} onClick={() => go({ tab: 'classwork', item: i.itemId })} />
            ))}
          </ul>
          {nextDue.length === 0 && <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.ov.nothingDue')}</p>}
          {sched.create && (
            <Button variant="outline" size="sm" className="self-start" onClick={() => go({ tab: 'classwork', mode: 'new', type: 'assignment' })}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />{t('classrooms.ov.createClasswork')}
            </Button>
          )}
        </div>
      </section>

      <div role="list" aria-label={t('classrooms.ov.glance')} className={cn(CARD, 'grid grid-cols-1 overflow-hidden md:grid-cols-3')}>
        <Glance
          heading={t('classrooms.progress.attendance.atSchool30')}
          onOpen={() => go({ tab: 'progress', lens: 'register' })}
          big={progress.rate30 === null ? '—' : `${progress.rate30}%`}
          line={people.summary.lowAttendance > 0 ? t('classrooms.ov.glanceUnder', { count: people.summary.lowAttendance, pct: people.thresholds.atRiskPct }) : t('classrooms.ov.glancePresent')}
        />
        <Glance
          heading={progress.term ? t('classrooms.progress.marks.titleTerm', { term: progress.term.name }) : t('classrooms.progress.marks.title')}
          onOpen={() => go({ tab: 'progress' })}
          big={marks.classAverage === null ? '—' : `${marks.classAverage}%`}
          line={people.thresholds.passMark !== null && marks.belowPass > 0 ? t('classrooms.ov.glanceBelow', { count: marks.belowPass, mark: people.thresholds.passMark }) : t('classrooms.progress.marks.classAverage')}
        />
        <Glance
          heading={t('classrooms.tabs.classwork')}
          onOpen={() => go({ tab: 'classwork' })}
          big={String(classwork.items.length)}
          line={t('classrooms.ov.glanceClasswork', { graded, drafts: look.drafts })}
        />
      </div>

      <section aria-labelledby="ov-recent" className={cn(CARD, 'flex flex-col gap-3 p-5')}>
        <div className="flex items-center gap-3">
          <h3 id="ov-recent" className="text-base font-semibold text-[rgb(var(--text-primary))]">{t('classrooms.ov.recent')}</h3>
          <span className="flex-1" />
          <button type="button" onClick={() => go({ tab: 'classwork' })} className="text-sm font-semibold text-[rgb(var(--action-secondary-fg))] hover:underline">{t('classrooms.ov.allClasswork')}</button>
        </div>
        {classwork.isLoading ? (
          <div className="h-16 animate-pulse rounded-xl bg-[rgb(var(--background-tertiary))]" aria-busy="true" />
        ) : recent.length === 0 ? (
          <p className="text-sm text-[rgb(var(--text-secondary))]">{t('classrooms.cw.emptyTitle')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {recent.map((i) => <RecentRow key={i.itemId} item={i} marked={classwork.progress.get(i.itemId)} today={today} calendar={calendar} onOpen={() => go({ tab: 'classwork', item: i.itemId })} t={t} />)}
          </ul>
        )}
      </section>
    </div>
  )
}

const TONE = {
  blue: 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]',
  orange: 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]',
  gold: 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]',
}

function Upcoming({ day, calendar, title, detail, onClick }: { day: string; calendar: string; title: string; detail: string; onClick?: () => void }) {
  const [d, m] = longDate(day, calendar).split(' ')
  const body = (
    <>
      <span className="flex w-12 flex-none flex-col items-center rounded-lg bg-[rgb(var(--background-secondary))] py-1" aria-hidden="true">
        <b className="text-base font-bold leading-5 text-[rgb(var(--text-primary))]">{calendar === 'bikram_sambat' ? d : day.slice(8, 10).replace(/^0/, '')}</b>
        <span className="text-xs font-semibold uppercase text-[rgb(var(--text-tertiary))]">{calendar === 'bikram_sambat' ? m?.slice(0, 4) : new Date(`${day.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })}</span>
      </span>
      <span className="flex min-w-0 flex-col text-left">
        <b className="truncate font-semibold text-[rgb(var(--text-primary))]">{title}</b>
        <span className="text-sm text-[rgb(var(--text-secondary))]"><span className="sr-only">{longDate(day, calendar)} · </span>{detail}</span>
      </span>
    </>
  )
  return (
    <li className="border-b border-[rgb(var(--border-secondary))] py-2.5 last:border-b-0">
      {onClick ? <button type="button" onClick={onClick} className="flex w-full items-start gap-3 rounded-lg hover:bg-[rgb(var(--background-secondary)/0.6)]">{body}</button> : <span className="flex items-start gap-3">{body}</span>}
    </li>
  )
}

function Glance({ heading, onOpen, big, line }: { heading: string; onOpen: () => void; big: string; line: string }) {
  return (
    <div role="listitem" className="flex flex-col gap-1 border-t border-[rgb(var(--border-secondary))] px-5 py-4 first:border-t-0 md:border-l md:border-t-0 md:first:border-l-0">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
        <button type="button" onClick={onOpen} className="inline-flex items-center gap-1 hover:text-[rgb(var(--crayon-violet-ink))]">
          {heading}<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </h3>
      <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
        <b className="text-2xl font-bold text-[rgb(var(--text-primary))]">{big}</b>
        <span className="text-sm text-[rgb(var(--text-secondary))]">{line}</span>
      </div>
    </div>
  )
}

function RecentRow({ item, marked, today, calendar, onOpen, t }: { item: StreamItem; marked?: { linked: boolean; marked: number; total: number }; today: string; calendar: string; onOpen: () => void; t: (k: string, v?: Record<string, unknown>) => string }) {
  const due = dueState(item.dueDate, today)
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl border border-[rgb(var(--border-primary)/0.3)] px-4 py-2.5 text-left hover:border-[rgb(var(--crayon-violet))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
        <span className={cn('grid h-8 w-8 flex-none place-items-center rounded-lg', TILE[item.type])}><TypeIcon type={item.type} className="h-4 w-4" /></span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{item.title}</span>
          <span className="flex flex-wrap items-center gap-2 text-xs text-[rgb(var(--text-secondary))]">
            <span>{t(`classrooms.cw.type.${item.type}`)}</span>
            {item.status === 'draft' && <span className="inline-flex h-5 items-center rounded-full bg-[rgb(var(--background-tertiary))] px-2 font-semibold">{t('classrooms.cw.status.draft')}</span>}
            {item.dueDate && <span className={cn(due === 'over' && 'font-semibold text-[rgb(var(--state-danger-fg))]')}>{t('classrooms.cw.due', { date: longDate(item.dueDate, calendar) })}</span>}
          </span>
        </span>
        {marked?.linked && marked.total > 0 && <span className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{t('classrooms.cw.marked', { marked: marked.marked, total: marked.total })}</span>}
        <ChevronRight className="h-4 w-4 flex-none text-[rgb(var(--text-tertiary))]" aria-hidden="true" />
      </button>
    </li>
  )
}
