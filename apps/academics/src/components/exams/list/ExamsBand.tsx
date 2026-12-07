/**
 * The hero band on Exams (Main.dc.html `fx-pulse`): the year and today with
 * Export and Create; the term strip with one tick per exam; "In {term}",
 * "Marks coming in" and the To fix column. Marks figures wait for the year
 * summary (B22), so in-progress lines link to the mark sheets instead.
 */
import { Download, Plus } from 'lucide-react'
import { BandAction, MeterLine, MonthStrip, MonthStripKey, PageActions, PageHero, PulseBand, PulseSection, StackBar, TodoCards, type MonthStripMonth } from '@edforge/ui'
import { formatSchoolDate, schoolDateRangeParts } from '@edforge/date-utils'
import type { ExamResponseDto } from '@aibrains/shared-types'
import type { ExamsView } from '../../../lib/exams/list-view'
import type { ExamFlag } from '../../../lib/exams/search'
import { EXAM_STATUSES, EXAM_STATUS_TONE } from '../../../lib/exams/status'
import { gradeListLabel } from '../../../lib/exams/grades'
import { useAcademicsI18n } from '../../../lib/i18n'
import type { ExamsContext } from '../../../hooks/useExamsContext'

const TICK = { neutral: 'neutral', blue: 'blue', orange: 'orange', violet: 'violet', teal: 'teal' } as const
/** A draft has no colour of its own: its share of the bar stays the track's. */
const BAR_TONE = { draft: 'rest', scheduled: 'blue', in_progress: 'orange', closed: 'violet', published: 'teal' } as const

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
  // The count is every exam in the term, drafts and published included, as the list's "All" chip counts them,
  // so the line and the bar break down all of it and add up to the count (HQ QA).
  const parts = EXAM_STATUSES.filter((s) => ts.byStatus[s] > 0)
  const partsText = (sep: string) => parts.map((s) => k(`section.parts.${s}`, { count: ts.byStatus[s], n: formatNumber(ts.byStatus[s]) })).join(sep)
  const termName = view.term?.name ?? k('allYear')
  // 'live' is In progress at or past the end date: "ends today" only when that is true of every one.
  const liveOverdue = exams.some((e) => view.flags.live.includes(e.examId) && e.endDate < ctx.today)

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
        caption={loading || parts.length === 0 ? undefined : partsText(' · ')}
      >
        <StackBar label={partsText(', ')} parts={parts.map((s) => ({ value: ts.byStatus[s], tone: BAR_TONE[s] }))} />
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
      {/* The one To fix column (S8-07, R4-5): each item applies `?flag=`; a count not known yet is left out. */}
      <TodoCards
        variant="fix"
        items={[
          { id: 'live', tone: 'orange', count: loading ? null : view.flags.live.length, label: k(liveOverdue ? 'flags.liveOverdue' : 'flags.live', { count: view.flags.live.length }), filter: { key: 'flag', value: 'live' } },
          { id: 'failed', tone: 'red', count: loading ? null : view.flags.failed.length, label: k('flags.failed'), filter: { key: 'flag', value: 'failed' } },
          {
            id: 'ready',
            tone: 'violet',
            count: loading ? null : view.flags.ready.length,
            // Counts exams; the cards are named apart once every ready exam's are counted (L-23).
            label: [
              k('flags.ready', { count: view.flags.ready.length }),
              view.flags.readyCards && k(view.flags.readyCards.capped ? 'flags.readyCardsCapped' : 'flags.readyCards', { count: view.flags.readyCards.count, n: formatNumber(view.flags.readyCards.count) }),
            ]
              .filter(Boolean)
              .join(' · '),
            filter: { key: 'flag', value: 'ready' },
          },
          { id: 'empty', tone: 'gold', count: loading ? null : view.flags.empty.length, label: k('flags.empty', { count: view.flags.empty.length }), filter: { key: 'flag', value: 'empty' } },
        ]}
        active={{ flag }}
        onApply={(_key, value) => onFlag((value ?? flag) as ExamFlag)}
      />
    </PulseBand>
  )
}
