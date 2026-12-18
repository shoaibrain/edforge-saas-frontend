/**
 * The record's Results: the published result card of one exam (the latest by
 * default), its GPA and place in the class, and the marks per subject.
 * Only published cards are read; a draft never shows here.
 */
import { PillSelect, Skeleton } from '@edforge/ui'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../lib/i18n'
import { Dot, Facts, RecordCard } from './RecordParts'
import type { RecordClass } from './useRecordClass'

export interface ResultsPaneProps {
  cards: readonly ResultCardResponseDto[]
  loading: boolean
  error: boolean
  cardId: string | undefined
  onPick: (cardId: string) => void
  examName: (examId: string) => string
  klass: RecordClass
  gradeLabel: string
}

const CELL = 'px-4 py-3 text-start text-[0.8125rem] leading-[1.125rem]'

export function ResultsPane({ cards, loading, error, cardId, onPick, examName, klass, gradeLabel }: ResultsPaneProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentRecord.results.${key}`, o)
  if (loading) return <Skeleton className="h-72 w-full" />
  if (error) return <p className="m-0 text-sm text-text-secondary">{k('error')}</p>
  if (cards.length === 0) return <p className="m-0 text-sm text-text-secondary">{k('none')}</p>
  const card = cards.find((c) => c.cardId === cardId) ?? cards[cards.length - 1]
  const rank = card.sectionRank ?? card.classRank ?? null
  const rankOf = card.sectionRank != null ? klass.name : gradeLabel
  return (
    <>
      <Facts className="mb-5">
        {k('gpa')} <b>{formatNumber(card.termGpa)}</b>
        {rank != null && (
          <>
            <Dot />
            {k('rank', { count: rank, ordinal: true, n: formatNumber(rank), class: rankOf })}
          </>
        )}
      </Facts>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <PillSelect
          label={k('exam')}
          value={card.cardId}
          options={[...cards].reverse().map((c) => ({ value: c.cardId, label: examName(c.examId) }))}
          onChange={onPick}
        />
        {card.publishedAt && <span className="text-xs leading-4 text-text-secondary">{k('published', { date: format(card.publishedAt, 'monthDay') })}</span>}
      </div>
      <RecordCard className="overflow-hidden p-0">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-[0.5px] border-separator">
              <th scope="col" className={`${CELL} font-semibold text-text-secondary`}>
                {k('subject')}
              </th>
              <th scope="col" className={`${CELL} w-28 font-semibold text-text-secondary`}>
                {k('marks')}
              </th>
              <th scope="col" className={`${CELL} w-20 font-semibold text-text-secondary`}>
                {k('grade')}
              </th>
            </tr>
          </thead>
          <tbody>
            {card.courseScores.map((c) => (
              <tr key={c.examCourseId} className="border-t-[0.5px] border-separator first:border-t-0">
                <th scope="row" className={`${CELL} font-medium text-text-primary`}>
                  {c.courseName ?? c.courseId}
                </th>
                <td className={`${CELL} tabular-nums text-text-primary`}>{k('value', { value: formatNumber(c.rawScore), max: formatNumber(c.maxMarks) })}</td>
                <td className={`${CELL} font-semibold text-text-primary`}>{c.grade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </RecordCard>
    </>
  )
}
