/**
 * School days while a year is running (design shell/settings/school-day, the
 * `days` states): the days, the date they start from and what that changes.
 * One PATCH /schools/:id/configuration { schoolDays, schoolDaysFrom }; every
 * day before the date stays as it was. Shown only when the server says it can
 * take a start date.
 */
import { useState } from 'react'
import { Info } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useTranslation } from '@edforge/i18n'
import { readApiError } from '@edforge/api-client'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { addIsoDays, formatSchoolDate, formatSchoolDateRange, localDigits, weekdayName } from '@edforge/date-utils'
import { Button, Drawer, GroupedList, Input, ListRow, cn } from '@edforge/ui'
import { calendarKeys } from '@/hooks/useCalendar'
import { tenantService } from '@/services/tenant.service'
import type { Ledger, PlanCalendar, PlanTerm } from './plan'
import { openDaysText } from './view'
import { defaultStart, sameWeek, weekChangeBody, weekEffect, type WeekChangeBody } from './weekChange'

/** The sheet has the grouped list's own surface, so its groups take the page's. */
const FILLED = '[&>ul]:bg-[rgb(var(--background-primary))]'

interface ComingWeek {
  from: string
  schoolDays: number[]
}

export interface SchoolDaysSheetProps {
  schoolId: string
  schoolName?: string
  /** The week in force today. */
  days: readonly number[]
  /** A change saved earlier that hasn't started yet. */
  coming?: ComingWeek
  maxDaysAhead: number
  today: string
  ledger: Ledger | undefined
  terms: readonly PlanTerm[]
  yearName: string
  calendar: PlanCalendar
  language: string
  open: boolean
  onClose: () => void
}

export function SchoolDaysSheet(props: SchoolDaysSheetProps) {
  // Each opening starts from what is saved now.
  return props.open ? <SchoolDaysForm {...props} /> : null
}

