/**
 * An exam before it is scored (design `academics-exams-exam`): its papers laid
 * out by day. A new exam with no papers says what to do next.
 *
 * The design moves an exam between stages by itself; the server moves it only
 * when asked, so that step is the page's one filled button for those who may
 * take it. Not built yet, with what each waits on: who sets each paper and who
 * proctors it, and the hall (the papers carry neither).
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { FileText, Printer } from 'lucide-react'
import { useFramePage } from '@edforge/config/dock-place'
import type { DockPlace } from '@edforge/config/dock-place'
import { addIsoDays, formatSchoolDate, formatSchoolTime, schoolDateRangeParts } from '@edforge/date-utils'
import { Button, ConfirmSheet, EmptyState, ErrorState, FactsLine, Modal, MoreMenu, NoAccess, OfflineBanner, PageHead, Segmented, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import { useExamSchedule } from '../../../hooks/useExamSchedule'
import { useDeleteExam, useTransitionExamStatus } from '../../../hooks/useExams'
import { useAllSchoolSections } from '../../../hooks/useSections'
import { examAbilities, deleteAllowed } from '../../../lib/exams/abilities'
import { insideTerm } from '../../../lib/exams/dates'
import { termOf } from '../../../lib/exams/list-view'
import { gradeListLabel } from '../../../lib/exams/grades'
import { gradesWithoutPaper } from '../../../lib/exams/papers'
import { scheduleChecks, startChecks } from '../../../lib/exams/readiness'
import { backStatus, nextStatus, transitionCopyKey } from '../../../lib/exams/status'
import type { ExamDay, ScheduledPaper } from '../../../lib/exams/schedule'
import { examPdf } from '../../../services/exam-papers.service'
import { saveFile } from '../../../lib/download'
import { ExamDock, Title, useExamTrail } from './ExamHead'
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
  const [ask, setAsk] = useState<'next' | 'back' | 'delete' | 'tickets' | null>(null)
  const [picked, setPicked] = useState<string>()
  const [printFailed, setPrintFailed] = useState(false)
  const sections = useAllSchoolSections(ctx.schoolId, ask === 'tickets' ? exam?.academicYearId : undefined)

  const toList = () => void navigate({ to: '/exams' })
  const back = docked ? undefined : { label: k('back'), onPress: toList }
  if (read.denied) return <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />
  if (read.error || schedule.failed)
    return (
      <>
        <PageHead title={exam?.examName ?? k('title')} back={back} />
        <ErrorState title={k('errorTitle')} size="card" onRetry={() => { read.reload(); schedule.reload() }} />
      </>
    )
  if (read.loading || schedule.loading || !exam)
    return (
      <>
        <PageHead title={exam?.examName ?? k('title')} back={back} />
        <div role="status" aria-label={k('loading')}><SkeletonRows rows={6} className="rounded-xl bg-background-secondary" /></div>
      </>
    )

  const abilities = examAbilities({ can: ctx.perms, status: exam.status })
  const staff = ctx.perms.enterMarks || ctx.perms.transition
  const term = termOf(exam, ctx.terms)
  const grades = exam.gradeLevels ?? []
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
  const range = sameMonth ? k('span', { from: day(exam.startDate, 'monthDay'), to: Number(exam.endDate.slice(8, 10)) }) : parts?.primary
  const opens = exam.endDate ? addIsoDays(exam.endDate, 1) : ''
  // The day after the last paper, unless that falls on a weekend: then no day is promised.
  const weekend = opens ? [0, 6].includes(new Date(`${opens}T00:00:00Z`).getUTCDay()) : true
  const note = !opens ? '' : weekend ? k('note', { date: day(exam.endDate, 'monthDay') }) : k('noteOpens', { date: `${weekday(opens)}, ${day(opens, 'monthDay')}` })
  const sub = [term?.name, grades.length ? k('grades', { grades: gradeListLabel(grades, ctx.gradeOrder, ctx.gradeLabel, (from, to) => k('span', { from, to })) }) : ''].filter(Boolean).join(' · ')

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
    ...(abilities.delete && deleteAllowed(exam.status, 0) ? [{ label: t('examModule.hero.menu.delete'), danger: true, onSelect: () => setAsk('delete') }] : []),
  ]
  const printable = abilities.transition && count > 0
  const nextLabel = next && abilities.transition && count > 0 ? t(`${transitionCopyKey(exam.status, next)}.cta`) : null
  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {printable ? (
        <>
          <Button variant="gray" disabled={!online} onClick={() => void print('routine')}><Printer aria-hidden="true" />{k('print')}</Button>
          <Button variant="gray" disabled={!online} onClick={() => setAsk('tickets')}><Printer aria-hidden="true" />{k('tickets')}</Button>
        </>
      ) : null}
      {nextLabel ? <Button variant="filled" disabled={!online} onClick={() => setAsk('next')}>{nextLabel}</Button> : null}
      {menu.length ? <MoreMenu label={t('examModule.hero.menu.label')} items={menu} /> : null}
    </div>
  )
  const jobs: DockPlace['jobs'] = {
    ...(printable && online ? { [k('print')]: { onPress: () => void print('routine'), icon: Printer, style: 'quiet' as const } } : {}),
    ...(nextLabel && online ? { [nextLabel]: { onPress: () => setAsk('next'), style: 'filled' as const } } : {}),
  }
  const more = [...(printable && online ? [{ label: k('tickets'), icon: Printer, onPress: () => setAsk('tickets') }] : []), ...menu.map((m) => ({ label: m.label, onPress: m.onSelect }))]

  const card = (p: ScheduledPaper) => (
    <li key={p.key} className="border-b border-border-secondary py-2.5 last:border-0">
      <span className="block text-phone-footnote font-semibold text-text-primary">{[p.name, p.grades.map(ctx.gradeLabel).join(', ')].filter(Boolean).join(' · ')}</span>
      <span className="block text-xs text-text-secondary tabular-nums">{times(p)}</span>
    </li>
  )
  const dayHead = (d: ExamDay) => (
    <h3 className="m-0">
      <span className="block text-phone-subhead font-bold text-text-primary">{d.date ? weekday(d.date) : k('noDay')}</span>
      <span className="block text-xs font-normal text-text-secondary">{[d.date ? day(d.date, 'monthDayLong') : '', k('papersOnDay', { count: d.papers.length })].filter(Boolean).join(' · ')}</span>
    </h3>
  )

  const shown = schedule.days.find((d) => d.date === picked) ?? schedule.days[0]
  const body =
    count === 0 ? (
      <>
        {abilities.edit ? (
          <EmptyState
            icon={<FileText aria-hidden="true" />}
            title={k('addTitle')}
            description={k('addBody')}
            action={<Button variant="filled" onClick={() => void navigate({ to: '/exams/$examId/edit', params: { examId } })}>{k('add')}</Button>}
          />
        ) : (
          <p className="text-phone-footnote text-text-secondary">{k('waiting')}</p>
        )}
      </>
    ) : (
      <>
        <FactsLine
          variant="sentence"
          className="mb-5"
          label={k('summary')}
          items={[
            { value: formatNumber(count), label: k('facts.papers', { count }) },
            ...(schedule.classes ? [{ value: formatNumber(schedule.classes), label: k('facts.classes', { count: schedule.classes }) }] : []),
            ...(range ? [{ value: range, label: '' }] : []),
          ]}
        />
        <h2 className="mx-1 mb-3 text-phone-subhead font-bold">{k('heading')}</h2>
        {phone && shown ? (
          <>
            <div role="group" aria-label={k('days')} className="mb-3 flex gap-2 overflow-x-auto p-0.5">
              {schedule.days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  aria-pressed={d === shown}
                  onClick={() => setPicked(d.date)}
                  className="flex min-h-16 min-w-16 flex-none flex-col items-center justify-center rounded-xl bg-background-secondary text-text-primary aria-pressed:bg-[rgb(var(--tint)/0.12)] aria-pressed:ring-1 aria-pressed:ring-[rgb(var(--tint))]"
                >
                  {d.date ? (
                    <>
                      <span className="text-xs">{weekday(d.date).slice(0, 3)}</span>
                      <span className="text-phone-title3 font-bold tabular-nums">{dayNumber(d.date)}</span>
                      <span className="text-xs">{monthName(d.date)}</span>
                    </>
                  ) : (
                    <span className="text-xs">{k('noDay')}</span>
                  )}
                </button>
              ))}
            </div>
            <ul className="m-0 list-none px-1 py-0">{shown.papers.map(card)}</ul>
          </>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] items-start gap-3">
            {schedule.days.map((d) => (
              <section key={d.date} className="px-1">
                <div className="border-b-2 border-text-primary pb-2">{dayHead(d)}</div>
                <ul className="m-0 list-none p-0">{d.papers.map(card)}</ul>
              </section>
            ))}
          </div>
        )}
      </>
    )

  return (
    <>
      {docked ? (
        <>
          <ExamDock back={{ label: k('back'), href: '/academics/exams', onPress: toList }} jobs={jobs} more={more} />
          <Title title={exam.examName} sub={sub} />
        </>
      ) : (
        <PageHead title={exam.examName} sub={sub} actions={actions} />
      )}
      {online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />}
      {printFailed ? <p role="alert" className="mb-3 text-phone-footnote text-state-danger-fg">{k('printFailed')}</p> : null}
      {staff ? (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Segmented
            aria-label={k('stage')}
            value="schedule"
            onChange={(to) => { if (to === 'scoring') void navigate({ to: '/exams/$examId', params: { examId } }) }}
            options={[
              { value: 'schedule', label: k('schedule') },
              { value: 'scoring', label: k('scoring'), disabled: exam.status !== 'in_progress' },
              { value: 'results', label: k('results'), disabled: true },
            ]}
          />
          <span className="text-phone-footnote text-text-secondary">{note}</span>
        </div>
      ) : null}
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
