/**
 * The year page's side cards on tablet and desktop (DeskYear board): the
 * terms with how far each has run, the holidays and breaks, and the lines
 * both layouts share. A term or a holiday opens its editor for people who can
 * change the calendar (`calendar:edit`).
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { Button } from '@edforge/ui'
import { cn } from '@/lib/utils'
import { holidayLine, termLine, termProgress, termStateOf, termTone, type PlannerProps } from './view'

export function Card({ id, title, action, children, className }: { id: string; title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn('flex flex-col gap-2.5 rounded-xl border border-[rgb(var(--border-primary)/0.35)] bg-[rgb(var(--background-secondary))] px-4 py-3.5', className)}>
      <div className="flex min-h-7 items-center justify-between gap-2">
        <h2 id={id} className="m-0 text-xs font-semibold uppercase tracking-[0.04em] text-[rgb(var(--text-secondary))]">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

const CHIP = { done: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]', now: 'bg-[rgb(var(--state-success-bg))] text-[rgb(var(--state-success-fg))]', next: 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]' }

export function TermsCard({ terms, months, today, calendar, language, write }: PlannerProps) {
  const { t } = useTranslation('calendar')
  return (
    <Card
      id="year-terms-card"
      title={t('year.terms.title')}
      action={
        write && (
          <Button variant="ghost" size="sm" className="min-h-11 text-[rgb(var(--tint-ink))]" aria-label={t('year.terms.add')} onClick={() => write.editTerm('new')}>
            {t('year.terms.addShort')}
          </Button>
        )
      }
    >
      {terms.length === 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('year.terms.none')}</p>}
      {terms.map((term, index) => {
        const state = termStateOf(term, terms, today)
        const line = termLine(term, months, calendar, language, t)
        const tone = termTone(index, terms.length)
        const body = (
          <>
            <span className="flex items-center gap-2">
              <span aria-hidden="true" className={cn('h-2.5 w-2.5 flex-none rounded-full', tone.dot)} />
              <span className="min-w-0 flex-1 text-[0.9375rem] font-semibold text-[rgb(var(--text-primary))]">{term.name}</span>
              {state && <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', CHIP[state])}>{t(`year.terms.state.${state}`)}</span>}
            </span>
            <span className="text-xs text-[rgb(var(--text-secondary))]">
              {line.months} · {line.exams ?? <span className="text-[rgb(var(--state-warning-fg))]">{t('year.terms.noExams')}</span>}
            </span>
            <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-[rgb(var(--cal-track))]">
              {/* allow-presentation-style: the fill is the measured share of the term gone */}
              <span className={cn('block h-full', tone.dot)} style={{ width: `${Math.round(termProgress(term, today) * 100)}%` }} />
            </span>
          </>
        )
        const row = 'flex w-full flex-col gap-1.5 border-t border-[rgb(var(--border-primary)/0.2)] pt-2.5 text-start'
        return write ? (
          <button key={term.id} type="button" onClick={() => write.editTerm(term.id)} className={cn(row, 'min-h-11 rounded-sm')}>
            {body}
          </button>
        ) : (
          <div key={term.id} className={row}>
            {body}
          </div>
        )
      })}
    </Card>
  )
}

export function HolidaysCard({ holidays, holidaysRead, calendar, language, write }: PlannerProps) {
  const { t } = useTranslation('calendar')
  return (
    <Card
      id="year-holidays-card"
      title={t('year.holidays.title')}
      action={
        write?.addPublicHolidays && (
          <Button variant="ghost" size="sm" className="min-h-11 text-[rgb(var(--tint-ink))]" onClick={write.addPublicHolidays}>
            {t(holidays.length > 0 ? 'year.holidays.reviewPublic' : 'year.holidays.addPublic')}
          </Button>
        )
      }
    >
      {holidaysRead && holidays.length === 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('year.holidays.none')}</p>}
      {holidays.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {holidays.map((holiday) => {
            const body = (
              <>
                <span className="block text-sm font-medium text-[rgb(var(--text-primary))]">{holiday.name}</span>
                <span className="block text-xs text-[rgb(var(--text-secondary))]">
                  {holidayLine(holiday, calendar, language, t)} · {t(`year.holiday.kinds.${holiday.kind}`)}
                </span>
              </>
            )
            return (
              <li key={holiday.holidayId} className="border-t border-[rgb(var(--border-primary)/0.2)] first:border-t-0">
                {write ? (
                  <button type="button" onClick={() => write.editHoliday(holiday.holidayId)} className="block min-h-11 w-full py-1.5 text-start">
                    {body}
                  </button>
                ) : (
                  <div className="py-1.5">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

export function EventsCard({ events, holidaysRead, calendar, language, write }: PlannerProps) {
  const { t } = useTranslation('calendar')
  return (
    <Card
      id="year-events-card"
      title={t('year.event.title')}
      action={
        write && (
          <Button variant="ghost" size="sm" className="min-h-11 text-[rgb(var(--tint-ink))]" aria-label={t('year.event.addFull')} onClick={() => write.editEvent('new')}>
            {t('year.event.add')}
          </Button>
        )
      }
    >
      {holidaysRead && events.length === 0 && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{t('year.event.none')}</p>}
      {events.length > 0 && (
        <ul className="m-0 flex list-none flex-col p-0">
          {events.map((event) => {
            const body = (
              <>
                <span className="block text-sm font-medium text-[rgb(var(--text-primary))]">{event.name}</span>
                <span className="block text-xs text-[rgb(var(--text-secondary))]">
                  {holidayLine(event, calendar, language, t)} · {t(`year.holiday.kinds.${event.kind}`)}
                </span>
              </>
            )
            return (
              <li key={event.holidayId} className="border-t border-[rgb(var(--border-primary)/0.2)] first:border-t-0">
                {write ? (
                  <button type="button" onClick={() => write.editEvent(event.holidayId)} className="block min-h-11 w-full py-1.5 text-start">
                    {body}
                  </button>
                ) : (
                  <div className="py-1.5">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
