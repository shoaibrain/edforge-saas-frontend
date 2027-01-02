/**
 * An exam before it is scored (design `academics-exams-exam`): its papers laid
 * out by day. A new exam with no papers adds one for each course in one tap.
 *
 * The design moves an exam between stages by itself; the server moves it only
 * when asked, so that step is the page's one filled button for those who may
 * take it. Not built, with what each waits on: who sets each paper (PaperSetter),
 * paper upload and the room of each paper, which the server does not keep.
 */
import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { readApiError } from '@edforge/api-client/errors'
import { FileText, Plus, Printer } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useFramePage } from '@edforge/config/dock-place'
import type { DockPlace } from '@edforge/config/dock-place'
import { addIsoDays, formatSchoolDate, formatSchoolTime, schoolDateRangeParts } from '@edforge/date-utils'
import { Button, ConfirmSheet, EmptyState, ErrorState, FactsLine, Modal, MoreMenu, NoAccess, OfflineBanner, PageHead, ReadState, Skeleton, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import { useExamSchedule } from '../../../hooks/useExamSchedule'
import { useExamScoresAll } from '../../../hooks/useExamScores'
import { examKeys, useDeleteExam, useTransitionExamStatus } from '../../../hooks/useExams'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { examAbilities } from '../../../lib/exams/abilities'
import { insideTerm } from '../../../lib/exams/dates'
import { termOf } from '../../../lib/exams/list-view'
import { archetypePassPct, gradeListLabel } from '../../../lib/exams/grades'
import { eligibleCourses, gradesWithoutPaper, paperDraftFromCourse, paperTotals } from '../../../lib/exams/papers'
import { mapLimit } from '../../../lib/exams/paging'
import { createExamCourse } from '../../../services/academics.service'
import { scheduleChecks, startChecks } from '../../../lib/exams/readiness'
import { backStatus, nextStatus, transitionCopyKey } from '../../../lib/exams/status'
import type { ExamDay, ScheduledPaper } from '../../../lib/exams/schedule'
import { examPdf } from '../../../services/exam-papers.service'
import { saveFile } from '../../../lib/download'
import { ExamDock, Stages, Title, useExamTrail } from './ExamHead'
import { useAcademicsI18n } from '../../../lib/i18n'

const TOUCH = '(pointer: coarse)'

export function ScheduleStage({ read, examId }: { read: ExamStageRead; examId: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examSchedule.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  const online = useOnlineStatus()
  useFramePage()
  useExamTrail(examId, read.exam?.examName)
  // Phones and tablets in the hand carry Back and the actions in the dock (N-8).
  const docked = [useIsPhone(), useMediaQuery(TOUCH)].some(Boolean)

  const { exam, ctx } = read
  const schedule = useExamSchedule(examId, read)
  const transition = useTransitionExamStatus()
  const remove = useDeleteExam()
  // The server refuses to delete an exam that has marks, whatever its stage.
  const scores = useExamScoresAll(examId, ctx.schoolId, ctx.perms.delete && (exam?.status === 'draft' || exam?.status === 'scheduled'))
  const unmarked = scores.isComplete && scores.data?.items.length === 0
  const [ask, setAsk] = useState<'next' | 'back' | 'delete' | 'tickets' | null>(null)
  const [picked, setPicked] = useState<string>()
  const [printFailed, setPrintFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addFailed, setAddFailed] = useState(0)
  const queryClient = useQueryClient()
  const sections = useAllSchoolSections(ctx.schoolId, ask === 'tickets' ? exam?.academicYearId : undefined)

  const toList = () => void navigate({ to: '/exams' })
  const back = docked ? undefined : { label: k('back'), onPress: toList }
  const backDock = { label: k('back'), href: '/academics/exams' as const, onPress: toList }
  const grades = exam?.gradeLevels ?? []
  const term = exam ? termOf(exam, ctx.terms) : undefined
  const sub = [term?.name, grades.length ? k('grades', { grades: gradeListLabel(grades, ctx.gradeOrder, ctx.gradeLabel, (from, to) => k('span', { from, to })) }) : ''].filter(Boolean).join(' · ')
  const head = (actions?: ReactNode, jobs?: DockPlace['jobs'], more?: DockPlace['more']) =>
    docked ? (
      <>
        <ExamDock back={backDock} jobs={jobs} more={more} />
        <Title title={exam?.examName ?? k('title')} sub={sub} />
      </>
    ) : (
      <PageHead title={exam?.examName ?? k('title')} sub={sub || undefined} back={exam ? undefined : back} actions={actions} />
    )
  const status = read.error ? readApiError(read.error).status : undefined
  if (status === 404) return <EmptyState title={t('examModule.detail.notFoundTitle')} description={t('examModule.detail.notFoundDescription')} />
  if (read.denied || status === 403) return <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />
  if (read.error || schedule.failed)
    return (
      <>
        {head()}
        <ErrorState title={k('errorTitle')} description={k('errorBody')} size="card" onRetry={() => { read.reload(); schedule.reload() }} />
      </>
    )
  if (read.loading || schedule.loading || !exam)
    return (
      <>
        {head()}
        <div role="status" aria-label={k('loading')}>
          <Skeleton className="mb-6 h-19 w-full rounded-[18px]" />
          <SkeletonRows rows={6} className="rounded-xl bg-background-secondary" />
        </div>
      </>
    )

  const abilities = examAbilities({ can: ctx.perms, status: exam.status })
  const staff = ctx.perms.enterMarks || ctx.perms.transition
  const day = (date: string, style: 'monthDay' | 'monthDayLong' | 'weekday') => formatSchoolDate(date, style, { calendar: ctx.calendar, language: ctx.lang })
  const weekday = (date: string) => day(date, 'weekday').split(',')[0] ?? ''
  // The two halves of "February 12", in whichever calendar and language the school reads.
  const dayNumber = (date: string) => day(date, 'monthDayLong').match(/\p{Nd}+/u)?.[0] ?? ''
  const monthName = (date: string) => day(date, 'monthDayLong').replace(dayNumber(date), '').trim()
  const clock = (time: string) => formatSchoolTime(`2000-01-01T${time}:00Z`, { timeZone: 'UTC', language: ctx.lang })
  const times = (p: ScheduledPaper) => (p.startTime && p.endTime ? k('times', { start: clock(p.startTime), end: clock(p.endTime) }) : p.startTime ? clock(p.startTime) : '')
  const parts = schoolDateRangeParts(exam.startDate, exam.endDate, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })
  // "Feb 12 to 22": the month once where both ends share it.
  const sameMonth = ctx.calendar === 'gregorian' && ctx.lang.startsWith('en') && exam.startDate.slice(0, 7) === exam.endDate?.slice(0, 7) && exam.startDate !== exam.endDate
  const range = exam.startDate === exam.endDate ? day(exam.startDate, 'monthDay') : sameMonth ? k('span', { from: day(exam.startDate, 'monthDay'), to: Number(exam.endDate.slice(8, 10)) }) : parts?.primary
  const opens = exam.endDate ? addIsoDays(exam.endDate, 1) : ''
  // The day after the last paper, unless that falls on a weekend: then no day is promised.
  const weekend = opens ? [0, 6].includes(new Date(`${opens}T00:00:00Z`).getUTCDay()) : true
  const note = !opens ? '' : weekend ? k('note', { date: day(exam.endDate, 'monthDay') }) : k('noteOpens', { date: `${weekday(opens)}, ${day(opens, 'monthDay')}` })

  const next = nextStatus(exam.status)
  const prev = backStatus(exam.status)
  const count = schedule.papers.length
  const uncovered = gradesWithoutPaper(schedule.papers.map((p) => ({ courseGrades: [...(schedule.courseGrades.get(p.courseId) ?? [])] })), grades)
  const checks =
    exam.status === 'draft'
      ? scheduleChecks({ papers: count, uncoveredGrades: uncovered.length, datesInTerm: !term || insideTerm(exam.startDate, exam.endDate, term), hasDefaultPolicy: !ctx.policyMissing })
      : startChecks({ students: ctx.studentsByGrade ? grades.reduce((n, g) => n + (ctx.studentsByGrade?.[g] ?? 0), 0) : null, today: ctx.today, startDate: exam.startDate })
  const to = ask === 'back' ? prev : next
  const copy = to ? transitionCopyKey(exam.status, to) : ''

  const print = async (kind: 'routine' | 'admit-cards', sectionId?: string) => {
    setPrintFailed(false)
    try {
      saveFile(await examPdf(examId, ctx.schoolId, kind, sectionId), `${kind}-${exam.startDate}.pdf`)
    } catch {
      setPrintFailed(true)
    }
  }

  const menu = [
    ...(abilities.edit ? [{ label: k('edit'), onSelect: () => void navigate({ to: '/exams/$examId/edit', params: { examId } }) }] : []),
    ...(prev && abilities.transition ? [{ label: t(`examModule.hero.menu.back_${prev}`), onSelect: () => setAsk('back') }] : []),
    ...(abilities.delete && unmarked ? [{ label: t('examModule.hero.menu.delete'), danger: true, onSelect: () => setAsk('delete') }] : []),
  ]
  const printable = abilities.transition && count > 0
  const nextLabel = next && abilities.transition && count > 0 ? t(`${transitionCopyKey(exam.status, next)}.cta`) : null
  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {printable ? (
        <>
          <Button variant="plain" disabled={!online} onClick={() => void print('routine')}><Printer aria-hidden="true" />{k('print')}</Button>
          <Button variant="plain" disabled={!online} onClick={() => setAsk('tickets')}><Printer aria-hidden="true" />{k('tickets')}</Button>
        </>
      ) : null}
      {nextLabel ? <Button variant="filled" disabled={!online} onClick={() => setAsk('next')}>{nextLabel}</Button> : null}
      {menu.length ? <MoreMenu label={t('examModule.hero.menu.label')} items={menu} /> : null}
    </div>
  )
  const jobs: DockPlace['jobs'] = {
    ...(printable ? { [k('print')]: { onPress: () => void print('routine'), icon: Printer, style: 'quiet' as const, enabled: online } } : {}),
    ...(nextLabel ? { [nextLabel]: { onPress: () => setAsk('next'), style: 'filled' as const, enabled: online } } : {}),
  }
  const more = [...(printable && online ? [{ label: k('tickets'), icon: Printer, onPress: () => setAsk('tickets') }] : []), ...menu.map((m) => ({ label: m.label, onPress: m.onSelect }))]

  const card = (p: ScheduledPaper) => (
    <div key={p.key} className="flex flex-col gap-0.5 border-t-[0.5px] border-[rgb(var(--separator))] px-1 py-2.5 first:border-t-0">
      <span className="text-phone-footnote leading-4.5 font-semibold text-text-primary">{[p.name, p.grades.map(ctx.gradeLabel).join(', ')].filter(Boolean).join(' · ')}</span>
      <span className="text-xs text-text-secondary tabular-nums">{times(p)}</span>
    </div>
  )
  const dayLine = (d: ExamDay) => {
    const count = k('papersOnDay', { count: d.papers.length })
    const starts = new Set(d.papers.map((p) => p.startTime ?? ''))
    const [at] = starts
    return [d.date ? day(d.date, 'monthDayLong') : '', starts.size === 1 && at ? k('papersAt', { papers: count, time: clock(at) }) : count].filter(Boolean).join(' · ')
  }
  const dayHead = (d: ExamDay) => (
    <div className="border-b-2 border-text-primary px-1 pb-1">
      <p id={`day-${d.date || 'none'}`} className={`m-0 font-bold text-text-primary ${docked ? 'text-phone-footnote leading-4.5' : 'ef-display text-lg leading-6.5'}`}>{d.date ? weekday(d.date) : k('noDay')}</p>
      <div className="text-xs text-text-secondary">{dayLine(d)}</div>
    </div>
  )

  const toAdd = count === 0 && abilities.edit ? eligibleCourses(schedule.courses, grades, []) : []
  /** One paper for each course those grades take, at the marks a new paper starts with; days and times are set after. */
  const addAll = async () => {
    setAdding(true)
    let failed = 0
    await mapLimit(toAdd, 3, async ({ course }) => {
      const paper = paperDraftFromCourse(course, archetypePassPct(ctx.archetype))
      const totals = paperTotals(paper)
      try {
        await createExamCourse(examId, { schoolId: ctx.schoolId, courseId: paper.courseId, maxMarks: totals.maxMarks, passingMarks: totals.passingMarks, ...(paper.creditHours !== undefined && { creditHours: paper.creditHours }) })
      } catch {
        failed++
      }
    })
    setAddFailed(failed)
    await queryClient.invalidateQueries({ queryKey: examKeys.all })
    setAdding(false)
  }
  const editExam = () => void navigate({ to: '/exams/$examId/edit', params: { examId } })
  const addFacts = (
    <FactsLine
      variant="sentence"
      className="mb-3"
      label={k('summary')}
      items={[
        { value: formatNumber(0), label: k('facts.papers', { count: 0 }) },
        ...(schedule.classes ? [{ value: formatNumber(schedule.classes), label: k('facts.classes', { count: schedule.classes }) }] : []),
        ...(range ? [{ label: range }] : []),
      ]}
    />
  )

  const shown = schedule.days.find((d) => d.date === picked) ?? schedule.days[0]
  const body =
    count === 0 ? (
      abilities.edit ? (
        <>
          <section aria-labelledby="exam-add" className="mb-6 flex items-center gap-4 rounded-2xl bg-background-secondary p-5 shadow-raised max-md:flex-col max-md:items-stretch dark:border-[0.5px] dark:border-[rgb(var(--separator))] dark:shadow-none">
            <div className="flex flex-1 flex-col gap-2">
              <div className="flex items-center gap-2 text-phone-footnote font-semibold text-text-secondary">
                <span className="grid size-6 flex-none place-items-center rounded-md bg-background-tertiary"><FileText aria-hidden="true" className="size-3.5" /></span>
                {k('nextStep')}
              </div>
              <h2 id="exam-add" className="ef-display m-0 text-phone-title3 leading-tight font-[650] tracking-normal">{k('addTitle')}</h2>
              <p className="m-0 text-sm leading-5 text-text-secondary">{schedule.classes ? k('addBodyClasses', { count: schedule.classes }) : k('addBody')}</p>
            </div>
            <div className="flex flex-none gap-2 max-md:flex-col">
              {toAdd.length ? (
                <>
                  <Button variant="filled" className={phone ? 'text-base leading-5.5' : undefined} disabled={!online || adding} onClick={() => void addAll()}><Plus aria-hidden="true" />{k('addAll', { count: toAdd.length })}</Button>
                  <Button variant="plain" onClick={editExam}>{k('addOne')}</Button>
                </>
              ) : (
                <Button variant="filled" onClick={editExam}>{k('add')}</Button>
              )}
            </div>
          </section>
          {addFacts}
        </>
      ) : (
        <>
          {addFacts}
          <p className="text-phone-footnote text-text-secondary">{k('waiting')}</p>
        </>
      )
    ) : (
      <>
        <FactsLine
          variant="sentence"
          className="mb-5"
          label={k('summary')}
          items={[
            { value: formatNumber(count), label: k('facts.papers', { count }) },
            ...(schedule.classes ? [{ value: formatNumber(schedule.classes), label: k('facts.classes', { count: schedule.classes }) }] : []),
            ...(range ? [{ label: range }] : []),
          ]}
        />
        {phone && shown ? (
          <>
            <div role="group" aria-label={k('days')} className="-mx-4 mb-3.5 flex gap-2 overflow-x-auto px-4 pb-0.5">
              {schedule.days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={d === shown}
                  onClick={() => setPicked(d.date)}
                  className="flex min-h-16 min-w-16 flex-none flex-col items-center justify-center rounded-[14px] bg-background-secondary text-text-primary aria-pressed:bg-tint-soft aria-pressed:text-tint-ink aria-pressed:inset-ring-[1.5px] aria-pressed:inset-ring-tint-ink"
                >
                  {d.date ? (
                    <>
                      <span className="text-xs">{weekday(d.date).slice(0, 3)}</span>
                      <span className="text-phone-title3 leading-6.5 font-bold tabular-nums">{dayNumber(d.date)}</span>
                      <span className="text-xs">{monthName(d.date)}</span>
                    </>
                  ) : (
                    <span className="text-xs">{k('noDay')}</span>
                  )}
                </button>
              ))}
            </div>
            <div>{shown.papers.map(card)}</div>
          </>
        ) : (
          <>
            <h2 className="ef-display mx-1 mt-0 mb-3 text-lg leading-6.5 font-semibold">{k('heading')}</h2>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] items-start gap-3">
              {schedule.days.map((d) => (
                <section key={d.date} aria-labelledby={`day-${d.date || 'none'}`} className="flex flex-col gap-2">
                  {dayHead(d)}
                  <div>{d.papers.map(card)}</div>
                </section>
              ))}
            </div>
          </>
        )}
      </>
    )

  const readAt = schedule.readAt ? formatSchoolTime(new Date(schedule.readAt), { language: ctx.lang }) : ''
  return (
    <>
      {head(actions, jobs, more)}
      {online ? null : <OfflineBanner offline message={readAt ? k('offlineAt', { time: readAt }) : k('offline')} className="mb-3.5" />}
      {addFailed ? <p role="alert" className="mb-3 text-phone-footnote text-state-danger-fg">{k('addFailed', { count: addFailed })}</p> : null}
      {printFailed ? <p role="alert" className="mb-3 text-phone-footnote text-state-danger-fg">{k('printFailed')}</p> : null}
      {scores.isError ? <ReadState reads={[scores]}>{null}</ReadState> : null}
      {staff ? <Stages at="schedule" words={k} note={count === 0 ? k('noteEmpty') : note || undefined} onScoring={exam.status === 'in_progress' ? () => void navigate({ to: '/exams/$examId', params: { examId } }) : undefined} /> : null}
      {body}
      <ConfirmSheet
        open={ask === 'next' || ask === 'back'}
        title={copy ? t(`${copy}.title`) : ''}
        body={copy ? t(`${copy}.body`) : ''}
        checks={ask === 'next' ? checks.checks.map((c) => ({ id: c.id, status: c.status, label: t(`examModule.checks.${c.key}`, { ...c.values, date: c.values?.date ? day(String(c.values.date), 'monthDay') : '' }) })) : undefined}
        checkStatusLabels={{ ok: t('examModule.checks.statusLabels.ok'), warn: t('examModule.checks.statusLabels.warn'), error: t('examModule.checks.statusLabels.error'), pending: t('examModule.checks.statusLabels.pending') }}
        confirmLabel={copy ? t(`${copy}.cta`) : ''}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={transition.isPending}
        confirmDisabled={ask === 'next' && checks.blocked}
        onConfirm={() => to && transition.mutate({ examId, schoolId: exam.schoolId, targetStatus: to }, { onSuccess: () => setAsk(null) })}
        onCancel={() => setAsk(null)}
      />
      <ConfirmSheet
        open={ask === 'delete'}
        tone="danger"
        title={t('examModule.confirm.delete.title')}
        body={t('examModule.confirm.delete.body')}
        confirmLabel={t('examModule.confirm.delete.cta')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={remove.isPending}
        onConfirm={() => remove.mutate({ examId, schoolId: exam.schoolId }, { onSuccess: () => void navigate({ to: '/exams' }) })}
        onCancel={() => setAsk(null)}
      />
      <Modal open={ask === 'tickets'} onClose={() => setAsk(null)} title={k('ticketsTitle')} presentation="auto">
        {sections.isError ? (
          <ErrorState title={k('classesFailed')} onRetry={sections.retry} size="card" />
        ) : sections.isLoading ? (
          <SkeletonRows rows={3} />
        ) : (
          <div className="flex flex-col gap-1">
            {sections.sections
              .filter((s) => s.keepsDailyRegister && grades.includes(s.gradeLevel ?? ''))
              .map((s) => (
                <Button key={s.sectionId} variant="plain" onClick={() => { setAsk(null); void print('admit-cards', s.sectionId) }}>
                  {s.sectionName ?? s.sectionNumber}
                </Button>
              ))}
          </div>
        )}
      </Modal>
    </>
  )
}
