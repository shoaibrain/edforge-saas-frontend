/**
 * The hero band on Exams (Main.dc.html `fx-pulse`): the year and today with
 * Export and Create; the term strip with one tick per exam; "In {term}",
 * "Marks coming in" and the to-do flags. Marks figures wait for the year
 * summary (B22), so in-progress lines link to the mark sheets instead.
 */
import { Download, Plus } from 'lucide-react'
import { BandAction, Flag, MeterLine, MonthStrip, MonthStripKey, PageActions, PageHero, PulseBand, PulseSection, StackBar, type MonthStripMonth } from '@edforge/ui'
import { formatSchoolDate, schoolDateRangeParts } from '@edforge/date-utils'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsView } from '../../../lib/exams/list-view'
import type { ExamFlag } from '../../../lib/exams/search'
import { EXAM_STATUS_TONE } from '../../../lib/exams/status'
import { gradeListLabel } from '../../../lib/exams/grades'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ExamsContext } from '../../../hooks/useExamsContext'

const TICK = { neutral: 'neutral', blue: 'blue', orange: 'orange', violet: 'violet', teal: 'teal' } as const

export interface ExamsBandProps {
  ctx: ExamsContext
  view: ExamsView
  exams: readonly ExamResponseDto[]
  flag?: ExamFlag
  loading: boolean
  onTerm: (termId: string) => void
  onFlag: (flag: ExamFlag) => void
  onOpenMarks: (exam: ExamResponseDto) => void
}

export interface ExamsHeadProps {
  ctx: ExamsContext
  canCreate: boolean
  onCreate: () => void
  createHref?: string
  onExport: () => void
}

/**
 * The page head above the band (S7-08): the visible title with the year and
 * today, Export (behind More on a tablet) and Create exam.
 */
export function ExamsHead({ ctx, canCreate, onCreate, createHref, onExport }: ExamsHeadProps) {
  const { t } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  return (
    <PageHero
      variant="page"
      title={k('title')}
      description={k('head', { year: ctx.yearLabel, today: formatSchoolDate(ctx.today, 'medium', { calendar: ctx.calendar, language: ctx.lang }) })}
      menu={
        <PageActions
          secondary={[{ label: k('export'), icon: <Download className="h-4 w-4" />, onSelect: onExport, tone: 'blue' }]}
          primary={
            canCreate && (
              <BandAction tone="primary" icon={<Plus className="h-4 w-4" />} href={createHref} onClick={onCreate} className="max-lg:h-11">
                {k('create')}
              </BandAction>
            )
          }
        />
      }
    />
  )
}

