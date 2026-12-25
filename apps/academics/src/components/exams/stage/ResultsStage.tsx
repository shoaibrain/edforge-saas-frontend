/**
 * An exam whose scoring has ended (design `academics-exams-results`): the
 * report cards by grade, what each student got as the server graded it, and
 * publishing them to families. Cards carry a grade and no class, so they are
 * grouped by grade.
 *
 * Not built, each waiting on the server: the report card as a page to flip
 * through, printing a class at once, holding one card back, publishing at a
 * set time and taking it back.
 */
import { useState } from 'react'
import { FileText, Table } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { useFramePage } from '@edforge/config/dock-place'
import { formatSchoolDate } from '@edforge/date-utils'
import { EmptyState, ErrorState, ListRow, GroupedList, MoreMenu, NoAccess, OfflineBanner, PageHead, SkeletonRows, useIsPhone, useMediaQuery, useOnlineStatus } from '@edforge/ui'
import type { ExamStageRead } from '../../../hooks/useExamStage'
import { useAllResultCards } from '../../../hooks/useResultCards'
import { byPosition, cardLines } from '../../../lib/exams/cards'
import { useAcademicsI18n } from '../../../lib/i18n'
import { ResultCardQuickLook } from '../detail/ResultCardsTab'
import { ExamDock, Stages, Title, useExamTrail } from './ExamHead'
import { PublishResults } from './PublishResults'

const TOUCH = '(hover: none) and (pointer: coarse)'