function SchoolDaysForm({ schoolId, schoolName, days, coming, maxDaysAhead, today, ledger, terms, yearName, calendar, language, open, onClose }: SchoolDaysSheetProps) {
  const { t } = useTranslation('calendar')
  const queryClient = useQueryClient()
  const tomorrow = addIsoDays(today, 1)
  const latest = addIsoDays(today, maxDaysAhead)
  const [picked, setPicked] = useState<number[]>(() => [...(coming?.schoolDays ?? days)])
  const [from, setFrom] = useState(() => coming?.from ?? defaultStart(terms, today, latest))
  const date = (iso: string) => formatSchoolDate(iso, 'long', { calendar, language })
  const num = (n: number) => localDigits(String(n), language)

  const save = useMutation({
    mutationFn: (body: WeekChangeBody) => tenantService.updateSchoolConfiguration(schoolId, body as never),
    onSuccess: (_result, body) => {
      toast.success(t('year.days.saved', { week: openDaysText(body.schoolDays, language, t), date: date(body.schoolDaysFrom) }))
      onClose()
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: schoolConfigurationKey(schoolId) })
      void queryClient.invalidateQueries({ queryKey: ['school-calendar-ledger'] })
      void queryClient.invalidateQueries({ queryKey: calendarKeys.dates(schoolId) })
    },
  })

  const differs = !sameWeek(picked, days)
  const late = from > latest
  const past = !from || from <= today
  const unchanged = !!coming && coming.from === from && sameWeek(picked, coming.schoolDays)
  const ready = differs && picked.length > 0 && !past && !late && !unchanged
  const effect = differs && picked.length > 0 && !past && !late ? weekEffect(ledger, terms, days, picked, from) : null
  const startsTerm = terms.find((term) => term.start === from)
  const problem = save.error ? readApiError(save.error) : null
  const refused = !!problem?.status && problem.status < 500
  const failure = !problem
    ? null
    : problem.code === 'SCHOOL_WEEK_CHANGE_IN_PROGRESS'
      ? { title: t('year.days.busy'), say: t('year.days.busySay') }
      : problem.code === 'SCHOOL_DAYS_FROM_INVALID'
        ? { title: t('year.days.past'), say: t('year.days.nothingChanged') }
        : { title: t('year.days.failed'), say: refused ? t('year.days.nothingChanged') : t('year.days.finish') }

  const toggle = (d: number) => {
    save.reset()
    setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]))
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('year.days.title')}
      description={schoolName}
      presentation="auto"
      // The design's sheet surface, so the filled circles and groups show on the desktop drawer too.
      className="bg-[rgb(var(--background-secondary))]"
      closeDisabled={save.isPending}
      footer={
        <div className="flex flex-col gap-2">
          {failure && (
            <p role="alert" className="m-0 text-sm text-[rgb(var(--state-danger-fg))]">
              {failure.title} {failure.say}
            </p>
          )}
          <Button className="min-h-11 w-full" disabled={!ready} isLoading={save.isPending} onClick={() => save.mutate(weekChangeBody(picked, from))}>
            {failure ? t('year.days.tryAgain') : t('year.week.save')}
          </Button>
          {coming && (
            <Button variant="secondary" className="min-h-11 w-full" disabled={save.isPending} onClick={() => save.mutate(weekChangeBody(days, tomorrow))}>
              {t('year.days.keep', { week: openDaysText(days, language, t) })}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <section aria-labelledby="school-days-open">
          <h3 id="school-days-open" className="m-0 pb-1.5 text-phone-subhead font-semibold text-[rgb(var(--text-primary))]">
            {t('year.days.openOn')}
          </h3>
          {/* Wraps rather than overlaps at large text sizes. */}
          <div role="group" aria-label={t('year.week.days')} className="grid grid-cols-[repeat(auto-fit,minmax(2.75rem,1fr))] gap-1.5">
            {[0, 1, 2, 3, 4, 5, 6].map((d) => {
              const on = picked.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={weekdayName(d, language)}
                  onClick={() => toggle(d)}
                  className={cn(
                    'min-h-11 rounded-full text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]',
                    on
                      ? 'bg-[rgb(var(--tint)/0.14)] font-semibold text-[rgb(var(--tint-ink))] ring-2 ring-inset ring-[rgb(var(--tint))]'
                      : 'bg-[rgb(var(--background-primary))] text-[rgb(var(--text-secondary))]',
                  )}
                >
                  {weekdayName(d, language, 'short')}
                </button>
              )
            })}
          </div>
          <p className="m-0 px-4 pt-1.5 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('year.days.holidays')}</p>
          {picked.length === 0 && (
            <p role="alert" className="m-0 px-4 pt-1.5 text-phone-footnote text-[rgb(var(--state-danger-fg))]">
              {t('year.week.needOne')}
            </p>
          )}
        </section>

        {differs && picked.length > 0 && (
          <GroupedList header={t('year.days.when')} headingLevel={3} className={FILLED}>
            <li className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-4 py-2">
              <label htmlFor="school-days-from" className="text-base text-[rgb(var(--text-primary))]">
                {t('year.days.starts')}
              </label>
              <span className="flex flex-col items-end">
                <Input
                  id="school-days-from"
                  type="date"
                  min={tomorrow}
                  max={latest}
                  value={from}
                  aria-invalid={past || late}
                  onChange={(e) => {
                    save.reset()
                    setFrom(e.target.value)
                  }}
                  className="min-h-11 rounded-lg bg-transparent text-end text-base text-[rgb(var(--tint-ink))] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[rgb(var(--tint))]"
                />
                {from && (
                  <span className="text-phone-footnote text-[rgb(var(--text-secondary))]">
                    {startsTerm ? t('year.days.firstDayOf', { term: startsTerm.name }) : date(from)}
                  </span>
                )}
              </span>
            </li>
          </GroupedList>
        )}
        {differs && (past || late) && (
          <p role="alert" className="m-0 px-4 text-phone-footnote text-[rgb(var(--state-danger-fg))]">
            {past ? t('year.days.past') : t('year.days.late', { date: date(latest) })}
          </p>
        )}

        {effect && (
          <>
            <GroupedList header={t('year.days.stays')} headingLevel={3} className={FILLED}>
              <ListRow title={t('year.days.before', { date: date(from) })} subtitle={t('year.days.beforeSay')} />
              <ListRow title={t('year.days.kept')} subtitle={t('year.days.keptSay')} />
            </GroupedList>
            <GroupedList header={t('year.days.changes')} headingLevel={3} className={FILLED}>
              {effect.stopping.map((d) => (
                <ListRow key={d.weekday} title={weekdayName(d.weekday, language)} subtitle={t('year.days.noSchool')} value={ledger ? t('year.days.fewer', { count: d.days, n: num(d.days) }) : undefined} />
              ))}
              {effect.starting.map((d) => (
                <ListRow key={d.weekday} title={weekdayName(d.weekday, language)} subtitle={t('year.days.schoolDay')} value={ledger ? t('year.days.more', { count: d.days, n: num(d.days) }) : undefined} />
              ))}
              {effect.term && (
                <ListRow title={effect.term.name} subtitle={t('year.days.was', { count: effect.term.before, n: num(effect.term.before) })} value={t('year.days.count', { count: effect.term.after, n: num(effect.term.after) })} />
              )}
              {effect.year && (
                <ListRow title={t('year.days.year', { year: yearName })} subtitle={t('year.days.was', { count: effect.year.before, n: num(effect.year.before) })} value={t('year.days.count', { count: effect.year.after, n: num(effect.year.after) })} />
              )}
            </GroupedList>
            {effect.starting.length > 0 && <p className="m-0 px-4 text-phone-footnote text-[rgb(var(--text-secondary))]">{t('year.days.holidayStays')}</p>}
            {effect.exam && (
              <p role="status" className="m-0 flex gap-2.5 rounded-xl bg-[rgb(var(--state-warning-bg))] p-3 text-sm text-[rgb(var(--text-primary))]">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                {t('year.days.exams', { term: effect.exam.term, range: formatSchoolDateRange(effect.exam.start, effect.exam.end, 'medium', { calendar, language }), day: date(effect.exam.day) })}
              </p>
            )}
          </>
        )}
      </div>
    </Drawer>
  )
}