export function ExamsBand({ ctx, view, exams, flag, loading, onTerm, onFlag, onOpenMarks }: ExamsBandProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const day = (d: string, style: 'monthDay' | 'medium' = 'monthDay') => formatSchoolDate(d, style, { calendar: ctx.calendar, language: ctx.lang })
  const grades = (codes: readonly string[]) => gradeListLabel(codes, ctx.gradeOrder, ctx.gradeLabel)

  const months: MonthStripMonth[] = view.strip.map((s) => {
    const range = schoolDateRangeParts(s.term.startDate, s.term.endDate, 'monthDay', { calendar: ctx.calendar, language: ctx.lang })
    return {
      key: s.term.id,
      label: s.term.name,
      series: s.exams.map((e) => ({ tone: TICK[EXAM_STATUS_TONE[e.status]], value: 1, short: e.status === 'draft' })),
      value: s.exams.length ? k('strip.count', { count: s.exams.length }) : '—',
      sub: range?.primary,
      now: s.now,
      later: s.term.startDate > ctx.today,
      ariaLabel: k('strip.aria', { term: s.term.name, count: s.exams.length }),
    }
  })

  const live = exams.filter((e) => e.status === 'in_progress')
  const next = exams.filter((e) => e.status === 'scheduled' && e.startDate >= ctx.today).sort((a, b) => a.startDate.localeCompare(b.startDate))[0]
  const ts = view.termSection
  const termName = view.term?.name ?? k('allYear')
  // 'live' is In progress at or past the end date: "ends today" only when that is true of every one.
  const liveOverdue = exams.some((e) => view.flags.live.includes(e.examId) && e.endDate < ctx.today)
  const totalFlags = view.flags.live.length + view.flags.failed.length + view.flags.ready.length + view.flags.empty.length

  return (
    <PulseBand
      label={k('band')}
      lead={
        <MonthStrip
          months={months}
          value={view.term?.id ?? null}
          onChange={(key) => onTerm(key ?? 'all')}
          label={k('strip.label')}
          nowLabel={k('strip.now')}
         
          marks="ticks"
          all={{ label: k('strip.allYear'), value: k('strip.count', { count: exams.length }), sub: ctx.yearLabel, ariaLabel: k('strip.allAria', { count: exams.length }) }}
          legend={
            <>
              <MonthStripKey tone="blue">{t('examModule.status.scheduled')}</MonthStripKey>
              <MonthStripKey tone="orange">{t('examModule.status.in_progress')}</MonthStripKey>
              <MonthStripKey tone="violet">{t('examModule.status.closed')}</MonthStripKey>
              <MonthStripKey tone="teal">{t('examModule.status.published')}</MonthStripKey>
              <span>{k('strip.note')}</span>
            </>
          }
        />
      }
    >
      <PulseSection
        tone="orange"
        label={k('section.term', { term: termName })}
        value={loading ? '—' : k('section.exams', { count: ts.count })}
        unit={ts.grades.length ? k('section.grades', { grades: grades(ts.grades) }) : undefined}
        caption={
          loading
            ? undefined
            : k('section.line', { scheduled: formatNumber(ts.byStatus.scheduled), live: formatNumber(ts.byStatus.in_progress), closed: formatNumber(ts.byStatus.closed) })
        }
      >
        <StackBar
          label={k('section.bar', { scheduled: ts.byStatus.scheduled, live: ts.byStatus.in_progress, closed: ts.byStatus.closed })}
          parts={[
            { value: ts.byStatus.scheduled, tone: 'blue' },
            { value: ts.byStatus.in_progress, tone: 'orange' },
            { value: ts.byStatus.closed, tone: 'violet' },
          ]}
        />
      </PulseSection>
      <PulseSection tone="teal" label={k('marks.label')} caption={live.length === 0 && !next ? k('marks.none') : k('marks.caption')}>
        {live.slice(0, 3).map((e) => (
          <MeterLine
            key={e.examId}
            label={e.examName}
            parts={[{ value: 1, tone: 'orange' }]}
            ariaLabel={k('marks.liveAria', { name: e.examName })}
            value={
              <button type="button" className="font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => onOpenMarks(e)}>
                {k('marks.open')} →
              </button>
            }
          />
        ))}
        {next && <MeterLine label={next.examName} parts={[{ value: 1, tone: 'rest' }]} ariaLabel={k('marks.opensAria', { name: next.examName })} value={k('marks.opens', { date: day(next.startDate) })} />}
      </PulseSection>
      <PulseSection tone="red" label={k('flags.label')} caption={loading ? k('counting') : totalFlags > 0 ? k('flags.hint') : k('flags.none')}>
        {totalFlags > 0 && (
          <span className="flex flex-wrap gap-2" role="group" aria-label={k('flags.label')}>
            {view.flags.live.length > 0 && <Flag tone="orange" count={view.flags.live.length} label={k(liveOverdue ? 'flags.liveOverdue' : 'flags.live', { count: view.flags.live.length })} pressed={flag === 'live'} onClick={() => onFlag('live')} />}
            {view.flags.failed.length > 0 && <Flag tone="red" count={view.flags.failed.length} label={k('flags.failed')} pressed={flag === 'failed'} onClick={() => onFlag('failed')} />}
            {view.flags.ready.length > 0 && (
              // Counts exams; the cards are named apart once every ready exam's are counted (L-23).
              <Flag
                tone="violet"
                count={view.flags.ready.length}
                label={[
                  k('flags.ready', { count: view.flags.ready.length }),
                  view.flags.readyCards && k(view.flags.readyCards.capped ? 'flags.readyCardsCapped' : 'flags.readyCards', { count: view.flags.readyCards.count, n: formatNumber(view.flags.readyCards.count) }),
                ].filter(Boolean).join(' · ')}
                pressed={flag === 'ready'}
                onClick={() => onFlag('ready')}
              />
            )}
            {view.flags.empty.length > 0 && <Flag tone="gold" count={view.flags.empty.length} label={k('flags.empty', { count: view.flags.empty.length })} pressed={flag === 'empty'} onClick={() => onFlag('empty')} />}
          </span>
        )}
      </PulseSection>
    </PulseBand>
  )
}
