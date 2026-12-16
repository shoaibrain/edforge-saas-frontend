import { ChartSpline } from 'lucide-react'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { EmptyState, RadarChart, SectionCard, ViewInLink, type RadarSubject } from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { useAcademicsI18n } from '../../../../lib/i18n'
import type { Link } from './link'

/** Each graded subject as a percentage, with the class average where the card carries one (cards from shared-types 0.123.0 on). */
export function subjectsOf(card: ResultCardResponseDto): RadarSubject[] {
  return card.courseScores
    .filter((cs) => !cs.notGraded && cs.maxMarks > 0)
    .map((cs) => {
      const avg = (cs as { classAverage?: number | null }).classAverage
      return {
        id: cs.examCourseId,
        label: cs.courseName?.trim() || cs.academicSubject || cs.courseId,
        value: (cs.rawScore / cs.maxMarks) * 100,
        compare: avg != null ? (avg / cs.maxMarks) * 100 : null,
      }
    })
}

export interface MarksSectionProps {
  /** The latest published card; null when none, undefined while unknown. */
  card: ResultCardResponseDto | null | undefined
  firstName: string
  results: Link
}

/** The latest report card per subject as a spider chart, the student against the class. */
export function MarksSection({ card, firstName, results }: MarksSectionProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const { format } = useSchoolDate()
  const k = (key: string, o?: Record<string, unknown>) => t(`studentsModule.phone.student.page.marks.${key}`, o)
  if (card === undefined) return null
  const title = k('title')
  const subjects = card ? subjectsOf(card) : []
  const pct = (v: number) => `${formatNumber(Math.round(v))}%`

  const best = [...subjects].sort((a, b) => b.value - a.value)[0]
  const above = best?.compare != null ? Math.round(best.value - best.compare) : null
  const lead = best ? (above != null && above > 0 ? k('bestAbove', { subject: best.label, points: formatNumber(above) }) : k('best', { subject: best.label })) : ''
  const from = card?.publishedAt ? k('from', { date: format(card.publishedAt, 'medium') }) : ''

  return (
    <SectionCard role="region" aria-label={title} title={title} footer={card ? <ViewInLink {...results}>{k('viewResults')}</ViewInLink> : undefined}>
      <RadarChart
        subjects={subjects}
        valueLabel={firstName}
        compareLabel={k('classAverage')}
        formatValue={pct}
        summary={[lead, from].filter(Boolean).join(' ')}
        size={300}
        empty={
          <EmptyState
            size="inline"
            icon={<ChartSpline className="h-8 w-8 motion-safe:animate-pulse" aria-hidden="true" />}
            title={k('emptyTitle')}
            description={k('emptyBody')}
          />
        }
      />
    </SectionCard>
  )
}
