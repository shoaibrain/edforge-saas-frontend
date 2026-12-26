/**
 * The school year on tablet and desktop (DeskYear board, D1): the setup step
 * bar, the year's title with Add holiday and its ⋯ menu (Edit year, Start the
 * next year, Close year…), the twelve mini months with the calendar key, and
 * at the side the terms, the year so far with its next step, the holidays and
 * breaks, and the school week.
 */
import { useEffect } from 'react'
import { Check, Lock, Pencil, Plus, RotateCw, Archive } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDateRange, localDigits, weekdayName } from '@edforge/date-utils'
import { Button, InlineAlert, MoreMenu, Select, StatusWord, type MoreMenuItem } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { SetupSteps } from '@/components/scheduling/SetupSteps'
import { yearStatus } from './plan'
import { yearName, type PlannerProps } from './view'
import { Card, EventsCard, HolidaysCard, TermsCard } from './YearLists'
import { YearKey, YearTiles } from './YearTiles'

const STATUS_TONE = { settingUp: 'warning', open: 'success', closing: 'info', closed: 'neutral' } as const
const LIFE = ['planning', 'open', 'closed', 'archived'] as const

/** The menu every layout offers: Edit year, Start the next year, Close year… — each only when it applies. */
function useYearMenu(props: PlannerProps): MoreMenuItem[] {
  const { t } = useTranslation('calendar')
  const items: MoreMenuItem[] = []
  if (props.editYear) items.push({ label: t('year.menu.edit'), icon: <Pencil className="h-4 w-4" aria-hidden="true" />, onSelect: props.editYear })
  if (props.write?.startNext) {
    const start = props.write.startNext.start
    items.push({ label: t('year.next.start', { year: props.write.startNext.name }), icon: <RotateCw className="h-4 w-4" aria-hidden="true" />, onSelect: start })
  }
  if (props.closeYear) items.push({ label: t('year.menu.close'), icon: <Archive className="h-4 w-4" aria-hidden="true" />, onSelect: props.closeYear, danger: true })
  return items
}

export function DeskYear(props: PlannerProps) {
  const { t } = useTranslation('calendar')
  const { year, years, ledger, calendar, language, setSearch, write } = props
  const status = yearStatus(year, props.months, props.today)
  const name = yearName(year, calendar, language)
  const range = formatSchoolDateRange(year.startDate, year.endDate, 'medium', { calendar, language, secondary: calendar === 'bikram_sambat' })
  const total = ledger ? t('schoolDays', { count: ledger.instructionalDays, n: localDigits(String(ledger.instructionalDays), language) }) : null
  const menu = useYearMenu(props)

  useEffect(() => {
    if (props.search.panel) document.getElementById(props.search.panel === 'terms' ? 'year-terms-card' : 'year-holidays-card')?.scrollIntoView?.({ block: 'center' })
  }, [props.search.panel])

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 pb-9 pt-4 sm:px-7">
      <SetupSteps active="year" status={{ year: props.hasCurrentYear ? 'done' : 'todo' }} />

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="m-0 text-xl font-semibold leading-7 text-[rgb(var(--text-primary))]">{props.title}</h1>
            <StatusWord tone={STATUS_TONE[status]} label={t(`year.status.${status}`)} />
            {years.length > 1 && (
              <Select
                aria-label={t('year.switchYear')}
                value={year.id}
                onChange={(id) => id && setSearch({ year: id, select: undefined })}
                options={years.map((y) => ({ value: y.id, label: yearName(y, calendar, language) }))}
                buttonClassName="min-h-11"
              />
            )}
          </div>
          <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{[range, total].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex flex-none items-center gap-2">
          {write && (
            <Button className="min-h-11" onClick={() => write.editHoliday('new')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('year.addHoliday')}
            </Button>
          )}
          {menu.length > 0 && <MoreMenu label={t('year.menu.label', { year: name })} items={menu} />}
        </div>
      </header>

      {props.ledgerFailed && <InlineAlert variant="warning">{t('year.noLedger')}</InlineAlert>}

      <div className="flex flex-col items-start gap-5 lg:flex-row">
        <section aria-label={t('year.months')} className="flex w-full min-w-0 flex-1 flex-col gap-3">
          {calendar === 'bikram_sambat' && <YearKey week={props.week} />}
          <YearTiles {...props} columns={3} />
        </section>
        <aside className="flex w-full flex-none flex-col gap-3 lg:w-72">
          <TermsCard {...props} />
          <YearSoFar {...props} />
          <HolidaysCard {...props} />
          <EventsCard {...props} />
          <WeekCard {...props} />
        </aside>
      </div>
    </div>
  )
}

function lifeIndex(status: string | undefined): number {
  if (status === 'archived') return 3
  if (status === 'completed') return 2
  if (status === 'active') return 1
  return 0
}

