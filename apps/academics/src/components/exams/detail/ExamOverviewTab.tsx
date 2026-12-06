/**
 * Exam overview (plan §5.3.3): students sitting, papers marked, result cards;
 * marks by subject; the exam's facts; and history. Students and expected
 * papers need enrollment:view (R29) and show "—" without it; full history
 * waits on audit entries (B19), so only Created and Last changed show.
 */
import type { ExamResponseDto } from '@aibrains/shared-types'
import { MeterLine, PulseBand, PulseSection, SectionCard, StackBar } from '@edforge/ui'
import { formatSchoolDate, schoolDateRangeParts } from '@edforge/date-utils'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import { gradeListLabel } from '../../../lib/exams/grades'
import { termOf } from '../../../lib/exams/list-view'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface ExamOverviewTabProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  cardCount: number | null
  staffName: (id: string | undefined) => string
  onOpenMarks: () => void
}

export function ExamOverviewTab({ ctx, exam, data, cardCount, staffName, onOpenMarks }: ExamOverviewTabProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.overview.${key}`, o)
  const term = termOf(exam, ctx.terms)
  const bs = schoolDateRangeParts(exam.startDate, exam.endDate, 'medium', { calendar: ctx.calendar, language: ctx.lang })
  const ad = schoolDateRangeParts(exam.startDate, exam.endDate, 'medium', { calendar: 'gregorian', language: ctx.lang })
  // A timestamp is read in the school's zone: its UTC day can be the day before.
  const day = (d: string) => formatSchoolDate(d, 'medium', { calendar: ctx.calendar, language: ctx.lang })
  const gradeLine = (exam.gradeLevels ?? []).map((g) => k('inGrade', { count: data.byGrade?.[g] ?? 0, grade: ctx.gradeLabel(g) })).join(' · ')
  const scheme = ctx.scheme === 'division' ? k('schemeDivision') : k('schemeLetter')
  const marking = exam.status !== 'draft' && exam.status !== 'scheduled'
  const cardsCaption =
    exam.status !== 'closed' && exam.status !== 'published'
      ? k('cardsNone')
      : exam.resultGenerationStatus === 'pending'
        ? k('cardsPending')
        : exam.resultGenerationStatus === 'failed'
          ? k('cardsFailed')
          : exam.status === 'published'
            ? k('cardsPublished')
            : k('cardsDraft')

  return (
    <div className="flex flex-col gap-5">
      <PulseBand label={k('band')}>
        <PulseSection tone="violet" label={k('students')} value={data.students === null ? '—' : formatNumber(data.students)} unit={k('studentsUnit')} caption={data.students === null ? (data.canEnrol ? k('counting') : k('studentsHidden')) : gradeLine} />
        <PulseSection
          tone="teal"
          label={k('marked')}
          value={!marking ? '—' : data.pct === null ? '—' : `${formatNumber(data.pct)}%`}
          unit={!marking ? k('markedLater') : data.expected === null ? k('markedCount', { count: data.marked }) : k('markedOf', { count: data.expected, marked: formatNumber(data.marked), expected: formatNumber(data.expected) })}
          caption={data.students !== null ? k('markedLine', { papers: k('subjectsCount', { count: data.papers.length, value: formatNumber(data.papers.length) }), students: k('studentsCount', { count: data.students, value: formatNumber(data.students) }) }) : undefined}
        >
          {marking && data.expected !== null && <StackBar label={k('markedBar', { pct: data.pct ?? 0 })} parts={[{ value: data.marked, tone: 'done' }, { value: Math.max(0, data.expected - data.marked), tone: 'part' }]} />}
        </PulseSection>
        <PulseSection tone="orange" label={k('cards')} value={cardCount === null ? '—' : formatNumber(cardCount)} caption={cardsCaption} />
      </PulseBand>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SectionCard
          title={k('bySubject')}
          actions={
            marking ? (
              <button type="button" className="text-sm font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={onOpenMarks}>
                {k('openSheets')}
              </button>
            ) : undefined
          }
        >
          {data.progress.length === 0 ? (
            <p className="text-sm text-[rgb(var(--text-secondary))]">{k('noPapers')}</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {!marking && <p className="text-sm text-[rgb(var(--text-secondary))]">{k('marksLater')}</p>}
              {data.progress.map((p) => (
                <MeterLine
                  key={p.examCourseId}
                  label={p.name}
                  ariaLabel={k('paperAria', { name: p.name, marked: p.marked, expected: p.expected ?? '—' })}
                  parts={p.expected ? [{ value: p.marked, tone: 'done' }, { value: Math.max(0, p.expected - p.marked), tone: 'part' }] : [{ value: p.marked, tone: 'done' }, { value: p.marked ? 0 : 1, tone: 'rest' }]}
                  value={p.expected === null ? formatNumber(p.marked) : `${formatNumber(p.marked)} / ${formatNumber(p.expected)}`}
                />
              ))}
            </div>
          )}
        </SectionCard>

        <div className="flex flex-col gap-5">
          <SectionCard title={k('facts')}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              {[
                [k('type'), t(`examModule.types.${exam.examType}`)],
                [k('term'), term ? `${term.name}` : '—'],
                ...(ctx.bs ? [[k('datesBs'), bs?.primary ?? '—']] : []),
                [k('datesAd'), ad?.primary ?? '—'],
                [k('grades'), gradeListLabel(exam.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel) || k('allGrades')],
                [k('year'), ctx.yearLabel],
                [k('grading'), ctx.policy ? k('gradingValue', { name: ctx.policy.policyName, scheme }) : k('noPolicy')],
                [k('promotion'), exam.examType === 'final' ? k('promotionFinal') : k('promotionNot')],
              ].map(([dt, dd]) => (
                <div key={dt} className="contents">
                  <dt className="text-[rgb(var(--text-tertiary))]">{dt}</dt>
                  <dd className="text-[rgb(var(--text-primary))]">{dd}</dd>
                </div>
              ))}
            </dl>
          </SectionCard>
          <SectionCard title={k('history')}>
            <ul className="flex flex-col gap-1.5 text-sm text-[rgb(var(--text-secondary))]">
              {exam.updatedAt !== exam.createdAt && (
                <li>
                  <b className="font-semibold text-[rgb(var(--text-primary))]">{k('changed')}</b> · {day(exam.updatedAt)} · {staffName(exam.updatedBy)}
                </li>
              )}
              <li>
                <b className="font-semibold text-[rgb(var(--text-primary))]">{k('created')}</b> · {day(exam.createdAt)} · {staffName(exam.createdBy)}
              </li>
            </ul>
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
