/**
 * Exam details (/academics/exams/:examId) — wave-4 page (plan §5.3,
 * ExamDetail.dc.html). Route trace: shell `academicsRoute` → academics
 * `examDetailRoute` (/exams/$examId) → routes/exams/$examId.tsx → this page.
 * Hero, then four tabs with one panel each: Overview, Subjects, Marks, Result
 * cards (`?tab`). On a phone the default tab is E2 (components/exams/phone).
 */
import { useCallback } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { readApiError } from '@edforge/api-client/errors'
import { EmptyState, LoadingState, NoAccess, ReadState, Tabs, useIsPhone } from '@edforge/ui'
import { ExamHero } from '../../components/exams/detail/ExamHero'
import { ExamOverviewTab } from '../../components/exams/detail/ExamOverviewTab'
import { ExamSubjectsList } from '../../components/exams/detail/ExamSubjectsList'
import { MarksTab } from '../../components/exams/detail/MarksTab'
import { ResultCardsTab } from '../../components/exams/detail/ResultCardsTab'
import { PhoneExam } from '../../components/exams/phone/PhoneExam'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useExam } from '../../hooks/useExams'
import { useExamDetail, useMyExamCourseIds } from '../../hooks/useExamDetail'
import { useAllResultCards } from '../../hooks/useResultCards'
import { useStaffNames } from '../../hooks/useStaff'
import { examAbilities } from '../../lib/exams/abilities'
import { cardStats } from '../../lib/exams/cards'
import { validateExamDetailSearch, type DetailTab, type ExamDetailSearch } from '../../lib/exams/search'
import { useAcademicsI18n } from '../../lib/i18n'
import { failedReads } from '../../lib/exams/reads'

export function ExamDetailPage() {
  const { t, formatNumber } = useAcademicsI18n()
  const isPhone = useIsPhone()
  const navigate = useNavigate()
  const { examId } = useParams({ strict: false }) as { examId: string }
  const search = validateExamDetailSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const ctx = useExamsContext()
  const examQuery = useExam(examId, ctx.schoolId, ctx.perms.view)
  const exam = examQuery.data
  const data = useExamDetail(exam, ctx.schoolId, ctx.perms.view)
  const scoped = ctx.perms.enterMarks && !ctx.perms.transition
  const { ids: mine, reads: mineReads } = useMyExamCourseIds(exam, ctx.schoolId, scoped)
  const abilities = examAbilities({ can: ctx.perms, status: exam?.status, mine })
  const generated = exam?.resultGenerationStatus === 'generated'
  const cards = useAllResultCards(examId, ctx.schoolId, !!exam && generated && ctx.perms.viewCards)
  const stats = cardStats(cards.data?.items ?? null, ctx.scheme)
  const staffName = useStaffNames(ctx.schoolId, t('examModule.list.quick.someone'), ctx.perms.view, [exam?.createdBy, exam?.updatedBy])

  const set = useCallback(
    (patch: Partial<ExamDetailSearch>) => navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true }),
    [navigate],
  )

  if (!ctx.perms.view || readApiError(examQuery.error).status === 403) {
    return <NoAccess title={t('noAccess.exam')} who={t('noAccess.examWho')} />
  }
  if (examQuery.isLoading) return <LoadingState className="py-24" label={t('examModule.detail.loading')} />
  const notFound = <div className="p-6"><EmptyState title={t('examModule.detail.notFoundTitle')} description={t('examModule.detail.notFoundDescription')} /></div>
  if (!exam && readApiError(examQuery.error).status === 404) return notFound
  const failed = failedReads([examQuery, ...(exam ? [...data.reads, ...mineReads] : [])])
  if (failed.length) return <div className="p-6"><ReadState reads={failed}>{null}</ReadState></div>
  if (!exam) return notFound

  const closedish = exam.status === 'closed' || exam.status === 'published'
  const tab: DetailTab = search.tab ?? (closedish ? 'cards' : 'overview')
  const cardCount = generated ? (cards.data?.items?.length ?? (cards.data ? cards.data.partial.length : null)) : null
  const draftCards = cards.data?.items ? cards.data.items.filter((c) => c.status === 'draft').length : null
  const cardsBadge = !closedish ? '—' : exam.resultGenerationStatus === 'failed' ? '!' : exam.resultGenerationStatus !== 'generated' ? '…' : cardCount === null ? '—' : `${formatNumber(cardCount)}${cards.data && !cards.data.complete ? '+' : ''}`
  const marking = exam.status !== 'draft' && exam.status !== 'scheduled'
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.tabs.${key}`, o)
  const panelId = (id: string) => `exam-panel-${id}`

  // On a phone the exam itself is one screen (E2); its tabs open as their own screens.
  if (isPhone && (!search.tab || search.tab === 'overview')) {
    return <PhoneExam ctx={ctx} exam={exam} data={data} abilities={abilities} teacher={scoped} draftCards={draftCards} withNg={stats?.withNg ?? null} onMarks={(grade) => set({ tab: 'marks', grade })} />
  }
  // Mark entry is a task screen on a phone: it owns the screen and brings its own way back.
  if (isPhone && tab === 'marks') {
    return <MarksTab ctx={ctx} exam={exam} data={data} abilities={abilities} mine={mine} search={search} set={set} onBack={() => set({ tab: 'overview' })} />
  }

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <ExamHero ctx={ctx} exam={exam} data={data} abilities={abilities} teacher={scoped} draftCards={draftCards} withNg={stats?.withNg ?? null} onClosed={() => set({ tab: 'cards' })} />
      <Tabs
        aria-label={k('label')}
        value={tab}
        onChange={(v) => set({ tab: v as DetailTab, card: undefined })}
        tabs={[
          { id: 'overview', label: k('overview'), panelId: panelId('overview') },
          { id: 'subjects', label: k('subjects'), count: data.papers.length, panelId: panelId('subjects') },
          { id: 'marks', label: k('marks'), badge: marking && data.pct !== null ? `${formatNumber(data.pct)}%` : '—', badgeLabel: marking && data.pct !== null ? k('marksBadge', { pct: data.pct }) : k('marksNone'), panelId: panelId('marks') },
          { id: 'cards', label: k('cards'), badge: cardsBadge, badgeLabel: k('cardsBadge', { badge: cardsBadge }), panelId: panelId('cards') },
        ]}
      />
      <div id={panelId(tab)} role="tabpanel" aria-labelledby={`${panelId(tab)}-tab`}>
        {tab === 'overview' && <ExamOverviewTab ctx={ctx} exam={exam} data={data} cardCount={cardCount} staffName={staffName} onOpenMarks={() => set({ tab: 'marks' })} />}
        {tab === 'subjects' && (
          <ExamSubjectsList
            ctx={ctx}
            exam={exam}
            papers={data.papers}
            courses={data.courses}
            canEdit={abilities.edit}
            canEverEdit={ctx.perms.edit}
            onEdit={() => navigate({ to: '/exams/$examId/edit', params: { examId: exam.examId }, hash: 'sec-subjects' })}
          />
        )}
        {tab === 'marks' && <MarksTab ctx={ctx} exam={exam} data={data} abilities={abilities} mine={mine} search={search} set={set} />}
        {tab === 'cards' && <ResultCardsTab ctx={ctx} exam={exam} abilities={abilities} search={search} set={set} />}
      </div>
    </div>
  )
}
