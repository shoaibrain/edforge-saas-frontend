/**
 * The planner's lists under the timeline on tablet and desktop (P-8 screen
 * 3): the terms and the holidays and breaks, each a link to its editor for
 * people who can change the calendar (`calendar:edit`), with "Add term",
 * "Add Nepal's public holidays" and "Add" in the lists' headers.
 */
import type { ReactNode } from 'react'
import { useTranslation } from '@edforge/i18n'
import { formatSchoolDate, formatSchoolDateRange, localDigits } from '@edforge/date-utils'
import type { Holiday } from '@/services/tenant.service'
import { Button, GroupedList, ListRow } from '@edforge/ui'
import { schoolDaysBetween, type PlanTerm } from './plan'
import type { PlannerProps } from './view'
import { kindOf, spanDays } from './holidays'

export function ListSection({ id, title, actions, children }: { id: string; title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-11 flex-wrap items-center gap-x-3">
        <h2 id={id} className="m-0 flex-1 text-xl font-bold tracking-tight text-[rgb(var(--text-primary))]">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  )
}

/** "1 Baishakh to 32 Asar · exams 13 to 19 Asar". */
export function termLine(term: PlanTerm, calendar: PlannerProps['calendar'], language: string, t: (key: string, o?: Record<string, unknown>) => string): string {
  const dates = formatSchoolDateRange(term.start, term.end, 'monthDay', { calendar, language })
  if (!term.examStart || !term.examEnd) return dates
  return `${dates} · ${t('year.terms.exams', { range: formatSchoolDateRange(term.examStart, term.examEnd, 'monthDay', { calendar, language }) })}`
}

export function TermsList({ terms, ledger, calendar, language, write, search, setSearch }: PlannerProps) {
  const { t } = useTranslation('calendar')
  const n = (v: number) => localDigits(String(v), language)
  return (
    <ListSection
      id="year-terms-list"
      title={t('year.terms.title')}
      actions={
        write && (
          <Button variant="ghost" className="min-h-11 text-[rgb(var(--tint-ink))]" onClick={() => write.editTerm('new')}>
            {t('year.terms.add')}
          </Button>
        )
      }
    >
      <GroupedList footer={terms.length === 0 ? t('year.timeline.noTerms') : undefined}>
        {terms.map((term) => {
          const days = ledger ? schoolDaysBetween(ledger, term.start, term.end) : null
          return (
            <ListRow
              key={term.id}
              title={term.name}
              subtitle={termLine(term, calendar, language, t)}
              value={days === null ? undefined : <span className="tabular-nums">{t('year.terms.days', { count: days, n: n(days) })}</span>}
              selected={!write && search.select === `term:${term.id}`}
              onPress={() => (write ? write.editTerm(term.id) : setSearch({ select: search.select === `term:${term.id}` ? undefined : `term:${term.id}` }))}
            />
          )
        })}
      </GroupedList>
    </ListSection>
  )
}

/** "15 Ashwin to 2 Kartik · 15 days". */
export function holidayLine(holiday: Holiday, calendar: PlannerProps['calendar'], language: string, t: (key: string, o?: Record<string, unknown>) => string): string {
  const end = holiday.endDate && holiday.endDate.slice(0, 10) !== holiday.date.slice(0, 10) ? holiday.endDate : null
  const dates = end ? formatSchoolDateRange(holiday.date, end, 'monthDay', { calendar, language }) : formatSchoolDate(holiday.date, 'monthDay', { calendar, language })
  const days = spanDays(holiday.date, end ?? undefined)
  return `${dates} · ${t('year.terms.days', { count: days, n: localDigits(String(days), language) })}`
}

export function HolidaysList({ holidays, calendar, language, write }: PlannerProps) {
  const { t } = useTranslation('calendar')
  return (
    <ListSection
      id="year-holidays-list"
      title={t('year.holidays.title')}
      actions={
        write && (
          <span className="flex flex-wrap items-center">
            {write.addPublicHolidays && (
              <Button variant="ghost" className="min-h-11 text-[rgb(var(--tint-ink))]" onClick={write.addPublicHolidays}>
                {t('year.holidays.addPublic')}
              </Button>
            )}
            <Button variant="ghost" className="min-h-11 text-[rgb(var(--tint-ink))]" onClick={() => write.editHoliday('new')}>
              {t('year.holidays.add')}
            </Button>
          </span>
        )
      }
    >
      <GroupedList footer={holidays.length === 0 ? t('year.holidays.none') : undefined}>
        {holidays.map((holiday) => (
          <ListRow
            key={holiday.holidayId}
            title={holiday.name}
            subtitle={holidayLine(holiday, calendar, language, t)}
            status={{ tone: 'neutral', label: t(`year.holiday.kinds.${kindOf(holiday.holidayType)}`) }}
            onPress={write ? () => write.editHoliday(holiday.holidayId) : undefined}
          />
        ))}
      </GroupedList>
    </ListSection>
  )
}
