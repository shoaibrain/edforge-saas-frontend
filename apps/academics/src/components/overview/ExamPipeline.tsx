/**
 * Exams · where each one is (Overview.dc.html `ex-pipe`): five columns by
 * status, each exam with one line. Marks percentages and subject counts wait
 * for the year summary (B22).
 */
import type { ExamResponseDto, ExamStatus } from '@aibrains/shared-types'
import { cn } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { ExamStatusChip } from '../exams/ExamStatusChip'
import { EXAM_STATUSES } from '../../lib/exams/status'
import { gradeListLabel } from '../../lib/exams/grades'
import { mayHaveStopped } from '../../lib/exams/list-view'
import { endState } from '../../lib/exams/dates'
import { useAcademicsI18n } from '../../lib/i18n'
import type { ExamsContext } from '../../hooks/useExamsContext'

export function ExamPipeline({ ctx, exams, draftsWithoutPapers, onOpen }: { ctx: ExamsContext; exams: readonly ExamResponseDto[]; draftsWithoutPapers: ReadonlySet<string>; onOpen: (e: ExamResponseDto) => void }) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`moduleOverview.today.pipeline.${key}`, o)
  const day = (d: string) => formatSchoolDate(d, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })
  const line = (e: ExamResponseDto): { text: string; warn?: boolean } => {
    switch (e.status as ExamStatus) {
      case 'draft':
        return { text: `${k('grades', { grades: gradeListLabel(e.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel) })}${draftsWithoutPapers.has(e.examId) ? ` · ${k('noSubjects')}` : ''}` }
      case 'scheduled':
        return { text: k('starts', { date: day(e.startDate) }) }
      case 'in_progress': {
        const end = endState(e.endDate, ctx.today)
        return { text: end === 'endsToday' ? k('endsToday') : end === 'ended' ? k('ended', { date: day(e.endDate) }) : k('ends', { date: day(e.endDate) }), warn: end !== 'ends' }
      }
      case 'closed':
        return e.resultGenerationStatus === 'failed' || mayHaveStopped(e) ? { text: k('failed'), warn: true } : e.resultGenerationStatus === 'generated' ? { text: k('ready') } : { text: k('building') }
      case 'published':
        return { text: k('published', { date: day(e.updatedAt.slice(0, 10)) }) }
    }
  }
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
      {EXAM_STATUSES.map((s) => {
        const list = exams.filter((e) => e.status === s)
        return (
          <section key={s} aria-label={t(`examModule.status.${s}`)} className="flex flex-col gap-2 rounded-2xl bg-[rgb(var(--background-primary))] p-3">
            <span className="flex items-center gap-2">
              <ExamStatusChip status={s} />
              <b className="text-sm tabular-nums text-[rgb(var(--text-secondary))]">{list.length}</b>
            </span>
            {list.length === 0 ? (
              <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('none')}</span>
            ) : (
              list.slice(0, 5).map((e) => {
                const l = line(e)
                return (
                  <button key={e.examId} type="button" onClick={() => onOpen(e)} className="rounded-xl bg-[rgb(var(--background-secondary))] px-3 py-2 text-left hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]">
                    <b className="block truncate text-sm font-semibold text-[rgb(var(--text-primary))]">{e.examName}</b>
                    <span className={cn('block text-xs', l.warn ? 'font-semibold text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-secondary))]')}>{l.text}</span>
                  </button>
                )
              })
            )}
            {list.length > 5 && <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('more', { count: list.length - 5 })}</span>}
          </section>
        )
      })}
    </div>
  )
}
