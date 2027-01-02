/**
 * Scoring, as a teacher sees it (design `academics-exams-scoring-teacher`):
 * only their own papers and where each stands. Each opens Enter scores;
 * checking and sending back belong to the leaders, so none of it shows here.
 *
 * Not built yet, with what each waits on: who will check a sent paper (no one
 * is assigned until they do), who entered the other part (no writer per part)
 * and the time scores close (the exam has none).
 */
import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ChevronRight, FileText, PenLine } from 'lucide-react'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, useSchoolSettings } from '@edforge/date-utils'
import { EmptyState, ErrorState, FactsLine, JobChip, NoAccess, OfflineBanner, PageHead, Skeleton, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus, focusRing } from '@edforge/ui'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import type { ClassPaper } from '../../../lib/exams/stage'
import { gradeListLabel } from '../../../lib/exams/grades'
import { ExamDock, Stages, Title, useExamTrail } from './ExamHead'
import { useAcademicsI18n } from '../../../lib/i18n'
import { publishNoTrail } from '../../../lib/classroom-title'

const TOUCH = '(pointer: coarse)'
const ROW = 'flex min-h-16 w-full items-center gap-3 border-0 border-t-[0.5px] border-solid border-separator px-4 py-2 leading-[1.4] first:border-t-0'

