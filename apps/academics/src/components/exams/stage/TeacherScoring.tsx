/**
 * Scoring, as a teacher sees it (design `academics-exams-scoring-teacher`):
 * only their own papers and where each stands. Each opens Enter scores;
 * checking and sending back belong to the leaders, so none of it shows here.
 *
 * Not built yet, with what each waits on: who will check a sent paper (no one
 * is assigned until they do), who entered the other part (no writer per part)
 * and the time scores close (the exam has none).
 */
import { useNavigate } from '@tanstack/react-router'
import { FileText, PenLine } from 'lucide-react'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate, formatSchoolTime, useSchoolSettings } from '@edforge/date-utils'
import { EmptyState, ErrorState, FactsLine, NoAccess, OfflineBanner, PageHead, RecordGroup, RecordRow, Segmented, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import type { ClassPaper } from '../../../lib/exams/stage'
import { gradeListLabel } from '../../../lib/exams/grades'
import { ExamDock, Title, useExamTrail } from './ExamHead'
import { useAcademicsI18n } from '../../../lib/i18n'

const TOUCH = '(pointer: coarse)'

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
  useExamTrail(examId, exam?.examName)
  const grades = exam?.gradeLevels?.length ? k('grades', { grades: gradeListLabel(exam.gradeLevels, ctx.gradeOrder, ctx.gradeLabel, (from, to) => t('examSchedule.span', { from, to })) }) : ''
  const toList = () => void navigate({ to: '/exams' })
  const head = docked ? (
    <>
      <ExamDock back={{ label: k('back'), href: '/academics/exams', onPress: toList }} />
      <Title title={exam?.examName ?? k('title')} sub={grades} />
    </>
  ) : (
    <PageHead title={exam?.examName ?? k('title')} sub={grades} />
  )

  if (read.denied) return <>{<NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />}</>
  if (read.error) return <>{head}<ErrorState title={k('errorTitle')} onRetry={read.reload} size="card" /></>
  if (read.loading) return <>{head}<div role="status" aria-label={k('loading')}><SkeletonRows rows={6} className="rounded-xl bg-background-secondary" /></div></>

  const stages = (
    <div className="mb-5 flex flex-wrap items-center gap-3">
      <Segmented
        aria-label={k('stage')}
        value="scoring"
        onChange={(to) => { if (to === 'schedule') void navigate({ to: '/exams/$examId', params: { examId }, search: { stage: 'schedule' } }) }}
        options={[
          { value: 'schedule', label: k('schedule') },
          { value: 'scoring', label: k('scoring') },
          { value: 'results', label: k('results'), disabled: true },
        ]}
      />
      {papers.length ? <span className="text-phone-footnote text-text-secondary">{k('note')}</span> : null}
    </div>
  )

  if (!papers.length) return <>{head}{stages}<EmptyState icon={<FileText aria-hidden="true" />} title={k('emptyTitle', { exam: exam?.examName })} description={k('emptyBody')} /></>

  const open = papers.filter((p) => p.stage === 'entering')
  const sent = papers.filter((p) => p.stage === 'submitted')
  const checked = papers.filter((p) => p.stage === 'checked' || p.stage === 'locked')
  const day = (at: string | undefined) => (at ? formatSchoolDate(at, 'monthDay', { timeZone }) : '')

  const line = (p: ClassPaper) => {
    if (p.returned) return k('returned', { note: p.returned.returnNote })
    if (p.stage === 'submitted') return k('sentOn', { date: [day(p.sentAt), p.sentAt ? formatSchoolTime(p.sentAt, { timeZone, language: ctx.lang }) : ''].filter(Boolean).join(', ') })
    if (p.stage !== 'entering') return p.checkedBy ? k('checkedByOn', { name: p.checkedBy, date: day(p.checkedAt) }) : k('checkedOn', { date: day(p.checkedAt) })
    return p.parts
      .map((s) => {
        const n = { n: s.progress.entered, all: s.progress.students - s.progress.notTaking }
        return p.parts.length > 1 ? k('partIn', { ...n, part: s.partLabel ?? s.part }) : k('entered', n)
      })
      .join(' · ')
  }
  const toScores = (p: ClassPaper) => () => void navigate({ to: '/classrooms/$sectionId/marks', params: { sectionId: p.sectionId }, search: { exam: examId } })

  const group = (heading: string, rows: ClassPaper[], job: boolean) =>
    rows.length ? (
      <RecordGroup heading={heading} className="[&_li+li]:border-t-[0.5px] [&_li+li]:border-[rgb(var(--separator))] [&>h2]:mx-1 [&>h2]:mb-2 [&>h2]:font-display [&>h2]:text-lg [&>h2]:leading-6.5 [&>h2]:text-text-primary [&>h2]:[font-variation-settings:'wdth'_88]">
        {rows.map((p) => (
          <RecordRow
            key={p.key}
            lead={phone ? undefined : <span className="w-13 flex-none text-lg leading-6.5 font-bold">{p.sectionName}</span>}
            title={`${p.courseName} · ${p.sectionName}`}
            sub={line(p)}
            subTone={p.returned ? 'warn' : undefined}
            {...(job ? { job: { label: k('enter'), icon: <PenLine aria-hidden="true" />, onPress: toScores(p) } } : { onPress: toScores(p) })}
          />
        ))}
      </RecordGroup>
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
      {online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />}
      {stages}
      <FactsLine variant="sentence" className="mb-6" label={k('summary')} items={facts} />
      {!open.length ? <p className="mx-1 -mt-2 mb-6 text-phone-footnote text-text-secondary">{k('nothingLeft')}</p> : null}
      {group(k('toFinish'), open, true)}
      {group(k('sentGroup'), sent, false)}
      {group(k('checkedGroup'), checked, false)}
    </>
  )
}