function YearSoFar({ year, write, nextPlanning, calendar, language }: PlannerProps) {
  const { t } = useTranslation('calendar')
  const now = lifeIndex(year.status)
  return (
    <Card id="year-so-far" title={t('year.life.title')}>
      <ol className="m-0 list-none p-0">
        {LIFE.map((step, i) => {
          const state = i < now ? 'done' : i === now ? 'now' : 'later'
          return (
            <li key={step} aria-current={state === 'now' ? 'step' : undefined} className="relative flex gap-3 pb-3">
              {i < LIFE.length - 1 && <span aria-hidden="true" className="absolute start-[9px] top-6 -bottom-1.5 w-0.5 bg-[rgb(var(--border-primary)/0.25)]" />}
              <span
                aria-hidden="true"
                className={cn(
                  'grid h-5 w-5 flex-none place-items-center rounded-full',
                  state === 'done' && 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]',
                  state === 'now' && 'bg-[rgb(var(--tint))] shadow-[0_0_0_4px_rgb(var(--tint-soft))]',
                  state === 'later' && 'border-[1.5px] border-[rgb(var(--border-primary))]',
                )}
              >
                {state === 'done' && <Check className="h-3 w-3" strokeWidth={3} />}
              </span>
              <span className="min-w-0">
                <span className={cn('block text-sm text-[rgb(var(--text-primary))]', state === 'now' ? 'font-bold' : 'font-medium')}>
                  {t(`year.life.${step}`)}
                  {state !== 'later' && <span className="sr-only">{`, ${t(`year.life.${state}`)}`}</span>}
                </span>
                <span className="block text-xs text-[rgb(var(--text-secondary))]">{t(`year.life.${step}Detail`)}</span>
              </span>
            </li>
          )
        })}
      </ol>
      {write?.openYear && (
        <div className="flex flex-col gap-1">
          <Button variant="outline" className="min-h-11 w-full" onClick={write.openYear} disabled={!!write.opensFrom}>
            {t('year.open.button', { year: yearName(year, calendar, language) })}
          </Button>
          {write.opensFrom && <span className="text-xs text-[rgb(var(--text-secondary))]">{t('year.open.opensFrom', { date: write.opensFrom })}</span>}
        </div>
      )}
      {write?.makeCurrent && (
        <Button variant="outline" className="min-h-11 w-full" onClick={write.makeCurrent}>
          {t('year.open.makeCurrent')}
        </Button>
      )}
      {write?.startNext && (
        <section aria-label={t('year.next.notSetUp', { year: write.startNext.name })} className="flex flex-col gap-1">
          {write.startNext.starts && <span className="text-xs text-[rgb(var(--text-secondary))]">{t('year.next.starts', { date: write.startNext.starts })}</span>}
          <Button variant="outline" className="min-h-11 w-full" onClick={write.startNext.start}>
            {t('year.next.start', { year: write.startNext.name })}
          </Button>
        </section>
      )}
      {nextPlanning && (
        <section aria-label={t('year.next.inPlanning', { year: nextPlanning.name })} className="flex flex-col gap-1">
          <span className="text-xs text-[rgb(var(--text-secondary))]">{t('year.next.inPlanning', { year: nextPlanning.name })}</span>
          <Button variant="outline" className="min-h-11 w-full" onClick={nextPlanning.show}>
            {t('year.next.goTo', { year: nextPlanning.name })}
          </Button>
        </section>
      )}
    </Card>
  )
}

function WeekCard({ week, language, onChangeWeek }: PlannerProps) {
  const { t } = useTranslation('calendar')
  return (
    <Card
      id="year-week"
      title={t('year.week.title')}
      action={
        week.canChange && (
          <Button variant="ghost" size="sm" className="min-h-11 text-[rgb(var(--tint-ink))]" onClick={onChangeWeek}>
            {t('year.week.change')}
          </Button>
        )
      }
    >
      <p className="sr-only">{week.text || t('year.week.notSet')}</p>
      <div aria-hidden="true" className="flex gap-0.5">
        {[0, 1, 2, 3, 4, 5, 6].map((d) => {
          const on = week.days.includes(d)
          return (
            <span
              key={d}
              className={cn(
                'flex h-7.5 flex-1 items-center justify-center rounded-md text-xs font-semibold',
                on ? 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-primary))]' : 'border border-dashed border-[rgb(var(--border-primary))] text-[rgb(var(--text-secondary))]',
              )}
            >
              {weekdayName(d, language, 'short')}
            </span>
          )
        })}
      </div>
      {week.lock && (
        <div role="note" className="flex items-center gap-2 rounded-lg border border-[rgb(var(--state-info-border))] bg-[rgb(var(--state-info-bg))] px-2.5 py-1.5">
          <span aria-hidden="true" className="grid h-5.5 w-5.5 flex-none place-items-center rounded-md bg-[rgb(var(--state-info-fg))] text-[rgb(var(--background-secondary))]">
            <Lock className="h-3 w-3" strokeWidth={2.4} />
          </span>
          <span className="text-xs leading-4 text-[rgb(var(--state-info-fg))]">
            <b>{t('year.week.lockedFor', { year: week.lock.year })}</b>
            {week.lock.next && ` ${t('year.week.changeIn', { year: week.lock.next })}`}
          </span>
        </div>
      )}
      {week.coming && <p className="m-0 mt-2 text-xs text-[rgb(var(--text-secondary))]">{week.coming}</p>}
    </Card>
  )
}