export function ResultsStage({ read, examId }: { read: ExamStageRead; examId: string }) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examResults.${key}`, o)
  const navigate = useNavigate()
  const phone = useIsPhone()
  // Phones and tablets in the hand carry Back in the dock (N-8).
  const docked = [useIsPhone(), useMediaQuery(TOUCH)].some(Boolean)
  const online = useOnlineStatus()
  useFramePage()

  const { exam, ctx } = read
  const ready = !!exam && exam.resultGenerationStatus === 'generated'
  const cards = useAllResultCards(examId, ctx.schoolId, ready && ctx.perms.viewCards)
  const [chosen, setChosen] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  const all = cards.data?.partial ?? []
  const published = exam?.status === 'published'
  const grades = [...new Set(all.map((c) => c.studentIdentity?.gradeLevel ?? ''))].sort((a, b) => ctx.gradeOrder.indexOf(a) - ctx.gradeOrder.indexOf(b))
  const grade = chosen ?? grades[0] ?? ''
  const rows = all.filter((c) => (c.studentIdentity?.gradeLevel ?? '') === grade).sort(byPosition)
  const subjects = [...new Set(rows.flatMap((c) => c.courseScores.map((s) => s.courseName ?? s.courseId)))]
  const open = all.find((c) => c.cardId === openId)
  const gradeName = (g: string) => (g ? ctx.gradeLabel(g) : k('noGrade'))

  const title = exam ? k('title', { exam: exam.examName }) : k('results')
  const whole = cards.data?.complete ?? false
  const sub = !exam || !whole ? '' : published
    ? [exam.publishedAt ? k('publishedOn', { date: formatSchoolDate(exam.publishedAt, 'monthDay', { calendar: ctx.calendar, language: ctx.lang }) }) : '', k(all.every((c) => c.status === 'published') ? 'withFamilies' : 'cards', { count: all.length, value: formatNumber(all.length) })].filter(Boolean).join(' · ')
    : k('cards', { count: all.length, value: formatNumber(all.length) })
  useExamTrail(examId, exam ? title : undefined)
  const toList = () => void navigate({ to: '/exams' })
  // The ledger download, search, filters, totals, subjects and scores stay on the exam's own page.
  const toTab = (tab: 'cards' | 'overview') => () => void navigate({ to: '/exams/$examId', params: { examId }, search: { tab } })
  const jobs = [{ label: k('ledger'), icon: Table, onPress: toTab('cards') }, { label: k('details'), icon: FileText, onPress: toTab('overview') }]
  const publish = exam && whole && all.length && ctx.perms.publishCards && online ? <PublishResults exam={exam} count={all.length} /> : null
  const head = docked ? (
    <>
      <ExamDock back={{ label: k('back'), href: '/academics/exams', onPress: toList }} more={jobs} />
      <Title title={title} sub={sub} />
    </>
  ) : (
    <PageHead title={title} sub={sub} actions={<div className="flex items-center gap-2">{publish}<MoreMenu label={k('more')} items={jobs.map((j) => ({ label: j.label, onSelect: j.onPress }))} /></div>} />
  )

  if (read.denied || !ctx.perms.viewCards) return <NoAccess title={k('denyTitle')} who={k('denyWho')} back={{ label: k('back'), href: '/home' }} />
  const failed = read.error || cards.isError
  if (failed || read.loading || !exam || (ready && cards.isLoading))
    return (
      <>
        {head}
        {failed ? (
          <ErrorState title={k('errorTitle')} size="card" onRetry={() => { read.reload(); void cards.refetch() }} />
        ) : (
          <div role="status" aria-label={k('loading')}><SkeletonRows rows={8} className="rounded-xl bg-background-secondary" /></div>
        )}
      </>
    )

  const grading = (c: ResultCardResponseDto) => cardLines(c).map((l) => `${l.name} ${l.grade}`).join(' · ')
  return (
    <>
      {head}
      {online ? null : <OfflineBanner offline message={k('offline')} className="mb-3.5" />}
      <Stages at="results" words={k} note={published ? k('corrected') : undefined} />
      {docked && publish ? <div className="mb-5">{publish}</div> : null}
      {exam.examType === 'final' && !published ? <p className="mx-1 mb-4 text-phone-footnote text-text-secondary">{t('examModule.hero.finalWaits')}</p> : null}
      {!ready ? (
        <EmptyState title={exam.resultGenerationStatus === 'failed' ? k('failedTitle') : k('buildingTitle')} description={exam.resultGenerationStatus === 'failed' ? k('failedBody') : k('buildingBody')} />
      ) : !all.length ? (
        <EmptyState title={k('emptyTitle')} description={k('emptyBody')} />
      ) : (
        <>
          {whole ? null : <p role="alert" className="mx-1 mb-4 text-phone-footnote text-state-warning-fg">{k('partial', { value: formatNumber(all.length) })}</p>}
          <h2 className="mx-1 mb-2 text-phone-headline font-bold">{k('reportCards')}</h2>
          <div role="group" aria-label={k('byGrade')} className="mb-6 flex flex-wrap gap-2">
            {grades.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={g === grade}
                onClick={() => setChosen(g)}
                className="min-h-14 min-w-28 rounded-xl border-2 border-transparent bg-background-secondary px-3 py-2 text-left aria-pressed:border-tint"
              >
                <span className="block text-phone-subhead font-semibold">{gradeName(g)}</span>
                <span className="block text-phone-footnote text-text-secondary">{k(published ? 'sent' : 'ready', { value: formatNumber(all.filter((c) => (c.studentIdentity?.gradeLevel ?? '') === g).length) })}</span>
              </button>
            ))}
          </div>
          {phone ? (
            <GroupedList aria-label={gradeName(grade)}>
              {rows.map((c) => (
                <ListRow key={c.cardId} title={c.studentIdentity?.legalName} subtitle={grading(c)} onPress={() => setOpenId(c.cardId)} />
              ))}
            </GroupedList>
          ) : (
            <div className="overflow-x-auto rounded-xl bg-background-secondary">
              <table aria-label={gradeName(grade)} className="w-full border-collapse text-left text-phone-footnote">
                <thead>
                  <tr>
                    <th scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{k('student')}</th>
                    {subjects.map((s) => (
                      <th key={s} scope="col" className="px-3 py-2.5 font-semibold text-text-secondary">{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.cardId} className="border-t border-border-secondary">
                      <th scope="row" className="h-12 px-3 font-semibold">
                        <button type="button" className="min-h-11 text-left font-semibold" onClick={() => setOpenId(c.cardId)}>{c.studentIdentity?.legalName}</button>
                      </th>
                      {subjects.map((s) => {
                        const line = cardLines(c).find((l) => l.name === s)
                        return <td key={s} className={line?.ng ? 'px-3 font-semibold text-state-danger-fg' : 'px-3'}>{line?.grade}</td>
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {open ? <ResultCardQuickLook key={open.cardId} ctx={ctx} exam={exam} card={open} canEdit={ctx.perms.editCards && !published && open.status !== 'published'} onClose={() => setOpenId(null)} /> : null}
    </>
  )
}