export function TeacherScoring({ read, examId }: { read: ExamStageRead; examId: string }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examScoring.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  const timeZone = useSchoolSettings()?.timezone
  const online = useOnlineStatus()
  useFramePage()
  // Phones and tablets in the hand carry Back and the actions in the dock (N-8).
  const docked = [useIsPhone(), useMediaQuery(TOUCH)].some(Boolean)

  const { exam, papers, ctx } = read
  // A refused page has no way back but its own.
  useExamTrail(examId, read.denied ? undefined : exam?.examName)
  useEffect(() => (read.denied ? publishNoTrail(examId) : undefined), [read.denied, examId])
  const grades = exam?.gradeLevels?.length ? k('grades', { grades: gradeListLabel(exam.gradeLevels, ctx.gradeOrder, ctx.gradeLabel, (from, to) => t('examSchedule.span', { from, to })) }) : ''
  const toList = () => void navigate({ to: '/exams' })
  // A phone names the page itself; wider screens draw the page head, and a screen in the hand has Back in the dock.
  const head = (
    <>
      {docked ? <ExamDock back={{ label: k('back'), href: '/academics/exams', onPress: toList }} /> : null}
      {phone ? <Title title={exam?.examName ?? k('title')} sub={grades} subClassName="mt-1.5 leading-5.5" /> : <PageHead title={exam?.examName ?? k('title')} sub={grades} schoolLine={docked} className="[&_h1+*>button]:mt-0.5" />}
    </>
  )

  if (read.denied) return <>{head}<NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('backToday'), href: '/home' }} /></>
  if (read.error) return <>{head}<ErrorState title={k('errorTitle')} description={k('errorBody')} onRetry={read.reload} size="card" /></>
  if (read.loading)
    return (
      <>
        {head}
        {online ? null : <OfflineBanner offline className="offline-line mb-3.5" />}
        <div role="status" aria-label={k('loading')}>
          <Skeleton className="mb-5 h-9 w-80 rounded-[10px]" />
          <SkeletonRows rows={6} />
        </div>
      </>
    )

  const stages = (
    <Stages at="scoring" words={k} noteClassName="leading-4.5" note={papers.length ? k('note') : undefined} onSchedule={() => void navigate({ to: '/exams/$examId', params: { examId }, search: { stage: 'schedule' } })} />
  )

  if (!papers.length) return <>{head}{stages}<EmptyState icon={<FileText aria-hidden="true" />} title={k('emptyTitle', { exam: exam?.examName })} description={k('emptyBody')} /></>

  const open = papers.filter((p) => p.stage === 'entering')
  const sent = papers.filter((p) => p.stage === 'submitted')
  const checked = papers.filter((p) => p.stage === 'checked' || p.stage === 'locked')
  const day = (at: string | undefined) => (at ? formatSchoolDate(at, 'monthDay', { timeZone }) : '')

  const stamp = (at: string | undefined) => (at ? `${day(at)}, ${formatSchoolTime(at, { timeZone, language: ctx.lang })}` : '')

  const line = (p: ClassPaper) => {
    // No name for who sent it back: the server names who sent and who checked, not who returned.
    if (p.returned) return p.returned.returnedAt ? k('returnedOn', { date: stamp(p.returned.returnedAt), note: p.returned.returnNote }) : k('returned', { note: p.returned.returnNote })
    if (p.stage === 'submitted') return k('sentOn', { date: stamp(p.sentAt) })
    if (p.stage !== 'entering') return p.checkedBy ? k('checkedByOn', { name: p.checkedBy, date: day(p.checkedAt) }) : k('checkedOn', { date: day(p.checkedAt) })
    return p.parts
      .map((s) => {
        const n = { n: s.progress.entered, all: s.progress.students - s.progress.notTaking }
        return p.parts.length > 1 ? k('partIn', { ...n, part: s.partLabel ?? s.part }) : k('entered', n)
      })
      .join(' · ')
  }
  const toScores = (p: ClassPaper) => () => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId: p.sectionId }, search: { exam: examId } })
  const scoresHref = (p: ClassPaper) => `/academics/classrooms/${p.sectionId}/marks?exam=${examId}`

  const row = (p: ClassPaper, job: boolean) => {
    const body = (
      <>
        {phone ? null : <span className="w-13 flex-none whitespace-nowrap text-lg leading-5.5 font-bold tracking-[-0.01em]">{p.sectionName}</span>}
        <span className="min-w-0 flex-1">
          <span className="block text-phone-subhead leading-5 font-semibold">{`${p.courseName} · ${p.sectionName}`}</span>
          <span className="block text-phone-footnote leading-4.5 text-text-secondary">{line(p)}</span>
        </span>
      </>
    )
    return job ? (
      <div key={p.key} className={ROW}>
        {body}
        {/* Drawn at 36px on touch too; the chip's own overlay keeps the 44px target. */}
        <JobChip icon={<PenLine aria-hidden="true" />} onSelect={toScores(p)} className="touch:h-9 touch:pl-3 touch:pr-3.5 touch:text-sm">{k('enter')}</JobChip>
      </div>
    ) : (
      <a key={p.key} href={scoresHref(p)} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); toScores(p)() }} className={`${ROW} text-inherit no-underline hover:bg-background-tertiary/50 ${focusRing}`}>
        {body}
        <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-text-tertiary" />
      </a>
    )
  }

  // The academics list (`.lgrp` of `.li`): one surface, a hairline between rows.
  const group = (heading: string, rows: ClassPaper[], job: boolean) =>
    rows.length ? (
      <section aria-label={heading} className="mb-6 flex flex-col gap-2">
        <h2 className="ef-display m-0 px-1 text-lg leading-6.5 font-semibold text-text-primary">{heading}</h2>
        <div className="overflow-hidden rounded-[var(--radius-md)] bg-background-secondary">{rows.map((p) => row(p, job))}</div>
      </section>
    ) : null

  const facts = [
    { value: papers.length, label: k('facts.papers', { count: papers.length }) },
    ...(open.length ? [{ value: open.length, label: k('facts.toFinish') }] : []),
    ...(sent.length ? [{ value: sent.length, label: k('facts.sent') }] : []),
    { value: checked.length, label: k('facts.checked') },
  ]

  return (
    <>
      {head}
      {online ? null : <OfflineBanner offline message={k('offlineSince', { time: formatSchoolTime(new Date(read.readAt).toISOString(), { timeZone, language: ctx.lang }) })} className="offline-line [&>svg]:h-4.5 [&>svg]:w-4.5" />}
      {stages}
      <FactsLine variant="sentence" className="mb-6" label={k('summary')} items={facts} />
      {!open.length ? <p className="mx-1 -mt-2 mb-6 text-phone-footnote text-text-secondary">{k('nothingLeft')}</p> : null}
      {group(k('toFinish'), open, true)}
      {group(k('sentGroup'), sent, false)}
      {group(k('checkedGroup'), checked, false)}
    </>
  )
}
